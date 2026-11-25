import assert from 'node:assert/strict';
import test from 'node:test';

import { mergeShoppingItems, normalizeIngredientName } from '../src/utils/shopping';
import type { ShoppingItem } from '../src/types';

const item = (overrides: Partial<ShoppingItem> & Pick<ShoppingItem, 'id' | 'name' | 'quantity'>): ShoppingItem => ({
  aisle: 'meat',
  checked: false,
  recipeOrigin: 'Thịt Kho Tàu',
  estimatedPriceVnd: 15000,
  ...overrides,
});

test('ingredient names match with and without Vietnamese diacritics', () => {
  assert.equal(normalizeIngredientName('  Thịt   Ba Chỉ  '), 'thit ba chi');
  assert.equal(normalizeIngredientName('Thit Ba Chi'), 'thit ba chi');
  assert.equal(normalizeIngredientName('Đường phèn'), 'duong phen');

  const merged = mergeShoppingItems(
    [item({ id: 'a', name: 'Thịt ba chỉ', quantity: '300 g' })],
    [item({ id: 'b', name: 'thit ba chi', quantity: '200 g' })],
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, 'Thịt ba chỉ');
  assert.equal(merged[0].quantity, '500 g');
  assert.equal(merged[0].checked, false);
});

test('quantities with the same unit add up, different units are chained', () => {
  const sameUnit = mergeShoppingItems(
    [item({ id: 'a', name: 'Nước mắm', quantity: '2 muỗng canh', aisle: 'spice' })],
    [item({ id: 'b', name: 'Nước mắm', quantity: '3 muỗng canh', aisle: 'spice' })],
  );
  assert.equal(sameUnit.length, 1);
  assert.equal(sameUnit[0].quantity, '5 muỗng canh');

  const differentUnit = mergeShoppingItems(
    [item({ id: 'a', name: 'Hành lá', quantity: '200 g', aisle: 'vegetable' })],
    [item({ id: 'b', name: 'Hành lá', quantity: '1 bó', aisle: 'vegetable' })],
  );
  assert.equal(differentUnit.length, 1);
  assert.equal(differentUnit[0].quantity, '200 g + 1 bó');
});

test('merging into a checked item resets it to unchecked', () => {
  const merged = mergeShoppingItems(
    [item({ id: 'a', name: 'Hành lá', quantity: '2 cây', checked: true, aisle: 'vegetable' })],
    [item({ id: 'b', name: 'Hành Lá', quantity: '1 cây', aisle: 'vegetable' })],
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quantity, '3 cây');
  assert.equal(merged[0].checked, false);
});

test('two recipes sharing an ingredient merge into one row with both origins', () => {
  const merged = mergeShoppingItems(
    [item({ id: 'a', name: 'Nước mắm', quantity: '2 muỗng canh', aisle: 'spice', recipeOrigin: 'Thịt Kho Tàu' })],
    [
      item({ id: 'b', name: 'Nước mắm', quantity: '2 muỗng canh', aisle: 'spice', recipeOrigin: 'Canh Chua Cá Lóc' }),
      item({ id: 'c', name: 'Cà chua', quantity: '2 quả', aisle: 'vegetable', recipeOrigin: 'Canh Chua Cá Lóc' }),
    ],
  );
  assert.equal(merged.length, 2);
  const fishSauce = merged.find((entry) => entry.name === 'Nước mắm');
  assert.ok(fishSauce);
  assert.equal(fishSauce.quantity, '4 muỗng canh');
  assert.equal(fishSauce.recipeOrigin, 'Thịt Kho Tàu, Canh Chua Cá Lóc');
  assert.ok(merged.some((entry) => entry.name === 'Cà chua'));
});

test('adding the same recipe twice merges every ingredient without duplicate origins', () => {
  const recipeA = [
    item({ id: 'a1', name: 'Thịt ba chỉ', quantity: '400 g' }),
    item({ id: 'a2', name: 'Trứng vịt', quantity: '3 quả', aisle: 'meat' }),
  ];
  const once = mergeShoppingItems([], recipeA);
  const twice = mergeShoppingItems(once, recipeA.map((entry, index) => ({ ...entry, id: `second-${index}` })));

  assert.equal(twice.length, 2);
  assert.equal(twice[0].quantity, '800 g');
  assert.equal(twice[1].quantity, '6 quả');
  assert.equal(twice[0].recipeOrigin, 'Thịt Kho Tàu');
});

test('same name in a different aisle stays a separate row', () => {
  const merged = mergeShoppingItems(
    [item({ id: 'a', name: 'Gừng', quantity: '1 củ', aisle: 'vegetable' })],
    [item({ id: 'b', name: 'Gừng', quantity: '1 gói', aisle: 'spice' })],
  );
  assert.equal(merged.length, 2);
});

test('non-numeric amounts are kept and only chained when the text differs', () => {
  const gem = mergeShoppingItems(
    [item({ id: 'a', name: 'Hành phi', quantity: 'vừa đủ', aisle: 'spice' })],
    [
      item({ id: 'b', name: 'Hành phi', quantity: 'vừa đủ', aisle: 'spice' }),
      item({ id: 'c', name: 'Hành phi', quantity: '1 gói', aisle: 'spice' }),
    ],
  );
  assert.equal(gem.length, 1);
  assert.equal(gem[0].quantity, 'vừa đủ + 1 gói');
});
