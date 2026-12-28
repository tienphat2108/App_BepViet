import type { Recipe } from '../types';
import { normalizeIngredientName } from './shopping';

export function searchWords(text: string): string {
  return normalizeIngredientName(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\bpho mai\b/g, 'phomai');
}

export function indexRecipe(recipe: Recipe) {
  const titles = [recipe.title, recipe.titleEn || ''];
  const ingredientNames = recipe.ingredients.map(i => ' ' + searchWords(i.name) + ' ');
  const fields = [...titles, recipe.description, recipe.country || '', ...(recipe.tags || [])];
  return {
    // "pho" chỉ tìm món phở, còn "bánh phở" vẫn tìm trong nguyên liệu.
    isPho: titles.some(t => /(?<!\p{L})(?:phở|pho)(?!\p{L}|\s+mai\b)/iu.test(t.normalize('NFC'))),
    fullText: ' ' + fields.map(searchWords).join('  ') + ' ' + ingredientNames.join(''),
    ingredientNames,
  };
}

export function matchesRecipe(entry: ReturnType<typeof indexRecipe>, words: string): boolean {
  return words === 'pho' ? entry.isPho : entry.fullText.includes(' ' + words + ' ');
}
