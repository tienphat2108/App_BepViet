import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COOKING_TIMER_PRESETS,
  convertKitchenMeasure,
  convertTemperature,
} from '../src/utils/kitchenHandbook';

test('convertKitchenMeasure accounts for real ingredient density (water vs flour vs honey)', () => {
  assert.equal(convertKitchenMeasure(1, 'cup', 'ml', 'water'), 240);
  assert.equal(convertKitchenMeasure(1, 'cup', 'g', 'water'), 240);

  // 1 cup (240ml) bột mì chỉ nặng ~127g, nhẹ hơn nước rõ rệt
  const flourGrams = convertKitchenMeasure(1, 'cup', 'g', 'flour');
  assert.ok(flourGrams >= 120 && flourGrams <= 135, `Expected ~127g flour, got ${flourGrams}`);

  // 1 muỗng canh (15ml) mật ong nặng hơn 15g (~21.3g)
  const honeyGrams = convertKitchenMeasure(1, 'tbsp', 'g', 'honey');
  assert.ok(honeyGrams > 20 && honeyGrams < 23, `Expected ~21.3g honey, got ${honeyGrams}`);

  // 1 chén cơm VN = 200ml
  assert.equal(convertKitchenMeasure(200, 'ml', 'bowl', 'water'), 1);
});

test('convertTemperature converts C/F and recommends lower air-fryer temperature', () => {
  const fromC = convertTemperature(200, 'C');
  assert.equal(fromC.celsius, 200);
  assert.equal(fromC.fahrenheit, 392);
  assert.equal(fromC.airFryerCelsius, 180);

  const fromF = convertTemperature(356, 'F');
  assert.equal(fromF.celsius, 180);
  assert.equal(fromF.airFryerCelsius, 160);
  assert.ok(COOKING_TIMER_PRESETS.length >= 10);
});
