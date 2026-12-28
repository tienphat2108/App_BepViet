import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { GUEST_USER } from '../src/services/storage';
import { buildMonthlyKitchenInsights } from '../src/utils/monthlyInsights';

test('buildMonthlyKitchenInsights aggregates cooking history, finance savings, wellness and atlas stamps', () => {
  const vnDish = INITIAL_RECIPES.find((r) => r.countryCode === 'VN')!;
  const jpDish = INITIAL_RECIPES.find((r) => r.countryCode === 'JP')!;
  const now = new Date('2026-12-14T10:00:00Z');

  const user = {
    ...GUEST_USER,
    streakDays: 9,
    dishesCookedCount: 12,
    cookingHistory: [
      { id: 'h1', recipeId: vnDish.id, recipeTitle: vnDish.title, category: vnDish.category, cookedAt: '2026-12-05T11:00:00Z', servings: 3, caloriesLogged: true },
      { id: 'h2', recipeId: vnDish.id, recipeTitle: vnDish.title, category: vnDish.category, cookedAt: '2026-12-10T18:00:00Z', servings: 3, caloriesLogged: true },
      { id: 'h3', recipeId: jpDish.id, recipeTitle: jpDish.title, category: jpDish.category, cookedAt: '2026-12-12T18:00:00Z', servings: 2, caloriesLogged: true },
    ],
  };

  const insights = buildMonthlyKitchenInsights({
    user,
    recipes: INITIAL_RECIPES,
    finance: {
      monthlyBudgetVnd: 5_000_000,
      spendRecords: [{ id: 's1', date: '2026-12-08', amountVnd: 450_000, itemCount: 8, byAisle: { meat: 300_000, vegetable: 150_000 } }],
      rescuedRecords: [{ id: 'r1', date: '2026-12-09', itemName: 'Cà chua', estimatedValueVnd: 25_000 }],
      homeMealsCookedByMonth: { '2026-12': 4 },
    },
    wellness: {
      waterByDate: { '2026-12-10': 2000, '2026-12-11': 2400 },
      weightByDate: {},
      habitsByDate: {},
      stepsByDate: {},
      workoutsByDate: { '2026-12-10': ['walk'], '2026-12-12': ['cardio'] },
    },
    now,
  });

  assert.equal(insights.monthKey, '2026-12');
  assert.equal(insights.mealsCookedThisMonth, 4);
  assert.equal(insights.totalSpentVnd, 450_000);
  assert.equal(insights.eatingOutSavingsVnd, 180_000);
  assert.equal(insights.rescuedCount, 1);
  assert.equal(insights.unlockedCountries, 2);
  assert.equal(insights.topDishes[0].recipeId, vnDish.id);
  assert.equal(insights.topDishes[0].count, 2);
  assert.equal(insights.avgDailyWaterMl, 2200);
  assert.equal(insights.workoutDaysThisMonth, 2);

  const weekInsights = buildMonthlyKitchenInsights({
    user,
    recipes: INITIAL_RECIPES,
    wellness: {
      waterByDate: {},
      weightByDate: {},
      habitsByDate: {},
      stepsByDate: {},
      workoutsByDate: { '2026-W50': ['T2', 'T4', 'T6'], '2026-W10': ['T2'],
        '2026-W53': ['Thứ Hai', 'T2', 'T6', 'CN'], '2026-12-28': ['walk'] },
    },
    now,
  });
  assert.equal(weekInsights.workoutDaysThisMonth, 4);
});
