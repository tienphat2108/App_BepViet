import type { Recipe } from '../types';

export interface TimelinePhaseItem {
  id: string;
  phase: 'prep' | 'cook' | 'finish';
  minuteMark: number;
  durationMinutes: number;
  recipeId: string;
  recipeTitle: string;
  recipeTitleEn: string;
  category: Recipe['category'];
  instructionVi: string;
  instructionEn: string;
  timerSeconds?: number;
}

export interface MultiDishTimeline {
  dishes: Recipe[];
  totalSequentialMinutes: number;
  totalParallelMinutes: number;
  savedMinutes: number;
  sharedPrepItems: string[];
  phases: TimelinePhaseItem[];
}

const CATEGORY_COOK_PRIORITY: Record<Recipe['category'], number> = {
  man: 1,
  chay: 2,
  sang: 2,
  canh: 3,
  xao: 4,
  trang_mieng: 5,
};

/**
 * Tạo lộ trình nấu song song cho 2-3 món (VD: Mặn + Canh + Xào)
 * giúp gộp bước sơ chế chung và căn thời gian để các món chín nóng cùng lúc.
 */
export function buildMultiDishTimeline(dishes: Recipe[]): MultiDishTimeline {
  const valid = dishes.filter((d): d is Recipe => Boolean(d));
  if (valid.length === 0) {
    return {
      dishes: [],
      totalSequentialMinutes: 0,
      totalParallelMinutes: 0,
      savedMinutes: 0,
      sharedPrepItems: [],
      phases: [],
    };
  }

  // Tìm nguyên liệu sơ chế chung (hành, tỏi, gừng, ớt, rau thơm...)
  const ingCount = new Map<string, string>();
  const sharedPrepSet = new Set<string>();
  for (const dish of valid) {
    const seenInDish = new Set<string>();
    for (const ing of dish.ingredients) {
      const key = ing.name.trim().toLowerCase();
      if (!key || seenInDish.has(key)) continue;
      seenInDish.add(key);
      if (ingCount.has(key)) {
        sharedPrepSet.add(ingCount.get(key)!);
      } else {
        ingCount.set(key, ing.name.trim());
      }
    }
  }

  // Sắp xếp món cần nấu lâu / món mặn bắt bếp trước; món xào nấu cuối cùng để nóng giòn
  const ordered = [...valid].sort((a, b) => {
    const pDiff = (CATEGORY_COOK_PRIORITY[a.category] ?? 3) - (CATEGORY_COOK_PRIORITY[b.category] ?? 3);
    if (pDiff !== 0) return pDiff;
    return (b.cookTimeMinutes || 15) - (a.cookTimeMinutes || 15);
  });

  const phases: TimelinePhaseItem[] = [];
  const totalSequentialMinutes = ordered.reduce(
    (sum, d) => sum + (d.prepTimeMinutes || 10) + (d.cookTimeMinutes || 15),
    0
  );

  // Giai đoạn 1: Sơ chế gộp (Mise en place) - rút gọn 30% so với làm rời từng món
  const combinedPrepMinutes = Math.max(
    8,
    Math.round(ordered.reduce((sum, d) => sum + (d.prepTimeMinutes || 10), 0) * 0.7)
  );
  let cursor = 0;

  ordered.forEach((dish, idx) => {
    const prepStep = dish.steps[0];
    const prepSlice = Math.max(3, Math.round(combinedPrepMinutes / ordered.length));
    phases.push({
      id: `prep-${dish.id}-${idx}`,
      phase: 'prep',
      minuteMark: cursor,
      durationMinutes: prepSlice,
      recipeId: dish.id,
      recipeTitle: dish.title,
      recipeTitleEn: dish.titleEn || dish.title,
      category: dish.category,
      instructionVi: prepStep
        ? prepStep.instruction
        : `Rửa sạch, cắt thái và ướp nguyên liệu cho món ${dish.title}.`,
      instructionEn: prepStep
        ? prepStep.instructionEn || prepStep.instruction
        : `Wash, chop, and season ingredients for ${dish.titleEn || dish.title}.`,
      timerSeconds: prepStep?.timerSeconds,
    });
    cursor += prepSlice;
  });

  // Giai đoạn 2: Nấu song song - món lâu nhất làm trục chính, các món nhanh hơn xen vào khoảng chờ
  const cookStart = cursor;
  const maxCookDuration = Math.max(...ordered.map((d) => d.cookTimeMinutes || 15));

  ordered.forEach((dish) => {
    const remainingSteps = dish.steps.slice(1);
    const dishCookMins = Math.max(8, dish.cookTimeMinutes || 15);
    // Món xào / món nhanh bắt bếp muộn hơn để chín khớp thời điểm kết thúc của món lâu nhất
    const isFinishHot = dish.category === 'xao' || dish.category === 'canh';
    const dishStartOffset = isFinishHot
      ? Math.max(0, maxCookDuration - dishCookMins)
      : 0;

    if (remainingSteps.length === 0) {
      phases.push({
        id: `cook-${dish.id}-main`,
        phase: isFinishHot ? 'finish' : 'cook',
        minuteMark: cookStart + dishStartOffset,
        durationMinutes: dishCookMins,
        recipeId: dish.id,
        recipeTitle: dish.title,
        recipeTitleEn: dish.titleEn || dish.title,
        category: dish.category,
        instructionVi: `Chế biến hoàn chỉnh món ${dish.title} (${dishCookMins} phút).`,
        instructionEn: `Cook ${dish.titleEn || dish.title} (${dishCookMins} mins).`,
        timerSeconds: dishCookMins * 60,
      });
      return;
    }

    const perStepMins = Math.max(2, Math.round(dishCookMins / remainingSteps.length));
    remainingSteps.forEach((step, sIdx) => {
      const stepDur = step.timerSeconds
        ? Math.max(1, Math.round(step.timerSeconds / 60))
        : perStepMins;
      const isLastFinish = isFinishHot && sIdx === remainingSteps.length - 1;
      phases.push({
        id: `cook-${dish.id}-${step.stepNumber}-${sIdx}`,
        phase: isLastFinish ? 'finish' : 'cook',
        minuteMark: cookStart + dishStartOffset + sIdx * perStepMins,
        durationMinutes: stepDur,
        recipeId: dish.id,
        recipeTitle: dish.title,
        recipeTitleEn: dish.titleEn || dish.title,
        category: dish.category,
        instructionVi: step.instruction,
        instructionEn: step.instructionEn || step.instruction,
        timerSeconds: step.timerSeconds,
      });
    });
  });

  phases.sort((a, b) => a.minuteMark - b.minuteMark);
  const totalParallelMinutes = cookStart + maxCookDuration;
  const savedMinutes = Math.max(0, totalSequentialMinutes - totalParallelMinutes);

  return {
    dishes: valid,
    totalSequentialMinutes,
    totalParallelMinutes,
    savedMinutes,
    sharedPrepItems: Array.from(sharedPrepSet).slice(0, 6),
    phases,
  };
}
