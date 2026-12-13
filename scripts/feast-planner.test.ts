import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  buildFeastMenu,
  buildFeastShoppingItems,
  swapFeastSlot,
} from '../src/utils/feastPlanner';

test('buildFeastMenu composes 5-8 unique dishes and scales costs cleanly for 6-20 guests', () => {
  const menu6 = buildFeastMenu(INITIAL_RECIPES, {
    guestCount: 6,
    dishCount: 6,
    style: 'traditional_vn',
    seed: 2,
  });

  assert.equal(menu6.guestCount, 6);
  assert.equal(menu6.slots.length, 6);
  assert.equal(new Set(menu6.slots.map((s) => s.recipe.id)).size, 6);
  assert.ok(menu6.totalCostVnd > 0);
  assert.ok(menu6.costPerGuestVnd > 0);
  assert.ok(menu6.parallelCookMinutes > 0);

  const menu18 = buildFeastMenu(INITIAL_RECIPES, {
    guestCount: 18,
    dishCount: 8,
    style: 'family_weekend',
    seed: 3,
  });

  assert.equal(menu18.guestCount, 18);
  assert.equal(menu18.slots.length, 8);
  assert.equal(new Set(menu18.slots.map((s) => s.recipe.id)).size, 8);
  assert.ok(menu18.totalCostVnd > menu6.totalCostVnd);
});

test('swapFeastSlot replaces one dish without duplicating others and buildFeastShoppingItems subtracts pantry', () => {
  const menu = buildFeastMenu(INITIAL_RECIPES, {
    guestCount: 12,
    dishCount: 5,
    style: 'traditional_vn',
    seed: 1,
  });

  const targetId = menu.slots[0].id;
  const oldRecipeId = menu.slots[0].recipe.id;
  const swapped = swapFeastSlot(menu.slots, targetId, INITIAL_RECIPES, 'traditional_vn', 5);

  assert.notEqual(swapped[0].recipe.id, oldRecipeId);
  assert.equal(new Set(swapped.map((s) => s.recipe.id)).size, 5);

  const allItems = buildFeastShoppingItems(swapped, 12, { assumeBasicStaples: false });
  assert.ok(allItems.length > 0);
  const firstItemName = allItems[0].name;

  const afterPantry = buildFeastShoppingItems(swapped, 12, {
    pantryItems: [{ name: firstItemName }],
    assumeBasicStaples: true,
  });
  assert.ok(afterPantry.length < allItems.length);
  assert.equal(
    afterPantry.some((item) => item.name.toLowerCase() === firstItemName.toLowerCase()),
    false,
  );
});
