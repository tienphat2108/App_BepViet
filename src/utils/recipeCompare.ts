import { unverifiedDuration } from './mealDbReview';
import type { Recipe, RecipePantryMatch } from '../types';
import { estimateRecipeCostVnd } from './mealRandomizer';
import { estimateRecipeGlycemicIndex, type GlycemicInsight } from './recipeNutritionInsights';

export const MAX_COMPARE_RECIPES = 3;

export interface RecipeCompareRow {
  recipe: Recipe;
  totalMinutes: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  gi: GlycemicInsight;
  costPerServingVnd: number;
  pantryMatchPercent: number | null;
  pantryMatchedCount: number;
  pantryTotalCount: number;
}

export interface RecipeComparisonSummary {
  items: RecipeCompareRow[];
  fastestId: string | null;
  lowestCalId: string | null;
  highestProteinId: string | null;
  lowestGiId: string | null;
  cheapestId: string | null;
  bestPantryId: string | null;
}

export function toggleCompareRecipeId(
  currentIds: string[],
  recipeId: string,
  maxCount = MAX_COMPARE_RECIPES,
): { nextIds: string[]; reachedLimit: boolean } {
  if (currentIds.includes(recipeId)) {
    return { nextIds: currentIds.filter((id) => id !== recipeId), reachedLimit: false };
  }
  if (currentIds.length >= maxCount) {
    return { nextIds: currentIds, reachedLimit: true };
  }
  return { nextIds: [...currentIds, recipeId], reachedLimit: false };
}

function pickMinId(rows: RecipeCompareRow[], selector: (row: RecipeCompareRow) => number): string | null {
  if (rows.length < 2) return null;
  let best = rows[0];
  let allEqual = true;
  for (let i = 1; i < rows.length; i += 1) {
    if (selector(rows[i]) !== selector(best)) allEqual = false;
    if (selector(rows[i]) < selector(best)) best = rows[i];
  }
  return allEqual ? null : best.recipe.id;
}

function pickMaxId(rows: RecipeCompareRow[], selector: (row: RecipeCompareRow) => number): string | null {
  if (rows.length < 2) return null;
  let best = rows[0];
  let allEqual = true;
  for (let i = 1; i < rows.length; i += 1) {
    if (selector(rows[i]) !== selector(best)) allEqual = false;
    if (selector(rows[i]) > selector(best)) best = rows[i];
  }
  return allEqual ? null : best.recipe.id;
}

export function buildRecipeComparison(
  recipes: Recipe[],
  pantryMatchMap?: Map<string, RecipePantryMatch>,
): RecipeComparisonSummary {
  const items: RecipeCompareRow[] = recipes.slice(0, MAX_COMPARE_RECIPES).map((recipe) => {
    const servings = Math.max(1, recipe.servings || 2);
    const totalCost = estimateRecipeCostVnd(recipe);
    const costPerServingVnd = Math.round(totalCost / servings / 1000) * 1000;
    const match = pantryMatchMap?.get(recipe.id);
    const hasMatch = Boolean(match && match.totalCount > 0);

    return {
      recipe,
      totalMinutes: (recipe.prepTimeMinutes || 0) + (recipe.cookTimeMinutes || 0),
      calories: recipe.calories || 0,
      protein: recipe.protein || 0,
      carbs: recipe.carbs || 0,
      fat: recipe.fat || 0,
      gi: estimateRecipeGlycemicIndex(recipe),
      costPerServingVnd,
      pantryMatchPercent: hasMatch && match ? match.matchPercent : null,
      pantryMatchedCount: hasMatch && match ? match.matchedCount : 0,
      pantryTotalCount: hasMatch && match ? match.totalCount : recipe.ingredients.length,
    };
  });

  const pantryRows = items.filter((r) => r.pantryMatchPercent !== null);

  return {
    items,
    fastestId: pickMinId(items.filter(r => !unverifiedDuration(r.recipe)), (r) => r.totalMinutes),
    lowestCalId: pickMinId(items, (r) => r.calories),
    highestProteinId: pickMaxId(items, (r) => r.protein),
    lowestGiId: pickMinId(items, (r) => r.gi.estimatedGi),
    cheapestId: pickMinId(items, (r) => r.costPerServingVnd),
    bestPantryId:
      pantryRows.length >= 2 ? pickMaxId(pantryRows, (r) => r.pantryMatchPercent ?? -1) : null,
  };
}
