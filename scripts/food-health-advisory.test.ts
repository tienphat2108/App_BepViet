import assert from 'node:assert/strict';
import test from 'node:test';

import { LOCAL_FOODS } from '../src/data/foods';
import { createLogEntry, scaleNutrients } from '../src/services/foodApi';
import {
  getFoodHealthAdvisory,
  getPortionIntakeWarnings,
  summarizeDailyIntakeWarnings,
} from '../src/utils/foodHealthAdvisory';
import type { FoodItem } from '../src/types';

const byId = (id: string): FoodItem => {
  const found = LOCAL_FOODS.find((f) => f.id === id);
  assert.ok(found, `Missing local food ${id}`);
  return found;
};

test('getFoodHealthAdvisory gắn nhãn đúng cho nước ngọt, thức ăn nhanh, món thường ngày và món lành mạnh', () => {
  // Nhóm cần hạn chế (limit)
  assert.equal(getFoodHealthAdvisory(byId('local-nuoc-ngot'))?.level, 'limit');
  assert.equal(getFoodHealthAdvisory(byId('local-tra-sua-tran-chau'))?.tag, 'sugary_drink');
  assert.equal(getFoodHealthAdvisory(byId('local-bia'))?.tag, 'alcohol');
  assert.equal(getFoodHealthAdvisory(byId('local-ga-ran'))?.tag, 'fast_food');
  assert.equal(getFoodHealthAdvisory(byId('local-khoai-tay-chien'))?.tag, 'fast_food');

  const haoHao: FoodItem = {
    id: 'off-8934563138165',
    name: 'Hao Hao Mi Tom Chua Cay',
    brand: 'Hảo Hảo',
    category: 'tinh-bot',
    basis: '100g',
    calories: 454.5,
    protein: 10.4,
    carbs: 63.6,
    fat: 18.2,
    fiber: 2.5,
    servingGrams: 77,
    servingLabelVi: '1 gói',
    source: 'openfoodfacts',
  };
  assert.equal(getFoodHealthAdvisory(haoHao)?.tag, 'instant_noodle');
  assert.equal(getFoodHealthAdvisory(haoHao)?.level, 'limit');

  const energyDrink: FoodItem = {
    id: 'off-monster',
    name: 'Monster Energy',
    brand: 'Monster',
    category: 'do-uong',
    basis: '100g',
    calories: 45,
    protein: 0,
    carbs: 11,
    fat: 0,
    fiber: 0,
    servingGrams: 355,
    servingLabelVi: '1 lon',
    source: 'openfoodfacts',
  };
  assert.equal(getFoodHealthAdvisory(energyDrink)?.tag, 'energy_drink');

  // Nhóm ăn vừa phải (caution)
  assert.equal(getFoodHealthAdvisory(byId('local-thit-kho-tau'))?.level, 'caution');
  assert.equal(getFoodHealthAdvisory(byId('local-trung-vit-lon'))?.tag, 'high_cholesterol');
  assert.equal(getFoodHealthAdvisory(byId('local-ca-phe-sua-da'))?.tag, 'caffeine');
  assert.equal(getFoodHealthAdvisory(byId('local-tuong-ot'))?.tag, 'high_sodium');
  assert.equal(getFoodHealthAdvisory(byId('local-hanh-nhan'))?.tag, 'high_calorie');
  assert.equal(getFoodHealthAdvisory(byId('local-banh-chung'))?.level, 'caution');

  // Nhóm lành mạnh không báo động nhầm
  assert.equal(getFoodHealthAdvisory(byId('local-com-trang')), null);
  assert.equal(getFoodHealthAdvisory(byId('local-uc-ga')), null);
  assert.equal(getFoodHealthAdvisory(byId('local-rau-muong-luoc')), null);
  assert.equal(getFoodHealthAdvisory(byId('local-sua-tuoi-khong-duong')), null);

  // Không báo nhầm khi FoodLogEntry được nhân khẩu phần lớn của món lành mạnh
  const largeSalmon = createLogEntry(byId('local-ca-hoi'), 400, 'trua');
  assert.equal(getFoodHealthAdvisory(largeSalmon), null);

  // Không báo nhầm món nấu hầm có rượu hoặc rau xào dầu hào
  assert.equal(
    getFoodHealthAdvisory({
      name: 'Bò Hầm Rượu Vang Đỏ',
      category: 'dam',
      basis: 'serving',
      calories: 490,
      fat: 22,
    }),
    null,
  );
  assert.equal(
    getFoodHealthAdvisory({
      name: 'Cải Thìa Xào Nấm Đông Cô Dầu Hào',
      category: 'rau-cu',
      basis: 'serving',
      calories: 115,
      fat: 5,
    }),
    null,
  );
});

test('getPortionIntakeWarnings và summarizeDailyIntakeWarnings cảnh báo khi uống/ăn quá ngưỡng', () => {
  const soda = byId('local-nuoc-ngot');
  const firstSoda = createLogEntry(soda, 330, 'trua');
  const secondPreview = scaleNutrients(soda, 330);

  const portionWarnings = getPortionIntakeWarnings({
    food: soda,
    amount: 330,
    previewCalories: secondPreview.calories,
    todaySummaryCalories: firstSoda.calories,
    targetCalories: 2000,
    todayEntries: [firstSoda],
  });
  assert.ok(
    portionWarnings.some((w) => w.id === 'cap-sugary_drink' && w.level === 'limit'),
    'Expected cap warning when logging a 2nd soda',
  );

  const fried1 = createLogEntry(byId('local-ga-ran'), 150, 'trua');
  const fried2 = createLogEntry(byId('local-khoai-tay-chien'), 120, 'toi');
  const soda2 = createLogEntry(soda, 330, 'phu');
  const entries = [firstSoda, soda2, fried1, fried2];

  const dailyWarnings = summarizeDailyIntakeWarnings({
    entries,
    summary: {
      calories: entries.reduce((s, e) => s + e.calories, 0),
      protein: 40,
      carbs: 140,
      fat: 75,
      fiber: 4,
    },
    macroTargets: { protein: 120, carbs: 220, fat: 60, fiber: 25 },
  });

  assert.ok(dailyWarnings.some((w) => w.id === 'daily-sugary-drink' && w.level === 'limit'));
  assert.ok(dailyWarnings.some((w) => w.id === 'daily-fast-food' && w.level === 'limit'));
  assert.ok(dailyWarnings.some((w) => w.id === 'daily-fat-over'));
});
