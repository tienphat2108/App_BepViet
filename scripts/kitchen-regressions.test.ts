import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { matchesDietaryExclusions, recipeHasAllergen } from '../src/utils/cookingHelpers';
import { filterSavedPlan, generateDailyMealPlan, generateWeeklyMealPlan, collectShoppingItemsFromPlans } from '../src/utils/mealRandomizer';
import { buildMultiDishTimeline } from '../src/utils/mealTimeline';
import { findNearestHoliday } from '../src/utils/vnCalendar';
import { STORAGE_GUIDES } from '../src/utils/kitchenHandbook';
import { calculateHealthMetrics } from '../src/utils/nutrition';

const plain = { ...INITIAL_RECIPES[0], title: 'Cà tím', titleEn: 'Egg Plants', tags: [],
  description: 'Cà chua của nhà', descriptionEn: 'Tomatoes', steps: [],
  ingredients: [{ name: 'Cà tím', nameEn: 'Egg Plants', amount: '2', unit: '', aisle: 'vegetable' as const }] };

test('dị ứng kiểm cả tên, mô tả, gia vị, bước nấu và dữ liệu thiếu', () => {
  for (const key of ['eggs', 'seafood'] as const) assert.equal(recipeHasAllergen(plain, key), false);
  for (const title of ['Chả cua', 'Tôm giã', 'Prawns', 'Crab meat', 'Fish sauce', 'Cá hồi', 'nghêu', 'Mắm ruốc']) {
    assert.ok(matchesDietaryExclusions({ ...plain, title }, ['seafood']), title);
  }
  assert.ok(matchesDietaryExclusions({ ...plain, ingredients: [] }, ['seafood']));
  assert.ok(matchesDietaryExclusions({ ...plain, description: 'có tôm' }, ['seafood']));
  assert.ok(matchesDietaryExclusions({ ...plain, steps: [{ stepNumber: 1, instruction: 'Xào tôm', instructionEn: '' }] }, ['seafood']));
  assert.ok(recipeHasAllergen({ ...plain, title: 'Cà tím chiên trứng' }, 'eggs'));
});

test('món ghim cũ, thực đơn tuần và danh sách gộp đều loại hải sản', () => {
  const excluded = ['seafood'];
  const pool = INITIAL_RECIPES.filter(r => !matchesDietaryExclusions(r, excluded));
  const old = generateDailyMealPlan(INITIAL_RECIPES);
  old.breakfast = { ...plain, title: 'Bún Bò Huế Chả Cua' };
  old.pinnedSlots = ['breakfast'];
  const day = filterSavedPlan(old, excluded, pool);
  assert.deepEqual(day.pinnedSlots, []);
  assert.notEqual(day.breakfast?.title, old.breakfast.title);
  for (let i = 0; i < 4; i++) {
    const days = Object.values(generateWeeklyMealPlan(pool, {}).days);
    const items = collectShoppingItemsFromPlans(days, { householdSize: 3 });
    assert.ok(items.length);
    assert.ok(items.every(item => item.aisle !== 'seafood'));
  }
});

test('mốc nhắc và tổng thời gian kho, chiên nhiều chặng', () => {
  const dish = INITIAL_RECIPES.find(r => r.id === 'thit-kho-tau')!;
  const step = buildMultiDishTimeline([dish]).phases.find(p => p.instructionVi.includes('40 phút'))!;
  assert.equal(step.timerSeconds, 3300);
  assert.equal(step.reminders?.[0].atSeconds, 2400);
  assert.match(step.reminders![0].action, /trứng/);
  const fried = { ...plain, steps: [{ stepNumber: 1, instruction: 'Chiên 3-5 phút. Lật bánh chiên 4 phút. Mở nắp nấu 2 phút.', instructionEn: '' }] };
  const item = buildMultiDishTimeline([fried]).phases[0];
  assert.deepEqual(item.reminders?.map(r => r.atSeconds), [300, 540]);
  assert.equal(item.timerSeconds, 660);
  const periodic = { ...plain, steps: [{ stepNumber: 1, instruction: 'Ninh 1 giờ 30 phút, kiểm tra mỗi 15 phút.', instructionEn: '' }] };
  const phase = buildMultiDishTimeline([periodic]).phases[0];
  assert.equal(phase.timerSeconds, 5400);
  assert.equal(phase.reminders?.length || 0, 0);
});

test('đếm ngày theo lịch địa phương và qua năm', () => {
  for (const [day, expected] of [[19, 6], [24, 1], [25, 0], [30, 2], [31, 1]]) {
    assert.equal(findNearestHoliday(new Date(2026, 11, day, 23, 59))?.daysUntil, expected);
  }
  assert.equal(findNearestHoliday(new Date(2027, 0, 1))?.daysUntil, 0);
});

test('giữ cân ở hai phía ngưỡng BMI 25 và tách riêng bảo quản cơm', () => {
  for (const [kg, target] of [[63, 2056], [64, 2069]]) {
    assert.equal(calculateHealthMetrics('male', 28, kg, 160, 'light', 'maintain').targetDailyCalories, target);
  }
  assert.match(STORAGE_GUIDES.find(g => g.itemVi === 'Cơm đã nấu')!.fridgeVi, /24 giờ/);
  assert.match(STORAGE_GUIDES.find(g => g.itemVi === 'Món kho đã nấu')!.fridgeVi, /48 giờ/);
});
