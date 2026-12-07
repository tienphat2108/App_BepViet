import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  calculateDailyMealPlanCalories,
  collectShoppingItemsFromPlans,
  generateDailyMealPlan,
  generateWeeklyMealPlan,
  isVietnameseRecipe,
  pickReplacementRecipe,
  WEEKDAY_ORDER,
} from '../src/utils/mealRandomizer';

test('thực đơn mặc định ưu tiên 100% món Việt và bám sát TDEE 1676 kcal', () => {
  for (let i = 0; i < 10; i += 1) {
    const plan = generateDailyMealPlan(INITIAL_RECIPES, {
      targetCalories: 1676,
      cuisine: 'vietnam',
    });

    const dishes = [
      plan.breakfast,
      plan.lunch.man,
      plan.lunch.canh,
      plan.lunch.xao,
      plan.dinner.man,
      plan.dinner.canh,
      plan.dinner.xao,
    ].filter(Boolean);

    assert.equal(dishes.length, 7);
    for (const dish of dishes) {
      assert.equal(
        isVietnameseRecipe(dish!),
        true,
        `Kỳ vọng món Việt nhưng nhận được ${dish!.title} (${dish!.cuisineZone})`
      );
    }

    // Trưa và tối không lặp trùng món ở cùng vị trí
    assert.notEqual(plan.lunch.man?.id, plan.dinner.man?.id);
    assert.notEqual(plan.lunch.canh?.id, plan.dinner.canh?.id);
    assert.notEqual(plan.lunch.xao?.id, plan.dinner.xao?.id);

    const { total } = calculateDailyMealPlanCalories(plan);
    assert.ok(
      Math.abs(total - 1676) <= 150,
      `Tổng calo ${total} kcal lệch quá 150 kcal so với TDEE 1676 kcal`
    );
  }
});

test('chế độ mâm giảm cân giữ tổng calo thấp và hài hòa món Việt', () => {
  for (let i = 0; i < 5; i += 1) {
    const plan = generateDailyMealPlan(INITIAL_RECIPES, {
      targetCalories: 1676,
      cuisine: 'vietnam',
      leanMode: true,
    });
    const { total } = calculateDailyMealPlanCalories(plan);
    assert.ok(total <= 1550, `Mâm giảm cân ${total} kcal vượt ngưỡng 1550 kcal`);
  }
});

test('đổi 1 món giữ đúng gu cơm Việt và không trùng món cùng nhóm ở bữa còn lại', () => {
  const plan = generateDailyMealPlan(INITIAL_RECIPES, {
    targetCalories: 1676,
    cuisine: 'vietnam',
  });
  const replacement = pickReplacementRecipe(INITIAL_RECIPES, 'lunch.man', plan, {
    targetCalories: 1676,
    cuisine: 'vietnam',
  });
  assert.ok(replacement);
  assert.equal(isVietnameseRecipe(replacement), true);
  assert.notEqual(replacement.id, plan.lunch.man?.id);
  assert.notEqual(replacement.id, plan.dinner.man?.id);
});

test('ghim món giữ nguyên đúng món đã khóa khi đổi toàn bộ thực đơn', () => {
  const initial = generateDailyMealPlan(INITIAL_RECIPES, {
    targetCalories: 1676,
    cuisine: 'vietnam',
  });
  const pinnedLunchMan = initial.lunch.man;
  const pinnedDinnerCanh = initial.dinner.canh;
  assert.ok(pinnedLunchMan && pinnedDinnerCanh);

  const rerolled = generateDailyMealPlan(INITIAL_RECIPES, {
    targetCalories: 1676,
    cuisine: 'vietnam',
    pinnedSlots: ['lunch.man', 'dinner.canh'],
    previousPlan: initial,
  });

  assert.equal(rerolled.lunch.man?.id, pinnedLunchMan.id);
  assert.equal(rerolled.dinner.canh?.id, pinnedDinnerCanh.id);
  assert.deepEqual(rerolled.pinnedSlots?.sort(), ['dinner.canh', 'lunch.man']);
});

test('lập thực đơn 7 ngày T2 - CN đầy đủ và gom nguyên liệu cả tuần có cộng dồn', () => {
  const week = generateWeeklyMealPlan(INITIAL_RECIPES, {
    weekStartDate: '2026-11-30',
    targetCalories: 1676,
    cuisine: 'vietnam',
    diet: 'balanced',
  });

  assert.equal(Object.keys(week.days).length, 7);
  for (const day of WEEKDAY_ORDER) {
    const plan = week.days[day.key];
    assert.ok(plan.breakfast && plan.lunch.man && plan.dinner.man);
  }

  const allDayPlans = WEEKDAY_ORDER.map((d) => week.days[d.key]);
  const rawTotalIngredients = allDayPlans.reduce((sum, p) => {
    const dishes = [p.breakfast, p.lunch.man, p.lunch.canh, p.lunch.xao, p.dinner.man, p.dinner.canh, p.dinner.xao].filter(Boolean);
    return sum + dishes.reduce((acc, dish) => acc + dish!.ingredients.length, 0);
  }, 0);
  const consolidated = collectShoppingItemsFromPlans(allDayPlans);
  assert.ok(consolidated.length > 0);
  // Gom cả tuần phải gộp trùng ít hơn tổng thô rất nhiều
  assert.ok(consolidated.length < rawTotalIngredients);
});

test('các chế độ ăn Eat Clean, Low-Carb, Ăn chay, Cho bé, Tiết kiệm đều sinh thực đơn hợp lệ', () => {
  const diets = ['eat_clean', 'low_carb', 'vegetarian', 'kids', 'budget'] as const;
  for (const diet of diets) {
    const plan = generateDailyMealPlan(INITIAL_RECIPES, {
      targetCalories: 1676,
      cuisine: 'vietnam',
      diet,
    });
    assert.equal(plan.diet, diet);
    assert.ok(plan.breakfast && plan.lunch.man && plan.dinner.man);
  }
});
