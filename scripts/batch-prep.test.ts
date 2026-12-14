import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  buildBatchPrepPlan,
  buildBatchPrepShoppingItems,
} from '../src/utils/batchPrep';

test('buildBatchPrepPlan creates 5 unique workday boxes with fridge/freezer split and grocery list', () => {
  const plan = buildBatchPrepPlan(INITIAL_RECIPES, {
    boxCount: 5,
    servingsPerBox: 2,
    seed: 2,
  });

  assert.equal(plan.boxes.length, 5);
  assert.equal(new Set(plan.boxes.map((b) => b.recipe.id)).size, 5);
  assert.equal(plan.boxes[0].storageZone, 'fridge');
  assert.equal(plan.boxes[1].storageZone, 'fridge');
  assert.equal(plan.boxes[2].storageZone, 'freezer');
  assert.ok(plan.sundayPrepMinutes > 0);
  assert.ok(plan.costPerBoxVnd > 0);

  const items = buildBatchPrepShoppingItems(plan, { assumeBasicStaples: true });
  assert.ok(items.length > 0);
});
