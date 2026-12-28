import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { formatVnd } from '../src/utils/i18n';

test('shopping currency follows the selected language', () => {
  assert.equal(formatVnd(4500000, 'en'), '4,500,000 VND');
  assert.equal(formatVnd(4500000, 'vi'), '4.500.000 đ');
});

test('two joint winners never favor the first dish', () => {
  const dishes = [1, 2, 3].map(id => ({ ...INITIAL_RECIPES[0], id: String(id),
    calories: id === 2 ? 400 : 300, protein: id === 2 ? 10 : 20 }));
  for (const items of [dishes, [...dishes].reverse()]) {
    const result = buildRecipeComparison(items);
    assert.equal(result.lowestCalId, null);
    assert.equal(result.highestProteinId, null);
  }
});
import type { RecipePantryMatch } from '../src/types';
import {
  buildRecipeComparison,
  toggleCompareRecipeId,
} from '../src/utils/recipeCompare';

test('toggleCompareRecipeId caps selection at 3 dishes and toggles cleanly', () => {
  const step1 = toggleCompareRecipeId([], 'a');
  const step2 = toggleCompareRecipeId(step1.nextIds, 'b');
  const step3 = toggleCompareRecipeId(step2.nextIds, 'c');
  const step4 = toggleCompareRecipeId(step3.nextIds, 'd');

  assert.deepEqual(step3.nextIds, ['a', 'b', 'c']);
  assert.equal(step3.reachedLimit, false);
  assert.deepEqual(step4.nextIds, ['a', 'b', 'c']);
  assert.equal(step4.reachedLimit, true);

  const removed = toggleCompareRecipeId(step4.nextIds, 'b');
  assert.deepEqual(removed.nextIds, ['a', 'c']);
  assert.equal(removed.reachedLimit, false);
});

test('buildRecipeComparison computes GI, per-serving cost, pantry match and highlights winners', () => {
  const sample = INITIAL_RECIPES.slice(0, 3);
  const pantryMap = new Map<string, RecipePantryMatch>([
    [
      sample[0].id,
      {
        matchedCount: 4,
        pantryMatchedCount: 3,
        stapleCount: 1,
        totalCount: 5,
        matchPercent: 80,
        missingIngredients: [],
        matchedPantryItemIds: [],
        ingredientStatuses: [],
        usesExpiringItems: false,
        expiringItemNames: [],
      },
    ],
    [
      sample[1].id,
      {
        matchedCount: 2,
        pantryMatchedCount: 1,
        stapleCount: 1,
        totalCount: 5,
        matchPercent: 40,
        missingIngredients: [],
        matchedPantryItemIds: [],
        ingredientStatuses: [],
        usesExpiringItems: false,
        expiringItemNames: [],
      },
    ],
  ]);

  const summary = buildRecipeComparison(sample, pantryMap);
  assert.equal(summary.items.length, 3);
  for (const item of summary.items) {
    assert.ok(item.totalMinutes > 0);
    assert.ok(item.costPerServingVnd > 0);
    assert.ok(item.gi.estimatedGi >= 25 && item.gi.estimatedGi <= 88);
  }
  assert.equal(summary.bestPantryId, sample[0].id);
});
