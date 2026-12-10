import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateHealthMetrics,
  getExerciseAdvice,
  getNutritionStrategy,
  getRecommendedGoalForBmi,
  getRecommendedTargetWeightForHeight,
  suggestBodyTypeMeals,
} from '../src/utils/nutrition';
import type { Recipe } from '../src/types';

const countStrength = (bmi: number, goal: 'lose' | 'maintain' | 'gain') =>
  getExerciseAdvice(bmi, goal).weeklySchedule.filter((day) => day.type === 'strength').length;

test('BMI >= 28 always uses the joint-friendly week', () => {
  for (const goal of ['lose', 'maintain', 'gain'] as const) {
    const advice = getExerciseAdvice(31, goal);
    assert.equal(advice.isLowImpact, true);
    assert.equal(advice.weeklySchedule.length, 7);
    assert.equal(advice.weeklyMinutesGoal, goal === 'gain' ? 150 : 200);
    assert.equal(advice.dailyStepGoal, goal === 'gain' ? 6000 : 7000);
    assert.match(advice.weeklySchedule[0].activityVi, /mặt phẳng/);
    assert.match(advice.weeklySchedule[0].activityEn, /flat walking/i);
    assert.equal(countStrength(31, goal), 2);
    for (const day of advice.weeklySchedule) {
      assert.doesNotMatch(day.activityVi, /chạy bộ|nhảy dây|HIIT nhảy/i);
      assert.doesNotMatch(day.activityEn, /running|jump rope|jumping HIIT/i);
    }
    assert.match(advice.workoutSummaryVi, /BMI 31\.0 \(≥ 28\)/);
  }
});

test('low-impact summaries stay goal-specific', () => {
  assert.match(getExerciseAdvice(31, 'lose').workoutSummaryVi, /Giảm mỡ/);
  assert.match(getExerciseAdvice(31, 'maintain').workoutSummaryVi, /Giữ cân/);
  assert.match(getExerciseAdvice(31, 'gain').workoutSummaryVi, /thặng dư nhỏ 5-10%/);
});

test('overweight and healthy users keep the standard fat-loss week', () => {
  const overweight = getExerciseAdvice(24, 'lose');
  assert.equal(overweight.isLowImpact, false);
  assert.equal(overweight.weeklyMinutesGoal, 250);
  assert.equal(overweight.dailyStepGoal, 9000);
  assert.match(overweight.workoutSummaryVi, /thừa cân/);

  const healthy = getExerciseAdvice(21, 'lose');
  assert.equal(healthy.isLowImpact, false);
  assert.match(healthy.workoutSummaryVi, /khỏe mạnh/);
});

test('weight-gain training keeps four strength sessions and light cardio', () => {
  const normal = getExerciseAdvice(20, 'gain');
  assert.equal(normal.isLowImpact, false);
  assert.equal(countStrength(20, 'gain'), 4);
  assert.equal(normal.weeklyMinutesGoal, 150);
  assert.equal(normal.dailyStepGoal, 6000);

  const underweight = getExerciseAdvice(17.5, 'gain');
  assert.match(underweight.workoutSummaryVi, /nhẹ cân/);
  assert.match(underweight.workoutSummaryVi, /thặng dư 10-15%/);
});

test('nutrition strategy matches body type and goal', () => {
  const obeseLoss = getNutritionStrategy(31, 'lose');
  assert.equal(obeseLoss.labelVi, 'Béo phì · Giảm cân');
  assert.equal(obeseLoss.tone, 'rose');
  assert.equal(obeseLoss.rulesVi.length, 4);
  assert.ok(obeseLoss.rulesVi.some((rule) => rule.includes('2,0 g/kg')));

  const overweightLoss = getNutritionStrategy(24, 'lose');
  assert.equal(overweightLoss.labelVi, 'Thừa cân · Giảm cân');
  assert.equal(overweightLoss.tone, 'amber');

  const underweightGain = getNutritionStrategy(17.5, 'gain');
  assert.equal(underweightGain.labelVi, 'Nhẹ cân · Tăng cân lành mạnh');
  assert.equal(underweightGain.tone, 'sky');
  assert.ok(underweightGain.rulesVi.some((rule) => rule.includes('1,6-1,8 g/kg')));

  const underweightLose = getNutritionStrategy(17.5, 'lose');
  assert.match(underweightLose.labelVi, /Không nên giảm cân/);

  const obeseGain = getNutritionStrategy(31, 'gain');
  assert.equal(obeseGain.labelVi, 'Béo phì · Tăng cơ, không tăng mỡ');
  assert.ok(obeseGain.rulesVi.some((rule) => rule.includes('5-10%')));

  const overweightMaintain = getNutritionStrategy(24, 'maintain');
  assert.equal(overweightMaintain.labelVi, 'Thừa cân · Giữ cân');

  const balanced = getNutritionStrategy(21, 'maintain');
  assert.equal(balanced.labelVi, 'Cân đối · Giữ cân');
  assert.equal(balanced.tone, 'emerald');
});

test('macro allocation stays inside clinical caps for obese and underweight profiles', () => {
  const obese = calculateHealthMetrics('male', 35, 95, 170, 'light', 'lose', { pace: 'steady' });
  assert.ok(obese.bmi >= 28);
  assert.equal(obese.exerciseAdvice.isLowImpact, true);
  assert.ok(obese.calorieDelta < 0);
  assert.ok(obese.macroCalories.protein <= obese.targetDailyCalories * 0.35);
  assert.ok(obese.macroCalories.fat <= obese.targetDailyCalories * 0.35);
  assert.ok(obese.macroCalories.protein + obese.macroCalories.carbs + obese.macroCalories.fat <= obese.targetDailyCalories + 4);
  assert.ok(obese.targetDailyCalories >= obese.safeFloor);

  const underweight = calculateHealthMetrics('female', 22, 44, 165, 'light', 'gain', { pace: 'steady' });
  assert.ok(underweight.bmi < 18.5);
  assert.ok(underweight.calorieDelta > 0);
  assert.equal(underweight.exerciseAdvice.isLowImpact, false);
  assert.equal(countStrength(underweight.bmi, 'gain'), 4);
  assert.ok(underweight.macroCalories.protein <= underweight.targetDailyCalories * 0.35);

  const maintain = calculateHealthMetrics('female', 30, 55, 160, 'moderate', 'maintain');
  assert.equal(maintain.calorieDelta, 0);
  assert.equal(maintain.exerciseAdvice.weeklyMinutesGoal, 200);
});

const localDish = (
  id: string,
  title: string,
  category: Recipe['category'],
  mealTime: Recipe['mealTime'],
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
): Recipe =>
  ({
    id,
    title,
    titleEn: title,
    category,
    mealTime,
    calories,
    protein,
    carbs,
    fat,
    countryCode: 'VN',
  }) as unknown as Recipe;

const LOCAL_CATALOG: Recipe[] = [
  localDish('pho-bo-ha-noi', 'Phở bò', 'sang', 'sang', 450, 32, 58, 9),
  localDish('dau-phu-sot-ca-chua', 'Đậu hũ sốt cà', 'chay', 'trua', 195, 15, 10, 11),
  localDish('thit-kho-tau', 'Thịt kho tàu', 'man', 'trua', 485, 28, 8, 38),
  localDish('bo-luc-lac-xao-khoai', 'Bò lúc lắc', 'man', 'trua', 390, 34, 11, 22),
  localDish('suon-xao-chua-ngot', 'Sườn xào chua ngọt', 'man', 'toi', 420, 26, 18, 26),
  localDish('uc-ga-ap-chao-tieu-chanh', 'Ức gà áp chảo', 'man', 'trua', 210, 38, 4, 4),
  localDish('ca-hap-gung-hanh', 'Cá hấp gừng hành', 'man', 'toi', 185, 30, 5, 3),
  localDish('muc-xao-can-toi-tay', 'Mực xào cần tỏi tây', 'xao', 'toi', 165, 21, 7, 5),
  localDish('canh-chua-ca-loc', 'Canh chua cá lóc', 'canh', 'trua', 180, 22, 12, 4),
  localDish('canh-nga-nau-chua', 'Canh ngao chua', 'canh', 'toi', 120, 14, 8, 2),
  localDish('canh-kho-qua-nhoi-thit', 'Canh khổ qua', 'canh', 'trua', 160, 18, 9, 6),
  localDish('canh-bi-dao-tom-thit', 'Canh bí đao', 'canh', 'trua', 115, 15, 8, 2),
  localDish('rau-muong-xao-toi', 'Rau muống xào tỏi', 'xao', 'trua', 95, 3, 6, 6),
  localDish('salad-rau-mam-trung', 'Salad rau mầm trứng', 'xao', 'toi', 145, 11, 12, 5),
  localDish('che-buoi-an-giang', 'Chè bưởi', 'trang_mieng', 'toi', 220, 4, 42, 6),
];

const fatShare = (calories: number, fat: number) => (fat * 9) / Math.max(1, calories);

test('auto menu for obese weight loss picks lean dishes, caps rice and fits the target', () => {
  const metrics = calculateHealthMetrics('male', 35, 95, 170, 'light', 'lose', { pace: 'steady' });
  const plan = suggestBodyTypeMeals(metrics, 'lose', LOCAL_CATALOG);
  assert.ok(plan);
  assert.equal(plan.band, 'obese');
  assert.match(plan.strategyLabelVi, /Béo phì/);
  assert.ok(Math.abs(plan.gapCalories) <= plan.targetCalories * 0.1);
  assert.notEqual(plan.lunch.main.dishId, plan.dinner.main.dishId);
  const lunchMain = LOCAL_CATALOG.find((dish) => dish.id === plan.lunch.main.dishId);
  const dinnerMain = LOCAL_CATALOG.find((dish) => dish.id === plan.dinner.main.dishId);
  assert.ok(lunchMain && dinnerMain);
  assert.ok(fatShare(lunchMain.calories, lunchMain.fat) <= 0.35);
  assert.ok(fatShare(dinnerMain.calories, dinnerMain.fat) <= 0.35);
  assert.ok(plan.lunch.riceBowls <= 1.5);
  assert.ok(plan.dinner.riceBowls <= 1.5);
  assert.equal(plan.reasonsVi.length, 3);
  assert.match(plan.reasonsVi[0], /thâm hụt/i);
});

test('auto menu for underweight gain adds rice, snacks and a surplus', () => {
  const metrics = calculateHealthMetrics('female', 22, 44, 165, 'light', 'gain', { pace: 'steady' });
  const plan = suggestBodyTypeMeals(metrics, 'gain', LOCAL_CATALOG);
  assert.ok(plan);
  assert.equal(plan.band, 'underweight');
  assert.match(plan.strategyLabelVi, /Nhẹ cân/);
  assert.ok(plan.riceBowls >= 1);
  assert.ok(plan.snacks.length >= 1);
  assert.ok(Math.abs(plan.gapCalories) <= plan.targetCalories * 0.1);
  assert.ok(plan.reasonsVi.some((reason) => /thặng dư/i.test(reason)));
  assert.ok(plan.proteinGrams > 0 && plan.carbGrams > 0 && plan.fatGrams > 0);
});

test('auto menu handles a low 1200 kcal target without negative rice', () => {
  const plan = suggestBodyTypeMeals({ bmi: 32, targetDailyCalories: 1200, calorieDelta: -400 }, 'lose', LOCAL_CATALOG);
  assert.ok(plan);
  assert.equal(plan.breakfast.dishId, 'dau-phu-sot-ca-chua');
  assert.ok(plan.lunch.riceBowls >= 0);
  assert.ok(plan.dinner.riceBowls >= 0);
  assert.ok(plan.totalCalories <= 1200 * 1.1);
  for (const snack of plan.snacks) assert.ok(snack.calories > 0);
});

test('auto menu for overweight maintenance keeps rice moderate and weight stable', () => {
  const metrics = calculateHealthMetrics('female', 30, 63, 160, 'light', 'maintain');
  const plan = suggestBodyTypeMeals(metrics, 'maintain', LOCAL_CATALOG);
  assert.ok(plan);
  assert.equal(plan.band, 'overweight');
  assert.match(plan.strategyLabelVi, /Thừa cân · Giữ cân/);
  assert.ok(plan.lunch.riceBowls <= 2);
  assert.ok(Math.abs(plan.gapCalories) <= plan.targetCalories * 0.1);
  assert.match(plan.reasonsVi[0], /giữ cân/i);
});

test('auto menu returns null when the Vietnamese dish catalog is missing', () => {
  const foreignOnly = LOCAL_CATALOG.map((dish) => ({ ...dish, countryCode: 'IT' }));
  const plan = suggestBodyTypeMeals({ bmi: 24, targetDailyCalories: 1800, calorieDelta: 0 }, 'maintain', foreignOnly);
  assert.equal(plan, null);
});

test('BMI automatically recommends lose for overweight/obese, gain for underweight, and maintain for normal', () => {
  assert.equal(getRecommendedGoalForBmi(39.1), 'lose');
  assert.equal(getRecommendedGoalForBmi(23.0), 'lose');
  assert.equal(getRecommendedGoalForBmi(17.2), 'gain');
  assert.equal(getRecommendedGoalForBmi(20.5), 'maintain');

  assert.equal(getRecommendedTargetWeightForHeight(100, 160, 'lose'), 58.6);
  assert.equal(getRecommendedTargetWeightForHeight(42, 165, 'gain'), 50.4);
  assert.equal(getRecommendedTargetWeightForHeight(56, 165, 'maintain'), 56);
});
