import type { KitchenTimer, Recipe } from '../types';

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
  reminders?: KitchenTimer['reminders'];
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


// Đọc riêng từng ngôn ngữ để không cộng hai lần cùng một thời gian chờ.
function readTimes(text: string) {
  const pattern = /(\d+(?:[.,]\d+)?)(?:\s*(?:[-\u2013\u2014]|đến|to)\s*(\d+(?:[.,]\d+)?))?\s*(giờ|tiếng|hours?|hrs?|phút|minutes?|mins?|giây|seconds?|secs?)(?!\p{L})/giu;
  let total = 0;
  let wait = 0;
  let end = 0;
  const reminders: NonNullable<KitchenTimer['reminders']> = [];
  for (const match of text.matchAll(pattern)) {
    const value = Number((match[2] || match[1]).replace(',', '.'));
    const unit = match[3].toLowerCase();
    const minutes = value * (/^(giờ|tiếng|h)/.test(unit) ? 60 : /^(giây|s)/.test(unit) ? 1 / 60 : 1);
    const action = text.slice(end, match.index);
    if (total > 0 && /(?:mỗi|cứ|every|tối đa|up to)\s*$/iu.test(action)) continue;
    if (total > 0 && action.trim()) {
      const next = action.split(/[.;]|rồi |sau đó |then /iu).pop()?.trim();
      if (next) reminders.push({ atSeconds: Math.round(total * 60), action: next + ' ' + match[0] });
    }
    end = match.index! + match[0].length;
    total += minutes;
    wait = /(?:để yên|để nghỉ|ngâm|ướp|ủ bột|ninh|hầm|kho |simmer|braise|rest|marinate|soak|let stand)[^.;]{0,85}$/iu.test(action)
      && !/(khuấy|đảo|stir|whisk|chiên|xào)/iu.test(action.split(/để yên|rồi |sau đó /iu).pop()!) ? minutes : 0;
  }
  if (/(sau đó|rồi |khuấy|đảo |tắt bếp|vớt |then |stir|remove)/iu.test(text.slice(end))) wait = 0;
  return { total, wait, reminders };
}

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

  // Thứ tự ưu tiên khi các món có cùng điều kiện bắt đầu.
  const ordered = [...valid].sort((a, b) => {
    const pDiff = (CATEGORY_COOK_PRIORITY[a.category] ?? 3) - (CATEGORY_COOK_PRIORITY[b.category] ?? 3);
    if (pDiff !== 0) return pDiff;
    return (b.cookTimeMinutes || 15) - (a.cookTimeMinutes || 15);
  });

  const phases: TimelinePhaseItem[] = [];
  const queues = ordered.map((dish, index) => {
    const prep = dish.prepTimeMinutes || 10;
    const cook = dish.cookTimeMinutes || 15;
    const steps = dish.steps.length ? dish.steps : [{
      instruction: dish.title, instructionEn: dish.titleEn || dish.title, timerSeconds: undefined,
    }];
    const estimates = steps.map(step => {
      const vi = readTimes(step.instruction);
      const en = readTimes(step.instructionEn || '');
      const timing = vi.total ? vi : en;
      const seconds = timing.reminders.length ? Math.round(timing.total * 60)
        : Math.max(step.timerSeconds || 0, Math.round(timing.total * 60));
      const timed = Math.ceil(seconds / 60);
      const wait = Math.floor(step.instruction ? vi.wait : en.wait);
      return { timed, wait, seconds, reminders: timing.reminders };
    });
    const cooking = estimates.slice(1);
    const unused = cook - cooking.reduce((sum, e) => sum + e.timed, 0);
    const unknown = cooking.filter(e => !e.timed).length;
    const fallback = Math.max(1, Math.ceil(unused / Math.max(1, unknown)));
    const tasks = steps.map((step, i) => {
      const { timed, wait } = estimates[i];
      // Dành ít nhất một phút thao tác trước khi có thể chuyển sang món khác.
      const duration = Math.max(timed, i === 0 ? prep : timed || fallback,
        steps.length === 1 ? prep + cook : 0, wait + 1);
      const finish = i === steps.length - 1 && ['xao', 'canh'].includes(dish.category);
      const item: TimelinePhaseItem = {
        id: `${dish.id}-${index}-${i}`,
        phase: i === 0 ? 'prep' : finish ? 'finish' : 'cook',
        minuteMark: 0,
        durationMinutes: duration,
        recipeId: dish.id,
        recipeTitle: dish.title,
        recipeTitleEn: dish.titleEn || dish.title,
        category: dish.category,
        instructionVi: step.instruction,
        instructionEn: step.instructionEn || step.instruction,
        timerSeconds: estimates[i].seconds || undefined,
        reminders: estimates[i].reminders,
      };
      return { item, active: duration - wait, wait };
    });
    return { tasks, ready: 0, next: 0 };
  });

  // Một người nấu, mỗi món chỉ có một bước kế tiếp. Chỉ xen việc khác
  // nếu làm xong trước khi cần quay lại món đang chờ.
  let cursor = 0;
  while (true) {
    const pending = queues.filter(q => q.next < q.tasks.length);
    if (!pending.length) break;
    cursor = Math.max(cursor, Math.min(...pending.map(q => q.ready)));
    const deadline = Math.min(...pending.filter(q => q.ready > cursor).map(q => q.ready));
    const available = pending.filter(q => q.ready <= cursor)
      .sort((a, b) => Number(b.next > 0) - Number(a.next > 0)
        || a.ready - b.ready || b.tasks[b.next].wait - a.tasks[a.next].wait);
    const queue = available.find(q => cursor + q.tasks[q.next].active <= deadline);
    if (!queue) {
      cursor = deadline;
      continue;
    }
    const task = queue.tasks[queue.next++];
    task.item.minuteMark = cursor;
    phases.push(task.item);
    queue.ready = cursor + task.item.durationMinutes;
    cursor += task.active;
  }
  const totalSequentialMinutes = phases.reduce((sum, item) => sum + item.durationMinutes, 0);
  const totalParallelMinutes = Math.max(...queues.map(q => q.ready));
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
