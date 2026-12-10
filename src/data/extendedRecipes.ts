import { Recipe } from '../types';
import { localizeRecipe } from '../utils/recipeLocalization';
import { normalizeBuiltInRecipe } from './coreRecipes';
import { INTERNATIONAL_RECIPES } from './internationalRecipes';
import { EXPANDED_VIETNAMESE_RECIPES } from './vnRecipesExpanded';
import githubRecipesRaw from './githubRecipes.json';

const GITHUB_IMPORTED_RECIPES: Recipe[] = Array.isArray(githubRecipesRaw)
  ? (githubRecipesRaw as Recipe[])
  : [];

export const EXTENDED_RECIPES: Recipe[] = [
  ...EXPANDED_VIETNAMESE_RECIPES.map((r) =>
    normalizeBuiltInRecipe(r, {
      country: 'Việt Nam',
      countryCode: 'VN',
      cuisineZone: 'vietnam',
    })
  ),
  ...INTERNATIONAL_RECIPES.map((r) => normalizeBuiltInRecipe(r)),
  ...GITHUB_IMPORTED_RECIPES.map((r) => normalizeBuiltInRecipe(localizeRecipe(r))),
];
