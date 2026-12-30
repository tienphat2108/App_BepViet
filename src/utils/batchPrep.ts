import { usablePantryItems } from './pantry';
import type { AisleType, PantryItem, Recipe, ShoppingItem } from '../types';
import { getRecipePracticalTags } from './cookingHelpers';
import { estimateRecipeCostVnd, isVietnameseRecipe } from './mealRandomizer';
import { buildMultiDishTimeline } from './mealTimeline';
import { scaleAmount, scaleFactor } from './servings';
import { estimateIngredientPriceVnd, mergeShoppingItems, normalizeIngredientName } from './shopping';

export interface BatchPrepBox {
  dayIndex: number;
  dayLabelVi: string;
  dayLabelEn: string;
  recipe: Recipe;
  storageVi: string;
  storageEn: string;
  storageZone: 'fridge' | 'freezer';
  reheatTipVi: string;
  reheatTipEn: string;
}

export interface BatchPrepPlan {
  boxes: BatchPrepBox[];
  servingsPerBox: number;
  sundayPrepMinutes: number;
  savedMinutes: number;
  totalCostVnd: number;
  costPerBoxVnd: number;
  avgCaloriesPerBox: number;
}

const WORKDAY_LABELS = [
  { vi: 'Thứ 2', en: 'Monday' },
  { vi: 'Thứ 3', en: 'Tuesday' },
  { vi: 'Thứ 4', en: 'Wednesday' },
  { vi: 'Thứ 5', en: 'Thursday' },
  { vi: 'Thứ 6', en: 'Friday' },
];

const BASIC_STAPLES = new Set([
  'muoi', 'duong', 'nuoc mam', 'dau an', 'tieu', 'hat tieu', 'toi', 'hanh tim', 'nuoc tuong', 'hat nem',
]);

function getReheatTip(recipe: Recipe): { vi: string; en: string } {
  if (/(chiên giòn|rán giòn|crispy|deep.fried)/iu.test(recipe.title + ' ' + recipe.titleEn)) {
    return {
      vi: 'Hâm bằng lò nướng hoặc nồi chiên không dầu cho nóng đều và giòn lại. Để riêng nước chấm.',
      en: 'Reheat in an oven or air fryer until hot throughout and crisp. Keep dipping sauce separate.',
    };
  }
  if (recipe.category === 'chay' || /kho tộ|cà tím kho/iu.test(recipe.title)) {
    return {
      vi: 'Hâm nhẹ trên bếp cho nóng đều. Nếu sốt quá đặc, thêm ít nước và đảo nhẹ để rau củ không bị nát.',
      en: 'Warm gently until hot throughout. Loosen thick sauce with a little water and stir gently.',
    };
  }
  if (recipe.category === 'canh') {
    return {
      vi: 'Hâm lò vi sóng 2 - 3 phút đậy hé nắp, hoặc đun sôi nhẹ lại trên bếp.',
      en: 'Microwave 2-3 mins loosely covered or bring to a quick simmer.',
    };
  }
  if (recipe.category === 'xao') {
    return {
      vi: 'Quay lò vi sóng 90 giây mức vừa để rau giữ độ giòn, không bị nhũn.',
      en: 'Microwave 90 seconds at medium power so vegetables stay crisp.',
    };
  }
  return {
    vi: 'Hâm đến khi món nóng đều cả ở giữa. Điều chỉnh thời gian theo lượng thức ăn và thiết bị.',
    en: 'Reheat until hot throughout, adjusting the time for the portion and appliance.',
  };
}

export function buildBatchPrepPlan(
  recipes: Recipe[],
  options: {
    boxCount?: number;
    servingsPerBox?: number;
    seed?: number;
  } = {},
): BatchPrepPlan {
  const boxCount = Math.min(5, Math.max(3, Math.round(options.boxCount ?? 5)));
  const servingsPerBox = Math.min(4, Math.max(1, Math.round(options.servingsPerBox ?? 1)));
  const seed = options.seed ?? 1;

  // Ưu tiên món phù hợp cơm hộp, hâm lại vẫn ngon hoặc trữ đông được
  const scored = recipes
    .filter((r) => r.category === 'man' || r.category === 'chay' || r.category === 'xao')
    .map((recipe) => {
      const tags = getRecipePracticalTags(recipe);
      let score = 0;
      if (tags.includes('lunchbox')) score += 30;
      if (tags.includes('reheat_friendly')) score += 25;
      if (tags.includes('freezable')) score += 20;
      if (isVietnameseRecipe(recipe)) score += 15;
      if (recipe.category === 'man') score += 10;
      return { recipe, tags, score };
    })
    .sort((a, b) => b.score - a.score);

  const pool = scored.length >= boxCount ? scored : recipes.map((recipe) => ({ recipe, tags: getRecipePracticalTags(recipe), score: 0 }));
  const topPool = pool.slice(0, Math.max(boxCount * 4, 24));
  const chosen: typeof topPool = [];
  const used = new Set<string>();

  for (let i = 0; i < boxCount && topPool.length > 0; i += 1) {
    const startIdx = Math.abs(seed * 7 + i * 5) % topPool.length;
    for (let offset = 0; offset < topPool.length; offset += 1) {
      const candidate = topPool[(startIdx + offset) % topPool.length];
      if (!used.has(candidate.recipe.id)) {
        used.add(candidate.recipe.id);
        chosen.push(candidate);
        break;
      }
    }
  }

  const boxes: BatchPrepBox[] = chosen.map((entry, idx) => {
    const day = WORKDAY_LABELS[idx] ?? { vi: `Ngày ${idx + 1}`, en: `Day ${idx + 1}` };
    const useFreezer = idx >= 1;
    const tip = getReheatTip(entry.recipe);
    return {
      dayIndex: idx,
      dayLabelVi: day.vi,
      dayLabelEn: day.en,
      recipe: entry.recipe,
      storageZone: useFreezer ? 'freezer' : 'fridge',
      storageVi: useFreezer
        ? 'Trữ ngăn đông (chuyển xuống ngăn mát tối hôm trước)'
        : 'Làm lạnh nhanh trong hộp nông, giữ ở ≤ 4°C. Nếu có cơm, làm lạnh trong 1 giờ và dùng trong 24 giờ hoặc cấp đông sớm.',
      storageEn: useFreezer
        ? 'Freeze (thaw in fridge the night before)'
        : 'Chill promptly in shallow containers at ≤ 4°C. Cool rice within 1 hour and use within 24 hours or freeze promptly.',
      reheatTipVi: tip.vi,
      reheatTipEn: tip.en,
    };
  });

  const dishes = boxes.map((b) => b.recipe);
  const timeline = buildMultiDishTimeline(dishes);
  const totalCostVnd = dishes.reduce((sum, r) => {
    const base = estimateRecipeCostVnd(r);
    const ratio = scaleFactor(servingsPerBox, r.servings || 2);
    return sum + Math.round((base * ratio) / 1000) * 1000;
  }, 0);
  const costPerBoxVnd = boxes.length > 0 ? Math.round(totalCostVnd / boxes.length / 1000) * 1000 : 0;
  const avgCaloriesPerBox =
    boxes.length > 0
      ? Math.round(dishes.reduce((sum, r) => sum + (r.calories || 0), 0) / boxes.length)
      : 0;

  return {
    boxes,
    servingsPerBox,
    sundayPrepMinutes: timeline.totalParallelMinutes,
    savedMinutes: timeline.savedMinutes,
    totalCostVnd,
    costPerBoxVnd,
    avgCaloriesPerBox,
  };
}

export function buildBatchPrepShoppingItems(
  plan: BatchPrepPlan,
  options: { pantryItems?: Pick<PantryItem, 'name' | 'expiresAt'>[]; assumeBasicStaples?: boolean } = {},
): ShoppingItem[] {
  const pantryNames = new Set(usablePantryItems(options.pantryItems).map(p => normalizeIngredientName(p.name)));
  const raw: ShoppingItem[] = [];

  plan.boxes.forEach((box, boxIdx) => {
    const factor = scaleFactor(plan.servingsPerBox, box.recipe.servings || 2);
    box.recipe.ingredients.forEach((ing, ingIdx) => {
      const key = normalizeIngredientName(ing.name);
      if (pantryNames.has(key)) return;
      if (options.assumeBasicStaples && BASIC_STAPLES.has(key)) return;

      const qty = `${scaleAmount(ing.amount, factor, ing.unit)}${ing.unit ? ` ${ing.unit}` : ''}`.trim();
      const aisle: AisleType = ing.aisle || 'pantry';
      raw.push({
        id: `batch-${boxIdx}-${ingIdx}-${key}`,
        name: ing.name,
        nameEn: ing.nameEn,
        quantity: qty,
        aisle,
        checked: false,
        recipeOrigin: `${box.dayLabelVi}: ${box.recipe.title}`,
        estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, qty, aisle),
      });
    });
  });

  return mergeShoppingItems([], raw).map((item) => ({
    ...item,
    estimatedPriceVnd: estimateIngredientPriceVnd(item.name, item.quantity, item.aisle),
  }));
}
