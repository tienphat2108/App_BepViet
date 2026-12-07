import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_RECIPES } from '../src/data/recipes';
import { WEEKLY_CHALLENGE_POOL } from '../src/data/gamification';
import { INITIAL_USER } from '../src/services/storage';
import {
  evaluateAutoBadges,
  recordDailyKitchenActivity,
  selectWeeklyChallenges,
} from '../src/utils/gamificationSync';
import { parseRawRecipeText } from '../src/utils/recipeImporter';
import { buildMultiDishTimeline } from '../src/utils/mealTimeline';
import { getSeasonalContext, solarToLunar } from '../src/utils/vnCalendar';
import {
  incrementHomeMealCount,
  recordMarketTripSpend,
  recordRescuedPantryItems,
  summarizeMonthlyFinance,
} from '../src/services/kitchenFinance';
import {
  castPollVote,
  collectCombinedFamilyAllergens,
  createDefaultFamilyState,
  createDinnerPoll,
  getPollWinner,
} from '../src/services/familyKitchen';
import { collectShoppingItemsFromPlans, generateDailyMealPlan } from '../src/utils/mealRandomizer';
import { estimateRecipeFiberGrams, updateLogEntryAmount } from '../src/services/foodApi';
import { extendExpiryDate } from '../src/utils/pantry';
import { generateChatbotReply } from '../src/services/chatbotEngine';
import type { User } from '../src/types';
import type { KitchenFinanceStore } from '../src/services/kitchenFinance';

test('expanded authentic Vietnamese catalog has >= 35 VN dishes with zero fake likes', () => {
  const vnDishes = INITIAL_RECIPES.filter((r) => r.countryCode === 'VN' && !r.source);
  assert.ok(vnDishes.length >= 35, `Expected >= 35 built-in VN dishes, got ${vnDishes.length}`);
  for (const dish of vnDishes) {
    assert.equal(dish.likesCount, 0);
    assert.ok(dish.ingredients.length >= 3);
    assert.ok(dish.steps.length >= 2);
  }
});

test('live kitchen streak increments daily and uses 1 free weekly Streak Freeze on 1-day gap', () => {
  const day1 = new Date('2026-12-07T10:00:00');
  const day2 = new Date('2026-12-08T10:00:00');
  const day4 = new Date('2026-12-10T10:00:00'); // Missed day3 (gap = 2)

  let u: User = { ...INITIAL_USER, id: 'u1', email: 'u1@example.test', streakDays: 0 };
  const r1 = recordDailyKitchenActivity(u, day1);
  assert.equal(r1.user.streakDays, 1);
  assert.equal(r1.freezeUsed, false);

  const r2 = recordDailyKitchenActivity(r1.user, day2);
  assert.equal(r2.user.streakDays, 2);

  const r4 = recordDailyKitchenActivity(r2.user, day4);
  assert.equal(r4.freezeUsed, true);
  assert.equal(r4.user.streakDays, 3);
  assert.equal(r4.user.streakFreezeAvailable, 0);
});

test('evaluateAutoBadges unlocks novice, smart-shopper and master-chef automatically', () => {
  const u: User = {
    ...INITIAL_USER,
    dishesCookedCount: 16,
    streakDays: 7,
    shoppingTripsCompleted: 3,
    unlockedBadgeIds: [],
  };
  const res = evaluateAutoBadges(u);
  assert.ok(res.user.unlockedBadgeIds.includes('badge-novice'));
  assert.ok(res.user.unlockedBadgeIds.includes('badge-streak-7'));
  assert.ok(res.user.unlockedBadgeIds.includes('badge-master-chef'));
  assert.ok(res.user.unlockedBadgeIds.includes('badge-smart-shopper'));
});

test('selectWeeklyChallenges picks 3 rotating missions with valid daysRemaining', () => {
  const monday = new Date('2026-12-07T09:00:00');
  const picked = selectWeeklyChallenges(WEEKLY_CHALLENGE_POOL, monday);
  assert.equal(picked.length, 3);
  for (const ch of picked) {
    assert.ok(ch.daysRemaining >= 1 && ch.daysRemaining <= 7);
  }
});

test('parseRawRecipeText extracts structured ingredients, aisles, and step timers', () => {
  const raw = `Gà kho gừng nhà làm
Khẩu phần 4 người
Nguyên liệu:
- 500g thịt gà ta
- 2 thìa canh nước mắm
- 30g gừng tươi
Cách làm:
1. Ướp thịt gà trong 15 phút cho thấm.
2. Kho lửa nhỏ 20 phút đến khi nước sánh.`;

  const parsed = parseRawRecipeText(raw);
  assert.equal(parsed.title, 'Gà kho gừng nhà làm');
  assert.equal(parsed.servings, 4);
  assert.equal(parsed.ingredients.length, 3);
  assert.equal(parsed.ingredients[0].aisle, 'meat');
  assert.equal(parsed.ingredients[1].aisle, 'spice');
  assert.equal(parsed.steps[0].timerSeconds, 900);
  assert.equal(parsed.steps[1].timerSeconds, 1200);
});

test('buildMultiDishTimeline merges shared prep and saves cooking time for a 3-dish meal', () => {
  const man = INITIAL_RECIPES.find((r) => r.category === 'man')!;
  const canh = INITIAL_RECIPES.find((r) => r.category === 'canh')!;
  const xao = INITIAL_RECIPES.find((r) => r.category === 'xao')!;
  const timeline = buildMultiDishTimeline([man, canh, xao]);
  assert.equal(timeline.dishes.length, 3);
  assert.ok(timeline.phases.length >= 6);
  assert.ok(timeline.totalParallelMinutes < timeline.totalSequentialMinutes);
  assert.ok(timeline.savedMinutes > 0);
});

test('Vietnamese lunar calendar and seasonal context produce valid lunar dates offline', () => {
  const lunar = solarToLunar(new Date(2026, 11, 7));
  assert.ok(lunar.day >= 1 && lunar.day <= 30);
  assert.ok(lunar.month >= 1 && lunar.month <= 12);
  const ctx = getSeasonalContext(new Date(2026, 11, 7));
  assert.ok(ctx.seasonalProduceVi.length >= 4);
});

test('collectShoppingItemsFromPlans scales by householdSize and subtracts pantry items', () => {
  const plan = generateDailyMealPlan(INITIAL_RECIPES, { cuisine: 'vietnam', targetCalories: 1700 });
  const rawList = collectShoppingItemsFromPlans([plan]);
  const subtracted = collectShoppingItemsFromPlans([plan], {
    householdSize: 4,
    pantryItems: rawList.slice(0, 3).map((i) => ({ name: i.name })),
    assumeBasicStaples: true,
  });
  assert.ok(subtracted.length < rawList.length);
});

test('kitchenFinance summarizes market spend, rescued food value, and home-meal savings', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  let store: KitchenFinanceStore = {
    monthlyBudgetVnd: 4000000,
    spendRecords: [],
    rescuedRecords: [],
    homeMealsCookedByMonth: {},
  };
  store = recordMarketTripSpend(
    store,
    [
      { id: '1', name: 'Thịt ba chỉ', quantity: '500 g', aisle: 'meat', checked: true, actualPriceVnd: 85000 },
      { id: '2', name: 'Rau muống', quantity: '1 bó', aisle: 'vegetable', checked: true, actualPriceVnd: 15000 },
    ],
    now
  );
  store = recordRescuedPantryItems(
    store,
    [{ name: 'Cà chua', quantity: '300 g', aisle: 'vegetable' }],
    'Đậu phụ sốt cà chua',
    now
  );
  store = incrementHomeMealCount(store, now);
  const summary = summarizeMonthlyFinance(store, now);
  assert.equal(summary.totalSpentVnd, 100000);
  assert.equal(summary.rescuedCount, 1);
  assert.ok(summary.rescuedSavingsVnd > 0);
  assert.equal(summary.homeMealsCount, 1);
  assert.equal(summary.estimatedEatingOutSavingsVnd, 45000);
});

test('familyKitchen aggregates allergens and tallies dinner poll votes', () => {
  const fam = createDefaultFamilyState({ name: 'Lan', dietaryProfile: undefined });
  fam.members.push({ id: 'm2', name: 'Bố', roleLabel: 'Bố', allergens: ['seafood'] });
  fam.members.push({ id: 'm3', name: 'Bé', roleLabel: 'Con', allergens: ['nuts'] });
  assert.deepEqual(collectCombinedFamilyAllergens(fam).sort(), ['nuts', 'seafood']);

  let poll = createDinnerPoll(INITIAL_RECIPES.slice(0, 3));
  poll = castPollVote(poll, poll.options[1].recipeId, 'member-owner');
  poll = castPollVote(poll, poll.options[1].recipeId, 'm2');
  assert.equal(getPollWinner(poll)?.recipeId, poll.options[1].recipeId);
});

test('recipe fiber estimation, inline log adjustment, expiry extension, and live context chatbot work', () => {
  const soup = INITIAL_RECIPES.find((r) => r.category === 'canh')!;
  assert.ok(estimateRecipeFiberGrams(soup) > 0);

  const adjusted = updateLogEntryAmount(
    {
      id: 'l1',
      foodId: 'f1',
      name: 'Cơm trắng',
      meal: 'trua',
      amount: 100,
      unit: 'g',
      calories: 130,
      protein: 2.7,
      carbs: 28,
      fat: 0.3,
      fiber: 0.4,
      loggedAt: new Date().toISOString(),
      source: 'local',
    },
    150,
    'toi'
  );
  assert.equal(adjusted.calories, 195);
  assert.equal(adjusted.meal, 'toi');

  // extendExpiryDate extends from future expiry instead of shrinking it
  const extended = extendExpiryDate('2026-12-20', 3, new Date('2026-12-07T00:00:00'));
  assert.equal(extended, '2026-12-23');

  const reply = generateChatbotReply('Hôm nay mình uống đủ nước chưa?', {
    language: 'vi',
    recipes: INITIAL_RECIPES,
    todayWaterMl: 1000,
    waterTargetMl: 2000,
  });
  assert.equal(reply.matchedId, 'ctx-live-water');
  assert.equal(reply.action?.type, 'add_water');
});
