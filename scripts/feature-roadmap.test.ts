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
import {
  detectHolidayForDate,
  findNearestHoliday,
  getSeasonalContext,
  recipeMatchesWeatherMood,
  solarToLunar,
  VIETNAMESE_HOLIDAYS,
} from '../src/utils/vnCalendar';
import {
  incrementHomeMealCount,
  recordMarketTripSpend,
  toggleSpend,
  recordRescuedPantryItems,
  summarizeMonthlyFinance,
} from '../src/services/kitchenFinance';
import {
  castPollVote,
  collectCombinedFamilyAllergens,
  createDefaultFamilyState,
  familyDisplay,
  createDinnerPoll,
  getPollWinner,
  replacePollOption,
} from '../src/services/familyKitchen';
import { translateDishTitleToVi } from '../src/utils/recipeLocalization';
import {
  collectShoppingItemsFromPlans,
  generateDailyMealPlan,
  generateWeeklyMealPlan,
  getPlanRescuedExpiringItems,
  isDinnerCarriedOverToNextLunch,
  toggleCarryOverDinnerToNextLunch,
} from '../src/utils/mealRandomizer';
import { estimateRecipeFiberGrams, updateLogEntryAmount } from '../src/services/foodApi';
import { addDaysToIsoDate, extendExpiryDate } from '../src/utils/pantry';
import {
  extractRecipeCookware,
  extractStepCookware,
  extractStepIngredients,
  getRecipeKeyIngredientsPreview,
  recipeHasDislike,
  recipeMatchesPracticalTag,
} from '../src/utils/cookingHelpers';
import {
  formatKitchenMeasure,
  groupShoppingItemsByRecipe,
  removeOriginFromString,
} from '../src/utils/shopping';
import { applyTastePresetsToRecipe } from '../src/utils/recipeCustomization';
import {
  computeRecipeGoalMatch,
  estimateRecipeGlycemicIndex,
} from '../src/utils/recipeNutritionInsights';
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

test('Vietnamese lunar and solar holidays detect accurately and match recipes across all 8 holidays', () => {
  assert.equal(detectHolidayForDate(new Date(2026, 11, 24))?.id, 'giang_sinh');
  assert.equal(detectHolidayForDate(new Date(2026, 2, 8))?.id, 'ngay_le_yeu_thuong');
  assert.equal(detectHolidayForDate(new Date(2026, 9, 20))?.id, 'ngay_le_yeu_thuong');
  assert.equal(detectHolidayForDate(new Date(2026, 8, 2))?.id, 'ngay_le_sum_hop');
  assert.equal(detectHolidayForDate(new Date(2027, 0, 1))?.id, 'tet_duong_lich');
  // 14/02/2026 rơi vào 27 tháng Chạp nên ưu tiên Tết Nguyên Đán
  assert.equal(detectHolidayForDate(new Date(2026, 1, 14))?.id, 'tet_nguyen_dan');
  // 06/02/2027 là Mùng 1 Tết Nguyên Đán (Đinh Mùi)
  assert.equal(detectHolidayForDate(new Date(2027, 1, 6))?.id, 'tet_nguyen_dan');

  const upcoming = findNearestHoliday(new Date(2026, 11, 14), 14);
  assert.equal(upcoming?.holiday.id, 'giang_sinh');
  assert.ok(upcoming && upcoming.daysUntil > 0 && upcoming.daysUntil <= 14);

  const christmasCtx = getSeasonalContext(new Date(2026, 11, 24));
  assert.equal(christmasCtx.activeHoliday?.id, 'giang_sinh');
  assert.equal(christmasCtx.recommendedMood, 'holiday:giang_sinh');

  for (const holiday of VIETNAMESE_HOLIDAYS) {
    const matches = INITIAL_RECIPES.filter((r) => recipeMatchesWeatherMood(r, holiday.mood));
    assert.ok(
      matches.length >= 5,
      `Expected >= 5 recipes matching holiday ${holiday.id}, got ${matches.length}`,
    );
  }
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
  assert.match(store.spendRecords[0].note!, /Thịt ba chỉ 500 g/);
  const id = store.spendRecords[0].id;
  const ambiguous = { ...store, spendRecords: [...store.spendRecords, ...store.spendRecords] };
  assert.equal(toggleSpend(ambiguous, id), ambiguous);
  const voided = toggleSpend(store, id);
  const cancelled = summarizeMonthlyFinance(voided, now);
  assert.equal(summarizeMonthlyFinance(toggleSpend(voided, id), now).totalSpentVnd, 100000);
  assert.equal(cancelled.totalSpentVnd, 0);
  assert.equal(cancelled.byAisle.meat, 0);
  assert.equal(cancelled.rescuedCount, 1);
  assert.equal(summary.rescuedCount, 1);
  assert.ok(summary.rescuedSavingsVnd > 0);
  assert.equal(summary.homeMealsCount, 1);
  assert.equal(summary.estimatedEatingOutSavingsVnd, 45000);
});

test('family labels follow language without mutating legacy or custom names', () => {
  const state = createDefaultFamilyState({ name: 'Khách Ghé Thăm' });
  const en = familyDisplay(state, 'en');
  assert.equal(en.householdName, "Guest's Kitchen");
  assert.equal(en.members[0].roleLabel, 'Kitchen Host');
  assert.equal(familyDisplay(state, 'vi').householdName, 'Bếp nhà Khách Ghé Thăm');
  state.householdName = 'Bếp nhà Lan';
  state.members[0].roleLabel = 'Bếp trưởng';
  assert.deepEqual(familyDisplay(state, 'en').householdName, state.householdName);
  assert.equal(familyDisplay(state, 'en').members[0].roleLabel, 'Bếp trưởng');
});

test('familyKitchen aggregates allergens and tallies dinner poll votes', () => {
  const fam = createDefaultFamilyState({ name: 'Lan', dietaryProfile: undefined });
  fam.members.push({ id: 'm2', name: 'Bố', roleLabel: 'Bố', allergens: ['seafood'] });
  fam.members.push({ id: 'm3', name: 'Bé', roleLabel: 'Con', allergens: ['nuts'] });
  assert.deepEqual(collectCombinedFamilyAllergens(fam).sort(), ['nuts', 'seafood']);

  let poll = createDinnerPoll(INITIAL_RECIPES.slice(0, 3));
  assert.equal(getPollWinner(poll), null);
  poll = castPollVote(poll, poll.options[1].recipeId, 'member-owner');
  poll = castPollVote(poll, poll.options[0].recipeId, 'm2');
  assert.equal(getPollWinner(poll), null);
  assert.equal(getPollWinner(replacePollOption(poll, 0, INITIAL_RECIPES[5]))?.recipeId, poll.options[1].recipeId);
  const removed = poll.options.map(o => ({ ...o, voterIds: o.voterIds.filter(id => id !== 'm2') }));
  assert.equal(getPollWinner({ ...poll, options: removed })?.recipeId, poll.options[1].recipeId);
  poll = castPollVote(poll, poll.options[1].recipeId, 'm2');
  assert.equal(getPollWinner(poll)?.recipeId, poll.options[1].recipeId);

  const swapped = replacePollOption(poll, 0, INITIAL_RECIPES[5]);
  assert.equal(swapped.options[0].recipeId, INITIAL_RECIPES[5].id);
  assert.equal(swapped.options[0].voterIds.length, 0);
  assert.equal(swapped.options[1].voterIds.length, 2);

  const localizedSpiral = translateDishTitleToVi('Vietnamese Prawn Spiralized Rolls');
  assert.ok(!/spiralized|rolls/i.test(localizedSpiral), `Unexpected raw English in "${localizedSpiral}"`);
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

test('cook-once eat-twice carries dinner main to next lunch without duplicate shopping items', () => {
  const week = generateWeeklyMealPlan(INITIAL_RECIPES, {
    cuisine: 'vietnam',
    targetCalories: 1700,
  });
  const mondayDinner = week.days.mon.dinner.man;
  assert.ok(mondayDinner);

  const carried = toggleCarryOverDinnerToNextLunch(week, 'mon');
  assert.equal(carried.carriedOver, true);
  assert.equal(carried.nextDayKey, 'tue');
  assert.equal(carried.nextWeek.days.tue.lunch.man?.id, mondayDinner.id);
  assert.equal(carried.nextWeek.days.tue.slotStates?.['lunch.man'], 'leftover');
  assert.ok(carried.nextWeek.days.tue.pinnedSlots?.includes('lunch.man'));
  assert.equal(isDinnerCarriedOverToNextLunch(carried.nextWeek, 'mon'), true);

  // Grocery list for Tuesday skips leftover lunch.man so ingredients are not double-bought
  const tueItemsWithoutCarry = collectShoppingItemsFromPlans([
    {
      ...carried.nextWeek.days.tue,
      slotStates: {},
    },
  ]);
  const tueItemsWithCarry = collectShoppingItemsFromPlans([carried.nextWeek.days.tue]);
  assert.ok(tueItemsWithCarry.length <= tueItemsWithoutCarry.length);

  // Toggling off restores normal state
  const undone = toggleCarryOverDinnerToNextLunch(carried.nextWeek, 'mon');
  assert.equal(undone.carriedOver, false);
  assert.equal(isDinnerCarriedOverToNextLunch(undone.nextWeek, 'mon'), false);
});

test('generateDailyMealPlan prioritizes expiring fridge ingredients when requested', () => {
  const soonDate = addDaysToIsoDate(1);
  const pantry = [
    {
      id: 'exp-1',
      name: 'Thịt ba chỉ',
      quantity: '500 g',
      aisle: 'meat' as const,
      zone: 'fridge' as const,
      expiresAt: soonDate,
      addedAt: new Date().toISOString(),
    },
    {
      id: 'exp-2',
      name: 'Rau muống',
      quantity: '1 bó',
      aisle: 'vegetable' as const,
      zone: 'fridge' as const,
      expiresAt: soonDate,
      addedAt: new Date().toISOString(),
    },
  ];

  const rescuePlan = generateDailyMealPlan(INITIAL_RECIPES, {
    cuisine: 'vietnam',
    targetCalories: 1750,
    prioritizeExpiringPantry: pantry,
  });
  const rescued = getPlanRescuedExpiringItems(rescuePlan, pantry);
  assert.ok(rescued.length >= 1, 'Expected meal plan to rescue at least 1 expiring pantry ingredient');
});

test('extractStepIngredients and extractRecipeCookware detect per-step ingredients and kitchen tools accurately', () => {
  const sampleRecipe = INITIAL_RECIPES[0];
  assert.ok(sampleRecipe);
  const cookware = extractRecipeCookware(sampleRecipe);
  assert.ok(cookware.length >= 1, 'Expected at least 1 cookware item for a recipe');

  const stepMatched = extractStepIngredients(
    {
      stepNumber: 1,
      instruction: 'Phi thơm tỏi băm trên chảo nóng rồi cho thịt ba chỉ và nước mắm vào đảo săn.',
      instructionEn: 'Saute garlic in a hot skillet, then add pork belly and fish sauce.',
    },
    [
      { name: 'Thịt ba chỉ', amount: '500', unit: 'g', aisle: 'meat' },
      { name: 'Nước mắm', amount: '2', unit: 'muỗng canh', aisle: 'spice' },
      { name: 'Tỏi', amount: '3', unit: 'tép', aisle: 'vegetable' },
      { name: 'Dưa leo', amount: '1', unit: 'quả', aisle: 'vegetable' },
    ]
  );
  const names = stepMatched.map((i) => i.name);
  assert.ok(names.includes('Thịt ba chỉ'));
  assert.ok(names.includes('Nước mắm'));
  assert.ok(names.includes('Tỏi'));
  assert.ok(!names.includes('Dưa leo'));

  const stepTools = extractStepCookware({
    stepNumber: 1,
    instruction: 'Cắt miếng vừa ăn, ướp trong tô lớn rồi áp chảo vàng đều.',
    instructionEn: 'Cut into bite pieces, marinate in a mixing bowl then pan-sear.',
  });
  const toolIds = stepTools.map((t) => t.id);
  assert.ok(toolIds.includes('knife_board'));
  assert.ok(toolIds.includes('mixing_bowl'));
  assert.ok(toolIds.includes('pan'));
});

test('groupShoppingItemsByRecipe groups shared items cleanly and removeOriginFromString preserves remaining dishes', () => {
  const groups = groupShoppingItemsByRecipe([
    {
      id: 's1',
      name: 'Cà chua',
      quantity: '4 quả',
      aisle: 'vegetable',
      checked: false,
      recipeOrigin: 'Canh chua cá lóc, Sườn xào chua ngọt',
    },
    {
      id: 's2',
      name: 'Sườn non',
      quantity: '500 g',
      aisle: 'meat',
      checked: false,
      recipeOrigin: 'Sườn xào chua ngọt',
    },
    {
      id: 's3',
      name: 'Bánh mì',
      quantity: '2 ổ',
      aisle: 'pantry',
      checked: false,
    },
  ]);

  assert.equal(groups.length, 3);
  const suonGroup = groups.find((g) => g.origin === 'Sườn xào chua ngọt');
  assert.ok(suonGroup);
  assert.equal(suonGroup.items.length, 2);
  assert.equal(groups[groups.length - 1].isFallback, true);

  const remaining = removeOriginFromString('Canh chua cá lóc, Sườn xào chua ngọt', 'Sườn xào chua ngọt');
  assert.equal(remaining, 'Canh chua cá lóc');
});

test('formatKitchenMeasure converts metric units to natural Vietnamese household measures', () => {
  assert.equal(formatKitchenMeasure('30', 'ml', 'Nước mắm', 'vi').text, '~2 muỗng canh');
  assert.equal(formatKitchenMeasure('10', 'g', 'Đường trắng', 'vi').text, '~2 thìa cà phê');
  assert.equal(formatKitchenMeasure('200', 'ml', 'Nước dừa tươi', 'vi').text, '~1 chén');
  assert.equal(formatKitchenMeasure('500', 'g', 'Thịt ba chỉ', 'vi').text, '~5 lạng');
  assert.equal(formatKitchenMeasure('2', 'quả', 'Cà chua', 'vi').converted, false);
});

test('dislikes filter, practical home-cooking tags, and key ingredient preview work cleanly', () => {
  const thitKho = INITIAL_RECIPES.find((r) => r.id === 'thit-kho-tau') ?? INITIAL_RECIPES[0];
  const canhKhoQua = INITIAL_RECIPES.find((r) => r.id === 'canh-kho-qua-nhoi-thit');
  assert.ok(thitKho);

  if (canhKhoQua) {
    assert.equal(recipeHasDislike(canhKhoQua, 'bitter_melon'), true);
    assert.equal(recipeHasDislike(thitKho, 'bitter_melon'), false);
  }
  assert.equal(recipeHasDislike(thitKho, 'nước dừa'), true);
  assert.equal(recipeHasDislike(thitKho, 'mắm tôm'), false);

  assert.equal(recipeMatchesPracticalTag(thitKho, 'lunchbox'), true);
  assert.equal(recipeMatchesPracticalTag(thitKho, 'reheat_friendly'), true);
  assert.equal(recipeMatchesPracticalTag(thitKho, 'freezable'), true);

  const previewVi = getRecipeKeyIngredientsPreview(thitKho, 'vi', 4);
  assert.ok(previewVi.length >= 3 && previewVi.length <= 4);
  assert.ok(!previewVi.some((item) => item.toLowerCase() === 'muối'));
});

test('applyTastePresetsToRecipe adjusts oil, sugar, salt, spice, and plant-based swaps deterministically', () => {
  const base = [
    { name: 'Thịt ba chỉ', amount: '500', unit: 'g', aisle: 'meat' as const },
    { name: 'Dầu ăn', amount: '2', unit: 'muỗng canh', aisle: 'spice' as const },
    { name: 'Đường trắng', amount: '2', unit: 'muỗng canh', aisle: 'spice' as const },
    { name: 'Nước mắm', amount: '4', unit: 'muỗng canh', aisle: 'spice' as const },
    { name: 'Ớt hiểm', amount: '2', unit: 'quả', aisle: 'vegetable' as const },
  ];

  const adjusted = applyTastePresetsToRecipe(
    base,
    500,
    ['less_oil', 'less_sugar', 'less_salt', 'no_spicy', 'plant_swap'],
    'vi'
  );

  assert.equal(adjusted.ingredients.some((i) => i.name.includes('Ớt')), false);
  assert.equal(adjusted.ingredients.some((i) => i.name.includes('Đậu phụ')), true);
  assert.equal(adjusted.ingredients.some((i) => i.name.includes('Nước mắm chay')), true);
  assert.equal(adjusted.ingredients.find((i) => i.name.includes('Đường'))?.amount, '1');
  assert.equal(adjusted.ingredients.find((i) => i.name.includes('Nước mắm chay'))?.amount, '3');
  assert.ok(adjusted.calories < 500);
  assert.equal(adjusted.summaryLabels.length, 5);
});

test('estimateRecipeGlycemicIndex and computeRecipeGoalMatch score GI bands and personal goals accurately', () => {
  const lowCarbChicken = INITIAL_RECIPES.find((r) => r.id === 'uc-ga-ap-chao-tieu-chanh') ?? INITIAL_RECIPES[0];
  const giLow = estimateRecipeGlycemicIndex(lowCarbChicken);
  assert.equal(giLow.level, 'low');

  const highCarbDessert = {
    ...lowCarbChicken,
    id: 'test-sweet-che',
    title: 'Chè đậu xanh đường phèn',
    category: 'trang_mieng' as const,
    calories: 420,
    protein: 6,
    carbs: 78,
    fat: 8,
    ingredients: [
      { name: 'Đường trắng', amount: '80', unit: 'g', aisle: 'spice' as const },
      { name: 'Gạo nếp', amount: '100', unit: 'g', aisle: 'pantry' as const },
    ],
  };
  const giHigh = estimateRecipeGlycemicIndex(highCarbDessert);
  assert.equal(giHigh.level, 'high');

  const loseFitChicken = computeRecipeGoalMatch(lowCarbChicken, {
    goal: 'lose',
    targetDailyCalories: 1500,
    bmi: 26,
  });
  const loseFitDessert = computeRecipeGoalMatch(highCarbDessert, {
    goal: 'lose',
    targetDailyCalories: 1500,
    bmi: 26,
  });
  assert.ok(loseFitChicken.percent > loseFitDessert.percent);
  assert.ok(loseFitChicken.percent >= 45 && loseFitChicken.percent <= 98);
});
