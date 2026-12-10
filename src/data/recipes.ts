import { Recipe } from '../types';
import { CORE_VIETNAMESE_RECIPES, SYSTEM_ADMIN_AUTHOR } from './coreRecipes';
import { EXTENDED_RECIPES } from './extendedRecipes';

export { CORE_VIETNAMESE_RECIPES, SYSTEM_ADMIN_AUTHOR };

export const INITIAL_RECIPES: Recipe[] = [
  ...CORE_VIETNAMESE_RECIPES,
  ...EXTENDED_RECIPES,
];
