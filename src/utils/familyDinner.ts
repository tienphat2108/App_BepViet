import type { PantryItem, Recipe, RecipePantryMatch, User } from '../types';
import { recipeMatchesPracticalTag } from './cookingHelpers';
import { unverifiedDuration } from './mealDbReview';
import { isVietnameseRecipe } from './mealRandomizer';
import { getExpiryStatus, pantryItemMatchesIngredient, subtractQuantity } from './pantry';
import { scaleAmount, scaleFactor } from './servings';
import { estimateIngredientPriceVnd, parseQuantityPart } from './shopping';

export const dinnerMoods = {
  tired: ['Hôm nay tôi mệt', 'Low energy'],
  save: ['Cuối tháng rồi', 'On a budget'],
  quick: ['Chỉ có 15 phút', 'Only 15 minutes'],
  pantry: ['Không đi chợ', 'No shopping'],
  home: ['Nhớ cơm nhà', 'Vietnamese comfort food'],
  guests: ['Có khách', 'Having guests'],
  rain: ['Trời mưa', 'Rainy day'],
};
export type DinnerMood = keyof typeof dinnerMoods;

export function dinnerCost(recipe: Recipe, factor: number) {
  return recipe.ingredients.reduce((total, i) => total + estimateIngredientPriceVnd(
    i.name, [scaleAmount(i.amount, factor, i.unit), i.unit].join(' ').trim(), i.aisle,
  ), 0);
}

// Trừ trên bản sao để hai dòng nguyên liệu không dùng lại cùng một lượng tồn.
export function dinnerNeeds(match: RecipePantryMatch, pantry: PantryItem[], factor: number, now: Date) {
  const stock = new Map(pantry.map(item => [item.id, item.quantity ?? '']));
  const missing = [];
  let cost = 0;
  let uncertain = false;
  for (const { ingredient, status, matchedPantryItem } of match.ingredientStatuses) {
    if (status === 'staple') continue;
    const { amount, unit, name, aisle } = ingredient;
    let quantity = [scaleAmount(amount, factor, unit), unit].join(' ').trim();
    if (matchedPantryItem) {
      const lots = [matchedPantryItem, ...pantry.filter(p => p.id !== matchedPantryItem.id && pantryItemMatchesIngredient(p, ingredient))];
      let comparable = false;
      for (const lot of lots) {
        const available = stock.get(lot.id);
        if (!available || getExpiryStatus(lot.expiresAt, now).state === 'expired') continue;
        const need = subtractQuantity(quantity, available);
        if (need.remaining === quantity || !parseQuantityPart(quantity)?.value) continue;
        comparable = true;
        stock.set(lot.id, subtractQuantity(available, quantity).remaining ?? '');
        quantity = need.remaining ?? '';
        if (!quantity) break;
      }
      if (!comparable && (stock.get(matchedPantryItem.id) || !matchedPantryItem.quantity)) {
        uncertain = true;
        continue;
      }
    }
    if (!quantity && status === 'pantry') continue;
    missing.push({ ingredient, quantity });
    cost += estimateIngredientPriceVnd(name, quantity, aisle);
  }
  return { missing, cost, uncertain };
}

// App đã lọc hồ sơ bếp và dị ứng trước khi xếp hạng.
export function rankDinners(pool: Recipe[], mood: DinnerMood | null, user: User | null,
  matches: Map<string, RecipePantryMatch>, pantry: PantryItem[], today: string, remaining?: number) {
  const now = new Date(today + 'T12:00:00');
  const week = new Date(now);
  week.setDate(now.getDate() - 6);
  week.setHours(0, 0, 0, 0);
  const recent = new Set(user?.cookingHistory?.filter(h => new Date(h.cookedAt) >= week).map(h => h.recipeId));
  const favorites = new Set(user?.favoriteRecipeIds);
  const profile = user?.dietaryProfile;
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const dailyBudget = remaining == null ? undefined : Math.max(0, remaining) / daysLeft;
  const ranked = [];
  for (const recipe of pool) {
    const minutes = recipe.prepTimeMinutes + recipe.cookTimeMinutes;
    const match = user ? matches.get(recipe.id) : undefined;
    const servings = Math.max(mood === 'guests' ? 4 : 1, profile?.householdSize || recipe.servings);
    const factor = scaleFactor(servings, recipe.servings);
    if (mood === 'quick' && (unverifiedDuration(recipe) || !(minutes > 0 && minutes <= 15))) continue;
    if (mood === 'tired' && recipe.difficulty !== 'easy') continue;
    if (mood === 'home' && !isVietnameseRecipe(recipe)) continue;
    if (mood === 'rain' && recipe.category !== 'canh' && !/(?<!\p{L})(kho|hầm|lẩu|súp|cháo|om)(?!\p{L})/iu.test(recipe.title)) continue;
    if (mood === 'guests' && recipe.servings < 4) continue;
    if (mood === 'pantry') {
      if (!match?.pantryMatchedCount || match.missingIngredients.length) continue;
      const needs = dinnerNeeds(match, pantry, factor, now);
      if (needs.uncertain || needs.missing.length) continue;
    }
    const considerCost = dailyBudget != null || mood === 'save';
    const needs = considerCost && match?.pantryMatchedCount ? dinnerNeeds(match, pantry, factor, now) : null;
    const cost = needs && !needs.uncertain ? needs.cost : considerCost ? dinnerCost(recipe, factor) : 0;
    let score = (match?.usesExpiringItems ? 6 : 0) + (favorites.has(recipe.id) ? 2 : 0)
      + (match ? Math.round(5 * match.pantryMatchedCount / Math.max(1, match.totalCount)) : 0)
      + (profile?.regionPreference !== 'all' && profile?.regionPreference === recipe.region ? 1 : 0)
      - (recent.has(recipe.id) ? 8 : 0);
    if (dailyBudget != null && cost > dailyBudget) score -= 3;
    if (mood === 'save') score -= cost / servings / 1000;
    if (mood === 'tired') score += (recipeMatchesPracticalTag(recipe, 'one_pot') ? 4 : 0) - recipe.steps.length;
    ranked.push({ recipe, score, servings });
  }
  return ranked.sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id));
}
