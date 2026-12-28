import React, { useEffect, useMemo, useState } from 'react';
import type { Language, MealCombo, Recipe, UserHealthProfile } from '../types';
import {
  calculateHealthMetrics,
  getExerciseAdvice,
  suggestBodyTypeMeals,
  type AutoMealDishSlot,
} from '../utils/nutrition';

export type BodyStateKey = 'underweight' | 'normal' | 'overweight';

interface BodyTypeGuideSectionProps {
  gender: 'male' | 'female';
  age: number;
  weight: number;
  height: number;
  activity: UserHealthProfile['activityLevel'];
  currentBmi: number;
  recipes: Recipe[];
  completedDays: string[];
  onToggleWorkoutDay: (dayVi: string) => void;
  onApplyCombo: (combo: MealCombo) => void;
  onAddComboToShopping: (combo: MealCombo) => void;
  isComboApplied?: (combo: MealCombo) => boolean;
  isComboShopped?: (combo: MealCombo) => boolean;
  onSelectRecipe?: (recipe: Recipe) => void;
  onApplyGoal?: (goal: UserHealthProfile['goal']) => void;
  language: Language;
}

interface BodyGuideMeta {
  key: BodyStateKey;
  goal: UserHealthProfile['goal'];
  tabVi: string;
  tabEn: string;
  bmiRangeVi: string;
  bmiRangeEn: string;
  headlineVi: string;
  headlineEn: string;
  summaryVi: string;
  summaryEn: string;
  eatingRulesVi: string[];
  eatingRulesEn: string[];
  trainingFocusVi: string;
  trainingFocusEn: string;
}

const BODY_GUIDES: Record<BodyStateKey, BodyGuideMeta> = {
  underweight: {
    key: 'underweight',
    goal: 'gain',
    tabVi: 'Gầy - Tăng cân',
    tabEn: 'Underweight - Gain',
    bmiRangeVi: 'BMI < 18.5',
    bmiRangeEn: 'BMI < 18.5',
    headlineVi: 'Phác đồ ăn uống & tập luyện tăng cân lành mạnh (tăng cơ, không tích mỡ bụng)',
    headlineEn: 'Healthy weight-gain meal & training plan (lean muscle focus)',
    summaryVi: 'Ăn thặng dư 300 - 400 kcal/ngày trên mức TDEE, chia 3 bữa chính đầy đặn và 1 - 2 bữa phụ giàu đạm, kết hợp tập kháng lực 4 buổi/tuần.',
    summaryEn: 'Eat 300-400 kcal above TDEE across 3 full meals plus 1-2 protein-rich snacks, paired with 4 weekly strength sessions.',
    eatingRulesVi: [
      'Không bỏ bữa sáng: ăn đủ tinh bột tốt (cơm, phở, yến mạch) và đạm (thịt, cá, trứng, sữa).',
      'Tăng khẩu phần cơm mỗi bữa lên 1,5 - 2 chén kèm món mặn giàu đạm và chất béo tốt (cá béo, trứng, đậu phộng).',
      'Bổ sung 1 - 2 bữa phụ lúc 15h hoặc sau tập: sữa chua + chuối, sinh tố yến mạch hoặc sữa tươi + các loại hạt.',
      'Ưu tiên bổ sung đạm trong vòng 1 - 2 giờ sau buổi tập lực và ngủ đủ 8 tiếng để cơ phát triển.',
    ],
    eatingRulesEn: [
      'Never skip breakfast: include complex carbs (rice, pho, oats) and quality protein (meat, fish, eggs, dairy).',
      'Increase rice portions to 1.5-2 bowls per meal with protein-rich mains and healthy fats (fatty fish, eggs, nuts).',
      'Add 1-2 afternoon or post-workout snacks: yogurt with banana, oat smoothie, or milk with nuts.',
      'Eat protein within 1-2 hours after strength training and sleep 8 hours for muscle recovery.',
    ],
    trainingFocusVi: 'Tập trung 4 buổi thể lực (squat, chống đẩy, chèo tạ/dây kháng lực, đẩy vai), hạn chế cardio nặng để không đốt mất calo tăng cân.',
    trainingFocusEn: 'Focus on 4 strength sessions weekly (squats, push-ups, rows, presses) and keep cardio light to preserve the calorie surplus.',
  },
  normal: {
    key: 'normal',
    goal: 'maintain',
    tabVi: 'Vừa - Giữ cân',
    tabEn: 'Normal - Maintain',
    bmiRangeVi: 'BMI 18.5 - 22.9',
    bmiRangeEn: 'BMI 18.5 - 22.9',
    headlineVi: 'Phác đồ ăn uống & tập luyện giữ cân ổn định, săn chắc lâu dài',
    headlineEn: 'Balanced meal & training plan to maintain weight and stay toned',
    summaryVi: 'Ăn sát mức tiêu hao năng lượng TDEE mỗi ngày, cân đối 1/2 đĩa rau xanh - 1/4 đạm nạc - 1/4 tinh bột và duy trì ít nhất 150 - 200 phút vận động/tuần.',
    summaryEn: 'Eat close to daily TDEE with a balanced plate (half vegetables, quarter lean protein, quarter carbs) and 150-200 active minutes per week.',
    eatingRulesVi: [
      'Duy trì đều đặn 3 bữa chính mỗi ngày (sáng - trưa - tối), tránh nhịn ăn rồi ăn bù vào ban đêm.',
      'Mỗi bữa cơm nhà chuẩn gồm 1 món mặn vừa dầu mỡ + 1 bát canh rau + 1 món rau xào/luộc + 1 - 1,5 chén cơm.',
      'Giữ đạm ổn định (~1,4 - 1,6g/kg cân nặng) để giữ khối cơ và giúp no lâu.',
      'Hạn chế nước ngọt, trà sữa và đồ ăn vặt siêu chế biến; cân kiểm tra 1 lần/tuần vào sáng sớm.',
    ],
    eatingRulesEn: [
      'Keep 3 regular meals daily (breakfast, lunch, dinner) and avoid skipping meals then overeating at night.',
      'Build balanced home plates: 1 moderate-oil main, 1 vegetable soup, 1 greens dish, and 1-1.5 bowls of rice.',
      'Keep protein steady (~1.4-1.6 g/kg) to preserve lean mass and stay full.',
      'Limit sugary drinks and ultra-processed snacks; check weight once a week in the morning.',
    ],
    trainingFocusVi: 'Kết hợp đều 3 buổi thể lực toàn thân + 3 buổi cardio vừa (đi bộ nhanh, chạy nhẹ, bơi, cầu lông) và 1 ngày nghỉ phục hồi.',
    trainingFocusEn: 'Balance 3 full-body strength sessions + 3 moderate cardio days (brisk walk, easy jog, swim, badminton) and 1 full rest day.',
  },
  overweight: {
    key: 'overweight',
    goal: 'lose',
    tabVi: 'Thừa cân / Béo phì - Giảm cân',
    tabEn: 'Overweight / Obese - Lose',
    bmiRangeVi: 'BMI >= 23',
    bmiRangeEn: 'BMI >= 23',
    headlineVi: 'Phác đồ ăn uống & tập luyện giảm mỡ an toàn, bền vững (giữ cơ, bảo vệ khớp)',
    headlineEn: 'Safe, sustainable fat-loss meal & training plan (muscle-sparing, joint-safe)',
    summaryVi: 'Tạo mức thâm hụt an toàn 350 - 500 kcal/ngày dưới TDEE, tăng rau xanh và đạm nạc, giảm tinh bột tinh chế và tập đều 200 - 250 phút/tuần.',
    summaryEn: 'Maintain a safe 350-500 kcal daily deficit below TDEE with high fiber and lean protein, lighter starches, and 200-250 active minutes/week.',
    eatingRulesVi: [
      'Ăn theo thứ tự khoa học: uống 1 ly nước trước bữa 15 phút -> ăn canh & rau trước -> ăn đạm (cá, ức gà, trứng, đậu hũ) -> ăn cơm sau cùng.',
      'Giảm cơm trắng xuống 0,5 - 1 chén/bữa hoặc thay một phần bằng khoai lang, gạo lứt; ưu tiên hấp, luộc, nướng, áp chảo ít dầu.',
      'Cắt hoàn toàn nước ngọt có gas, trà sữa, bánh kẹo và đồ chiên ngập dầu; bữa phụ chỉ dùng trái cây ít ngọt (ổi, bưởi, dưa leo).',
      'Không nhịn ăn cực đoan dưới 1.200 kcal/ngày để tránh mất cơ và tụt chuyển hóa.',
    ],
    eatingRulesEn: [
      'Follow meal order: drink a glass of water 15 min before eating -> soup & vegetables first -> lean protein -> rice last.',
      'Trim white rice to 0.5-1 bowl per meal or swap part with sweet potato/brown rice; prefer steaming, boiling, or light pan-searing.',
      'Cut sugary soda, milk tea, sweets, and deep-fried foods; pick low-sugar fruits (guava, pomelo, cucumber) if hungry.',
      'Avoid extreme fasting below 1,200 kcal/day to protect muscle mass and metabolic rate.',
    ],
    trainingFocusVi: 'Ưu tiên đi bộ nhanh, đạp xe, bơi lội ít chấn động khớp kết hợp 2 buổi thể lực nhẹ để đốt mỡ mà vẫn giữ chắc khối cơ.',
    trainingFocusEn: 'Prioritize brisk walking, cycling, or swimming to protect joints alongside 2 light strength sessions to preserve lean muscle.',
  },
};

export function resolveBodyStateFromBmi(bmi: number): BodyStateKey {
  if (bmi < 18.5) return 'underweight';
  if (bmi >= 23) return 'overweight';
  return 'normal';
}

export const BodyTypeGuideSection: React.FC<BodyTypeGuideSectionProps> = ({
  gender,
  age,
  weight,
  height,
  activity,
  currentBmi,
  recipes,
  completedDays,
  onToggleWorkoutDay,
  onApplyCombo,
  onAddComboToShopping,
  isComboApplied,
  isComboShopped,
  onSelectRecipe,
  onApplyGoal,
  language,
}) => {
  const isEn = language === 'en';
  const locale = isEn ? 'en-US' : 'vi-VN';
  const detectedState = resolveBodyStateFromBmi(currentBmi);
  const [selectedState, setSelectedState] = useState<BodyStateKey>(detectedState);

  useEffect(() => {
    setSelectedState(detectedState);
  }, [detectedState]);

  const guide = BODY_GUIDES[selectedState];
  const simulatedBmi =
    selectedState === detectedState
      ? currentBmi
      : selectedState === 'underweight'
        ? 17.5
        : selectedState === 'normal'
          ? 21.0
          : Math.max(25.5, currentBmi);

  const metricsForGuide = useMemo(
    () => calculateHealthMetrics(gender, age, weight, height, activity, guide.goal, { pace: 'steady' }),
    [gender, age, weight, height, activity, guide.goal]
  );

  const mealSuggestion = useMemo(
    () =>
      suggestBodyTypeMeals(
        {
          bmi: simulatedBmi,
          targetDailyCalories: metricsForGuide.targetDailyCalories,
          calorieDelta: metricsForGuide.calorieDelta,
        },
        guide.goal,
        recipes
      ),
    [simulatedBmi, metricsForGuide.targetDailyCalories, metricsForGuide.calorieDelta, guide.goal, recipes]
  );

  const exercisePlan = useMemo(
    () => getExerciseAdvice(simulatedBmi, guide.goal),
    [simulatedBmi, guide.goal]
  );

  const recipeById = useMemo(
    () => new Map(recipes.map((r) => [r.id, r])),
    [recipes]
  );

  const guideCombo: MealCombo | null = useMemo(() => {
    if (!mealSuggestion) return null;
    return {
      id: `body-guide-${selectedState}`,
      titleVi: `Thực đơn chuẩn: ${guide.tabVi}`,
      titleEn: `Standard plan: ${guide.tabEn}`,
      descriptionVi: guide.summaryVi,
      descriptionEn: guide.summaryEn,
      totalCalories: mealSuggestion.totalCalories,
      breakfastDishId: mealSuggestion.breakfast.dishId,
      lunchManDishId: mealSuggestion.lunch.main.dishId,
      lunchCanhDishId: mealSuggestion.lunch.soup.dishId,
      lunchXaoDishId: mealSuggestion.lunch.veg.dishId,
      dinnerManDishId: mealSuggestion.dinner.main.dishId,
      dinnerCanhDishId: mealSuggestion.dinner.soup.dishId,
      dinnerXaoDishId: mealSuggestion.dinner.veg.dishId,
      highlightVi: guide.tabVi,
      highlightEn: guide.tabEn,
    };
  }, [mealSuggestion, selectedState, guide]);

  const formatRice = (bowls: number) => {
    if (bowls <= 0) return isEn ? 'No white rice' : 'Không ăn cơm trắng';
    const text = Number.isInteger(bowls) ? String(bowls) : bowls.toFixed(1).replace('.', isEn ? '.' : ',');
    return isEn ? `${text} bowl(s) rice` : `${text} chén cơm`;
  };

  const renderDishRow = (slot: AutoMealDishSlot, slotLabel: string) => {
    const dish = recipeById.get(slot.dishId);
    if (!dish) return null;
    return (
      <button
        key={`${slotLabel}-${dish.id}`}
        type="button"
        onClick={() => onSelectRecipe?.(dish)}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 dark:hover:bg-stone-800 text-left transition-colors"
      >
        <div className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            {slotLabel}
          </span>
          <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
            {isEn ? dish.titleEn || dish.title : dish.title}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
          {slot.calories} kcal
        </span>
      </button>
    );
  };

  const workoutTypeLabel = (type: 'cardio' | 'strength' | 'recovery') => {
    if (type === 'cardio') return isEn ? 'Cardio' : 'Tim mạch';
    if (type === 'strength') return isEn ? 'Strength' : 'Thể lực';
    return isEn ? 'Recovery' : 'Phục hồi';
  };

  return (
    <section
      aria-label={isEn ? 'Standard meals and exercise by body type' : 'Đề xuất bữa ăn và lịch tập chuẩn theo thể trạng'}
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-5"
    >
      {/* Header + 3 Body-Type Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-50">
              {isEn
                ? 'Standard Meal & Exercise Guide by Body Type'
                : 'Đề Xuất Bữa Ăn Chuẩn & Lịch Tập Thể Dục Theo Thể Trạng'}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700">
              {isEn
                ? `Your BMI: ${currentBmi} (${BODY_GUIDES[detectedState].tabEn})`
                : `BMI của bạn: ${currentBmi} (${BODY_GUIDES[detectedState].tabVi})`}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
            {isEn
              ? 'Compare exact eating rules, daily meal menus, and 7-day exercise plans for underweight, normal, and overweight/obese body types.'
              : 'Xem rõ cách ăn để tăng cân (người gầy), giữ cân (người vừa) hoặc giảm cân (thừa cân/béo phì) kèm thực đơn mẫu và lịch tập 7 ngày.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={isEn ? 'Select body type guide' : 'Chọn thể trạng'}
          className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl shrink-0"
        >
          {(['underweight', 'normal', 'overweight'] as BodyStateKey[]).map((key) => {
            const meta = BODY_GUIDES[key];
            const active = selectedState === key;
            const isMine = detectedState === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedState(key)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors text-center ${
                  active
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                    : 'text-stone-700 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700/60'
                }`}
              >
                <span className="block">{isEn ? meta.tabEn : meta.tabVi}</span>
                <span className={`block text-[10px] mt-0.5 ${active ? 'opacity-80' : 'text-stone-500 dark:text-stone-400'}`}>
                  {isEn ? meta.bmiRangeEn : meta.bmiRangeVi}
                  {isMine ? (isEn ? ' (You)' : ' (Bạn)') : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Body-Type Overview Strip */}
      <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            {isEn ? guide.headlineEn : guide.headlineVi}
          </h4>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            {isEn ? guide.summaryEn : guide.summaryVi}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs tabular-nums">
            <span className="text-stone-500 dark:text-stone-400">{isEn ? 'Target: ' : 'Mục tiêu: '}</span>
            <strong className="text-stone-900 dark:text-stone-100">
              {metricsForGuide.targetDailyCalories.toLocaleString(locale)} kcal/{isEn ? 'day' : 'ngày'}
            </strong>
          </div>
          {onApplyGoal && (
            <button
              type="button"
              onClick={() => onApplyGoal(guide.goal)}
              className="min-h-11 sm:min-h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-semibold transition-colors"
            >
              {isEn ? 'Use this goal' : 'Chọn mục tiêu này'}
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Layout: Standard Meals + 7-Day Exercise Plan */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Column 1: Standard Meal Rules + Sample Menu (7 cols) */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              {isEn ? 'How to eat for this body type' : 'Nguyên tắc ăn uống chuẩn'}
            </h4>
            <ul className="space-y-1.5">
              {(isEn ? guide.eatingRulesEn : guide.eatingRulesVi).map((rule, idx) => (
                <li key={idx} className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed flex items-start gap-2">
                  <span className="font-bold text-stone-900 dark:text-stone-100 shrink-0">{idx + 1}.</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          {mealSuggestion && guideCombo && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {isEn ? 'Suggested Standard Daily Menu' : 'Bữa Ăn Mẫu Chuẩn Trong Ngày'}
                  </h4>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    {isEn
                      ? `Total ~${mealSuggestion.totalCalories.toLocaleString(locale)} kcal - Protein ${mealSuggestion.proteinGrams}g - Carbs ${mealSuggestion.carbGrams}g - Fat ${mealSuggestion.fatGrams}g`
                      : `Tổng ~${mealSuggestion.totalCalories.toLocaleString(locale)} kcal - Đạm ${mealSuggestion.proteinGrams}g - Tinh bột ${mealSuggestion.carbGrams}g - Béo ${mealSuggestion.fatGrams}g`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onApplyCombo(guideCombo)}
                    className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                  >
                    {isComboApplied?.(guideCombo)
                      ? isEn ? 'Applied to today' : 'Đã áp dụng thực đơn'
                      : isEn ? 'Apply this menu' : 'Áp dụng thực đơn này'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(isComboShopped?.(guideCombo))}
                    onClick={() => onAddComboToShopping(guideCombo)}
                    className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    {isComboShopped?.(guideCombo)
                      ? isEn ? 'Added to grocery' : 'Đã gom đi chợ'
                      : isEn ? 'Add to grocery' : 'Gom đi chợ'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Breakfast */}
                <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-800 dark:text-stone-200">
                      {isEn ? 'Breakfast' : 'Bữa Sáng'}
                    </span>
                    <span className="text-stone-500 tabular-nums">{mealSuggestion.breakfast.calories} kcal</span>
                  </div>
                  {renderDishRow(mealSuggestion.breakfast, isEn ? 'Breakfast dish' : 'Món sáng')}
                </div>

                {/* Snacks */}
                <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-800 dark:text-stone-200">
                      {isEn ? 'Snacks' : 'Bữa Phụ'}
                    </span>
                    <span className="text-stone-500 tabular-nums">
                      {mealSuggestion.snacks.reduce((sum, s) => sum + s.calories, 0)} kcal
                    </span>
                  </div>
                  {mealSuggestion.snacks.length > 0 ? (
                    <div className="space-y-1.5">
                      {mealSuggestion.snacks.map((snack, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 text-xs px-2 py-1 rounded-lg bg-stone-50 dark:bg-stone-800/70">
                          <span className="text-stone-800 dark:text-stone-200 font-medium">
                            {isEn ? snack.labelEn : snack.labelVi}
                          </span>
                          <span className="text-stone-500 tabular-nums shrink-0">{snack.calories} kcal</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {isEn
                        ? 'Optional: low-sugar fruit (guava, pomelo) if hungry.'
                        : 'Tùy chọn: ổi, bưởi hoặc dưa leo nếu đói giữa buổi.'}
                    </p>
                  )}
                </div>

                {/* Lunch */}
                <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-800 dark:text-stone-200">
                      {isEn ? 'Lunch' : 'Bữa Trưa'}
                    </span>
                    <span className="text-stone-500 tabular-nums">{mealSuggestion.lunch.calories} kcal</span>
                  </div>
                  <div className="space-y-1.5">
                    {renderDishRow(mealSuggestion.lunch.main, isEn ? 'Main' : 'Món mặn')}
                    {renderDishRow(mealSuggestion.lunch.soup, isEn ? 'Soup' : 'Món canh')}
                    {renderDishRow(mealSuggestion.lunch.veg, isEn ? 'Greens' : 'Món rau')}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 pt-1 border-t border-stone-100 dark:border-stone-800">
                    {isEn ? 'Rice portion: ' : 'Khẩu phần cơm: '}
                    <strong className="text-stone-800 dark:text-stone-200">{formatRice(mealSuggestion.lunch.riceBowls)}</strong>
                  </p>
                </div>

                {/* Dinner */}
                <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-800 dark:text-stone-200">
                      {isEn ? 'Dinner' : 'Bữa Tối'}
                    </span>
                    <span className="text-stone-500 tabular-nums">{mealSuggestion.dinner.calories} kcal</span>
                  </div>
                  <div className="space-y-1.5">
                    {renderDishRow(mealSuggestion.dinner.main, isEn ? 'Main' : 'Món mặn')}
                    {renderDishRow(mealSuggestion.dinner.soup, isEn ? 'Soup' : 'Món canh')}
                    {renderDishRow(mealSuggestion.dinner.veg, isEn ? 'Greens' : 'Món rau')}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 pt-1 border-t border-stone-100 dark:border-stone-800">
                    {isEn ? 'Rice portion: ' : 'Khẩu phần cơm: '}
                    <strong className="text-stone-800 dark:text-stone-200">{formatRice(mealSuggestion.dinner.riceBowls)}</strong>
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Column 2: Tailored 7-Day Exercise Schedule (5 cols) */}
        <div className="xl:col-span-5 rounded-xl border border-stone-200 dark:border-stone-800 p-4 space-y-3.5 flex flex-col">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {isEn ? '7-Day Exercise Schedule' : 'Lịch Tập Thể Dục 7 Ngày'}
              </h4>
              <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                {completedDays.length}/7 {isEn ? 'done' : 'buổi'}
              </span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              {isEn ? guide.trainingFocusEn : guide.trainingFocusVi}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-lg bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/70">
              <span className="block text-[10px] text-stone-500">{isEn ? 'Weekly' : 'Mỗi tuần'}</span>
              <strong className="text-xs text-stone-900 dark:text-stone-100 tabular-nums">
                {exercisePlan.weeklyMinutesGoal} {isEn ? 'min' : 'phút'}
              </strong>
            </div>
            <div className="p-2 rounded-lg bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/70">
              <span className="block text-[10px] text-stone-500">{isEn ? 'Steps/day' : 'Bước/ngày'}</span>
              <strong className="text-xs text-stone-900 dark:text-stone-100 tabular-nums">
                {exercisePlan.dailyStepGoal.toLocaleString(locale)}
              </strong>
            </div>
            <div className="p-2 rounded-lg bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/70">
              <span className="block text-[10px] text-stone-500">{isEn ? 'Burn/day' : 'Đốt/buổi'}</span>
              <strong className="text-xs text-stone-900 dark:text-stone-100 tabular-nums">
                ~{exercisePlan.calorieBurnGoal} kcal
              </strong>
            </div>
          </div>

          {exercisePlan.isLowImpact && (
            <p className="text-[11px] px-3 py-2 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700">
              {isEn
                ? 'Joint-protection mode (BMI >= 28): flat walking, cycling, swimming, and chair/wall strength without jumping.'
                : 'Chế độ bảo vệ khớp (BMI >= 28): ưu tiên đi bộ mặt phẳng, đạp xe, bơi lội và bài tập không nhảy.'}
            </p>
          )}

          <div className="space-y-2 flex-1">
            {exercisePlan.weeklySchedule.map((day) => {
              const isDone = completedDays.includes(day.dayVi);
              return (
                <div
                  key={day.dayVi}
                  className={`p-2.5 rounded-xl border transition-colors flex items-start justify-between gap-2.5 ${
                    isDone
                      ? 'bg-stone-100 dark:bg-stone-800/80 border-stone-400 dark:border-stone-600'
                      : 'bg-stone-50/70 dark:bg-stone-800/30 border-stone-200 dark:border-stone-800'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        {isEn ? day.dayEn : day.dayVi}
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-stone-700 text-stone-700 dark:text-stone-200">
                        {workoutTypeLabel(day.type)}
                      </span>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                        {isEn ? day.durationEn : day.durationVi}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                      {isEn ? day.activityEn : day.activityVi}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleWorkoutDay(day.dayVi)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold shrink-0 transition-colors ${
                      isDone
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {isDone ? (isEn ? 'Done' : 'Đã tập') : (isEn ? 'Check' : 'Điểm danh')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
