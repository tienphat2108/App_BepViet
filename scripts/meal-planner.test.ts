import { matchesKitchenProfile, type KitchenFilters } from '../src/utils/cookingHelpers';
import { loadDailyMealPlan, loadWeeklyMealPlan, saveDailyMealPlan, saveWeeklyMealPlan } from '../src/services/storage';
import { localDateKey } from '../src/utils/localDate';
import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  pickDailyFeaturedRecipe,
  calculateDailyMealPlanCalories,
  filterSavedPlan,
  collectShoppingItemsFromPlans,
  generateDailyMealPlan,
  generateWeeklyMealPlan,
  isVietnameseRecipe,
  pickReplacementRecipe,
  WEEKDAY_ORDER,
} from '../src/utils/mealRandomizer';

test('budget planning never restores excluded fish through saved weeks and pins', () => {
  const previousWeek = generateWeeklyMealPlan(INITIAL_RECIPES, { diet: 'vegetarian' });
  const monday = previousWeek.days[WEEKDAY_ORDER[0].key];
  monday.breakfast = { ...INITIAL_RECIPES[0], id: 'excluded', ingredients: [
    { name: 'Cá tuyết muối', amount: '1', aisle: 'pantry', unit: 'g' },
  ] };
  monday.pinnedSlots = ['breakfast'];
  const tofu = { ...monday.breakfast, id: 'tofu', ingredients: [
    { ...monday.breakfast.ingredients[0], name: 'Đậu phụ' },
  ] };
  const repaired = filterSavedPlan(monday, [], [monday.breakfast, tofu]);
  assert.equal(repaired.breakfast?.id, 'tofu');
  assert.deepEqual(repaired.pinnedSlots, []);
  assert.equal(filterSavedPlan(monday, [], [monday.breakfast]).breakfast, null);
  const result = generateWeeklyMealPlan(INITIAL_RECIPES, {
    previousWeek, diet: 'vegetarian', weeklyBudgetVnd: 1, estimateWeekCost: w => w === previousWeek ? 1 : 100,
  });
  assert.notEqual(result.days[WEEKDAY_ORDER[0].key].breakfast?.id, 'excluded');
  monday.breakfast = { ...tofu, id: 'unknown', ingredients: [] };
  const daily = generateDailyMealPlan(INITIAL_RECIPES, { diet: 'vegetarian', previousPlan: monday });
  assert.notEqual(daily.breakfast?.id, 'unknown');
});

test('weekly optimization uses net basket cost and keeps a cheaper existing week', () => {
  const previousWeek = generateWeeklyMealPlan(INITIAL_RECIPES, { diet: 'low_carb' });
  const options = { diet: previousWeek.diet, previousWeek, weeklyBudgetVnd: 600000 };
  const feasible = generateWeeklyMealPlan(INITIAL_RECIPES, {
    ...options, estimateWeekCost: week => week === previousWeek ? 900000 : 550000,
  });
  assert.notEqual(feasible, previousWeek);
  assert.equal(feasible.diet, 'low_carb');
  const retained = generateWeeklyMealPlan(INITIAL_RECIPES, {
    ...options, estimateWeekCost: week => week === previousWeek ? 800000 : 950000,
  });
  assert.equal(retained, previousWeek);
  const improved = generateWeeklyMealPlan(INITIAL_RECIPES, {
    ...options, estimateWeekCost: week => {
      const changed = WEEKDAY_ORDER.filter(({ key }) => week.days[key] !== previousWeek.days[key]).length;
      return changed === 1 ? 590000 : changed === 0 ? 800000 : 950000;
    },
  });
  assert.equal(WEEKDAY_ORDER.filter(({ key }) => improved.days[key] !== previousWeek.days[key]).length, 1);
});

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

test('mâm có món ghim vượt ngưỡng vẫn giữ món khi không có phương án khác', () => {
  const old = generateDailyMealPlan(INITIAL_RECIPES);
  const pinned = { ...INITIAL_RECIPES[0], calories: 1700 };
  old.breakfast = pinned;
  const plan = generateDailyMealPlan(INITIAL_RECIPES, {
    leanMode: true, previousPlan: old, pinnedSlots: ['breakfast'], preferLowerCost: true,
  });
  assert.equal(plan.breakfast, pinned);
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
  const expired = { name: consolidated[0].name, expiresAt: "2000-01-01" };
  assert.deepEqual(collectShoppingItemsFromPlans(allDayPlans, { pantryItems: [expired] }).map(i => i.name), consolidated.map(i => i.name));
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

test('daily feature is stable across ordering, changes at midnight and covers the whole pool', () => {
  const pool = INITIAL_RECIPES.slice(0, 11);
  const picks = pool.map((_, i) => pickDailyFeaturedRecipe(pool, localDateKey(new Date(2026, 11, 31 + i)))?.id);
  assert.equal(new Set(picks).size, pool.length);
  assert.equal(pickDailyFeaturedRecipe([...pool].reverse(), '2026-12-31')?.id, picks[0]);
  assert.equal(pickDailyFeaturedRecipe([], '2026-12-31'), null);
});

test('profile checks ingredients, titles and steps and removes unsafe pins and weekly overrides', () => {
  const profile: KitchenFilters = { dislikedIngredients: ['shrimp_paste', 'offal', 'bitter_melon'],
    excludedAllergens: ['eggs'], kitchenAppliances: ['rice_cooker', 'no_oven'] };
  const dish = { ...INITIAL_RECIPES[0], title: 'Cơm', titleEn: 'Rice', description: '', descriptionEn: '',
    tags: [], ingredientKeys: [], ingredients: [{ name: 'Gạo', unit: 'g', amount: '100', aisle: 'pantry' as const }],
    steps: [{ stepNumber: 1, instruction: 'Nấu cơm', instructionEn: 'Cook rice' }] };
  assert.ok(matchesKitchenProfile(dish, profile));
  for (const title of ['Canh khổ qua', 'Mướp đắng', 'Bún mắm tôm', 'Lòng lợn', 'Cháo lòng', 'Phá lấu', 'Gan gà', 'Trứng chiên', 'Shrimp paste']) {
    assert.equal(matchesKitchenProfile({ ...dish, title }, profile), false, title);
  }
  assert.ok(!matchesKitchenProfile({ ...dish, title: 'Canh tôm' }, profile, ['seafood']));
  for (const instruction of ['Nêm mắm ruốc.', 'Preheat the oven', 'Bật lò nướng ở 180°C']) {
    assert.ok(!matchesKitchenProfile({ ...dish, steps: [{ ...dish.steps[0], instruction }] }, profile));
  }
  for (const instruction of ['Preheat a pan', 'Cook kidney beans in a Dutch oven', 'Cho vào lò vi sóng']) {
    assert.ok(matchesKitchenProfile({ ...dish, steps: [{ ...dish.steps[0], instruction }] }, profile));
  }
  const unsafe = { ...dish, id: 'offal', title: 'Nội tạng' };
  const old = generateDailyMealPlan([unsafe], '2026-12-28');
  old.breakfast = unsafe;
  old.pinnedSlots = ['breakfast'];
  const day = generateDailyMealPlan([unsafe], { previousPlan: old, profile });
  assert.equal(day.breakfast, null);
  assert.deepEqual(day.pinnedSlots, []);
  assert.equal(pickReplacementRecipe([unsafe], 'breakfast', day, { profile }), null);
  const week = generateWeeklyMealPlan([unsafe, dish], { profile, weekStartDate: old.date, todayPlanOverride: old });
  for (const d of Object.values(week.days)) {
    for (const r of [d.breakfast, ...Object.values(d.lunch), ...Object.values(d.dinner)]) assert.notEqual(r?.id, unsafe.id);
  }
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: store.get.bind(store), setItem: store.set.bind(store),
  } });
  saveDailyMealPlan({ ...old, date: '2001-01-01' });
  const today = loadDailyMealPlan([dish, unsafe], 1800, profile);
  assert.equal(today.date, localDateKey());
  saveDailyMealPlan({ ...old, date: today.date });
  assert.notEqual(loadDailyMealPlan([dish, unsafe], 1800, profile).breakfast?.id, unsafe.id);
  const stale = generateWeeklyMealPlan([unsafe]);
  stale.days.mon = old;
  saveWeeklyMealPlan(stale);
  assert.notEqual(loadWeeklyMealPlan([dish, unsafe], 1800, null, profile).days.mon.breakfast?.id, unsafe.id);
});
