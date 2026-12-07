import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addWaterIntake,
  buildCalorieTrendSeries,
  buildWeightTrendSeries,
  cloneMealEntriesForDay,
  computeHabitStreak,
  EMPTY_WELLNESS_DATA,
  getFrequentFoods,
  recordWeightEntry,
  toggleHabitCheckIn,
} from '../src/services/wellnessLog';
import type { FoodLogByDate, FoodLogEntry } from '../src/types';

const sampleEntry = (overrides: Partial<FoodLogEntry> = {}): FoodLogEntry => ({
  id: 'e-1',
  foodId: 'pho-bo',
  name: 'Phở bò tái',
  amount: 1,
  unit: 'serving',
  meal: 'sang',
  calories: 450,
  protein: 24,
  carbs: 58,
  fat: 11,
  fiber: 2,
  source: 'local',
  loggedAt: '2026-12-03T07:30:00.000Z',
  ...overrides,
});

test('bộ ghi nước cộng trừ chính xác và chặn trong ngưỡng an toàn 0..8000 ml', () => {
  let state = EMPTY_WELLNESS_DATA;
  state = addWaterIntake(state, '2026-12-04', 250, '2026-12-04');
  state = addWaterIntake(state, '2026-12-04', 500, '2026-12-04');
  assert.equal(state.waterByDate['2026-12-04'], 750);

  state = addWaterIntake(state, '2026-12-04', -1000, '2026-12-04');
  assert.equal(state.waterByDate['2026-12-04'], 0);
});

test('điểm danh thói quen tính đúng chuỗi ngày liên tiếp', () => {
  let state = EMPTY_WELLNESS_DATA;
  state = toggleHabitCheckIn(state, '2026-12-02', 'habit-0').next;
  state = toggleHabitCheckIn(state, '2026-12-03', 'habit-0').next;
  state = toggleHabitCheckIn(state, '2026-12-04', 'habit-0').next;
  assert.equal(computeHabitStreak(state.habitsByDate, 'habit-0', '2026-12-04'), 3);

  const toggledOff = toggleHabitCheckIn(state, '2026-12-04', 'habit-0');
  assert.equal(toggledOff.checked, false);
  // Vẫn giữ chuỗi 2 ngày tính đến hôm qua
  assert.equal(computeHabitStreak(toggledOff.next.habitsByDate, 'habit-0', '2026-12-04'), 2);
});

test('biểu đồ xu hướng 7 ngày & 30 ngày cho calo và cân nặng đầy đủ mốc ngày', () => {
  const foodLog: FoodLogByDate = {
    '2026-12-03': [sampleEntry({ calories: 450 }), sampleEntry({ id: 'e-2', calories: 600, meal: 'trua' })],
    '2026-12-04': [sampleEntry({ id: 'e-3', calories: 500 })],
  };
  let wellness = recordWeightEntry(EMPTY_WELLNESS_DATA, '2026-12-01', 64.5);
  wellness = recordWeightEntry(wellness, '2026-12-04', 63.8);

  const cal7 = buildCalorieTrendSeries(foodLog, wellness.waterByDate, 1700, 2000, '2026-12-04', 7);
  assert.equal(cal7.length, 7);
  assert.equal(cal7[5].calories, 1050);
  assert.equal(cal7[6].calories, 500);

  const cal30 = buildCalorieTrendSeries(foodLog, wellness.waterByDate, 1700, 2000, '2026-12-04', 30);
  assert.equal(cal30.length, 30);

  const weight7 = buildWeightTrendSeries(wellness.weightByDate, 65, '2026-12-04', 7);
  assert.equal(weight7.length, 7);
  assert.equal(weight7[6].weight, 63.8);
});

test('lấy món hay ăn và nhân bản bữa hôm qua giữ đủ dinh dưỡng với mã mới', () => {
  const foodLog: FoodLogByDate = {
    '2026-12-02': [sampleEntry({ id: 'a', foodId: 'pho-bo', name: 'Phở bò tái' })],
    '2026-12-03': [
      sampleEntry({ id: 'b', foodId: 'pho-bo', name: 'Phở bò tái' }),
      sampleEntry({ id: 'c', foodId: 'com-ga', name: 'Cơm gà xé', calories: 520 }),
    ],
  };
  const freq = getFrequentFoods(foodLog, 5);
  assert.equal(freq[0].foodId, 'pho-bo');
  assert.equal(freq[0].count, 2);

  const cloned = cloneMealEntriesForDay(foodLog['2026-12-03']);
  assert.equal(cloned.length, 2);
  assert.notEqual(cloned[0].id, 'b');
  assert.equal(cloned[1].calories, 520);
});
