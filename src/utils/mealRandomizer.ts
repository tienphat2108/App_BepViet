import {
  DailyMealPlan,
  MealCuisinePreference,
  MealDietPreset,
  MealSlotKey,
  PantryItem,
  Recipe,
  ShoppingItem,
  WeekdayKey,
  WeeklyMealPlan,
} from '../types';
import { estimateIngredientPriceVnd, mergeShoppingItems } from './shopping';
import { findExpiringItemsWithinDays, pantryItemMatchesIngredient, usablePantryItems } from './pantry';
import { matchesKitchenProfile, type KitchenFilters } from './cookingHelpers';
import { hashString } from './time';
import { scaleAmount } from './servings';
import { localDateKey } from './localDate';

/** Stable shuffled rotation over the full catalog, independent of API ordering. */
export function pickDailyFeaturedRecipe(candidates: readonly Recipe[], dateKey: string): Recipe | null {
  if (!candidates.length) return null;
  const day = Math.floor(Date.parse(dateKey) / 86400000);
  if (!Number.isFinite(day)) return null;
  const ranked = candidates.map(recipe => ({ recipe, rank: hashString(recipe.id) }));
  ranked.sort((a, b) => a.rank - b.rank || a.recipe.id.localeCompare(b.recipe.id));
  return ranked[((day % ranked.length) + ranked.length) % ranked.length].recipe;
}

export const MEAL_PLANNER_VERSION = 2;

export type { MealSlotKey };

export const WEEKDAY_ORDER: { key: WeekdayKey; shortVi: string; labelVi: string; shortEn: string; labelEn: string }[] = [
  { key: 'mon', shortVi: 'T2', labelVi: 'Thứ Hai', shortEn: 'Mon', labelEn: 'Monday' },
  { key: 'tue', shortVi: 'T3', labelVi: 'Thứ Ba', shortEn: 'Tue', labelEn: 'Tuesday' },
  { key: 'wed', shortVi: 'T4', labelVi: 'Thứ Tư', shortEn: 'Wed', labelEn: 'Wednesday' },
  { key: 'thu', shortVi: 'T5', labelVi: 'Thứ Năm', shortEn: 'Thu', labelEn: 'Thursday' },
  { key: 'fri', shortVi: 'T6', labelVi: 'Thứ Sáu', shortEn: 'Fri', labelEn: 'Friday' },
  { key: 'sat', shortVi: 'T7', labelVi: 'Thứ Bảy', shortEn: 'Sat', labelEn: 'Saturday' },
  { key: 'sun', shortVi: 'CN', labelVi: 'Chủ Nhật', shortEn: 'Sun', labelEn: 'Sunday' },
];

export const MEAL_DIET_PRESETS: {
  id: MealDietPreset;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}[] = [
  {
    id: 'balanced',
    labelVi: 'Cân bằng',
    labelEn: 'Balanced',
    descVi: 'Bám sát TDEE hằng ngày',
    descEn: 'Aligned with your daily TDEE',
  },
  {
    id: 'eat_clean',
    labelVi: 'Eat Clean',
    labelEn: 'Eat Clean',
    descVi: 'Ít dầu mỡ, giàu đạm và rau xanh',
    descEn: 'Lean protein, light oil & fresh greens',
  },
  {
    id: 'low_carb',
    labelVi: 'Low-Carb',
    labelEn: 'Low-Carb',
    descVi: 'Hạn chế tinh bột, ưu tiên đạm & rau',
    descEn: 'Lower carbs, higher protein & greens',
  },
  {
    id: 'vegetarian',
    labelVi: 'Ăn chay',
    labelEn: 'Vegetarian',
    descVi: 'Ưu tiên món chay, đậu phụ và rau củ',
    descEn: 'Plant-forward, tofu & vegetables',
  },
  {
    id: 'kids',
    labelVi: 'Cho bé',
    labelEn: 'Kid-friendly',
    descVi: 'Vị thanh dịu, không cay, dễ ăn',
    descEn: 'Mild, non-spicy & nutritious',
  },
  {
    id: 'budget',
    labelVi: 'Tiết kiệm',
    labelEn: 'Budget',
    descVi: 'Ưu tiên nguyên liệu bình dân, dễ mua',
    descEn: 'Affordable everyday ingredients',
  },
];

export interface GenerateMealPlanOptions {
  profile?: KitchenFilters;
  dateStr?: string;
  targetCalories?: number;
  cuisine?: MealCuisinePreference;
  diet?: MealDietPreset;
  leanMode?: boolean;
  pinnedSlots?: MealSlotKey[];
  previousPlan?: DailyMealPlan | null;
  preferLowerCost?: boolean;
  prioritizeExpiringPantry?: PantryItem[];
}

export interface RescuedExpiringItem {
  pantryItemId: string;
  name: string;
  daysLeft: number;
  dishTitle: string;
}

export function getNextWeekdayKey(day: WeekdayKey): WeekdayKey {
  const idx = WEEKDAY_ORDER.findIndex((d) => d.key === day);
  if (idx < 0) return 'mon';
  return WEEKDAY_ORDER[(idx + 1) % WEEKDAY_ORDER.length].key;
}

export function isDinnerCarriedOverToNextLunch(
  weeklyPlan: WeeklyMealPlan,
  sourceDay: WeekdayKey
): boolean {
  const sourcePlan = weeklyPlan.days[sourceDay];
  const nextDayKey = getNextWeekdayKey(sourceDay);
  const nextPlan = weeklyPlan.days[nextDayKey];
  if (!sourcePlan?.dinner.man || !nextPlan?.lunch.man) return false;
  return (
    sourcePlan.dinner.man.id === nextPlan.lunch.man.id &&
    nextPlan.slotStates?.['lunch.man'] === 'leftover'
  );
}

export function toggleCarryOverDinnerToNextLunch(
  weeklyPlan: WeeklyMealPlan,
  sourceDay: WeekdayKey
): {
  nextWeek: WeeklyMealPlan;
  carriedOver: boolean;
  nextDayKey: WeekdayKey;
  dishTitle?: string;
} {
  const sourcePlan = weeklyPlan.days[sourceDay];
  const nextDayKey = getNextWeekdayKey(sourceDay);
  const nextPlan = weeklyPlan.days[nextDayKey];
  const dinnerMain = sourcePlan?.dinner.man;
  if (!dinnerMain || !nextPlan) {
    return { nextWeek: weeklyPlan, carriedOver: false, nextDayKey };
  }

  const alreadyCarried = isDinnerCarriedOverToNextLunch(weeklyPlan, sourceDay);
  if (alreadyCarried) {
    const nextPinned = (nextPlan.pinnedSlots ?? []).filter((s) => s !== 'lunch.man');
    const nextSlotStates = { ...(nextPlan.slotStates ?? {}) };
    delete nextSlotStates['lunch.man'];
    return {
      carriedOver: false,
      nextDayKey,
      dishTitle: dinnerMain.title,
      nextWeek: {
        ...weeklyPlan,
        days: {
          ...weeklyPlan.days,
          [nextDayKey]: {
            ...nextPlan,
            pinnedSlots: nextPinned,
            slotStates: nextSlotStates,
          },
        },
      },
    };
  }

  const nextPinned = Array.from(new Set<MealSlotKey>([...(nextPlan.pinnedSlots ?? []), 'lunch.man']));
  return {
    carriedOver: true,
    nextDayKey,
    dishTitle: dinnerMain.title,
    nextWeek: {
      ...weeklyPlan,
      days: {
        ...weeklyPlan.days,
        [nextDayKey]: {
          ...setRecipeSlot(nextPlan, 'lunch.man', dinnerMain),
          pinnedSlots: nextPinned,
          slotStates: {
            ...(nextPlan.slotStates ?? {}),
            'lunch.man': 'leftover',
          },
        },
      },
    },
  };
}

export function getPlanRescuedExpiringItems(
  plan: DailyMealPlan,
  pantry: PantryItem[],
  now: Date = new Date()
): RescuedExpiringItem[] {
  const expiring = findExpiringItemsWithinDays(pantry, 3, now);
  if (expiring.length === 0) return [];

  const dishes = [
    plan.breakfast,
    plan.lunch.man,
    plan.lunch.canh,
    plan.lunch.xao,
    plan.dinner.man,
    plan.dinner.canh,
    plan.dinner.xao,
  ].filter(Boolean) as Recipe[];

  const rescued = new Map<string, RescuedExpiringItem>();
  for (const entry of expiring) {
    for (const dish of dishes) {
      const matched = dish.ingredients.some((ing) => pantryItemMatchesIngredient(entry.item, ing));
      if (matched) {
        rescued.set(entry.item.id, {
          pantryItemId: entry.item.id,
          name: entry.item.name,
          daysLeft: entry.daysLeft,
          dishTitle: dish.title,
        });
        break;
      }
    }
  }
  return Array.from(rescued.values()).sort((a, b) => a.daysLeft - b.daysLeft);
}

export function isVietnameseRecipe(recipe: Recipe): boolean {
  if (recipe.cuisineZone) return recipe.cuisineZone === 'vietnam';
  if (recipe.countryCode) return recipe.countryCode.toUpperCase() === 'VN';
  if (recipe.country) {
    const normalized = recipe.country.toLowerCase();
    return normalized.includes('việt') || normalized.includes('vietnam');
  }
  return true;
}

export function getRecipeSlot(plan: DailyMealPlan, slot: MealSlotKey): Recipe | null {
  if (slot === 'breakfast') return plan.breakfast;
  const [mealTime, subCat] = slot.split('.') as ['lunch' | 'dinner', 'man' | 'canh' | 'xao'];
  return plan[mealTime][subCat];
}

export function setRecipeSlot(plan: DailyMealPlan, slot: MealSlotKey, recipe: Recipe | null): DailyMealPlan {
  if (slot === 'breakfast') {
    return { ...plan, breakfast: recipe };
  }
  const [mealTime, subCat] = slot.split('.') as ['lunch' | 'dinner', 'man' | 'canh' | 'xao'];
  return {
    ...plan,
    [mealTime]: {
      ...plan[mealTime],
      [subCat]: recipe,
    },
  };
}

/** Recheck cached and pinned dishes, retaining all compatible slots. */
export function filterSavedPlan(plan: DailyMealPlan, excluded: string[], recipes: Recipe[], profile?: KitchenFilters): DailyMealPlan {
  const vegetarian = plan.diet === 'vegetarian' || profile?.dietGoal === 'vegetarian';
  if (!excluded.length && !vegetarian && !profile) return plan;
  const compatible = (dish: Recipe) =>
    (!vegetarian || (dish.ingredients.length > 0 && !isMeatOrSeafoodRecipe(dish))) &&
    matchesKitchenProfile(dish, profile, excluded);
  let result = plan;
  for (const slot of ['breakfast', 'lunch.man', 'lunch.canh', 'lunch.xao', 'dinner.man', 'dinner.canh', 'dinner.xao'] as const) {
    const dish = getRecipeSlot(plan, slot);
    if (!dish || compatible(dish)) continue;
    const replacement = recipes.find(r => r.category === dish.category && compatible(r));
    result = setRecipeSlot(result, slot, replacement ?? null);
    result.pinnedSlots = result.pinnedSlots?.filter(s => s !== slot);
  }
  return result;
}

export function estimateRecipeCostVnd(recipe: Recipe): number {
  return recipe.ingredients.reduce(
    (sum, ing) => sum + estimateIngredientPriceVnd(ing.name, `${ing.amount} ${ing.unit}`, ing.aisle),
    0
  );
}

function recipeTextBlob(recipe: Recipe): string {
  const ingText = recipe.ingredients.map((i) => i.name).join(' ');
  const tagsText = (recipe.tags || []).join(' ');
  return `${recipe.title} ${recipe.description} ${tagsText} ${ingText}`.toLowerCase();
}

const animalIngredient = /(?:^|[^\p{L}])(?:cá|thịt|tôm|tép|mực|cua|ngao|nghêu|sò|hến|hàu|lươn|gà|vịt|heo|lợn|bò|cừu|sườn|xương|chả lụa|xúc xích|mắm|hải sản|fish|saltfish|seafood|cod|codfish|salmon|tuna|anchov(?:y|ies)|shrimp|prawns?|crab|squid|clams?|oysters?|beef|pork|meat|chicken|duck|turkey|lamb|veal|bacon|ham|sausages?|lard)(?!\p{L})/iu;

export function isMeatOrSeafoodRecipe(recipe: Recipe): boolean {
  const substitutes = /(?<!\p{L})(?:nấm đùi gà|đậu gà|nước tương hoặc nước mắm|nước mắm hoặc nước tương|(?:nước mắm|thịt|(?:thịt )?(?:gà|bò|heo|lợn)|cá|tôm) chay|(?:king )?oyster mushrooms?|soy sauce or fish sauce|vegan (?:oyster sauce|fish sauce|chicken|beef|pork|meat|fish|shrimp|sausages?))(?!\p{L})/giu;
  return recipe.ingredients.some(i => {
    const name = (i.name + ' / ' + (i.nameEn ?? '')).normalize('NFC');
    const remaining = name.replace(substitutes, '');
    return animalIngredient.test(remaining) ||
      (remaining === name && (i.aisle === 'meat' || i.aisle === 'seafood'));
  });
}

function isSpicyOrAdultRecipe(recipe: Recipe): boolean {
  const blob = recipeTextBlob(recipe);
  return ['cay', 'sa tế', 'kim chi', 'rượu vang', 'tiêu đen', 'khổ qua', 'mướp đắng', 'tom yum'].some((kw) =>
    blob.includes(kw)
  );
}

function dietPenaltyForRecipe(recipe: Recipe, diet: MealDietPreset): number {
  switch (diet) {
    case 'eat_clean': {
      let penalty = 0;
      if (recipe.calories > 420) penalty += (recipe.calories - 420) * 1.4;
      if (recipe.fat > 18) penalty += (recipe.fat - 18) * 12;
      const blob = recipeTextBlob(recipe);
      if (['hấp', 'luộc', 'áp chảo', 'salad', 'eat clean', 'thanh đạm', 'bí đao'].some((kw) => blob.includes(kw))) {
        penalty -= 80;
      }
      return penalty;
    }
    case 'low_carb': {
      let penalty = recipe.carbs * 8;
      if (recipe.protein >= 20) penalty -= 50;
      return penalty;
    }
    case 'vegetarian': {
      if (recipe.category === 'chay') return -220;
      if (!isMeatOrSeafoodRecipe(recipe)) return -140;
      return 320;
    }
    case 'kids': {
      let penalty = isSpicyOrAdultRecipe(recipe) ? 260 : -40;
      if (recipe.difficulty === 'easy') penalty -= 25;
      return penalty;
    }
    case 'budget': {
      return Math.round(estimateRecipeCostVnd(recipe) / 1000) * 3;
    }
    case 'balanced':
    default:
      return 0;
  }
}

export function getRandomRecipe(
  recipes: Recipe[],
  categoryFilter?: string,
  excludeIds: string[] = []
): Recipe | null {
  let pool = recipes.filter((r) => !excludeIds.includes(r.id));
  if (categoryFilter) {
    const matched = pool.filter((r) => r.category === categoryFilter);
    if (matched.length > 0) pool = matched;
  }
  if (pool.length === 0) {
    pool = categoryFilter ? recipes.filter((r) => r.category === categoryFilter) : recipes;
  }
  if (pool.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * pool.length);
  return pool[randomIndex];
}

function getSlotPools(
  recipes: Recipe[],
  cuisine: MealCuisinePreference,
  diet: MealDietPreset
): {
  sang: Recipe[];
  man: Recipe[];
  canh: Recipe[];
  xao: Recipe[];
} {
  if (diet === 'vegetarian') recipes = recipes.filter(r => r.ingredients.length && !isMeatOrSeafoodRecipe(r));
  const scoped = cuisine === 'vietnam' ? recipes.filter(isVietnameseRecipe) : recipes;
  const base = scoped.length >= 6 ? scoped : recipes;

  const pickWithFallback = (
    primaryFilter: (r: Recipe) => boolean,
    fallbackCategory: Recipe['category']
  ): Recipe[] => {
    const inScoped = base.filter(primaryFilter);
    if (inScoped.length > 0) return inScoped;
    const inAll = recipes.filter((r) => r.category === fallbackCategory);
    return inAll.length > 0 ? inAll : base;
  };

  let man = pickWithFallback(
    (r) => r.category === 'man' || (cuisine === 'vietnam' && r.category === 'chay'),
    'man'
  );
  let canh = pickWithFallback((r) => r.category === 'canh', 'canh');
  let xao = pickWithFallback((r) => r.category === 'xao', 'xao');
  let sang = base.filter((r) => r.category === 'sang' || r.mealTime === 'sang');

  if (sang.length === 0) {
    sang = recipes.filter((r) => r.category === 'sang' || r.mealTime === 'sang');
  }
  if (sang.length === 0) {
    sang = base.slice(0, 3);
  }

  // Lọc mềm theo chế độ ăn, luôn giữ tối thiểu 2 món cho mỗi nhóm nếu có thể
  if (diet === 'eat_clean') {
    const leanMan = man.filter((r) => r.calories <= 320 || r.fat <= 14);
    const leanCanh = canh.filter((r) => r.calories <= 220);
    const leanXao = xao.filter((r) => r.calories <= 200);
    const leanSang = base.filter(
      (r) =>
        (r.category === 'sang' || r.mealTime === 'sang' || r.category === 'chay' || r.category === 'xao') &&
        r.calories <= 450
    );
    if (leanMan.length >= 2) man = leanMan;
    if (leanCanh.length >= 2) canh = leanCanh;
    if (leanXao.length >= 2) xao = leanXao;
    if (leanSang.length >= 2) sang = leanSang;
  } else if (diet === 'vegetarian') {
    const vegBase = base;
    if (vegBase.length > 0) {
      const vegMains = vegBase.filter((r) => r.category === 'chay' || r.category === 'xao');
      if (vegMains.length > 0) man = vegMains;
      const vegXao = vegBase.filter((r) => r.category === 'xao' || r.category === 'chay');
      if (vegXao.length > 0) xao = vegXao;
      const vegSang = vegBase.filter((r) => r.category === 'chay' || r.category === 'xao' || r.category === 'trang_mieng');
      if (vegSang.length > 0) sang = vegSang;
    }
  } else if (diet === 'kids') {
    const mildMan = man.filter((r) => !isSpicyOrAdultRecipe(r));
    const mildCanh = canh.filter((r) => !isSpicyOrAdultRecipe(r));
    const mildXao = xao.filter((r) => !isSpicyOrAdultRecipe(r));
    if (mildMan.length >= 2) man = mildMan;
    if (mildCanh.length >= 2) canh = mildCanh;
    if (mildXao.length >= 2) xao = mildXao;
  } else if (diet === 'low_carb') {
    const lcMan = man.filter((r) => r.carbs <= 25);
    const lcCanh = canh.filter((r) => r.carbs <= 20);
    const lcXao = xao.filter((r) => r.carbs <= 18);
    const lcSang = base.filter((r) => r.carbs <= 22 && r.calories <= 420);
    if (lcMan.length >= 2) man = lcMan;
    if (lcCanh.length >= 2) canh = lcCanh;
    if (lcXao.length >= 2) xao = lcXao;
    if (lcSang.length >= 2) sang = lcSang;
  }

  return { sang, man, canh, xao };
}

function pickFrom<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function pickDistinct(pool: Recipe[], excludeId?: string): Recipe | null {
  if (pool.length === 0) return null;
  const filtered = excludeId ? pool.filter((r) => r.id !== excludeId) : pool;
  return pickFrom(filtered.length > 0 ? filtered : pool);
}

function countSharedDishes(a: DailyMealPlan, b: DailyMealPlan | null | undefined): number {
  if (!b) return 0;
  const slots: MealSlotKey[] = [
    'breakfast',
    'lunch.man',
    'lunch.canh',
    'lunch.xao',
    'dinner.man',
    'dinner.canh',
    'dinner.xao',
  ];
  let shared = 0;
  for (const slot of slots) {
    const idA = getRecipeSlot(a, slot)?.id;
    const idB = getRecipeSlot(b, slot)?.id;
    if (idA && idA === idB) shared += 1;
  }
  return shared;
}

function buildPlanCandidate(
  pools: ReturnType<typeof getSlotPools>,
  date: string,
  cuisine: MealCuisinePreference,
  diet: MealDietPreset,
  pinnedSet: Set<MealSlotKey>,
  previousPlan?: DailyMealPlan | null
): DailyMealPlan {
  const lockedOr = (slot: MealSlotKey, fallback: () => Recipe | null): Recipe | null => {
    if (pinnedSet.has(slot) && previousPlan) {
      const existing = getRecipeSlot(previousPlan, slot);
      if (existing && (diet !== 'vegetarian' || (existing.ingredients.length > 0 && !isMeatOrSeafoodRecipe(existing)))) return existing;
    }
    return fallback();
  };

  const breakfast = lockedOr('breakfast', () => (pools.sang.length > 0 ? pickFrom(pools.sang) : null));
  const lunchMan = lockedOr('lunch.man', () => (pools.man.length > 0 ? pickFrom(pools.man) : null));
  const lunchCanh = lockedOr('lunch.canh', () => (pools.canh.length > 0 ? pickFrom(pools.canh) : null));
  const lunchXao = lockedOr('lunch.xao', () => (pools.xao.length > 0 ? pickFrom(pools.xao) : null));

  const dinnerMan = lockedOr('dinner.man', () => pickDistinct(pools.man, lunchMan?.id));
  const dinnerCanh = lockedOr('dinner.canh', () => pickDistinct(pools.canh, lunchCanh?.id));
  const dinnerXao = lockedOr('dinner.xao', () => pickDistinct(pools.xao, lunchXao?.id));

  return {
    date,
    cuisine,
    diet,
    pinnedSlots: [...pinnedSet],
    plannerVersion: MEAL_PLANNER_VERSION,
    breakfast,
    lunch: {
      man: lunchMan,
      canh: lunchCanh,
      xao: lunchXao,
    },
    dinner: {
      man: dinnerMan,
      canh: dinnerCanh,
      xao: dinnerXao,
    },
  };
}

export function generateDailyMealPlan(
  recipes: Recipe[],
  dateStrOrOptions?: string | GenerateMealPlanOptions
): DailyMealPlan {
  const options: GenerateMealPlanOptions =
    typeof dateStrOrOptions === 'string'
      ? { dateStr: dateStrOrOptions }
      : dateStrOrOptions ?? {};

  const today = options.dateStr || localDateKey();
  if (options.profile) recipes = recipes.filter(r => matchesKitchenProfile(r, options.profile));
  const cuisine: MealCuisinePreference = options.cuisine ?? 'vietnam';
  const diet: MealDietPreset = options.profile?.dietGoal === 'vegetarian' ? 'vegetarian' : options.diet ?? options.profile?.dietGoal ?? (options.leanMode ? 'eat_clean' : 'balanced');
  const leanMode = Boolean(options.leanMode) || diet === 'eat_clean';
  const pinnedSet = new Set<MealSlotKey>(options.pinnedSlots ?? options.previousPlan?.pinnedSlots ?? []);
  if (options.profile && options.previousPlan) {
    for (const slot of pinnedSet) {
      const dish = getRecipeSlot(options.previousPlan, slot);
      if (!dish || !matchesKitchenProfile(dish, options.profile)) pinnedSet.delete(slot);
    }
  }

  const targetCalories =
    options.targetCalories && Number.isFinite(options.targetCalories) && options.targetCalories > 0
      ? leanMode
        ? Math.min(options.targetCalories, 1480)
        : options.targetCalories
      : leanMode
        ? 1380
        : 1800;

  const pools = getSlotPools(recipes, cuisine, diet);
  const expiringEntries = options.prioritizeExpiringPantry?.length
    ? findExpiringItemsWithinDays(options.prioritizeExpiringPantry, 3)
    : [];

  // Map mỗi công thức sang danh sách id nguyên liệu sắp hết hạn mà nó giải cứu được
  const recipeExpiringHits = new Map<string, { ids: string[]; urgentCount: number }>();
  if (expiringEntries.length > 0) {
    for (const r of recipes) {
      const ids: string[] = [];
      let urgentCount = 0;
      for (const entry of expiringEntries) {
        if (r.ingredients.some((ing) => pantryItemMatchesIngredient(entry.item, ing))) {
          ids.push(entry.item.id);
          if (entry.daysLeft <= 1) urgentCount += 1;
        }
      }
      if (ids.length > 0) {
        recipeExpiringHits.set(r.id, { ids, urgentCount });
      }
    }
  }

  // Tăng trọng số lấy mẫu từ món cứu được đồ sắp hết hạn trong tủ lạnh
  const weightedPools =
    recipeExpiringHits.size > 0
      ? {
          sang: [...pools.sang, ...pools.sang.filter((r) => recipeExpiringHits.has(r.id))],
          man: [...pools.man, ...pools.man.filter((r) => recipeExpiringHits.has(r.id)), ...pools.man.filter((r) => recipeExpiringHits.has(r.id))],
          canh: [...pools.canh, ...pools.canh.filter((r) => recipeExpiringHits.has(r.id))],
          xao: [...pools.xao, ...pools.xao.filter((r) => recipeExpiringHits.has(r.id))],
        }
      : pools;

  const SAMPLE_SIZE = recipeExpiringHits.size > 0 ? 108 : 72;
  const samples: { plan: DailyMealPlan; score: number; total: number }[] = [];

  for (let i = 0; i < SAMPLE_SIZE; i += 1) {
    const candidate = buildPlanCandidate(weightedPools, today, cuisine, diet, pinnedSet, options.previousPlan);
    const total = calculateDailyMealPlanCalories(candidate).total;
    const rawDiff = Math.abs(total - targetCalories);
    const overshootPenalty = total > targetCalories + 120 ? (total - targetCalories - 120) * 0.6 : 0;

    const dishes = [
      candidate.breakfast,
      candidate.lunch.man,
      candidate.lunch.canh,
      candidate.lunch.xao,
      candidate.dinner.man,
      candidate.dinner.canh,
      candidate.dinner.xao,
    ].filter(Boolean) as Recipe[];

    const dietScore = dishes.reduce((sum, dish) => sum + dietPenaltyForRecipe(dish, diet), 0) * 0.35;
    const overlapPenalty = countSharedDishes(candidate, options.previousPlan) * 24;

    let expiringBonus = 0;
    if (recipeExpiringHits.size > 0) {
      const rescuedUnique = new Set<string>();
      let urgentHits = 0;
      for (const dish of dishes) {
        const hit = recipeExpiringHits.get(dish.id);
        if (!hit) continue;
        for (const id of hit.ids) rescuedUnique.add(id);
        urgentHits += hit.urgentCount;
      }
      expiringBonus = rescuedUnique.size * 180 + Math.min(3, urgentHits) * 45;
    }

    const score = rawDiff + overshootPenalty + dietScore + overlapPenalty - expiringBonus;
    samples.push({ plan: candidate, score, total });
  }

  // Nếu món ghim khiến mọi mâm vượt ngưỡng, vẫn giữ ghim và chọn theo điểm.
  const withinLimit = leanMode ? samples.filter(item => item.total <= 1550) : [];
  const scored = withinLimit.length ? withinLimit : samples;
  scored.sort((a, b) => a.score - b.score);
  const bestScore = scored[0]?.score ?? 0;
  if (options.preferLowerCost) {
    const candidates = scored.filter(item => item.score <= bestScore + 100)
      .map(({ plan }) => ({ plan, price: estimateDailyMealPlanCostVnd(plan) }));
    return candidates.reduce((a, b) => a.price <= b.price ? a : b).plan;
  }
  const topCandidates = scored.filter((item) => item.score <= bestScore + 65).slice(0, 4);
  return pickFrom(topCandidates).plan;
}

export function pickReplacementRecipe(
  recipes: Recipe[],
  slot: MealSlotKey,
  currentPlan: DailyMealPlan,
  options: {
    profile?: KitchenFilters;
    targetCalories?: number;
    cuisine?: MealCuisinePreference;
    diet?: MealDietPreset;
  } = {}
): Recipe | null {
  if (options.profile) recipes = recipes.filter(r => matchesKitchenProfile(r, options.profile));
  const cuisine: MealCuisinePreference = options.cuisine ?? currentPlan.cuisine ?? 'vietnam';
  const diet: MealDietPreset = options.profile?.dietGoal === 'vegetarian' ? 'vegetarian' : options.diet ?? options.profile?.dietGoal ?? currentPlan.diet ?? 'balanced';
  const pools = getSlotPools(recipes, cuisine, diet);

  let pool: Recipe[];
  let excludeIds: string[] = [];

  if (slot === 'breakfast') {
    pool = pools.sang;
    if (currentPlan.breakfast) excludeIds = [currentPlan.breakfast.id];
  } else {
    const [mealTime, subCat] = slot.split('.') as ['lunch' | 'dinner', 'man' | 'canh' | 'xao'];
    const otherMeal = mealTime === 'lunch' ? 'dinner' : 'lunch';
    pool = pools[subCat];
    const currentId = currentPlan[mealTime][subCat]?.id;
    const siblingId = currentPlan[otherMeal][subCat]?.id;
    excludeIds = [currentId, siblingId].filter(Boolean) as string[];
  }

  let candidates = pool.filter((r) => !excludeIds.includes(r.id));
  if (candidates.length === 0) {
    const currentOnly = excludeIds.slice(0, 1);
    candidates = pool.filter((r) => !currentOnly.includes(r.id));
  }
  if (candidates.length === 0) return null;

  const target = options.targetCalories;
  if (!target || !Number.isFinite(target) || target <= 0) {
    return pickFrom(candidates);
  }

  const currentTotal = calculateDailyMealPlanCalories(currentPlan).total;
  const currentSlotCalories = getRecipeSlot(currentPlan, slot)?.calories || 0;
  const baseWithoutSlot = currentTotal - currentSlotCalories;

  const ranked = candidates
    .map((candidate) => ({
      candidate,
      diff:
        Math.abs(baseWithoutSlot + candidate.calories - target) +
        dietPenaltyForRecipe(candidate, diet) * 0.35,
    }))
    .sort((a, b) => a.diff - b.diff);

  const top = ranked.slice(0, Math.min(3, ranked.length));
  return pickFrom(top).candidate;
}

export function getMondayDateStr(referenceDate: Date = new Date()): string {
  const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const day = date.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diffToMonday);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayWeekdayKey(referenceDate: Date = new Date()): WeekdayKey {
  const map: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[referenceDate.getDay()];
}

function addDaysToIso(isoDate: string, daysOffset: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + daysOffset);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function generateWeeklyMealPlan(
  recipes: Recipe[],
  options: {
    weekStartDate?: string;
    profile?: KitchenFilters;
    targetCalories?: number;
    cuisine?: MealCuisinePreference;
    diet?: MealDietPreset;
    previousWeek?: WeeklyMealPlan | null;
    weeklyBudgetVnd?: number;
    estimateWeekCost?: (plan: WeeklyMealPlan) => number;
    todayPlanOverride?: DailyMealPlan | null;
    prioritizeExpiringPantry?: PantryItem[];
  } = {}
): WeeklyMealPlan {
  const weekStartDate = options.weekStartDate || getMondayDateStr();
  if (options.profile) recipes = recipes.filter(r => matchesKitchenProfile(r, options.profile));
  const cuisine: MealCuisinePreference = options.cuisine ?? 'vietnam';
  const diet: MealDietPreset = options.profile?.dietGoal === 'vegetarian' ? 'vegetarian' : options.diet ?? options.profile?.dietGoal ?? 'balanced';
  const days = {} as Record<WeekdayKey, DailyMealPlan>;

  let rollingPrev: DailyMealPlan | null = null;
  WEEKDAY_ORDER.forEach((dayInfo, idx) => {
    const dateStr = addDaysToIso(weekStartDate, idx);
    if (options.todayPlanOverride && options.todayPlanOverride.date === dateStr) {
      days[dayInfo.key] = {
        ...filterSavedPlan({ ...options.todayPlanOverride, diet }, [], recipes, options.profile),
        cuisine,
        diet,
        plannerVersion: MEAL_PLANNER_VERSION,
      };
      rollingPrev = days[dayInfo.key];
      return;
    }

    const previous = options.previousWeek?.days?.[dayInfo.key];
    const prevForDay = previous && options.profile ? filterSavedPlan(previous, [], recipes, options.profile) : previous;
    const generated = generateDailyMealPlan(recipes, {
      dateStr,
      targetCalories: options.targetCalories,
      cuisine,
      diet,
      pinnedSlots: prevForDay?.pinnedSlots ?? [],
      previousPlan: prevForDay || rollingPrev,
      prioritizeExpiringPantry: idx <= 2 ? options.prioritizeExpiringPantry : undefined,
    });
    days[dayInfo.key] = {
      ...generated,
      ...(prevForDay?.slotStates ? { slotStates: prevForDay.slotStates } : {}),
    };
    rollingPrev = days[dayInfo.key];
  });

  const generated = { weekStartDate, cuisine, diet, plannerVersion: MEAL_PLANNER_VERSION, days };
  const { weeklyBudgetVnd: budget, estimateWeekCost: cost, previousWeek } = options;
  if (!cost || !budget || budget <= 0 || !Number.isFinite(budget)) return generated;

  let best = generated;
  let price = cost(best);
  if (price <= budget) return best;
  const allowed = new Set(recipes.filter(r => diet !== 'vegetarian' || (r.ingredients.length > 0 && !isMeatOrSeafoodRecipe(r))).map(r => r.id));
  if (previousWeek && previousWeek.weekStartDate === weekStartDate &&
      Object.values(previousWeek.days).every(day =>
        [day.breakfast, ...Object.values(day.lunch), ...Object.values(day.dinner)].every(r => !r || (allowed.has(r.id) && matchesKitchenProfile(r, options.profile)))) &&
      previousWeek.diet === diet && previousWeek.cuisine === cuisine && !options.todayPlanOverride) {
    const previousPrice = cost(previousWeek);
    if (previousPrice <= price) {
      best = previousWeek;
      price = previousPrice;
    }
  }
  // Price each change against the whole basket: pantry deductions and merged quantities are shared.
  for (const { key } of WEEKDAY_ORDER) {
    if (price <= budget) break;
    const day = days[key];
    if (options.todayPlanOverride?.date === day.date) continue;
    const alternative = generateDailyMealPlan(recipes, {
      dateStr: day.date, cuisine, diet, targetCalories: options.targetCalories,
      pinnedSlots: day.pinnedSlots, previousPlan: day, preferLowerCost: true,
    });
    for (const replacement of [day, alternative]) {
      if (best.days[key] === replacement) continue;
      const candidate = { ...best, days: { ...best.days, [key]: { ...replacement, slotStates: day.slotStates } } };
      const nextPrice = cost(candidate);
      if (nextPrice < price) {
        best = candidate;
        price = nextPrice;
        if (price <= budget) break;
      }
    }
  }
  return best;
}

export function collectShoppingItemsFromPlans(
  plans: DailyMealPlan[],
  options: {
    householdSize?: number;
    pantryItems?: Array<{ name: string; aisle?: string; expiresAt?: string }>;
    assumeBasicStaples?: boolean;
  } = {}
): ShoppingItem[] {
  const rawItems: ShoppingItem[] = [];
  const pantry = usablePantryItems(options.pantryItems);
  const basicStapleSet = options.assumeBasicStaples
    ? new Set(['muối', 'đường', 'nước mắm', 'dầu ăn', 'tiêu', 'hạt tiêu', 'tỏi', 'hành tím', 'nước tương', 'hạt nêm'])
    : new Set<string>();

  plans.forEach((plan, planIdx) => {
    const slotStates = plan.slotStates ?? {};
    const targetServings = options.householdSize ?? plan.householdSize;
    const slotDishes: Array<{ key: MealSlotKey; recipe: Recipe | null }> = [
      { key: 'breakfast', recipe: plan.breakfast },
      { key: 'lunch.man', recipe: plan.lunch.man },
      { key: 'lunch.canh', recipe: plan.lunch.canh },
      { key: 'lunch.xao', recipe: plan.lunch.xao },
      { key: 'dinner.man', recipe: plan.dinner.man },
      { key: 'dinner.canh', recipe: plan.dinner.canh },
      { key: 'dinner.xao', recipe: plan.dinner.xao },
    ];

    slotDishes.forEach(({ key, recipe: dish }) => {
      if (!dish) return;
      const state = slotStates[key];
      // Bỏ qua bữa ăn ngoài hoặc bữa ăn lại đồ dư để không mua trùng nguyên liệu
      if (state === 'skip' || state === 'leftover') return;
      const ratio =
        targetServings && Number.isFinite(targetServings) && targetServings > 0 && dish.servings > 0 ? targetServings / dish.servings : 1;

      dish.ingredients.forEach((ing, ingIdx) => {
        const lowerName = ing.name.trim().toLowerCase();
        if (basicStapleSet.has(lowerName)) return;
        if (pantry.some(p => pantryItemMatchesIngredient(p, ing))) {
          return;
        }
        const scaledAmount = scaleAmount(ing.amount, ratio, ing.unit);
        const quantity = `${scaledAmount} ${ing.unit}`.trim();
        rawItems.push({
          id: `shop-plan-${planIdx}-${dish.id}-${ingIdx}-${Date.now()}`,
          name: ing.name,
          nameEn: ing.nameEn,
          quantity,
          aisle: ing.aisle,
          checked: false,
          recipeOrigin: dish.title,
          estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, quantity, ing.aisle),
        });
      });
    });
  });

  return mergeShoppingItems([], rawItems);
}

export function estimateDailyMealPlanCostVnd(plan: DailyMealPlan, householdSize?: number): number {
  const slotStates = plan.slotStates ?? {};
  const targetServings = householdSize ?? plan.householdSize;
  const slots: Array<{ key: MealSlotKey; recipe: Recipe | null }> = [
    { key: 'breakfast', recipe: plan.breakfast },
    { key: 'lunch.man', recipe: plan.lunch.man },
    { key: 'lunch.canh', recipe: plan.lunch.canh },
    { key: 'lunch.xao', recipe: plan.lunch.xao },
    { key: 'dinner.man', recipe: plan.dinner.man },
    { key: 'dinner.canh', recipe: plan.dinner.canh },
    { key: 'dinner.xao', recipe: plan.dinner.xao },
  ];
  return slots.reduce((sum, { key, recipe }) => {
    if (!recipe) return sum;
    if (slotStates[key] === 'skip' || slotStates[key] === 'leftover') return sum;
    const baseCost = estimateRecipeCostVnd(recipe);
    const ratio = targetServings && Number.isFinite(targetServings) && targetServings > 0 && recipe.servings > 0 ? targetServings / recipe.servings : 1;
    return sum + Math.round(baseCost * ratio);
  }, 0);
}

export function calculateDailyMealPlanCalories(plan: DailyMealPlan): {
  total: number;
  breakfast: number;
  lunch: number;
  dinner: number;
} {
  const b = plan.breakfast?.calories || 0;
  const l =
    (plan.lunch.man?.calories || 0) +
    (plan.lunch.canh?.calories || 0) +
    (plan.lunch.xao?.calories || 0);
  const d =
    (plan.dinner.man?.calories || 0) +
    (plan.dinner.canh?.calories || 0) +
    (plan.dinner.xao?.calories || 0);
  return {
    breakfast: b,
    lunch: l,
    dinner: d,
    total: b + l + d,
  };
}
