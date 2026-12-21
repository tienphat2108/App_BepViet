import { Recipe } from '../types';
import { markRecipesLocalized } from '../utils/recipeLocalization';
import { normalizeBuiltInRecipe } from './coreRecipes';
import { INTERNATIONAL_RECIPES } from './internationalRecipes';
import { EXPANDED_VIETNAMESE_RECIPES } from './vnRecipesExpanded';
import githubRecipesRaw from './githubRecipes.json' with { type: 'json' };

// githubRecipes.json đã được chuẩn hóa song ngữ và cấu trúc sẵn để không tốn CPU dịch lại khi mở trang.
const GITHUB_IMPORTED_RECIPES: Recipe[] = Array.isArray(githubRecipesRaw)
  ? (githubRecipesRaw as Recipe[])
  : [];
markRecipesLocalized(GITHUB_IMPORTED_RECIPES);

export const EXTENDED_RECIPES: Recipe[] = [
  ...EXPANDED_VIETNAMESE_RECIPES.map((r) =>
    normalizeBuiltInRecipe(r, {
      country: 'Việt Nam',
      countryCode: 'VN',
      cuisineZone: 'vietnam',
    })
  ),
  ...INTERNATIONAL_RECIPES.map((r) => normalizeBuiltInRecipe(r)),
  ...GITHUB_IMPORTED_RECIPES,
];
