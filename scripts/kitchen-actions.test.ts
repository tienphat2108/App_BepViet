import assert from 'node:assert/strict';
import test from 'node:test';
import type { Ingredient } from '../src/types';
import { parseVoiceCookingAction } from '../src/utils/cookingHelpers';
import { getFreshProduceTip } from '../src/utils/freshProduceTips';
import { applyRegionalTaste } from '../src/utils/recipeCustomization';
import { classifyIngredientAisle } from '../src/utils/shopping';

test('voice timers distinguish an explicit duration from start, pause and toggle', () => {
  for (const [command, minutes] of [
    ['Hẹn giờ 5 phút!', 5], ['đặt hẹn giờ mười lăm phút', 15], ['hen gio hai muoi mot phut', 21],
    ['đếm giờ 1 phút', 1], ['đặt hẹn giờ trong 1440 phút', 1440], ['set a timer for twenty five minutes', 25],
    ['start a 10-minute timer', 10], ['timer for twenty minutes', 20],
  ]) assert.deepEqual(parseVoiceCookingAction(String(command)), { type: 'timer_set', minutes });
  for (const text of ['Tạm dừng', 'pause the timer', 'tạm dừng hẹn giờ', 'stop']) {
    assert.deepEqual(parseVoiceCookingAction(text), { type: 'timer_pause' });
  }
  assert.deepEqual(parseVoiceCookingAction('tiếp tục'), { type: 'timer_start' });
  assert.deepEqual(parseVoiceCookingAction('hẹn giờ'), { type: 'timer_toggle' });
  assert.deepEqual(parseVoiceCookingAction('cứu món'), { type: 'rescue' });
  assert.deepEqual(parseVoiceCookingAction('Open dish rescue'), { type: 'rescue' });
  assert.deepEqual(parseVoiceCookingAction('bước tiếp theo'), { type: 'next' });
  assert.deepEqual(parseVoiceCookingAction('Chuyển bước tiếp theo'), { type: 'next' });
  assert.deepEqual(parseVoiceCookingAction('Đọc lại bước này'), { type: 'read' });
  assert.deepEqual(parseVoiceCookingAction('Read the step again'), { type: 'read' });
});

test('invalid durations and ordinary speech do not trigger cooking actions', () => {
  for (const text of ['', 'hẹn giờ 0 phút', 'hẹn giờ 1441 phút', 'hẹn giờ -1 phút', 'hẹn giờ 1,5 phút',
    'hẹn giờ 5 phút 30 giây', 'hẹn giờ 5 đến 7 phút', 'đừng hẹn giờ 5 phút', 'hẹn giờ 5', 'hẹn giờ 5 giây',
    'không tạm dừng', 'timer for zero minutes', 'readiness', 'feedback', 'bread', 'restart later']) {
    assert.equal(parseVoiceCookingAction(text), null, text);
  }
});

test('regional suggestions scale only measured seasonings from an unchanged original', () => {
  const spice = (name: string, amount = '4', unit = 'g'): Ingredient => ({ name, amount, unit, aisle: 'spice' });
  const base = [spice('Đường'), spice('Ớt bột'), spice('Muối'), spice('Ớt', '1', 'quả'),
    spice('Ớt chuông'), spice('Sữa không đường'), spice('Sugar', 'vừa đủ'), spice('Honey', '1/2', 'tsp'),
    spice('Chilli flakes', '1/0'), spice('Đường', '1', 'gói')];
  const snapshot = structuredClone(base);
  const options = [spice('Đường phèn hoặc đường thốt nốt', '1', 'muỗng canh'), spice('Đường hoặc muối')];
  assert.deepEqual(applyRegionalTaste(options, 'nam').map(i => i.amount), ['1.25', '4']);
  const amounts = (region: Parameters<typeof applyRegionalTaste>[1]) => applyRegionalTaste(base, region).map(i => i.amount);
  assert.deepEqual(amounts('bac'), ['3', '3', '4', '1', '4', '4', 'vừa đủ', '3/8', '1/0', '1']);
  assert.deepEqual(amounts('trung'), ['4', '5', '4', '1', '4', '4', 'vừa đủ', '1/2', '1/0', '1']);
  assert.deepEqual(amounts('nam'), ['5', '4', '4', '1', '4', '4', 'vừa đủ', '5/8', '1/0', '1']);
  assert.deepEqual(applyRegionalTaste(base, 'all'), snapshot);
  assert.deepEqual(base, snapshot);
});

test('fresh tips cover distinct groups in Vietnamese and English, with exact matching', () => {
  const groups = 'Cà chua|Cà tím|Cà rốt|Dưa chuột|Bí đỏ|Bí xanh|Bí ngòi|Mướp hương|Khổ qua|Su su|Su hào|Củ cải trắng|Khoai tây|Khoai lang|Bắp cải|Cải thảo|Cải thìa|Cải xanh|Rau muống|Mồng tơi|Xà lách|Súp lơ xanh|Súp lơ trắng|Đậu que|Đậu bắp|Ngô|Nấm rơm|Ớt chuông|Hành tây|Hành lá|Rau mùi|Chanh|Tỏi|Gừng|Sả'.split('|');
  const tips = groups.map(name => {
    const tip = getFreshProduceTip(name, 'vegetable');
    assert.ok(tip?.vi && tip.en && tip.vi !== tip.en, name);
    return tip.vi;
  });
  assert.equal(new Set(tips).size, groups.length);
  for (const name of ['Cà chua', 'Cà tím', 'Trứng gà', 'Tôm tươi', 'Cá hồi', 'Thịt heo']) {
    assert.ok(getFreshProduceTip(name, classifyIngredientAisle(name)), name);
  }
  assert.deepEqual(getFreshProduceTip('  CA   TIM ', 'vegetable'), getFreshProduceTip('Eggplant', 'vegetable'));
  assert.deepEqual(getFreshProduceTip('Trứng gà', 'meat'), getFreshProduceTip('Eggs', 'meat'));
  for (const name of ['Cà chua', 'Cà tím', 'Mắm tôm', 'Tôm khô', 'Nước mắm', 'Cá hộp', 'Fish sauce']) {
    assert.equal(getFreshProduceTip(name, 'seafood'), null, name);
  }
  assert.equal(getFreshProduceTip('Tỏi', 'pantry'), null);
  assert.equal(getFreshProduceTip('Bột tỏi', 'spice'), null);
  assert.equal(getFreshProduceTip('', 'vegetable'), null);
});
