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

function uniqueBest(rows: RecipeCompareRow[], selector: (row: RecipeCompareRow) => number, best = Math.min) {
  if (rows.length < 2) return null;
  const score = best(...rows.map(selector));
  const winners = rows.filter(row => selector(row) === score);
  return winners.length === 1 ? winners[0].recipe.id : null;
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
    fastestId: uniqueBest(items.filter(r => !unverifiedDuration(r.recipe)), (r) => r.totalMinutes),
    lowestCalId: uniqueBest(items, (r) => r.calories),
    highestProteinId: uniqueBest(items, (r) => r.protein, Math.max),
    lowestGiId: uniqueBest(items, (r) => r.gi.estimatedGi),
    cheapestId: uniqueBest(items, (r) => r.costPerServingVnd),
    bestPantryId:
      pantryRows.length >= 2 ? uniqueBest(pantryRows, (r) => r.pantryMatchPercent ?? -1, Math.max) : null,
  };
}
