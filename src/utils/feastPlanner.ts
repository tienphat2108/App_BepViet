import { usablePantryItems } from './pantry';
import type { AisleType, PantryItem, Recipe, ShoppingItem } from '../types';
import { estimateRecipeCostVnd, isMeatOrSeafoodRecipe, isVietnameseRecipe } from './mealRandomizer';
import { buildMultiDishTimeline } from './mealTimeline';
import { scaleAmount, scaleFactor } from './servings';
import { estimateIngredientPriceVnd, mergeShoppingItems, normalizeIngredientName } from './shopping';

export type FeastStyle = 'traditional_vn' | 'family_weekend' | 'vegetarian' | 'international';
export type FeastCourseRole = 'main' | 'stir_fry' | 'soup' | 'dessert';

export interface FeastSlot {
  id: string;
  role: FeastCourseRole;
  labelVi: string;
  labelEn: string;
  recipe: Recipe;
  pinned?: boolean;
}

export interface FeastMenuResult {
  slots: FeastSlot[];
  guestCount: number;
  dishCount: number;
  style: FeastStyle;
  totalCostVnd: number;
  costPerGuestVnd: number;
  caloriesPerGuest: number;
  parallelCookMinutes: number;
  savedMinutes: number;
}

const BASIC_STAPLES = new Set([
  'muoi',
  'duong',
  'nuoc mam',
  'dau an',
  'tieu',
  'hat tieu',
  'toi',
  'hanh tim',
  'nuoc tuong',
  'hat nem',
]);

interface SlotTemplate {
  id: string;
  role: FeastCourseRole;
  labelVi: string;
  labelEn: string;
}

function getCourseTemplates(dishCount: number): SlotTemplate[] {
  const count = Math.min(8, Math.max(5, Math.round(Number.isFinite(dishCount) ? dishCount : 5)));
  const templates: SlotTemplate[] = [
    { id: 'main-1', role: 'main', labelVi: 'Món mặn chủ lực 1', labelEn: 'Signature main 1' },
    { id: 'main-2', role: 'main', labelVi: 'Món mặn chủ lực 2', labelEn: 'Signature main 2' },
    { id: 'stir-1', role: 'stir_fry', labelVi: 'Món xào / gỏi', labelEn: 'Stir-fry / salad' },
    { id: 'soup-1', role: 'soup', labelVi: 'Món canh / lẩu', labelEn: 'Soup / hotpot' },
    { id: 'dessert-1', role: 'dessert', labelVi: 'Tráng miệng / món nhẹ', labelEn: 'Dessert / light dish' },
  ];

  if (count >= 6) {
    templates.splice(2, 0, {
      id: 'main-3',
      role: 'main',
      labelVi: 'Món mặn phụ 3',
      labelEn: 'Secondary main 3',
    });
  }
  if (count >= 7) {
    templates.splice(4, 0, {
      id: 'stir-2',
      role: 'stir_fry',
      labelVi: 'Món rau / xào 2',
      labelEn: 'Vegetable / side 2',
    });
  }
  if (count >= 8) {
    templates.splice(3, 0, {
      id: 'main-4',
      role: 'main',
      labelVi: 'Món khai vị / mặn 4',
      labelEn: 'Appetizer / main 4',
    });
  }

  return templates;
}

function matchesStyle(recipe: Recipe, style: FeastStyle): boolean {
  if (style === 'traditional_vn') return isVietnameseRecipe(recipe);
  if (style === 'international') return !isVietnameseRecipe(recipe);
  if (style === 'vegetarian') {
    return recipe.category !== 'man' && recipe.ingredients.length > 0 && !isMeatOrSeafoodRecipe(recipe);
  }
  return true;
}


function matchesRole(recipe: Recipe, role: FeastCourseRole, style: FeastStyle): boolean {
  if (role === 'main') {
    return style === 'vegetarian' ? recipe.category === 'chay' || recipe.category === 'xao' : recipe.category === 'man';
  }
  if (role === 'stir_fry') return recipe.category === 'xao' || recipe.category === 'chay';
  if (role === 'soup') return recipe.category === 'canh';
  return recipe.category === 'trang_mieng' || recipe.category === 'sang';
}

function pickDeterministic<T>(items: T[], seed: number): T | null {
  if (items.length === 0) return null;
  const idx = Math.trunc(Math.abs(Number.isFinite(seed) ? seed : 0)) % items.length;
  return items[idx];
}

export function estimateScaledDishCostVnd(recipe: Recipe, guestCount: number): number {
  const base = estimateRecipeCostVnd(recipe);
  const ratio = scaleFactor(Number.isFinite(guestCount) ? guestCount : 6, recipe.servings || 2);
  return Math.round((base * ratio) / 1000) * 1000;
}

export function summarizeFeastMenu(
  slots: FeastSlot[],
  guestCount: number,
  style: FeastStyle,
): FeastMenuResult {
  const clampedGuests = Math.min(20, Math.max(6, Math.round(Number.isFinite(guestCount) ? guestCount : 6)));
  const dishes = slots.map((s) => s.recipe);
  const totalCostVnd = dishes.reduce((sum, r) => sum + estimateScaledDishCostVnd(r, clampedGuests), 0);
  const costPerGuestVnd = Math.round(totalCostVnd / clampedGuests / 1000) * 1000;
  // Trên mâm cỗ mỗi khách ăn chia sẻ các món nên ước tính khoảng 45% tổng năng lượng 1 suất của cả mâm.
  const rawCalories = dishes.reduce((sum, r) => sum + (r.calories || 0), 0);
  const caloriesPerGuest = Math.round(rawCalories * 0.45);
  const timeline = buildMultiDishTimeline(dishes);

  return {
    slots,
    guestCount: clampedGuests,
    dishCount: slots.length,
    style,
    totalCostVnd,
    costPerGuestVnd,
    caloriesPerGuest,
    parallelCookMinutes: timeline.totalParallelMinutes,
    savedMinutes: timeline.savedMinutes,
  };
}

export function buildFeastMenu(
  recipes: Recipe[],
  options: {
    guestCount: number;
    dishCount: number;
    style: FeastStyle;
    seed?: number;
    pinnedSlots?: FeastSlot[];
  },
): FeastMenuResult {
  const guestCount = Math.min(20, Math.max(6, Math.round(Number.isFinite(options.guestCount) ? options.guestCount : 6)));
  const dishCount = Math.min(8, Math.max(5, Math.round(Number.isFinite(options.dishCount) ? options.dishCount : 5)));
  const seed = options.seed ?? 1;
  const templates = getCourseTemplates(dishCount);
  const vegetarian = options.style === 'vegetarian';
  const pinnedById = new Map((options.pinnedSlots ?? [])
    .filter(s => s.pinned && (!vegetarian || matchesStyle(s.recipe, options.style))).map(s => [s.id, s]));
  const usedIds = new Set<string>();
  const slots: FeastSlot[] = [];

  for (const tpl of templates) {
    const pinned = pinnedById.get(tpl.id);
    if (pinned) usedIds.add(pinned.recipe.id);
  }

  const stylePool = recipes.filter((r) => matchesStyle(r, options.style));
  const fallback = vegetarian ? [] : recipes;

  templates.forEach((tpl, index) => {
    const pinned = pinnedById.get(tpl.id);
    if (pinned) {
      slots.push({ ...tpl, recipe: pinned.recipe, pinned: true });
      return;
    }

    const tiers = [
      stylePool.filter((r) => !usedIds.has(r.id) && matchesRole(r, tpl.role, options.style)),
      fallback.filter((r) => !usedIds.has(r.id) && matchesRole(r, tpl.role, options.style)),
      stylePool.filter((r) => !usedIds.has(r.id)),
      fallback.filter((r) => !usedIds.has(r.id)),
    ];

    const pool = tiers.find((tier) => tier.length > 0) ?? [];
    const picked = pickDeterministic(pool, seed * 17 + index * 31);
    if (!picked) return;
    usedIds.add(picked.id);
    slots.push({ ...tpl, recipe: picked, pinned: false });
  });

  return summarizeFeastMenu(slots, guestCount, options.style);
}

export function swapFeastSlot(
  slots: FeastSlot[],
  slotId: string,
  recipes: Recipe[],
  style: FeastStyle,
  seed: number,
): FeastSlot[] {
  const target = slots.find((s) => s.id === slotId);
  if (!target) return slots;
  const usedIds = new Set(slots.map((s) => s.recipe.id));
  const stylePool = recipes.filter((r) => matchesStyle(r, style));
  const fallback = style === 'vegetarian' ? [] : recipes;

  const tiers = [
    stylePool.filter((r) => !usedIds.has(r.id) && matchesRole(r, target.role, style)),
    fallback.filter((r) => !usedIds.has(r.id) && matchesRole(r, target.role, style)),
    stylePool.filter((r) => !usedIds.has(r.id)),
    fallback.filter((r) => !usedIds.has(r.id)),
  ];

  const pool = tiers.find((tier) => tier.length > 0) ?? [];
  const next = pickDeterministic(pool, seed * 13 + 7);
  if (!next) return slots;

  return slots.map((s) => (s.id === slotId ? { ...s, recipe: next, pinned: false } : s));
}

export function buildFeastShoppingItems(
  slots: FeastSlot[],
  guestCount: number,
  options: {
    pantryItems?: Pick<PantryItem, 'name' | 'expiresAt'>[];
    assumeBasicStaples?: boolean;
  } = {},
): ShoppingItem[] {
  const clampedGuests = Math.min(20, Math.max(6, Math.round(Number.isFinite(guestCount) ? guestCount : 6)));
  const pantryNames = new Set(usablePantryItems(options.pantryItems).map(p => normalizeIngredientName(p.name)));
  const raw: ShoppingItem[] = [];

  slots.forEach((slot, slotIdx) => {
    const factor = scaleFactor(clampedGuests, slot.recipe.servings || 2);
    slot.recipe.ingredients.forEach((ing, ingIdx) => {
      const normalized = normalizeIngredientName(ing.name);
      if (pantryNames.has(normalized)) return;
      if (options.assumeBasicStaples && BASIC_STAPLES.has(normalized)) return;

      const scaledAmount = scaleAmount(ing.amount, factor, ing.unit);
      const quantity = `${scaledAmount}${ing.unit ? ` ${ing.unit}` : ''}`.trim();
      const aisle: AisleType = ing.aisle || 'pantry';
      raw.push({
        id: `feast-${slotIdx}-${ingIdx}-${normalized}`,
        name: ing.name,
        nameEn: ing.nameEn,
        quantity,
        aisle,
        checked: false,
        recipeOrigin: slot.recipe.title,
        estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, quantity, aisle),
      });
    });
  });

  return mergeShoppingItems([], raw).map((item) => ({
    ...item,
    estimatedPriceVnd: estimateIngredientPriceVnd(item.name, item.quantity, item.aisle),
  }));
}
