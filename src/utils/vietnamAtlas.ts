import type { Recipe } from '../types';

const regions = [
  { id: 'bac', vi: 'Miền Bắc', en: 'North' },
  { id: 'trung', vi: 'Miền Trung', en: 'Central' },
  { id: 'nam', vi: 'Miền Nam', en: 'South' },
  { id: 'all', vi: 'Chưa phân miền', en: 'Unassigned' },
] as const;

// The world atlas already limits this list to unique public Vietnamese recipes.
export function buildVietnamAtlas(recipes: readonly Recipe[], cooked: ReadonlySet<string>) {
  const groups = regions.map(region => ({ ...region, recipes: [] as Recipe[], cookedCount: 0 }));
  for (const recipe of recipes) {
    const group = groups.find(region => region.id === recipe.region) ?? groups.find(region => region.id === 'all')!;
    group.recipes.push(recipe);
    if (cooked.has(recipe.id)) group.cookedCount++;
  }
  return groups.filter(group => group.recipes.length > 0);
}
