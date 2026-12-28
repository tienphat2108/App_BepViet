import test from 'node:test';
import assert from 'node:assert/strict';
import {
  draftsToPantryAndSpend,
  foodItemToScanDraft,
  parseReceiptOrFridgeText,
  extractDeclaredReceiptTotalVnd,
  visionAnalysisToScanDrafts,
} from '../src/utils/pantryScan';
import { lookupFoodByBarcode } from '../src/services/foodApi';

test('parseReceiptOrFridgeText extracts ingredients, quantities, prices and skips receipt totals', () => {
  const sample = `
    Thịt ba chỉ 500g 85.000đ
    Cà chua 1kg - 25k
    Trứng gà 10 quả 35000
    Tổng cộng 145.000đ
    Tiền khách đưa 200.000đ
    Tiền thừa 55.000đ
    Giờ in: 10:35
    Túi nilon 1.000đ
  `;

  const drafts = parseReceiptOrFridgeText(sample);
  assert.equal(drafts.length, 3);
  assert.equal(draftsToPantryAndSpend(drafts).totalSpendVnd, 145000);

  assert.equal(drafts[0].name, 'Thịt ba chỉ');
  assert.equal(drafts[0].quantity, '500 g');
  assert.equal(drafts[0].priceVnd, 85000);
  assert.equal(drafts[0].aisle, 'meat');

  assert.equal(drafts[1].name, 'Cà chua');
  assert.equal(drafts[1].quantity, '1 kg');
  assert.equal(drafts[1].priceVnd, 25000);
  assert.equal(drafts[1].aisle, 'vegetable');

  assert.equal(drafts[2].name, 'Trứng gà');
  assert.equal(drafts[2].quantity, '10 quả');
  assert.equal(drafts[2].priceVnd, 35000);
  for (const unit of ['bó', 'vỉ', 'củ', 'qua']) {
    assert.equal(parseReceiptOrFridgeText('Rau 2 ' + unit)[0].quantity, '2 ' + unit);
  }
  assert.equal(parseReceiptOrFridgeText('Bột 2 loại')[0].name, 'Bột 2 loại');

  const { pantryItems, spendItems, totalSpendVnd } = draftsToPantryAndSpend(drafts, new Date('2026-12-13T10:00:00Z'));
  assert.equal(pantryItems.length, 3);
  assert.equal(spendItems.length, 3);
  assert.equal(totalSpendVnd, 145000);
  assert.ok(pantryItems[0].expiresAt);
});

test('visionAnalysisToScanDrafts maps detected Vision items with prices into pantry drafts', () => {
  const drafts = visionAnalysisToScanDrafts({
    dishName: 'Hóa đơn siêu thị',
    grams: 1200,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    confidence: 0.92,
    items: [
      { name: 'Cá hồi phi lê', grams: 400, priceVnd: 160000 },
      { name: 'Bông cải xanh', grams: 500, priceVnd: 28000 },
    ],
  });

  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].aisle, 'seafood');
  assert.equal(drafts[0].quantity, '400 g');
  assert.equal(drafts[0].priceVnd, 160000);
  assert.equal(drafts[1].aisle, 'vegetable');
});

test('lookupFoodByBarcode resolves bundled packaged food offline and converts to pantry scan draft', async () => {
  const food = await lookupFoodByBarcode('8801073114814');
  assert.ok(food, 'Expected bundled barcode 8801073114814 to resolve without AI');
  const draft = foodItemToScanDraft(food);
  assert.ok(draft.name.includes('Samyang'));
  assert.equal(draft.quantity, '140 g');
  assert.equal(draft.selected, true);
});

test('receipt retains decimal quantities, grouped prices, giò and repeated purchases', () => {
  const rows = parseReceiptOrFridgeText('Gạo 1,5 kg 45.000đ\nSữa 1 hộp 25,000đ\nTáo 1kg 40k\nTáo 1kg 40k');
  assert.equal(rows[0].quantity, '1.5 kg');
  assert.equal(rows[1].priceVnd, 25000);
  assert.equal(new Set(rows.map(r => r.id)).size, 4);
  assert.equal(draftsToPantryAndSpend(rows).totalSpendVnd, 150000);
  const items = parseReceiptOrFridgeText('Giò lụa 500g 60k, Giò heo 1kg 90k, Táo 1kg 40k, Táo 2kg 80k');
  assert.deepEqual(items.map(i => i.name), ['Giò lụa', 'Giò heo', 'Táo', 'Táo']);
  assert.equal(draftsToPantryAndSpend(items).totalSpendVnd, 270000);
});

test('declared totals are unambiguous and never become purchases', () => {
  const text = 'Gạo 1kg 25k\nCần thanh toán: 25.000đ\nGrand total 25,000 VND';
  assert.equal(extractDeclaredReceiptTotalVnd(text), 25000);
  assert.equal(draftsToPantryAndSpend(parseReceiptOrFridgeText(text)).totalSpendVnd, 25000);
  assert.equal(extractDeclaredReceiptTotalVnd(text + '\nTổng cộng 30k'), null);
  assert.equal(extractDeclaredReceiptTotalVnd('Tiền khách đưa 200k\nTổng số hàng 1000'), null);
  assert.equal(extractDeclaredReceiptTotalVnd('Tổng tiền: 45,5k'), 45500);
});
