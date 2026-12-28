import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';

test('vegetarian feast never fills gaps with mislabeled fish, including pins and swaps', () => {
  const dish = (name: string, nameEn = '') => ({
    ...INITIAL_RECIPES[0], id: name, category: 'chay' as const,
    ingredients: [{ name, nameEn, amount: '1', unit: '', aisle: 'pantry' as const }],
  });
  for (const name of ['Nấm đùi gà', 'Đậu gà', 'Nước tương hoặc nước mắm', 'Vegan chicken', 'Thịt gà chay', 'Vegan oyster sauce']) {
    const menu = buildFeastMenu([dish(name)], { style: 'vegetarian', guestCount: NaN, dishCount: NaN, seed: NaN });
    assert.equal(menu.guestCount, 6);
    assert.equal(menu.slots.length, 1, name);
    assert.ok(buildFeastShoppingItems(menu.slots, NaN, { pantryItems: [{ name: ' ' }] }).length);
  }
  const veg = dish('Cà tím');
  const fish = dish('Cá tuyết muối');
  const recipes = [veg, fish, dish('Gia vị', 'Salted cod'), dish('Thịt xông khói'), dish('Đậu gà và thịt bò')];
  const options = { style: 'vegetarian' as const, guestCount: 20, dishCount: 8 };
  const { slots } = buildFeastMenu(recipes, options);
  assert.deepEqual(slots.map(s => s.recipe), [veg]);
  const pinnedSlots = [{ ...slots[0], recipe: fish, pinned: true }];
  assert.deepEqual(buildFeastMenu(recipes, { ...options, pinnedSlots }).slots, slots);
  assert.deepEqual(swapFeastSlot(slots, slots[0].id, recipes, 'vegetarian', 1), slots);
  assert.equal(buildFeastMenu([fish], options).slots.length, 0);
});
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
  const expired = { name: allItems[0].name, expiresAt: "2000-01-01" };
  assert.deepEqual(buildFeastShoppingItems(swapped, 12, { pantryItems: [expired] }).map(i => i.name), allItems.map(i => i.name));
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
