import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addDaysToIsoDate,
  buildPantryMatchMap,
  countExpiringPantryItems,
  deductPantryAfterCooking,
  evaluateRecipePantryMatch,
  findExpiringItemsWithinDays,
  getExpiryStatus,
  getRescueRecipesForExpiringItems,
  isBasicStaple,
  mergePantryItems,
  pantryItemMatchesIngredient,
  QUICK_PANTRY_PRESETS,
  shoppingItemsToPantryItems,
  sortRecipesByPantryMatch,
  subtractQuantity,
} from '../src/utils/pantry';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { recipeMatchesPracticalTag } from '../src/utils/cookingHelpers';
import type { PantryItem, Recipe, ShoppingItem } from '../src/types';

const now = new Date(2026, 11, 2); // 2026-12-02

const makePantry = (overrides: Partial<PantryItem> & Pick<PantryItem, 'id' | 'name'>): PantryItem => ({
  quantity: '500 g',
  aisle: 'meat',
  zone: 'fridge',
  addedAt: now.toISOString(),
  ...overrides,
});

const makeRecipe = (id: string, ingredients: Recipe['ingredients']): Recipe => ({
  id,
  title: `Món ${id}`,
  titleEn: `Dish ${id}`,
  description: 'Mô tả',
  descriptionEn: 'Desc',
  category: 'man',
  mealTime: 'trua',
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  servings: 2,
  calories: 350,
  protein: 20,
  carbs: 20,
  fat: 15,
  difficulty: 'easy',
  region: 'nam',
  image: '/images/dishes/thit-kho-tau.jpg',
  ingredients,
  steps: [{ stepNumber: 1, instruction: 'Nấu', instructionEn: 'Cook' }],
  author: { name: 'Chef', avatar: '' },
  likesCount: 0,
  comments: [],
  tags: [],
});

test('smart Vietnamese matching handles partial phrases, synonyms and blocks false positives', () => {
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Thịt ba chỉ' }, { name: 'Thịt ba chỉ rút sườn' }),
    true,
  );
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Trứng gà' }, { name: 'Trứng vịt (hoặc trứng cút)' }),
    true,
  );
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Đậu phụ' }, { name: 'Đậu hũ non' }),
    true,
  );
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Thịt heo' }, { name: 'Sườn non heo' }),
    true,
  );
  // Khong khop nham "Ca" voi "Ca chua" hoac "Ca rot".
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Cá' }, { name: 'Cà chua chín' }),
    false,
  );
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Cá' }, { name: 'Cà rốt' }),
    false,
  );
  assert.equal(
    pantryItemMatchesIngredient({ name: 'Cá' }, { name: 'Cá lóc đồng' }),
    true,
  );
});

test('cụm từ song ngữ không ghép nhầm trứng với cà tím hoặc cà chua với cá', () => {
  for (const [left, right, expected] of [
    ['Trứng gà', 'Egg Plants', false], ['Egg', 'Egg-plant', false],
    ['Chicken eggs', 'Thịt gà', false], ['Cà chua', 'Cá', false],
    ['Cà chua chín', 'Cá lóc đồng', false], ['Cà tím', 'Cá hồi', false],
    ['Cà tím', 'Egg Plants', true], ['Aubergine', 'Eggplant', true],
    ['Trứng gà', 'Chicken eggs', true], ['Cà chua', 'Tomatoes', true],
    ['Dưa leo', 'Dưa chuột', true], ['Đậu hũ', 'Tofu', true],
  ] as const) {
    assert.equal(pantryItemMatchesIngredient({ name: left }, { name: right }), expected, left + ' / ' + right);
    assert.equal(pantryItemMatchesIngredient({ name: right }, { name: left }), expected, right + ' / ' + left);
  }
});

test('Tortang Talong chỉ tính trứng một lần và báo đúng nguyên liệu thiếu', () => {
  const recipe = makeRecipe('talong', [
    { name: 'Cà tím', nameEn: 'Egg Plants', amount: '4', unit: '', aisle: 'pantry' },
    { name: 'Trứng gà', nameEn: 'Eggs', amount: '2', unit: '', aisle: 'pantry' },
    { name: 'Muối', amount: '1', unit: '', aisle: 'spice' },
    { name: 'Dầu ô liu', nameEn: 'Olive Oil', amount: '4', unit: '', aisle: 'spice' },
  ]);
  const eggs = makePantry({ id: 'egg', name: 'Trứng gà', nameEn: 'Chicken eggs', quantity: '10 quả' });
  const tomato = makePantry({ id: 'tomato', name: 'Cà chua', quantity: '4 quả' });
  for (const items of [[tomato, eggs], [tomato]]) {
    const options = { assumeBasicStaples: true };
    const match = evaluateRecipePantryMatch(recipe, items, options);
    assert.deepEqual(buildPantryMatchMap([recipe], items, options).get(recipe.id), match);
    assert.equal(match.matchPercent, items.length === 2 ? 75 : 50);
    assert.deepEqual(match.missingIngredients.map(i => i.name), items.length === 2 ? ['Cà tím'] : ['Cà tím', 'Trứng gà']);
  }
});

test('basic kitchen staples detection avoids main ingredients', () => {
  assert.equal(isBasicStaple({ name: 'Nước mắm cá cơm', aisle: 'spice' }), true);
  assert.equal(isBasicStaple({ name: 'Đường phèn', aisle: 'spice' }), true);
  assert.equal(isBasicStaple({ name: 'Tỏi băm', aisle: 'spice' }), true);
  assert.equal(isBasicStaple({ name: 'Hành tím', aisle: 'vegetable' }), true);
  assert.equal(isBasicStaple({ name: 'Thịt ba chỉ', aisle: 'meat' }), false);
  assert.equal(isBasicStaple({ name: 'Trứng muối', aisle: 'meat' }), false);
  assert.equal(isBasicStaple({ name: 'Ớt chuông đỏ', aisle: 'vegetable' }), false);
  assert.equal(isBasicStaple({ name: 'Nước dừa tươi', aisle: 'pantry' }), false);
});

test('expiry status classifies expired, soon (<= 2 days), fresh and none accurately', () => {
  assert.equal(getExpiryStatus(undefined, now).state, 'none');
  assert.equal(getExpiryStatus('2026-12-01', now).state, 'expired');
  assert.equal(getExpiryStatus('2026-12-02', now).state, 'soon');
  assert.equal(getExpiryStatus('2026-12-04', now).state, 'soon');
  assert.equal(getExpiryStatus('2026-12-05', now).state, 'fresh');

  const counts = countExpiringPantryItems(
    [
      makePantry({ id: '1', name: 'A', expiresAt: '2026-12-01' }),
      makePantry({ id: '2', name: 'B', expiresAt: '2026-12-03' }),
      makePantry({ id: '3', name: 'C', expiresAt: '2026-12-10' }),
    ],
    now,
  );
  assert.deepEqual(counts, { expired: 1, soon: 1, totalAlert: 2 });
});

test('evaluateRecipePantryMatch respects assumeBasicStaples toggle and prioritizes expiring recipes', () => {
  const pantry: PantryItem[] = [
    makePantry({ id: 'p-pork', name: 'Thịt ba chỉ', expiresAt: addDaysToIsoDate(1, now) }),
    makePantry({ id: 'p-egg', name: 'Trứng gà', expiresAt: addDaysToIsoDate(10, now) }),
  ];

  const braisedPork = makeRecipe('braised', [
    { name: 'Thịt ba chỉ rút sườn', amount: '500', unit: 'g', aisle: 'meat' },
    { name: 'Trứng vịt', amount: '4', unit: 'quả', aisle: 'meat' },
    { name: 'Nước dừa tươi', amount: '400', unit: 'ml', aisle: 'pantry' },
    { name: 'Nước mắm ngon', amount: '2', unit: 'muỗng', aisle: 'spice' },
  ]);

  const omelet = makeRecipe('omelet', [
    { name: 'Trứng gà', amount: '3', unit: 'quả', aisle: 'meat' },
    { name: 'Nước mắm', amount: '1', unit: 'muỗng', aisle: 'spice' },
  ]);

  const withStaples = evaluateRecipePantryMatch(braisedPork, pantry, { assumeBasicStaples: true, now });
  assert.equal(withStaples.matchedCount, 3);
  assert.equal(withStaples.pantryMatchedCount, 2);
  assert.equal(withStaples.stapleCount, 1);
  assert.equal(withStaples.missingIngredients.length, 1);
  assert.equal(withStaples.missingIngredients[0].name, 'Nước dừa tươi');
  assert.equal(withStaples.usesExpiringItems, true);

  const withoutStaples = evaluateRecipePantryMatch(braisedPork, pantry, { assumeBasicStaples: false, now });
  assert.equal(withoutStaples.matchedCount, 2);
  assert.equal(withoutStaples.missingIngredients.length, 2);

  const omeletMatch = evaluateRecipePantryMatch(omelet, pantry, { assumeBasicStaples: true, now });
  assert.equal(omeletMatch.matchPercent, 100);
  assert.equal(omeletMatch.usesExpiringItems, false);

  const map = new Map([
    [braisedPork.id, withStaples],
    [omelet.id, omeletMatch],
  ]);
  const sorted = sortRecipesByPantryMatch([omelet, braisedPork], map);
  // Mon dung do sap het han (Thit ba chi con 1 ngay) duoc day len dau.
  assert.equal(sorted[0].id, braisedPork.id);
});

test('shopping items convert to pantry items and merge with existing stock', () => {
  const bought: ShoppingItem[] = [
    { id: 's1', name: 'Thịt ba chỉ', quantity: '300 g', aisle: 'meat', checked: true },
    { id: 's2', name: 'Rau muống', quantity: '1 bó', aisle: 'vegetable', checked: true },
  ];
  const converted = shoppingItemsToPantryItems(bought, now);
  assert.equal(converted.length, 2);
  assert.equal(converted[0].zone, 'fridge');
  assert.equal(converted[0].expiresAt, '2026-12-05'); // meat: +3 days
  assert.equal(converted[1].expiresAt, '2026-12-05'); // Rau muống
  const [eggplant, eggs, dried] = shoppingItemsToPantryItems(
    ['Cà tím', 'Trứng gà', 'Cà chua sấy'].map(name => ({ ...bought[0], name, aisle: 'pantry' })), now);
  assert.equal(eggplant.aisle, 'vegetable');
  assert.equal(eggplant.zone, 'fridge');
  assert.equal(eggplant.expiresAt, undefined);
  assert.equal(eggs.zone, 'fridge');
  assert.equal(dried.zone, 'pantry');

  const merged = mergePantryItems(
    [makePantry({ id: 'p1', name: 'Thịt ba chỉ', quantity: '200 g', expiresAt: '2026-12-04' })],
    converted,
  );
  assert.equal(merged.length, 3);
  const sameLot = mergePantryItems(merged, [converted[0]]);
  assert.equal(sameLot.find(i => i.id === converted[0].id)?.quantity, '600 g');
  assert.equal(sameLot.find(i => i.id === 'p1')?.quantity, '200 g');
  assert.equal(mergePantryItems(merged, [{ ...converted[0], id: 'cold', zone: 'freezer' }]).length, 4);
});

test('expired lots are neither matched nor deducted and the earliest usable id wins', () => {
  const lots = ['2026-12-01', undefined, '2026-12-03', '2026-12-02'].map((expiresAt, i) =>
    makePantry({ id: String(i), name: 'Cà chua', expiresAt }));
  const recipe = makeRecipe('tomato', [{ name: 'Cà chua', amount: '200', unit: 'g', aisle: 'vegetable' }]);
  const match = (now: Date) => evaluateRecipePantryMatch(recipe, lots, { now, assumeBasicStaples: false })
    .ingredientStatuses[0].matchedPantryItem?.id;
  assert.equal(match(now), '3');
  assert.equal(match(new Date(2026, 11, 3)), '2');
  assert.equal(match(new Date(2026, 11, 4)), '1');
  const after = deductPantryAfterCooking(lots, ['0', '3'].map(pantryItemId => ({ pantryItemId, usedQuantity: '200 g' })), now);
  assert.deepEqual(after.map(i => i.quantity), ['500 g', '500 g', '500 g', '300 g']);
});

test('deductPantryAfterCooking subtracts matching units and removes depleted items', () => {
  assert.deepEqual(subtractQuantity('500 g', '200 g'), { remaining: '300 g', depleted: false });
  assert.deepEqual(subtractQuantity('1 kg', '400 g'), { remaining: '600 g', depleted: false });
  assert.deepEqual(subtractQuantity('300 g', '300 g'), { remaining: null, depleted: true });
  assert.deepEqual(subtractQuantity('1 bó', '200 g'), { remaining: '1 bó', depleted: false });
  assert.equal(subtractQuantity('10 quả', '1').remaining, '9 quả');
  assert.equal(subtractQuantity('10 quả', '1/2 trái').remaining, '9.5 quả');
  assert.equal(subtractQuantity('2', '2').depleted, true);
  assert.equal(subtractQuantity('1 l', '250 ml').remaining, '750 ml');
  assert.equal(subtractQuantity('1 kg', '1').remaining, '1 kg');
  assert.equal(subtractQuantity('2 quả', 'vừa đủ').remaining, '2 quả');
  assert.equal(subtractQuantity('10 quả').remaining, '10 quả');
  assert.equal(subtractQuantity('1 g', '0,99 g').remaining, '0.01 g');

  const initial: PantryItem[] = [
    makePantry({ id: 'p1', name: 'Thịt ba chỉ', quantity: '500 g' }),
    makePantry({ id: 'p2', name: 'Trứng gà', quantity: '4 quả' }),
    makePantry({ id: 'p3', name: 'Cà chua', quantity: '5 quả', aisle: 'vegetable' }),
  ];

  const after = deductPantryAfterCooking(initial, [
    { pantryItemId: 'p1', usedQuantity: '300 g' },
    { pantryItemId: 'p2', usedQuantity: '4 quả' },
  ]);

  assert.equal(after.length, 2);
  assert.equal(after.find((i) => i.id === 'p1')?.quantity, '200 g');
  assert.equal(after.find((i) => i.id === 'p2'), undefined);
  assert.equal(after.find((i) => i.id === 'p3')?.quantity, '5 quả');
});

test('getRescueRecipesForExpiringItems finds <=3-day items and ranks recipes rescuing the most expiring items first', () => {
  const pantry: PantryItem[] = [
    makePantry({ id: 'p-pork', name: 'Thịt ba chỉ', expiresAt: addDaysToIsoDate(1, now) }),
    makePantry({ id: 'p-egg', name: 'Trứng vịt', expiresAt: addDaysToIsoDate(3, now) }),
    makePantry({ id: 'p-fresh', name: 'Cà rốt', aisle: 'vegetable', expiresAt: addDaysToIsoDate(7, now) }),
    makePantry({ id: 'p-old', name: 'Sữa cũ', aisle: 'pantry', expiresAt: addDaysToIsoDate(-1, now) }),
  ];

  const expiring3d = findExpiringItemsWithinDays(pantry, 3, now);
  assert.deepEqual(
    expiring3d.map((e) => e.item.id),
    ['p-pork', 'p-egg'],
  );

  const rescueBoth = makeRecipe('rescue-both', [
    { name: 'Thịt ba chỉ', amount: '500', unit: 'g', aisle: 'meat' },
    { name: 'Trứng vịt', amount: '4', unit: 'quả', aisle: 'meat' },
  ]);
  const rescueOne = makeRecipe('rescue-one', [
    { name: 'Trứng vịt', amount: '2', unit: 'quả', aisle: 'meat' },
    { name: 'Cà rốt', amount: '1', unit: 'củ', aisle: 'vegetable' },
  ]);

  const matchMap = new Map([
    [rescueBoth.id, evaluateRecipePantryMatch(rescueBoth, pantry, { assumeBasicStaples: true, now })],
    [rescueOne.id, evaluateRecipePantryMatch(rescueOne, pantry, { assumeBasicStaples: true, now })],
  ]);

  const { suggestions } = getRescueRecipesForExpiringItems([rescueOne, rescueBoth], pantry, matchMap, {
    maxDays: 3,
    limit: 3,
    now,
  });
  assert.equal(suggestions.length, 2);
  assert.equal(suggestions[0].recipe.id, 'rescue-both');
  assert.equal(suggestions[0].rescuedItems.length, 2);
  assert.equal(suggestions[0].earliestDaysLeft, 1);
});

test('buildPantryMatchMap and one_pot filter stay fast across the full recipe catalog', () => {
  const pantry15: PantryItem[] = QUICK_PANTRY_PRESETS.slice(0, 15).map((preset, idx) => ({
    id: `perf-${idx}`,
    name: preset.name,
    nameEn: preset.nameEn,
    quantity: preset.defaultQuantity,
    aisle: preset.aisle,
    zone: preset.zone,
    expiresAt: addDaysToIsoDate(preset.defaultDays ?? 3, now),
    addedAt: now.toISOString(),
  }));

  const t0 = performance.now();
  const map = buildPantryMatchMap(INITIAL_RECIPES, pantry15, { assumeBasicStaples: true, now });
  const pantryMs = performance.now() - t0;

  assert.equal(map.size, INITIAL_RECIPES.length);
  assert.deepEqual(
    map.get(INITIAL_RECIPES[0].id),
    evaluateRecipePantryMatch(INITIAL_RECIPES[0], pantry15, { assumeBasicStaples: true, now }),
  );
  assert.ok(pantryMs < 500, `buildPantryMatchMap took too long: ${pantryMs.toFixed(1)} ms`);

  const t1 = performance.now();
  const onePot = INITIAL_RECIPES.filter((r) => recipeMatchesPracticalTag(r, 'one_pot'));
  const onePotMs = performance.now() - t1;
  assert.ok(onePot.length > 0);
  assert.ok(onePotMs < 200, `one_pot filter took too long: ${onePotMs.toFixed(1)} ms`);
});
