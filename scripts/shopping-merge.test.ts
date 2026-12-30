import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { collectShoppingItemsFromPlans } from '../src/utils/mealRandomizer';

import {
  classifyIngredientAisle,
  estimateIngredientPriceVnd,
  mergeShoppingItems,
  mergeQuantities,
  normalizeIngredientName,
  normalizeShoppingItem,
  validShoppingQuantity,
} from '../src/utils/shopping';
import type { ShoppingItem } from '../src/types';

test('small weights and compound additions keep their quantities', () => {
  assert.equal(mergeQuantities('1 kg+2 kg', '3 kg'), '6 kg');
  assert.equal(mergeQuantities('0,01 kg', '0.01 kg'), '0.02 kg');
  assert.equal(mergeQuantities('1 kg', '0.51 kg + 50 g'), '1.51 kg + 50 g');
  assert.equal(mergeQuantities('10 g', '0.49 kg'), '10 g + 0.49 kg');
});

test('manual quantities require positive numbers or a description', () => {
  for (const q of ['0 g', '-2 kg', '1/0 kg', '2 1/0 kg', '1//2', '1 kg + -1 g', '1/']) {
    assert.equal(validShoppingQuantity(q), false, q);
  }
  for (const q of ['0,5 kg', '1/2 kg', '1 1/2 bó', 'vừa đủ', '500g + 1 kg']) {
    assert.equal(validShoppingQuantity(q), true, q);
  }
});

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

test('tự phân loại đúng quầy cho thịt, hải sản, rau củ, gia vị và đồ khô', () => {
  assert.equal(classifyIngredientAisle('Thịt ba chỉ'), 'meat');
  assert.equal(classifyIngredientAisle('Trứng vịt'), 'meat');
  assert.equal(classifyIngredientAisle('Cá lóc đồng'), 'seafood');
  assert.equal(classifyIngredientAisle('Tôm sú tươi'), 'seafood');
  assert.equal(classifyIngredientAisle('Mắm tôm Bắc'), 'spice');
  assert.equal(classifyIngredientAisle('Dầu hào'), 'spice');
  assert.equal(classifyIngredientAisle('Đậu phụ non'), 'pantry');
  assert.equal(classifyIngredientAisle('Bánh phở tươi'), 'pantry');
  assert.equal(classifyIngredientAisle('Rau muống'), 'vegetable');
  assert.equal(classifyIngredientAisle('Cà chua bi'), 'vegetable');
  assert.equal(classifyIngredientAisle('Cà rốt'), 'vegetable');
  assert.equal(classifyIngredientAisle('Cà tím'), 'vegetable');
  assert.equal(classifyIngredientAisle('Mì tôm'), 'pantry');
});

test('ước tính giá VND sát thực tế theo nhóm thực phẩm và khối lượng', () => {
  const porkHalfKg = estimateIngredientPriceVnd('Thịt ba chỉ', '500g', 'meat');
  assert.equal(porkHalfKg, 80000);

  const beef300g = estimateIngredientPriceVnd('Thịt bò thăn', '300 g', 'meat');
  assert.ok(beef300g >= 80000 && beef300g <= 110000);

  const eggs = estimateIngredientPriceVnd('Trứng gà', '4 quả', 'meat');
  assert.equal(eggs, 16000);

  const fishSauce = estimateIngredientPriceVnd('Nước mắm', '2 muỗng canh', 'spice');
  assert.equal(fishSauce, 4000);

  // Khi gộp số lượng, giá ước tính tự cập nhật theo tổng mới
  const merged = mergeShoppingItems(
    [item({ id: 'p1', name: 'Thịt ba chỉ', quantity: '300 g', estimatedPriceVnd: 48000 })],
    [item({ id: 'p2', name: 'Thịt ba chỉ', quantity: '200 g', estimatedPriceVnd: 32000 })],
  );
  assert.equal(merged[0].quantity, '500 g');
  assert.equal(merged[0].estimatedPriceVnd, 80000);

  // Gia vị chứa từ khóa hải sản/thịt (mắm tôm, hạt nêm gà) và mì tôm phải tính giá đúng nhóm
  const mamTom = estimateIngredientPriceVnd('Mắm tôm', '1 phần', 'spice');
  assert.equal(mamTom, 25000);
  const hatNemGa = estimateIngredientPriceVnd('Hạt nêm gà', '1 gói', 'spice');
  assert.equal(hatNemGa, 15000);
  const miTom = estimateIngredientPriceVnd('Mì tôm', '1 gói', 'pantry');
  assert.equal(miTom, 5000);
});

test('tự sửa mục đi chợ cũ bị lưu nhầm quầy rau củ và làm mới giá VND', () => {
  const legacyPork = item({
    id: 'old-1',
    name: 'Thịt ba chỉ',
    quantity: '500 g',
    aisle: 'vegetable',
    estimatedPriceVnd: 15000,
  });
  const fixed = normalizeShoppingItem(legacyPork);
  assert.equal(fixed.aisle, 'meat');
  assert.equal(fixed.estimatedPriceVnd, 80000);

  const legacyMamTom = item({
    id: 'old-2',
    name: 'Mắm tôm',
    quantity: '1 phần',
    aisle: 'spice',
    estimatedPriceVnd: 90000,
  });
  const fixedMamTom = normalizeShoppingItem(legacyMamTom);
  assert.equal(fixedMamTom.aisle, 'spice');
  assert.equal(fixedMamTom.estimatedPriceVnd, 25000);
});

test('suggested egg totals round after merging and repair old estimates on reload', () => {
  const eggs = item({ id: 'shop-plan-eggs', name: 'Trứng gà', quantity: '26.67 quả', estimatedPriceVnd: 107000 });
  for (const result of [normalizeShoppingItem(eggs), mergeShoppingItems([], [eggs])[0],
    mergeShoppingItems([{ ...eggs, quantity: '26 quả' }], [{ ...eggs, quantity: '0,67 quả' }])[0]]) {
    assert.equal(result.quantity, '27 quả');
    assert.equal(result.estimatedPriceVnd, 108000);
    assert.deepEqual(normalizeShoppingItem(result), result);
  }
  assert.equal(mergeShoppingItems([], [eggs, eggs].map(e => ({ ...e, quantity: '1/2 quả' })))[0].quantity, '1 quả');
  assert.equal(normalizeShoppingItem({ ...eggs, quantity: '0,33 quả + 0.5 kg' }).quantity, '1 quả + 0.5 kg');
  assert.equal(normalizeShoppingItem({ ...eggs, actualPriceVnd: 97000 }).actualPriceVnd, 97000);
  for (const override of [{ checked: true }, { id: 'custom-shop-1' }, { id: 'restock-1' }, { recipeOrigin: undefined }]) {
    assert.equal(normalizeShoppingItem({ ...eggs, ...override }).quantity, eggs.quantity);
  }
});

test('weekly suggestions combine whole eggs from different serving sizes', () => {
  const suSu = INITIAL_RECIPES.find(r => r.id === 'vn-su-su-xao-trung')!;
  const omelet = INITIAL_RECIPES.find(r => r.id === 'vn-trung-duc-thit')!;
  const empty = { man: null, canh: null, xao: null };
  const plans = Array.from({ length: 6 }, (_, i) => ({
    date: '2026-12-0' + (i + 1), householdSize: i < 5 ? 8 : 5,
    breakfast: null, lunch: { ...empty, xao: i < 5 ? suSu : null, man: i === 5 ? omelet : null }, dinner: empty,
  }));
  const eggs = collectShoppingItemsFromPlans(plans).filter(i => i.name === 'Trứng gà');
  assert.deepEqual(eggs.map(i => i.quantity), ['27 quả']);
  assert.equal(eggs[0].estimatedPriceVnd, 108000);
});
