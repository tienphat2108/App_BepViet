import { resolveLocalImage } from '../assets/images';
import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CustomSelect } from './ui/CustomSelect';
import {
  CheckCircle2,
  AlertTriangle,
  Eye,
  Info,
} from 'lucide-react';
import { prefersReducedMotion } from '../services/preferences';
import { UserHealthProfile, Language, Recipe, MealCombo, ShoppingItem, WeightChangePace, PortionPreset, DailyMealPlan } from '../types';
import { calculateHealthMetrics, comboTotalCalories, PACE_OPTIONS, GOAL_LABELS, getNutritionStrategy, GAIN_TRAINING_FOCUS, suggestBodyTypeMeals, getRecommendedGoalForBmi, getRecommendedTargetWeightForHeight } from '../utils/nutrition';
import { getTranslation } from '../utils/i18n';
import { estimateIngredientPriceVnd } from '../utils/shopping';
import { CalorieTracker } from './CalorieTracker';
import { BodyTypeGuideSection } from './BodyTypeGuideSection';
import { dateKey } from '../services/foodApi';
import { getIsoWeekKey } from '../utils/gamificationSync';
import {
  addDailySteps,
  computeHabitStreak,
  loadWellnessLog,
  saveWellnessLog,
  shiftDateKey,
  toggleHabitCheckIn,
  toggleWorkoutDay,
  type DailyWellnessData,
} from '../services/wellnessLog';

interface HealthCalculatorProps {
  healthProfile: UserHealthProfile;
  onUpdateProfile: (updated: UserHealthProfile) => void;
  recipes?: Recipe[];
  onApplyMealCombo?: (combo: MealCombo) => void;
  onSelectRecipe?: (recipe: Recipe) => void;
  onStartCooking?: (recipe: Recipe) => void;
  onAddIngredientsToShopping?: (items: ShoppingItem[]) => void;
  onSelectTab?: (tab: string) => void;
  onAddXP?: (xp: number, reason: string) => void;
  mealPlan?: DailyMealPlan;
  onKitchenActivity?: () => void;
  language: Language;
  portionPreset?: PortionPreset;
  calorieWarnPercent?: number;
  onOpenPrivacy?: () => void;
}

export const HealthCalculator: React.FC<HealthCalculatorProps> = ({
  healthProfile,
  onUpdateProfile,
  recipes = [],
  onApplyMealCombo,
  onSelectRecipe,
  onStartCooking,
  onAddIngredientsToShopping,
  onSelectTab,
  onAddXP,
  mealPlan,
  onKitchenActivity,
  language,
  portionPreset = 'auto',
  calorieWarnPercent = 100,
  onOpenPrivacy,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const locale = isEn ? 'en-US' : 'vi-VN';

  const [gender, setGender] = useState<'male' | 'female'>(healthProfile.gender);
  const [age, setAge] = useState<number>(healthProfile.age);
  const [weight, setWeight] = useState<number>(healthProfile.weight);
  const [height, setHeight] = useState<number>(healthProfile.height);
  const [activity, setActivity] = useState<UserHealthProfile['activityLevel']>(healthProfile.activityLevel);
  const initialBmi =
    healthProfile.height > 0
      ? Math.round((healthProfile.weight / ((healthProfile.height / 100) ** 2)) * 10) / 10
      : healthProfile.bmi;
  const initialRecommendedGoal = getRecommendedGoalForBmi(initialBmi);
  const initialGoal: UserHealthProfile['goal'] =
    healthProfile.goal === 'maintain' && initialRecommendedGoal !== 'maintain'
      ? initialRecommendedGoal
      : healthProfile.goal;
  const [goal, setGoal] = useState<UserHealthProfile['goal']>(initialGoal);
  const [pace, setPace] = useState<WeightChangePace>(healthProfile.pace || 'steady');
  const [targetWeight, setTargetWeight] = useState<number>(() => {
    if (healthProfile.targetWeight && healthProfile.targetWeight !== healthProfile.weight) {
      return healthProfile.targetWeight;
    }
    return getRecommendedTargetWeightForHeight(healthProfile.weight, healthProfile.height, initialGoal);
  });
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Weight Loss Interactive State
  const [selectedComboId, setSelectedComboId] = useState<string>('combo-1-eat-clean');
  const [actionNotice, setActionNotice] = useState<{
    message: string;
    tone: 'success' | 'info';
    actionLabel?: string;
    targetTab?: string;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [appliedComboKeys, setAppliedComboKeys] = useState<Set<string>>(() => new Set());
  const [shoppedComboKeys, setShoppedComboKeys] = useState<Set<string>>(() => new Set());

  const getComboSignature = (combo: MealCombo) =>
    [
      combo.breakfastDishId,
      combo.lunchManDishId,
      combo.lunchCanhDishId,
      combo.lunchXaoDishId,
      combo.dinnerManDishId,
      combo.dinnerCanhDishId,
      combo.dinnerXaoDishId,
    ].join('|');

  const isComboApplied = (combo: MealCombo) => appliedComboKeys.has(getComboSignature(combo));
  const isComboShopped = (combo: MealCombo) => shoppedComboKeys.has(getComboSignature(combo));

  const showNotice = (
    message: string,
    opts?: { tone?: 'success' | 'info'; actionLabel?: string; targetTab?: string; durationMs?: number },
  ) => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    setActionNotice({
      message,
      tone: opts?.tone ?? 'success',
      actionLabel: opts?.actionLabel,
      targetTab: opts?.targetTab,
    });
    noticeTimerRef.current = window.setTimeout(() => {
      setActionNotice(null);
      noticeTimerRef.current = null;
    }, opts?.durationMs ?? 5000);
  };

  const fireSubtleConfetti = (particleCount: number, spread: number, y: number) => {
    if (prefersReducedMotion()) return;
    void import('canvas-confetti')
      .then(({ default: fire }) => {
        fire({ disableForReducedMotion: true, particleCount, spread, origin: { y } });
      })
      .catch(() => {});
  };
  const [activeTab, setActiveTab] = useState<'log' | 'menus' | 'exercise' | 'lifestyle'>('log');
  const [habitWellness, setHabitWellness] = useState<DailyWellnessData>(() => loadWellnessLog());
  const todayStr = dateKey();
  const currentWeekKey = getIsoWeekKey();
  const loggedSteps = habitWellness.stepsByDate?.[todayStr] ?? 0;
  const completedDays = habitWellness.workoutsByDate?.[currentWeekKey] ?? [];

  const handleAddSteps = (delta: number) => {
    const latest = loadWellnessLog();
    const next = addDailySteps(latest, todayStr, delta);
    saveWellnessLog(next);
    setHabitWellness(next);
    onKitchenActivity?.();
  };

  const applyBodyMetricsChange = (nextWeight: number, nextHeight: number) => {
    setWeight(nextWeight);
    setHeight(nextHeight);
    if (!Number.isFinite(nextWeight) || !Number.isFinite(nextHeight) || nextWeight < 25 || nextHeight < 100) {
      return { nextGoal: goal, nextTargetWeight: targetWeight };
    }
    const nextBmi = Math.round((nextWeight / ((nextHeight / 100) ** 2)) * 10) / 10;
    const nextRecommendedGoal = getRecommendedGoalForBmi(nextBmi);
    const prevBmi =
      weight >= 25 && height >= 100
        ? Math.round((weight / ((height / 100) ** 2)) * 10) / 10
        : nextBmi;
    const prevRecommendedGoal = getRecommendedGoalForBmi(prevBmi);

    if (
      nextRecommendedGoal !== prevRecommendedGoal ||
      (goal === 'maintain' && nextRecommendedGoal !== 'maintain')
    ) {
      const autoTarget = getRecommendedTargetWeightForHeight(nextWeight, nextHeight, nextRecommendedGoal);
      setGoal(nextRecommendedGoal);
      setTargetWeight(autoTarget);
      return { nextGoal: nextRecommendedGoal, nextTargetWeight: autoTarget };
    }
    if (goal === 'maintain') {
      setTargetWeight(nextWeight);
      return { nextGoal: goal, nextTargetWeight: nextWeight };
    }
    return { nextGoal: goal, nextTargetWeight: targetWeight };
  };

  const handleGoalChange = (nextGoal: UserHealthProfile['goal']) => {
    setGoal(nextGoal);
    setTargetWeight((prev) => {
      if (nextGoal === 'lose' && (!Number.isFinite(prev) || prev >= weight)) {
        return getRecommendedTargetWeightForHeight(weight, height, 'lose');
      }
      if (nextGoal === 'gain' && (!Number.isFinite(prev) || prev <= weight)) {
        return getRecommendedTargetWeightForHeight(weight, height, 'gain');
      }
      if (nextGoal === 'maintain') {
        return weight;
      }
      return prev;
    });
  };

  const handleSyncedWeightUpdate = (newWeightKg: number) => {
    const { nextGoal, nextTargetWeight } = applyBodyMetricsChange(newWeightKg, height);
    const updatedMetrics = calculateHealthMetrics(gender, age, newWeightKg, height, activity, nextGoal, {
      pace,
      targetWeight: nextTargetWeight,
    });
    onUpdateProfile({
      ...healthProfile,
      weight: newWeightKg,
      goal: nextGoal,
      targetWeight: nextTargetWeight,
      bmi: updatedMetrics.bmi,
      bmr: updatedMetrics.bmr,
      tdee: updatedMetrics.tdee,
      targetDailyCalories: updatedMetrics.targetDailyCalories,
      macroTargets: updatedMetrics.macroTargets,
    });
  };

  const handleToggleHabit = (habitId: string) => {
    const latest = loadWellnessLog();
    const xpKey = `habit:${todayStr}:${habitId}`;
    const alreadyAwarded = (latest.xpAwardedKeys ?? []).includes(xpKey);
    const { next, checked } = toggleHabitCheckIn(latest, todayStr, habitId);
    const persisted =
      checked && !alreadyAwarded
        ? { ...next, xpAwardedKeys: [...(next.xpAwardedKeys ?? []), xpKey].slice(-200) }
        : next;
    saveWellnessLog(persisted);
    setHabitWellness(persisted);
    if (checked) {
      onKitchenActivity?.();
      if (!alreadyAwarded && onAddXP) {
        onAddXP(10, isEn ? 'Completed a daily healthy habit' : 'Điểm danh thói quen lành mạnh');
      }
    }
  };

  const last7HabitDays = useMemo(() => {
    const days: { key: string; shortLabel: string }[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const key = shiftDateKey(todayStr, -offset);
      const [, month, dayNum] = key.split('-');
      days.push({ key, shortLabel: `${dayNum}/${month}` });
    }
    return days;
  }, [todayStr]);

  // Computed metrics live
  const calculated = calculateHealthMetrics(gender, age, weight, height, activity, goal, { pace, targetWeight });
  const isOverweightOrObese = calculated.isOverweightOrObese || goal === 'lose';
  const nutritionStrategy = getNutritionStrategy(calculated.bmi, goal);
  const macroShare = {
    protein: Math.round((calculated.macroCalories.protein / Math.max(1, calculated.targetDailyCalories)) * 100),
    carbs: Math.round((calculated.macroCalories.carbs / Math.max(1, calculated.targetDailyCalories)) * 100),
    fat: Math.round((calculated.macroCalories.fat / Math.max(1, calculated.targetDailyCalories)) * 100),
  };
  const strengthSessionCount = calculated.exerciseAdvice.weeklySchedule.filter((day) => day.type === 'strength').length;
  const autoMealSuggestion = useMemo(
    () =>
      suggestBodyTypeMeals(
        {
          bmi: calculated.bmi,
          targetDailyCalories: calculated.targetDailyCalories,
          calorieDelta: calculated.calorieDelta,
        },
        goal,
        recipes,
      ),
    [calculated.bmi, calculated.targetDailyCalories, calculated.calorieDelta, goal, recipes],
  );
  const strategyToneClass: Record<string, string> = {
    emerald: 'bg-stone-50/90 dark:bg-stone-900/70 border-stone-200 dark:border-stone-800',
    amber: 'bg-stone-50/90 dark:bg-stone-900/70 border-stone-200 dark:border-stone-800',
    rose: 'bg-stone-50/90 dark:bg-stone-900/70 border-stone-200 dark:border-stone-800',
    sky: 'bg-stone-50/90 dark:bg-stone-900/70 border-stone-200 dark:border-stone-800',
  };
  const strategyDotClass: Record<string, string> = {
    emerald: 'text-stone-500 dark:text-stone-400',
    amber: 'text-stone-500 dark:text-stone-400',
    rose: 'text-stone-500 dark:text-stone-400',
    sky: 'text-stone-500 dark:text-stone-400',
  };

  const goToHubTab = (tab: 'log' | 'menus' | 'exercise' | 'lifestyle') => {
    setActiveTab(tab);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      document.getElementById('weight-loss-hub')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }, 60);
  };

  const handleSave = () => {
    const updated: UserHealthProfile = {
      gender,
      age,
      weight,
      height,
      activityLevel: activity,
      goal,
      pace,
      targetWeight,
      bmi: calculated.bmi,
      bmr: calculated.bmr,
      tdee: calculated.tdee,
      targetDailyCalories: calculated.targetDailyCalories,
      macroTargets: calculated.macroTargets,
    };
    onUpdateProfile(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  // Macro splits in kcal and grams
  const targetKcal = calculated.targetDailyCalories;
  const breakfastKcal = Math.round(targetKcal * 0.25);
  const lunchKcal = Math.round(targetKcal * 0.40);
  const dinnerKcal = Math.round(targetKcal * 0.30);
  const snackKcal = Math.round(targetKcal * 0.05);

  const goalCombos = useMemo(
    () => calculated.mealCombos.map((combo) => ({ ...combo, totalCalories: comboTotalCalories(combo, recipes) })),
    [calculated.mealCombos, recipes],
  );

  const selectedCombo = goalCombos.find((c) => c.id === selectedComboId) || goalCombos[0];

  const comboKcalRange = goalCombos.length
    ? `${Math.min(...goalCombos.map((c) => c.totalCalories)).toLocaleString(locale)} - ${Math.max(...goalCombos.map((c) => c.totalCalories)).toLocaleString(locale)}`
    : '0';

  const comboHeading =
    goal === 'gain'
      ? isEn ? `Weight & Muscle Gain Meal Sets (${comboKcalRange} kcal)` : `Bộ Thực Đơn Tăng Cân & Tăng Cơ (${comboKcalRange} kcal)`
      : goal === 'maintain'
        ? isEn ? `Vietnamese Maintenance Meal Sets (${comboKcalRange} kcal)` : `Bộ Thực Đơn Giữ Cân Chuẩn Vị Việt (${comboKcalRange} kcal)`
        : isEn ? `Vietnamese Fat Loss Meal Sets (${comboKcalRange} kcal)` : `Bộ Thực Đơn Giảm Mỡ Chuẩn Vị Việt (${comboKcalRange} kcal)`;

  const comboBlurb =
    goal === 'gain'
      ? isEn
        ? 'Generous mains, dense animal protein and full carbs to create the surplus that builds muscle. Calories are summed from the dishes below.'
        : 'Món mặn cỡ lớn, đạm động vật dày và tinh bột đầy đủ để tạo phần thặng dư giúp tăng cơ. Calo cộng từ chính các món bên dưới.'
      : goal === 'maintain'
        ? isEn
          ? 'Three familiar home meals with lean protein and plenty of vegetable soup, eating around expenditure without strict dieting.'
          : 'Ba bữa cơm nhà quen thuộc, đạm nạc và nhiều canh rau để ăn quanh mức tiêu hao mà không phải kiêng khổ.'
        : isEn
          ? 'Familiar dishes with little added fat, cooling vegetable soups and lean protein so you stay full while holding a calorie deficit.'
          : 'Các món ăn quen thuộc, ít dầu mỡ, nhiều canh rau giải nhiệt và đạm nạc giúp bạn no lâu mà vẫn thâm hụt calo hiệu quả.';

  const comboGap = (kcal: number) => {
    const gap = kcal - targetKcal;
    if (Math.abs(gap) <= 100) return { label: isEn ? 'On target' : 'Sát mục tiêu', cls: 'text-emerald-600 dark:text-emerald-400' };
    if (goal === 'lose' && gap < 0) return { label: isEn ? `${-gap} kcal under` : `Thấp hơn ${-gap} kcal`, cls: 'text-emerald-600 dark:text-emerald-400' };
    return gap < 0
      ? { label: isEn ? `${-gap} kcal short` : `Còn thiếu ${-gap} kcal`, cls: 'text-amber-600 dark:text-amber-400' }
      : { label: isEn ? `${gap} kcal over` : `Dư ${gap} kcal`, cls: 'text-rose-600 dark:text-rose-400' };
  };

  const selectedGap = selectedCombo.totalCalories - targetKcal;

  const goalWord = goal === 'gain'
    ? isEn ? 'Weight Gain' : 'Tăng Cân'
    : goal === 'maintain'
      ? isEn ? 'Maintenance' : 'Giữ Cân'
      : isEn ? 'Weight Loss' : 'Giảm Cân';
  const scheduleBlurb = calculated.exerciseAdvice.isLowImpact
    ? isEn
      ? 'Joint-friendly week: flat walking, cycling and swimming alternate with two light strength sessions and two recovery days.'
      : 'Tuần ít lực khớp: đi bộ mặt phẳng, đạp xe và bơi xen kẽ 2 buổi thể lực nhẹ cùng 2 ngày phục hồi.'
    : goal === 'gain'
      ? isEn
        ? 'Four strength sessions with rising volume, one light cardio session and two recovery days so muscle grows inside the surplus.'
        : 'Bốn buổi thể lực tăng dần khối lượng, một buổi cardio nhẹ và hai ngày phục hồi để cơ phát triển trong phần thặng dư calo.'
      : goal === 'maintain'
        ? isEn
          ? 'Strength to hold muscle, cardio for endurance and recovery days alternate to keep weight steady around expenditure.'
          : 'Xen kẽ thể lực giữ khối cơ, cardio giữ sức bền và ngày phục hồi để cân nặng ổn định quanh mức tiêu hao.'
        : isEn
          ? 'Fat-burning cardio, muscle-sparing strength and joint-protecting recovery days alternate for a sustainable deficit.'
          : 'Xen kẽ cardio đốt mỡ, thể lực giữ cơ và ngày phục hồi bảo vệ khớp để thâm hụt calo bền vững.';
  const scheduleTitle = calculated.exerciseAdvice.isLowImpact
    ? isEn ? '7-Day Joint-Friendly Workout Plan' : 'Lịch Tập Ít Lực Khớp 7 Ngày'
    : isEn ? `7-Day ${goalWord} Workout Schedule` : `Lịch Tập Luyện ${goalWord} 7 Ngày Trong Tuần`;
  const cardioLabel = goal === 'gain'
    ? isEn ? 'Light Cardio' : 'Cardio Nhẹ'
    : goal === 'maintain'
      ? isEn ? 'Endurance Cardio' : 'Cardio Sức Bền'
      : isEn ? 'Fat-Burn Cardio' : 'Cardio Đốt Mỡ';
  const strengthLabel = isEn ? 'Muscle Strength' : 'Thể Lực Tăng Cơ';
  const recoveryLabel = isEn ? 'Recovery' : 'Phục Hồi';

  const getDish = (dishId: string): Recipe | undefined => {
    return recipes.find((r) => r.id === dishId);
  };

  const autoMealCombo: MealCombo | null = autoMealSuggestion
    ? {
        id: 'auto-body-type',
        titleVi: autoMealSuggestion.strategyLabelVi,
        titleEn: autoMealSuggestion.strategyLabelEn,
        descriptionVi: 'Thực đơn tự động tính theo BMI và mục tiêu calo của bạn.',
        descriptionEn: 'A daily menu calculated from your BMI and calorie target.',
        totalCalories: autoMealSuggestion.totalCalories,
        breakfastDishId: autoMealSuggestion.breakfast.dishId,
        lunchManDishId: autoMealSuggestion.lunch.main.dishId,
        lunchCanhDishId: autoMealSuggestion.lunch.soup.dishId,
        lunchXaoDishId: autoMealSuggestion.lunch.veg.dishId,
        dinnerManDishId: autoMealSuggestion.dinner.main.dishId,
        dinnerCanhDishId: autoMealSuggestion.dinner.soup.dishId,
        dinnerXaoDishId: autoMealSuggestion.dinner.veg.dishId,
        highlightVi: `${autoMealSuggestion.totalCalories} kcal · ${autoMealSuggestion.riceBowls} chén cơm cả ngày`,
        highlightEn: `${autoMealSuggestion.totalCalories} kcal · ${autoMealSuggestion.riceBowls} rice bowls for the day`,
      }
    : null;

  const autoRiceLabel = (bowls: number) =>
    bowls === 0
      ? isEn ? 'No rice' : 'Không cơm'
      : `${bowls.toString().replace('.', isEn ? '.' : ',')} ${isEn ? (bowls === 1 ? 'rice bowl' : 'rice bowls') : 'chén cơm'}`;

  const renderAutoDish = (slot: { dishId: string; calories: number }, role: string) => {
    const dish = getDish(slot.dishId);
    if (!dish) return null;
    return (
      <div key={`${role}-${dish.id}`} className="flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-wide text-stone-400 block">{role}</span>
          <span className="font-semibold text-stone-800 dark:text-stone-200 line-clamp-1">
            {isEn ? dish.titleEn : dish.title}
          </span>
        </div>
        <span className="text-stone-500 tabular-nums shrink-0">{slot.calories} kcal</span>
      </div>
    );
  };

  const autoProteinPercent = autoMealSuggestion
    ? Math.round((autoMealSuggestion.proteinGrams * 4 * 100) / Math.max(1, autoMealSuggestion.totalCalories))
    : 0;
  const autoCarbPercent = autoMealSuggestion
    ? Math.round((autoMealSuggestion.carbGrams * 4 * 100) / Math.max(1, autoMealSuggestion.totalCalories))
    : 0;
  const autoFatPercent = autoMealSuggestion
    ? Math.round((autoMealSuggestion.fatGrams * 9 * 100) / Math.max(1, autoMealSuggestion.totalCalories))
    : 0;

  // Apply combo directly to daily meal planner
  const handleApplyCombo = (combo: MealCombo) => {
    if (onApplyMealCombo) {
      const sig = getComboSignature(combo);
      onApplyMealCombo(combo);
      setAppliedComboKeys((prev) => {
        const next = new Set(prev);
        next.add(sig);
        return next;
      });
      showNotice(
        isEn
          ? `Applied "${combo.titleEn}" to today's menu.`
          : `Đã áp dụng "${combo.titleVi}" vào Thực Đơn Hôm Nay!`,
        {
          tone: 'success',
          actionLabel: onSelectTab ? (isEn ? 'Open Daily Menu' : 'Xem Thực Đơn') : undefined,
          targetTab: 'daily-menu',
        },
      );
      fireSubtleConfetti(40, 60, 0.7);
    }
  };

  // Add all ingredients of this combo to shopping list (chỉ cho gom 1 lần với cùng bộ thực đơn để tránh trùng lặp)
  const handleAddComboToShopping = (combo: MealCombo) => {
    const sig = getComboSignature(combo);
    if (shoppedComboKeys.has(sig)) {
      showNotice(
        isEn
          ? 'This meal plan was already added to your Grocery List (limited to once per menu).'
          : 'Thực đơn này đã được gom đi chợ rồi (chỉ gom 1 lần để tránh trùng nguyên liệu).',
        {
          tone: 'info',
          actionLabel: onSelectTab ? (isEn ? 'Open Grocery List' : 'Mở Đi Chợ') : undefined,
          targetTab: 'shopping',
        },
      );
      return;
    }

    const dishIds = [
      combo.breakfastDishId,
      combo.lunchManDishId,
      combo.lunchCanhDishId,
      combo.lunchXaoDishId,
      combo.dinnerManDishId,
      combo.dinnerCanhDishId,
      combo.dinnerXaoDishId,
    ];
    const comboDishes = dishIds.map(getDish).filter(Boolean) as Recipe[];

    const newItems: ShoppingItem[] = [];
    comboDishes.forEach((dish) => {
      dish.ingredients.forEach((ing) => {
        const quantity = `${ing.amount} ${ing.unit}`;
        newItems.push({
          id: `shop-wl-${dish.id}-${ing.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: ing.name,
          nameEn: ing.nameEn,
          quantity,
          aisle: ing.aisle,
          checked: false,
          recipeOrigin: `${isEn ? dish.titleEn : dish.title} (${(isEn ? combo.titleEn : combo.titleVi).split(':')[0]})`,
          estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, quantity, ing.aisle),
        });
      });
    });

    if (onAddIngredientsToShopping) {
      onAddIngredientsToShopping(newItems);
      setShoppedComboKeys((prev) => {
        const next = new Set(prev);
        next.add(sig);
        return next;
      });
      showNotice(
        isEn
          ? `Added ${newItems.length} ingredients to your Grocery List.`
          : `Đã gom ${newItems.length} nguyên liệu của thực đơn vào Danh Sách Đi Chợ!`,
        {
          tone: 'success',
          actionLabel: onSelectTab ? (isEn ? 'Open Grocery List' : 'Mở Đi Chợ') : undefined,
          targetTab: 'shopping',
        },
      );
      fireSubtleConfetti(35, 50, 0.8);
    }
  };

  // Complete workout day (persisted in wellnessLog + anti-XP-farming)
  const handleToggleWorkoutDay = (dayName: string) => {
    const latest = loadWellnessLog();
    const { next, completed, shouldAwardXp } = toggleWorkoutDay(latest, currentWeekKey, dayName);
    saveWellnessLog(next);
    setHabitWellness(next);
    if (completed) {
      onKitchenActivity?.();
      if (shouldAwardXp && onAddXP) {
        onAddXP(30, isEn ? `Completed ${dayName} workout` : `Hoàn thành buổi tập ${dayName}`);
      }
      fireSubtleConfetti(50, 70, 0.6);
      showNotice(
        isEn
          ? `Nice work. ${dayName} workout completed${shouldAwardXp ? ' (+30 XP)' : ''}.`
          : `Tuyệt vời! Bạn đã hoàn thành buổi tập ${dayName}${shouldAwardXp ? ' (+30 XP thưởng)' : ''}!`,
        { durationMs: 4000 },
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-heading font-semibold text-stone-900 dark:text-stone-100">
              {t.nutritionTitle}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {t.nutritionSubtitle}
            </p>
          </div>

          {/* Quick status pill */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
              calculated.bmi >= 25 
                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                : calculated.bmi >= 23
                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
            }`}>
              BMI: {calculated.bmi} • {isEn ? calculated.bmiClassification.statusEn : calculated.bmiClassification.statusVi}
            </span>
          </div>
        </div>
      </div>

      {/* Floating Action Notification Toast (render qua Portal để luôn hiện rõ giữa màn hình dù cuộn sâu) */}
      {actionNotice &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className={`fixed top-20 left-1/2 -translate-x-1/2 z-[75] w-[calc(100vw-2rem)] max-w-lg px-4 py-3 rounded-2xl shadow-2xl border flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200 ${
              actionNotice.tone === 'info'
                ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-700 dark:border-stone-300'
                : 'bg-emerald-700 dark:bg-emerald-600 text-white border-emerald-500/40'
            }`}
          >
            <span className="text-xs sm:text-sm font-semibold leading-snug">{actionNotice.message}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {actionNotice.actionLabel && actionNotice.targetTab && onSelectTab && (
                <button
                  type="button"
                  onClick={() => {
                    const tab = actionNotice.targetTab!;
                    setActionNotice(null);
                    onSelectTab(tab);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white text-stone-900 hover:bg-stone-100 text-xs font-bold transition-colors whitespace-nowrap"
                >
                  {actionNotice.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                className="text-current/80 hover:text-current text-xs font-bold px-2 py-1 rounded-lg hover:bg-black/15"
              >
                {isEn ? 'Close' : 'Đóng'}
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* OVERWEIGHT / OBESITY ALERT BANNER */}
      {isOverweightOrObese && (
        <div className={`rounded-2xl p-6 border shadow-sm ${
          calculated.bmi >= 25
            ? 'bg-gradient-to-br from-rose-50 via-orange-50 to-amber-50 dark:from-stone-900 dark:via-rose-950/20 dark:to-stone-900 border-rose-200 dark:border-rose-800/60'
            : 'bg-gradient-to-br from-amber-50 via-orange-50 to-stone-50 dark:from-stone-900 dark:via-amber-950/20 dark:to-stone-900 border-amber-200 dark:border-amber-800/60'
        }`}>
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  calculated.bmi >= 25
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }`}>
                  {isEn ? 'Medical & Nutrition Guidance' : 'Chỉ Định Y Khoa & Dinh Dưỡng'}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {isEn ? 'WHO Asia-Pacific standard' : 'Chuẩn WHO Châu Á - Thái Bình Dương'}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 mt-1">
                {calculated.bmi >= 25
                  ? isEn
                    ? `Obese range (BMI: ${calculated.bmi}) - control calories and train steadily`
                    : `Thể trạng BÉO PHÌ (BMI: ${calculated.bmi}) - Cần kiểm soát calo & tập luyện điều độ`
                  : isEn
                    ? `Overweight range (BMI: ${calculated.bmi}) - a healthy fat-loss deficit is enabled`
                    : `Thể trạng THỪA CÂN (BMI: ${calculated.bmi}) - Bật chế độ giảm mỡ thâm hụt lành mạnh`}
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mt-1.5 leading-relaxed max-w-3xl">
                {isEn ? calculated.bmiClassification.adviceEn : calculated.bmiClassification.adviceVi}
              </p>
            </div>

            {/* Quick action buttons */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto pt-2 md:pt-0">
              <button
                type="button"
                onClick={() => goToHubTab('log')}
                className="flex-1 md:flex-initial px-4 min-h-10 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-semibold text-center transition-colors shadow-xs"
              >
                {isEn ? 'Log Calories' : 'Ghi Nhật Ký Calo'}
              </button>
              <button
                type="button"
                onClick={() => goToHubTab('menus')}
                className="flex-1 md:flex-initial px-4 min-h-10 bg-white hover:bg-stone-100 dark:bg-stone-900 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl text-xs font-semibold text-center transition-colors"
              >
                {isEn ? 'Meal Plans' : 'Xem Thực Đơn'}
              </button>
              <button
                type="button"
                onClick={() => goToHubTab('exercise')}
                className="flex-1 md:flex-initial px-4 min-h-10 bg-white/70 hover:bg-white dark:bg-stone-900/60 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-semibold text-center transition-colors"
              >
                {isEn ? 'Workouts' : 'Lịch Tập Thể Dục'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Input Form (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-5">
          <h3 className="text-base font-heading font-semibold text-stone-900 dark:text-stone-100">
            {isEn ? 'Personal body metrics' : 'Thông số thể trạng cá nhân'}
          </h3>

          {/* Gender Select */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-2">
              {t.gender}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGender('male')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-[color,background-color,border-color,box-shadow,transform] ${
                  gender === 'male'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                    : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                }`}
              >
                {t.genderMale}
              </button>
              <button
                type="button"
                onClick={() => setGender('female')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-[color,background-color,border-color,box-shadow,transform] ${
                  gender === 'female'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                    : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                }`}
              >
                {t.genderFemale}
              </button>
            </div>
          </div>

          {/* Weight & Height */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="health-weight" className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                {t.weight}
              </label>
              <input
                id="health-weight"
                type="number"
                min="30"
                max="180"
                value={weight}
                onChange={(e) => applyBodyMetricsChange(Number(e.target.value), height)}
                className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
            <div>
              <label htmlFor="health-height" className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                {t.height}
              </label>
              <input
                id="health-height"
                type="number"
                min="120"
                max="220"
                value={height}
                onChange={(e) => applyBodyMetricsChange(weight, Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>

          {/* Age */}
          <div>
            <label htmlFor="health-age" className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {t.age} {isEn ? '(years)' : '(năm)'}
            </label>
            <input
              id="health-age"
              type="number"
              min="12"
              max="100"
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>

          {/* Physical Activity */}
          <div>
            <label htmlFor="health-activity" className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {t.activity}
            </label>
            <CustomSelect<UserHealthProfile['activityLevel']>
              id="health-activity"
              ariaLabel={t.activity}
              value={activity}
              onChange={setActivity}
              options={[
                { value: 'sedentary', label: t.activitySedentary },
                { value: 'light', label: t.activityLight },
                { value: 'moderate', label: t.activityModerate },
                { value: 'active', label: t.activityActive },
                { value: 'very_active', label: t.activityVeryActive },
              ]}
              buttonClassName="min-h-9 px-3 py-2 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
            />
          </div>

          {/* Weight Goal */}
          <div>
            <label htmlFor="health-goal" className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {t.goal}
            </label>
            <CustomSelect<UserHealthProfile['goal']>
              id="health-goal"
              ariaLabel={t.goal}
              value={goal}
              onChange={handleGoalChange}
              options={[
                { value: 'lose', label: t.goalLose },
                { value: 'maintain', label: t.goalMaintain },
                { value: 'gain', label: t.goalGain },
              ]}
              buttonClassName="min-h-9 px-3 py-2 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
            />
          </div>

          {/* Pace: kg/tuần -> kcal/ngày */}
          {goal !== 'maintain' && (
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                {isEn ? 'Pace of change' : 'Nhịp độ thay đổi'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(PACE_OPTIONS) as WeightChangePace[]).map((key) => {
                  const option = PACE_OPTIONS[key];
                  const kcal = Math.round((option.kgPerWeek * 7700) / 7);
                  const isActive = pace === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPace(key)}
                      aria-pressed={isActive}
                      className={`min-h-[68px] px-2 py-2 rounded-xl border text-left transition-[color,background-color,border-color,box-shadow,transform] ${
                        isActive
                          ? 'bg-rose-600 border-rose-600 text-white shadow-md'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-rose-300'
                      }`}
                    >
                      <span className="block text-[11px] font-black leading-tight">{isEn ? option.labelEn : option.labelVi}</span>
                      <span className={`block text-[10px] mt-0.5 tabular-nums ${isActive ? 'text-rose-100' : 'text-stone-400'}`}>
                        {option.kgPerWeek.toLocaleString(isEn ? 'en-US' : 'vi-VN')} kg/{isEn ? 'week' : 'tuần'}
                      </span>
                      <span className={`block text-[10px] font-bold tabular-nums ${isActive ? 'text-white' : 'text-rose-600 dark:text-rose-400'}`}>
                        {goal === 'lose' ? '−' : '+'}{kcal} kcal
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[10px] text-stone-400 leading-relaxed">
                {isEn ? PACE_OPTIONS[pace].descEn : PACE_OPTIONS[pace].descVi}
              </p>
            </div>
          )}

          {/* Target weight */}
          <div>
            <label htmlFor="target-weight" className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {isEn ? 'Target weight (kg)' : 'Cân nặng mục tiêu (kg)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="target-weight"
                type="number"
                inputMode="decimal"
                min={25}
                max={300}
                step={0.5}
                value={Number.isFinite(targetWeight) ? targetWeight : ''}
                onChange={(e) => setTargetWeight(Number.parseFloat(e.target.value))}
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200 focus:outline-none focus:border-rose-500 tabular-nums font-bold"
              />
              <button
                type="button"
                onClick={() => setTargetWeight(goal === 'gain' ? calculated.healthyWeightRange.min : calculated.healthyWeightRange.max)}
                className="shrink-0 px-3 min-h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
              >
                {isEn ? 'Healthy mark' : 'Mốc khỏe mạnh'}
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-stone-400">
              {isEn
                ? `Healthy range for ${height} cm: ${calculated.healthyWeightRange.min}-${calculated.healthyWeightRange.max} kg (Asian BMI).`
                : `Khoảng khỏe mạnh cho chiều cao ${height} cm: ${calculated.healthyWeightRange.min}-${calculated.healthyWeightRange.max} kg (BMI Châu Á).`}
            </p>
          </div>

          <button
            onClick={handleSave}
            className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-xs transition-colors flex items-center justify-center gap-2"
          >
            {savedSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{isEn ? 'Saved successfully!' : 'Đã lưu thành công!'}</span>
              </>
            ) : (
              <span>{t.recalculate}</span>
            )}
          </button>
        </div>

        {/* Right Column: Health Analysis & Calorie Recommendations (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Key Metric Scorecards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* BMI Card */}
            <div className={`rounded-2xl border p-5 shadow-xs transition-[color,background-color,border-color,box-shadow,transform] ${
              calculated.bmi >= 25 
                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900' 
                : calculated.bmi >= 23 
                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800'
            }`}>
              <span className="text-xs text-stone-500 block mb-1">{t.bmiScore}</span>
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl sm:text-3xl font-black tabular-nums ${
                  calculated.bmi >= 25 ? 'text-rose-600 dark:text-rose-400' : 'text-stone-900 dark:text-stone-100'
                }`}>
                  {calculated.bmi}
                </span>
                <span className={`text-xs font-semibold ${
                  calculated.bmi >= 25 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                }`}>
                  {isEn ? calculated.bmiClassification.statusEn : calculated.bmiClassification.statusVi}
                </span>
              </div>
              <span className="text-[11px] text-stone-400 block mt-1">{isEn ? 'WHO Asian standard (18.5 - 22.9)' : 'Chuẩn WHO Châu Á (18.5 - 22.9)'}</span>
            </div>

            {/* BMR Card */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">{isEn ? 'BMR' : 'Chỉ Số BMR'}</span>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl sm:text-3xl font-black text-stone-900 dark:text-stone-100 tabular-nums">
                  {calculated.bmr}
                </span>
                <span className="text-xs text-stone-500 font-medium">kcal</span>
              </div>
              <span className="text-[11px] text-stone-400 block mt-1">{isEn ? 'Resting energy to stay alive' : 'Năng lượng tĩnh duy trì sống'}</span>
            </div>

            {/* TDEE Card */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">{isEn ? 'TDEE' : 'Chỉ Số TDEE'}</span>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {calculated.tdee}
                </span>
                <span className="text-xs text-stone-500 font-medium">kcal</span>
              </div>
              <span className="text-[11px] text-stone-400 block mt-1">{isEn ? 'Total daily energy expenditure' : 'Tổng tiêu hao thực tế/ngày'}</span>
            </div>
          </div>

          {/* Calorie target computed from the user's own goal + pace */}
          <div className="bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 dark:from-stone-900 dark:via-stone-900 dark:to-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider block">
                  {t.targetCalorieTitle}
                </span>
                <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                  <span className="text-3xl sm:text-4xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                    {calculated.targetDailyCalories}
                  </span>
                  <span className="text-sm font-semibold text-stone-600 dark:text-stone-300">kcal / {isEn ? 'day' : 'ngày'}</span>
                </div>
                <p className="mt-1.5 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  TDEE {calculated.tdee}
                  {calculated.calorieDelta !== 0 && (
                    <>
                      {' '}{calculated.calorieDelta < 0 ? '−' : '+'} {Math.abs(calculated.calorieDelta)} = {calculated.targetDailyCalories} kcal
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-white/70 dark:bg-stone-900/70 border border-amber-200 dark:border-amber-800 text-stone-700 dark:text-stone-200">
                  {isEn ? GOAL_LABELS[goal].en : GOAL_LABELS[goal].vi}
                </span>
                {calculated.calorieDelta !== 0 ? (
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                    calculated.calorieDelta < 0
                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                  }`}>
                    {calculated.calorieDelta < 0 ? '−' : '+'}{Math.abs(calculated.calorieDelta)} kcal ({calculated.deltaPercent}%)
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                    {isEn ? 'Maintenance' : 'Giữ nguyên cân nặng'}
                  </span>
                )}
              </div>
            </div>

            {/* Realistic rate + ETA */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white/70 dark:bg-stone-900/60 border border-amber-200/60 dark:border-stone-800 px-3 py-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  {isEn ? 'Expected rate' : 'Tốc độ dự kiến'}
                </span>
                <span className="text-sm font-black text-stone-800 dark:text-stone-100 tabular-nums">
                  {calculated.expectedKgPerWeek === 0
                    ? isEn ? '0 kg/week' : '0 kg/tuần'
                    : `${calculated.expectedKgPerWeek > 0 ? '+' : '−'}${Math.abs(calculated.expectedKgPerWeek).toLocaleString(isEn ? 'en-US' : 'vi-VN')} kg/${isEn ? 'week' : 'tuần'}`}
                </span>
                <span className="block text-[10px] text-stone-400 mt-0.5">
                  {isEn ? '1 kg of body fat ≈ 7700 kcal' : '1 kg mỡ cơ thể ≈ 7700 kcal'}
                </span>
              </div>
              <div className="rounded-xl bg-white/70 dark:bg-stone-900/60 border border-amber-200/60 dark:border-stone-800 px-3 py-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  {isEn ? 'Time to target' : 'Thời gian về đích'}
                </span>
                {calculated.weeksToTarget ? (
                  <>
                    <span className="text-sm font-black text-stone-800 dark:text-stone-100 tabular-nums">
                      ~{calculated.weeksToTarget.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {isEn ? 'weeks' : 'tuần'}
                    </span>
                    <span className="block text-[10px] text-stone-400 mt-0.5">
                      {isEn ? `${targetWeight} kg around ${calculated.targetDate}` : `${targetWeight} kg vào khoảng ${calculated.targetDate}`}
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-stone-400 block mt-1 leading-snug">
                    {isEn ? 'Set a target weight matching this goal to see the ETA.' : 'Đặt cân nặng mục tiêu cùng hướng để xem lộ trình.'}
                  </span>
                )}
              </div>
            </div>

            {/* Immediate dish recommendation right inside the top calorie card for underweight / overweight / obese */}
            {autoMealSuggestion && autoMealCombo && (calculated.bmi >= 23 || calculated.bmi < 18.5) && (
              <div className="mt-4 rounded-xl bg-white/80 dark:bg-stone-900/75 border border-stone-200/80 dark:border-stone-800 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
                      {calculated.bmi >= 23
                        ? isEn ? 'Immediate Fat-Loss Meal Suggestion' : 'Đề Xuất Món Ăn Giảm Cân Ngay Cho Bạn'
                        : isEn ? 'Immediate Weight-Gain Meal Suggestion' : 'Đề Xuất Món Ăn Tăng Cân Ngay Cho Bạn'}
                    </span>
                    <span className="text-xs font-semibold text-stone-800 dark:text-stone-100">
                      {isEn ? autoMealSuggestion.strategyLabelEn : autoMealSuggestion.strategyLabelVi} · {autoRiceLabel(autoMealSuggestion.riceBowls)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleApplyCombo(autoMealCombo)}
                      className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-[11px] font-semibold transition-colors"
                    >
                      {isComboApplied(autoMealCombo)
                        ? isEn ? 'Applied' : 'Đã áp dụng'
                        : isEn ? 'Apply menu' : 'Áp dụng thực đơn'}
                    </button>
                    <button
                      type="button"
                      disabled={isComboShopped(autoMealCombo)}
                      onClick={() => handleAddComboToShopping(autoMealCombo)}
                      className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-[11px] font-semibold transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      {isComboShopped(autoMealCombo)
                        ? isEn ? 'Added to grocery' : 'Đã gom đi chợ'
                        : isEn ? 'Grocery list' : 'Gom đi chợ'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { label: isEn ? 'Breakfast' : 'Sáng', dish: getDish(autoMealSuggestion.breakfast.dishId), kcal: autoMealSuggestion.breakfast.calories },
                    { label: isEn ? 'Lunch main' : 'Trưa (mặn)', dish: getDish(autoMealSuggestion.lunch.main.dishId), kcal: autoMealSuggestion.lunch.calories },
                    { label: isEn ? 'Dinner main' : 'Tối (mặn)', dish: getDish(autoMealSuggestion.dinner.main.dishId), kcal: autoMealSuggestion.dinner.calories },
                  ].map((item) => item.dish ? (
                    <button
                      key={`${item.label}-${item.dish.id}`}
                      type="button"
                      onClick={() => onSelectRecipe?.(item.dish!)}
                      className="rounded-lg bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200/70 dark:border-stone-700/70 px-2.5 py-2 text-left transition-colors"
                    >
                      <span className="flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400">
                        <span className="font-semibold uppercase">{item.label}</span>
                        <span className="tabular-nums">~{item.kcal} kcal</span>
                      </span>
                      <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100 truncate mt-0.5">
                        {isEn ? item.dish.titleEn || item.dish.title : item.dish.title}
                      </span>
                    </button>
                  ) : null)}
                </div>
              </div>
            )}

            {/* Macro grams */}
            <div className="mt-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-2">
                {isEn ? 'Daily macro split' : 'Phân bổ dinh dưỡng mỗi ngày'}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: isEn ? 'Protein' : 'Đạm', grams: calculated.macroTargets.protein, kcal: calculated.macroCalories.protein, bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' },
                  { label: isEn ? 'Carbs' : 'Tinh bột', grams: calculated.macroTargets.carbs, kcal: calculated.macroCalories.carbs, bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
                  { label: isEn ? 'Fat' : 'Chất béo', grams: calculated.macroTargets.fat, kcal: calculated.macroCalories.fat, bar: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-400' },
                  { label: isEn ? 'Fiber' : 'Chất xơ', grams: calculated.macroTargets.fiber, kcal: 0, bar: 'bg-stone-500', text: 'text-stone-700 dark:text-stone-300' },
                ].map((macro) => {
                  const share = calculated.targetDailyCalories > 0 ? Math.min(100, (macro.kcal / calculated.targetDailyCalories) * 100) : 0;
                  return (
                    <div key={macro.label} className="rounded-xl bg-white/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 px-3 py-2.5">
                      <span className={`block text-[10px] font-bold ${macro.text}`}>
                        {macro.label}
                      </span>
                      <span className="block text-base font-black text-stone-800 dark:text-stone-100 tabular-nums mt-0.5">
                        {macro.grams}<span className="text-[10px] font-semibold text-stone-400 ml-0.5">g</span>
                      </span>
                      {macro.kcal > 0 ? (
                        <>
                          <span className="block text-[10px] text-stone-400 tabular-nums">{macro.kcal} kcal · {Math.round(share)}%</span>
                          <span className="mt-1.5 block h-1 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                            <span className={`block h-full ${macro.bar}`} style={{ width: `${share}%` }} />
                          </span>
                        </>
                      ) : (
                        <span className="block text-[10px] text-stone-400 mt-1">{isEn ? 'gut health' : 'no lâu, tốt tiêu hóa'}</span>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[10px] text-stone-400 tabular-nums">
                {isEn
                  ? `Water ${calculated.waterTargetMl} ml/day · safe floor ${calculated.safeFloor} kcal/day · protein ${goal === 'lose' ? '2.0' : goal === 'gain' ? '1.8' : '1.6'} g/kg`
                  : `Nước ${calculated.waterTargetMl} ml/ngày · ngưỡng an toàn ${calculated.safeFloor} kcal/ngày · đạm ${goal === 'lose' ? '2,0' : goal === 'gain' ? '1,8' : '1,6'} g/kg`}
              </p>
            </div>

            {/* Nutrition strategy by body type */}
            <div className={`mt-4 rounded-2xl border p-4 ${strategyToneClass[nutritionStrategy.tone]}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-[11px] font-black uppercase tracking-wider text-stone-700 dark:text-stone-200">
                  {isEn ? 'Plan for your body type' : 'Phân bổ theo thể trạng'}
                </h5>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700">
                  {isEn ? nutritionStrategy.labelEn : nutritionStrategy.labelVi}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold tabular-nums">
                <span className="text-rose-600 dark:text-rose-400">
                  {isEn ? 'Protein' : 'Đạm'} {macroShare.protein}% · {calculated.macroTargets.protein} g
                </span>
                <span className="text-amber-600 dark:text-amber-400">
                  {isEn ? 'Carbs' : 'Tinh bột'} {macroShare.carbs}% · {calculated.macroTargets.carbs} g
                </span>
                <span className="text-sky-600 dark:text-sky-400">
                  {isEn ? 'Fat' : 'Chất béo'} {macroShare.fat}% · {calculated.macroTargets.fat} g
                </span>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {(isEn ? nutritionStrategy.rulesEn : nutritionStrategy.rulesVi).map((rule, index) => (
                  <li key={index} className="flex items-start gap-2 text-[11px] leading-relaxed text-stone-700 dark:text-stone-300">
                    <span className={`mt-1.5 h-1.5 w-1.5 rounded-full bg-current shrink-0 ${strategyDotClass[nutritionStrategy.tone]}`} />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Safety notes from the engine */}
            {calculated.safetyNotes.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {calculated.safetyNotes.map((note, index) => (
                  <li
                    key={index}
                    className={`text-[11px] leading-relaxed rounded-xl px-3 py-2 border flex items-start gap-2 ${
                      note.tone === 'danger'
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                        : note.tone === 'warning'
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
                          : 'bg-white/70 dark:bg-stone-900/60 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {note.tone === 'info' ? <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span>{isEn ? note.en : note.vi}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Nutritional Doctor Advice */}
            <div className="mt-4 pt-4 border-t border-stone-200/80 dark:border-stone-800 text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
              {isEn ? calculated.bmiClassification.adviceEn : calculated.bmiClassification.adviceVi}
            </div>
          </div>

          {/* Traditional Vietnamese Meal Macro Distribution + Live Suggested Dishes */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                {t.mealCalorieSplit}
              </h4>
              {autoMealSuggestion && (
                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  {autoRiceLabel(autoMealSuggestion.riceBowls)} / {isEn ? 'day' : 'ngày'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
                <span className="text-[11px] text-stone-500 block">{t.splitBreakfast}</span>
                <span className="text-base font-bold text-stone-800 dark:text-stone-200 tabular-nums mt-0.5 block">
                  ~{autoMealSuggestion ? autoMealSuggestion.breakfast.calories : breakfastKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 block mt-0.5 line-clamp-2">
                  {(() => {
                    const dish = autoMealSuggestion ? getDish(autoMealSuggestion.breakfast.dishId) : undefined;
                    if (dish) return isEn ? dish.titleEn || dish.title : dish.title;
                    return isEn ? 'Small pho, porridge, tofu' : 'Phở nhỏ, cháo, đậu hũ';
                  })()}
                </span>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200/50 dark:border-amber-900/50">
                <span className="text-[11px] text-amber-700 dark:text-amber-400 block font-semibold">{t.splitLunch}</span>
                <span className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
                  ~{autoMealSuggestion ? autoMealSuggestion.lunch.calories : lunchKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-600 dark:text-stone-300 block mt-0.5 line-clamp-2">
                  {(() => {
                    const dish = autoMealSuggestion ? getDish(autoMealSuggestion.lunch.main.dishId) : undefined;
                    if (dish) return `${isEn ? dish.titleEn || dish.title : dish.title} + ${autoRiceLabel(autoMealSuggestion!.lunch.riceBowls)}`;
                    return isEn ? '1 main, 1 soup, 1 stir-fry' : '1 Mặn, 1 Canh, 1 Xào';
                  })()}
                </span>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
                <span className="text-[11px] text-stone-500 block">{t.splitDinner}</span>
                <span className="text-base font-bold text-stone-800 dark:text-stone-200 tabular-nums mt-0.5 block">
                  ~{autoMealSuggestion ? autoMealSuggestion.dinner.calories : dinnerKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 block mt-0.5 line-clamp-2">
                  {(() => {
                    const dish = autoMealSuggestion ? getDish(autoMealSuggestion.dinner.main.dishId) : undefined;
                    if (dish) return `${isEn ? dish.titleEn || dish.title : dish.title} + ${autoRiceLabel(autoMealSuggestion!.dinner.riceBowls)}`;
                    return isEn ? 'Steamed fish, sour soup, greens' : 'Cá hấp, canh chua, rau luộc';
                  })()}
                </span>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
                <span className="text-[11px] text-stone-500 block">{t.splitSnack}</span>
                <span className="text-base font-bold text-stone-800 dark:text-stone-200 tabular-nums mt-0.5 block">
                  ~{autoMealSuggestion ? autoMealSuggestion.snacks.reduce((sum, s) => sum + s.calories, 0) : snackKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 block mt-0.5 line-clamp-2">
                  {autoMealSuggestion && autoMealSuggestion.snacks.length > 0
                    ? autoMealSuggestion.snacks.map((s) => (isEn ? s.labelEn : s.labelVi)).join(', ')
                    : isEn ? 'Pomelo, guava, cucumber (if hungry)' : 'Ổi, bưởi, dưa leo (nếu đói)'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* STANDARD MEAL & EXERCISE GUIDE BY BODY TYPE (UNDERWEIGHT / NORMAL / OVERWEIGHT) */}
      <BodyTypeGuideSection
        gender={gender}
        age={age}
        weight={weight}
        height={height}
        activity={activity}
        currentBmi={calculated.bmi}
        recipes={recipes}
        completedDays={completedDays}
        onToggleWorkoutDay={handleToggleWorkoutDay}
        onApplyCombo={handleApplyCombo}
        onAddComboToShopping={handleAddComboToShopping}
        isComboApplied={isComboApplied}
        isComboShopped={isComboShopped}
        onSelectRecipe={onSelectRecipe}
        onApplyGoal={(nextGoal) => {
          const nextTargetWeight = getRecommendedTargetWeightForHeight(weight, height, nextGoal);
          setGoal(nextGoal);
          setTargetWeight(nextTargetWeight);
          const updatedMetrics = calculateHealthMetrics(gender, age, weight, height, activity, nextGoal, {
            pace,
            targetWeight: nextTargetWeight,
          });
          onUpdateProfile({
            ...healthProfile,
            gender,
            age,
            weight,
            height,
            activityLevel: activity,
            goal: nextGoal,
            pace,
            targetWeight: nextTargetWeight,
            bmi: updatedMetrics.bmi,
            bmr: updatedMetrics.bmr,
            tdee: updatedMetrics.tdee,
            targetDailyCalories: updatedMetrics.targetDailyCalories,
            macroTargets: updatedMetrics.macroTargets,
          });
        }}
        language={language}
      />

      {/* NUTRITION HUB: FOOD LOG + MEAL PLANS + EXERCISE + LIFESTYLE */}
      <div id="weight-loss-hub" className="space-y-6 pt-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100">
              {goal === 'lose'
                ? isEn ? 'Bếp Việt Fat Loss Program' : 'Chương Trình Giảm Cân & Thon Gọn Bếp Việt'
                : goal === 'gain'
                  ? isEn ? 'Bếp Việt Lean Gain Program' : 'Chương Trình Tăng Cân & Tăng Cơ Bếp Việt'
                  : isEn ? 'Bếp Việt Nutrition & Calorie Log' : 'Dinh Dưỡng & Nhật Ký Calo Bếp Việt'}
            </span>
            {isOverweightOrObese && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                {isEn ? `Priority for BMI ${calculated.bmi}` : `Ưu tiên cho BMI ${calculated.bmi}`}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl w-full lg:w-auto">
            <button
              onClick={() => setActiveTab('log')}
              aria-pressed={activeTab === 'log'}
              className={`px-3.5 min-h-10 rounded-lg text-xs font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center justify-center ${
                activeTab === 'log'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {isEn ? 'Calorie Log' : 'Nhật Ký Calo'}
            </button>
            <button
              onClick={() => setActiveTab('menus')}
              aria-pressed={activeTab === 'menus'}
              className={`px-3.5 min-h-10 rounded-lg text-xs font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center justify-center ${
                activeTab === 'menus'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {isEn ? 'Meal Plans' : 'Thực Đơn'}
            </button>
            <button
              onClick={() => setActiveTab('exercise')}
              aria-pressed={activeTab === 'exercise'}
              className={`px-3.5 min-h-10 rounded-lg text-xs font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center justify-center ${
                activeTab === 'exercise'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {isEn ? 'Workouts' : 'Lịch Tập'}
            </button>
            <button
              onClick={() => setActiveTab('lifestyle')}
              aria-pressed={activeTab === 'lifestyle'}
              className={`px-3.5 min-h-10 rounded-lg text-xs font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center justify-center ${
                activeTab === 'lifestyle'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {isEn ? 'Habits' : 'Thói Quen'}
            </button>
          </div>
        </div>

        {/* TAB 0: REAL FOOD LOG + API SEARCH */}
        {activeTab === 'log' && (
          <div id="calorie-log">
            <CalorieTracker
              language={language}
              targetCalories={calculated.targetDailyCalories}
              macroTargets={calculated.macroTargets}
              waterTargetMl={calculated.waterTargetMl}
              currentWeightKg={weight}
              tdee={calculated.tdee}
              goal={goal}
              recipes={recipes}
              mealPlan={mealPlan}
              onWeightUpdated={handleSyncedWeightUpdate}
              onKitchenActivity={onKitchenActivity}
              onAddXP={onAddXP}
              portionPreset={portionPreset}
              calorieWarnPercent={calorieWarnPercent}
              onOpenPrivacy={onOpenPrivacy}
            />
          </div>
        )}

        {/* TAB 1: CURATED WEIGHT LOSS MEAL PLANS */}
        {activeTab === 'menus' && (
          <div id="weight-loss-menus" className="space-y-6 animate-in fade-in duration-200">
            {/* AUTO BODY-TYPE MEAL SUGGESTION */}
            {autoMealSuggestion && autoMealCombo && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs overflow-hidden">
                <div className={`p-4 sm:p-5 border-b ${strategyToneClass[autoMealSuggestion.tone]}`}>
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                          {isEn ? 'Auto Menu For Your Body Type' : 'Thực Đơn Tự Động Cho Thể Trạng'}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-stone-900/70 text-[10px] font-black text-stone-700 dark:text-stone-200 border border-black/5">
                          {isEn ? autoMealSuggestion.strategyLabelEn : autoMealSuggestion.strategyLabelVi}
                        </span>
                      </div>
                        <p className="text-[11px] sm:text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                          {isEn
                            ? `Calculated from BMI ${calculated.bmi} for a ${goal === 'lose' ? 'weight-loss' : goal === 'gain' ? 'weight-gain' : 'maintenance'} goal - dishes, rice bowls and snacks are split to fit your target.`
                            : `Tính từ BMI ${calculated.bmi} và mục tiêu ${GOAL_LABELS[goal].vi.toLowerCase()} - món, số chén cơm và bữa phụ được chia để bám mục tiêu calo.`}
                        </p>
                      </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyCombo(autoMealCombo)}
                        className="flex-1 sm:flex-initial px-4 min-h-10 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center justify-center"
                      >
                        <span>
                          {isComboApplied(autoMealCombo)
                            ? isEn ? 'Applied This Plan' : 'Đã Áp Dụng Gợi Ý Này'
                            : isEn ? 'Apply This Plan' : 'Áp Dụng Gợi Ý Này'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isComboShopped(autoMealCombo)}
                        onClick={() => handleAddComboToShopping(autoMealCombo)}
                        className="flex-1 sm:flex-initial px-3.5 min-h-10 bg-white hover:bg-stone-100 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 rounded-xl text-xs font-bold transition-colors flex items-center justify-center border border-stone-300 dark:border-stone-700 disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        <span>
                          {isComboShopped(autoMealCombo)
                            ? isEn ? 'Added To Grocery' : 'Đã Gom Đi Chợ'
                            : isEn ? 'Add To Grocery List' : 'Thêm Vào Đi Chợ'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-400">{isEn ? 'Target' : 'Mục tiêu'}</span>
                      <span className="text-sm font-black text-stone-800 dark:text-stone-100 tabular-nums">{autoMealSuggestion.targetCalories.toLocaleString(locale)} kcal</span>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{isEn ? 'Suggested' : 'Gợi ý'}</span>
                      <span className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{autoMealSuggestion.totalCalories.toLocaleString(locale)} kcal</span>
                      <span className={`block text-[10px] font-bold ${Math.abs(autoMealSuggestion.gapCalories) <= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {autoMealSuggestion.gapCalories === 0
                          ? isEn ? 'On target' : 'Sát mục tiêu'
                          : `${autoMealSuggestion.gapCalories > 0 ? '+' : '−'}${Math.abs(autoMealSuggestion.gapCalories)} kcal`}
                      </span>
                    </div>
                    <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-400">{isEn ? 'Protein' : 'Đạm'}</span>
                      <span className="text-sm font-black text-stone-800 dark:text-stone-100 tabular-nums">{autoMealSuggestion.proteinGrams} g</span>
                      <span className="block text-[10px] text-stone-400">{autoProteinPercent}% {isEn ? 'of calories' : 'calo'}</span>
                    </div>
                    <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-stone-400">{isEn ? 'Carbs / Fat' : 'Tinh bột / Béo'}</span>
                      <span className="text-sm font-black text-stone-800 dark:text-stone-100 tabular-nums">{autoMealSuggestion.carbGrams} g / {autoMealSuggestion.fatGrams} g</span>
                      <span className="block text-[10px] text-stone-400">{autoCarbPercent}% / {autoFatPercent}% {isEn ? 'of calories' : 'calo'}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold uppercase tracking-wide text-stone-500">{isEn ? 'Breakfast' : 'Bữa Sáng'}</h4>
                        <span className="text-[11px] font-bold text-stone-500 tabular-nums">{autoMealSuggestion.breakfast.calories} kcal</span>
                      </div>
                      {renderAutoDish(autoMealSuggestion.breakfast, isEn ? 'Breakfast dish' : 'Món điểm tâm')}
                    </div>

                    {([
                      { key: 'lunch', label: isEn ? 'Lunch' : 'Bữa Trưa', meal: autoMealSuggestion.lunch },
                      { key: 'dinner', label: isEn ? 'Dinner' : 'Bữa Tối', meal: autoMealSuggestion.dinner },
                    ] as const).map(({ key, label, meal }) => (
                      <div key={key} className="rounded-xl border border-stone-200 dark:border-stone-800 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-extrabold uppercase tracking-wide text-stone-500">{label}</h4>
                          <span className="text-[11px] font-bold text-stone-500 tabular-nums">{meal.calories} kcal</span>
                        </div>
                        <div className="space-y-2">
                          {renderAutoDish(meal.main, isEn ? 'Main dish' : 'Món mặn')}
                          {renderAutoDish(meal.soup, isEn ? 'Soup' : 'Món canh')}
                          {renderAutoDish(meal.veg, isEn ? 'Vegetable' : 'Món xào')}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                          <span className="text-stone-500">{isEn ? 'White rice' : 'Cơm trắng'}</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                            {autoRiceLabel(meal.riceBowls)} · {Math.round(meal.riceBowls * 200)} kcal
                          </span>
                        </div>
                      </div>
                    ))}

                    <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold uppercase tracking-wide text-stone-500">{isEn ? 'Snacks' : 'Bữa Phụ'}</h4>
                        <span className="text-[11px] font-bold text-stone-500 tabular-nums">
                          {autoMealSuggestion.snacks.reduce((sum, item) => sum + item.calories, 0)} kcal
                        </span>
                      </div>
                      {autoMealSuggestion.snacks.length ? (
                        <div className="space-y-2">
                          {autoMealSuggestion.snacks.map((snack, index) => (
                            <div key={`snack-${index}`} className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-stone-800 dark:text-stone-200">{isEn ? snack.labelEn : snack.labelVi}</span>
                              <span className="text-stone-500 tabular-nums shrink-0">{snack.calories} kcal</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-stone-500">
                          {isEn ? 'Not needed - the main meals already fit your target.' : 'Không cần bữa phụ - ba bữa chính đã đủ mục tiêu.'}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                        <span className="text-stone-500">{isEn ? 'Rice for the whole day' : 'Cơm cả ngày'}</span>
                        <span className="font-bold text-stone-700 dark:text-stone-200 tabular-nums">{autoRiceLabel(autoMealSuggestion.riceBowls)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-800 p-3.5">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-stone-500 mb-2">
                      {isEn ? 'Why this fits your body type' : 'Vì sao hợp với thể trạng của bạn'}
                    </h4>
                    <ul className="space-y-1.5">
                      {(isEn ? autoMealSuggestion.reasonsEn : autoMealSuggestion.reasonsVi).map((reason, index) => (
                        <li key={index} className="flex items-start gap-2 text-xs text-stone-700 dark:text-stone-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[10px] text-stone-400 mt-2">
                      {isEn
                        ? 'Reference plan only; adjust portions to hunger and do not replace medical advice.'
                        : 'Thực đơn tham khảo, hãy chỉnh khẩu phần theo cảm giác đói và không thay thế tư vấn y khoa.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Header with combo pills */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                    {comboHeading}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {comboBlurb}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyCombo(selectedCombo)}
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-bold shadow-xs transition-colors"
                  >
                    <span>
                      {isComboApplied(selectedCombo)
                        ? isEn ? 'Applied to Today\'s Menu' : 'Đã áp dụng thực đơn'
                        : isEn ? 'Apply To Today\'s Menu' : 'Áp Dụng Vào Thực Đơn Hôm Nay'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isComboShopped(selectedCombo)}
                    onClick={() => handleAddComboToShopping(selectedCombo)}
                    className="px-3.5 py-2 bg-white hover:bg-stone-100 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    <span>
                      {isComboShopped(selectedCombo)
                        ? isEn ? 'Added To Grocery' : 'Đã Gom Đi Chợ'
                        : isEn ? 'Add To Grocery List' : 'Thêm Vào Đi Chợ'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Combo Selection Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                {goalCombos.map((combo) => {
                  const isSelected = combo.id === selectedCombo.id;
                  const gap = comboGap(combo.totalCalories);
                  return (
                    <button
                      key={combo.id}
                      onClick={() => setSelectedComboId(combo.id)}
                      className={`p-3 rounded-xl text-left border transition-[color,background-color,border-color,box-shadow,transform] ${
                        isSelected
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 shadow-xs ring-1 ring-amber-400'
                          : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-800 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                          {combo.totalCalories} kcal
                        </span>
                        <span className={`text-[10px] font-semibold ${gap.cls}`}>
                          {gap.label}
                        </span>
                      </div>
                      <h4 className="font-bold text-xs text-stone-900 dark:text-stone-100 line-clamp-1">
                        {(isEn ? combo.titleEn : combo.titleVi).split(':')[1]?.trim() || (isEn ? combo.titleEn : combo.titleVi)}
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                        {isEn ? combo.highlightEn : combo.highlightVi}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detailed Selected Combo Overview */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/20 dark:to-teal-950/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
                <div>
                  <span className="text-[11px] font-extrabold uppercase text-emerald-800 dark:text-emerald-300 tracking-wider">
                    {isEn ? selectedCombo.titleEn : selectedCombo.titleVi}
                  </span>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                    {isEn ? selectedCombo.descriptionEn : selectedCombo.descriptionVi}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="text-xs text-stone-500 block">{isEn ? 'Combo energy' : 'Năng lượng combo'}</span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {selectedCombo.totalCalories} kcal
                    </span>
                  </div>
                  <div className="text-right border-l pl-3 border-emerald-200 dark:border-emerald-800">
                    <span className="text-xs text-stone-500 block">{isEn ? 'Vs target' : 'So với mục tiêu'} {targetKcal.toLocaleString(locale)}</span>
                    <span className={`text-lg font-black tabular-nums ${comboGap(selectedCombo.totalCalories).cls}`}>
                      {selectedGap === 0 ? (isEn ? 'Exact' : 'Khớp') : `${selectedGap > 0 ? '+' : '−'}${Math.abs(selectedGap)} kcal`}
                    </span>
                  </div>
                </div>
              </div>

              {Math.abs(selectedGap) > 100 && (
                <p className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3.5 py-2.5">
                  {selectedGap < 0
                    ? isEn
                      ? `This combo is ${-selectedGap} kcal short of your ${targetKcal.toLocaleString(locale)} kcal/day target. Increase the rice and protein portions, or add a snack (yogurt, banana, oats, nuts) to close the gap.`
                      : `Combo này còn thiếu ${-selectedGap} kcal so với mục tiêu ${targetKcal.toLocaleString(locale)} kcal/ngày. Hãy tăng khẩu phần cơm và đạm, hoặc thêm bữa phụ (sữa chua, chuối, yến mạch, các loại hạt) để đạt đủ.`
                    : isEn
                      ? `This combo is ${selectedGap} kcal over your ${targetKcal.toLocaleString(locale)} kcal/day target. Trim the rice and main-dish portions, or pick a lower combo.`
                      : `Combo này dư ${selectedGap} kcal so với mục tiêu ${targetKcal.toLocaleString(locale)} kcal/ngày. Hãy giảm bớt khẩu phần cơm và món mặn, hoặc chọn combo khác thấp hơn.`}
                </p>
              )}

              {/* Meal Breakdown for Selected Combo */}
              <div className="space-y-4">
                {/* 1. Bữa Sáng */}
                <div>
                  <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span>{isEn ? 'Breakfast' : 'Bữa Sáng'} ({getDish(selectedCombo.breakfastDishId)?.calories ?? 0} kcal · {isEn ? 'suggested' : 'gợi ý'} {breakfastKcal} kcal)</span>
                  </h4>
                  {(() => {
                    const dish = getDish(selectedCombo.breakfastDishId);
                    if (!dish) return null;
                    return (
                      <div className="flex items-center justify-between p-3.5 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60 hover:border-amber-400 transition-colors">
                        <div className="flex items-center gap-3">
                          <img loading="lazy" decoding="async"
                            src={resolveLocalImage(dish.image)}
                            alt={dish.title}
                            className="w-14 h-14 rounded-lg object-cover"
                          />
                          <div>
                            <span className="text-[10px] font-bold text-amber-600 uppercase">{isEn ? 'Breakfast Dish' : 'Món Điểm Tâm'}</span>
                            <h5 className="font-bold text-sm text-stone-900 dark:text-stone-100">{isEn ? dish.titleEn : dish.title}</h5>
                            <span className="text-xs text-stone-500">{dish.calories} kcal • {dish.protein}g {isEn ? 'protein' : 'đạm'} • {dish.prepTimeMinutes + dish.cookTimeMinutes} {isEn ? 'min' : 'phút'}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {onSelectRecipe && (
                            <button
                              onClick={() => onSelectRecipe(dish)}
                              className="p-2 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                              title={isEn ? 'View details' : 'Xem chi tiết'}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {onStartCooking && (
                            <button
                              onClick={() => onStartCooking(dish)}
                              className="px-3 py-1.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-lg text-xs font-semibold transition-colors"
                            >
                              {isEn ? 'Cook' : 'Nấu'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* 2. Bữa Trưa (Bộ 3: 1 Mặn, 1 Canh, 1 Xào) */}
                <div>
                  <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span>{isEn ? 'Vietnamese Lunch (1 Main · 1 Soup · 1 Stir-fry)' : 'Bữa Trưa Chuẩn Việt (1 Mặn · 1 Canh · 1 Xào)'}</span>
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { role: isEn ? 'Main (high protein)' : 'Món Mặn (Đạm cao)', dishId: selectedCombo.lunchManDishId },
                      { role: isEn ? 'Soup (cooling)' : 'Món Canh (Thanh nhiệt)', dishId: selectedCombo.lunchCanhDishId },
                      { role: isEn ? 'Stir-fry / Boiled (fiber)' : 'Món Xào / Luộc (Nhiều xơ)', dishId: selectedCombo.lunchXaoDishId },
                    ].map((item, idx) => {
                      const dish = getDish(item.dishId);
                      if (!dish) return null;
                      return (
                        <div
                          key={idx}
                          className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60 flex flex-col justify-between"
                        >
                          <div>
                            <div className="relative mb-2">
                              <img loading="lazy" decoding="async"
                                src={resolveLocalImage(dish.image)}
                                alt={isEn ? dish.titleEn : dish.title}
                                className="w-full h-28 rounded-lg object-cover"
                              />
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs">
                                {item.role}
                              </span>
                            </div>
                            <h5 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 line-clamp-1">
                              {isEn ? dish.titleEn : dish.title}
                            </h5>
                            <div className="flex items-center justify-between text-xs text-stone-500 mt-1">
                              <span className="font-semibold text-amber-600">{dish.calories} kcal</span>
                              <span>{dish.protein}g {isEn ? 'protein' : 'đạm'}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-stone-200/50 dark:border-stone-700/50">
                            {onSelectRecipe && (
                              <button
                                onClick={() => onSelectRecipe(dish)}
                                className="min-h-9 px-2 inline-flex items-center text-xs text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-medium"
                              >
                                {isEn ? 'Details' : 'Chi tiết'}
                              </button>
                            )}
                            {onStartCooking && (
                              <button
                                onClick={() => onStartCooking(dish)}
                                className="min-h-9 px-2.5 inline-flex items-center bg-amber-500 hover:bg-amber-600 text-white rounded-md text-xs font-bold"
                              >
                                {isEn ? 'Cook dish' : 'Nấu món'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Bữa Tối (Bộ 3: 1 Mặn, 1 Canh, 1 Xào thanh đạm) */}
                <div>
                  <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span>{isEn ? 'Light Dinner (1 Steamed Main · 1 Light Soup · 1 Green Plate)' : 'Bữa Tối Dễ Tiêu Hóa (1 Mặn Hấp/Rim · 1 Canh Nhẹ · 1 Đĩa Xanh)'}</span>
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { role: isEn ? 'Main (lean fish / chicken)' : 'Món Mặn (Cá / Gà ít mỡ)', dishId: selectedCombo.dinnerManDishId },
                      { role: isEn ? 'Soup (detox)' : 'Món Canh (Thải độc)', dishId: selectedCombo.dinnerCanhDishId },
                      { role: isEn ? 'Stir-fry / Salad (filling)' : 'Món Xào / Salad (No lâu)', dishId: selectedCombo.dinnerXaoDishId },
                    ].map((item, idx) => {
                      const dish = getDish(item.dishId);
                      if (!dish) return null;
                      return (
                        <div
                          key={idx}
                          className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60 flex flex-col justify-between"
                        >
                          <div>
                            <div className="relative mb-2">
                              <img loading="lazy" decoding="async"
                                src={resolveLocalImage(dish.image)}
                                alt={isEn ? dish.titleEn : dish.title}
                                className="w-full h-28 rounded-lg object-cover"
                              />
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs">
                                {item.role}
                              </span>
                            </div>
                            <h5 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 line-clamp-1">
                              {isEn ? dish.titleEn : dish.title}
                            </h5>
                            <div className="flex items-center justify-between text-xs text-stone-500 mt-1">
                              <span className="font-semibold text-amber-600">{dish.calories} kcal</span>
                              <span>{dish.protein}g {isEn ? 'protein' : 'đạm'}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-stone-200/50 dark:border-stone-700/50">
                            {onSelectRecipe && (
                              <button
                                onClick={() => onSelectRecipe(dish)}
                                className="min-h-9 px-2 inline-flex items-center text-xs text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-medium"
                              >
                                {isEn ? 'Details' : 'Chi tiết'}
                              </button>
                            )}
                            {onStartCooking && (
                              <button
                                onClick={() => onStartCooking(dish)}
                                className="min-h-9 px-2.5 inline-flex items-center bg-amber-500 hover:bg-amber-600 text-white rounded-md text-xs font-bold"
                              >
                                {isEn ? 'Cook dish' : 'Nấu món'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: EXERCISE ADVICE & 7-DAY WORKOUT SCHEDULE */}
        {activeTab === 'exercise' && (
          <div id="exercise-advice" className="space-y-6 animate-in fade-in duration-200">
            {/* Medical Joint Alert & Advice */}
            <div className={`p-5 rounded-2xl border ${
              calculated.bmi >= 28
                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900'
            }`}>
              <div>
                <h4 className="font-bold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                  {isEn ? `Medical Training Advice For BMI ${calculated.bmi}` : `Lời Khuyên Tập Luyện Y Khoa Cho Chỉ Số BMI ${calculated.bmi}`}
                </h4>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 mt-1 leading-relaxed">
                    {isEn ? calculated.exerciseAdvice.workoutSummaryEn : calculated.exerciseAdvice.workoutSummaryVi}
                  </p>
                  {calculated.bmi >= 25 && (
                    <div className="mt-2.5 p-3 bg-white/80 dark:bg-stone-900/80 rounded-xl text-xs text-stone-700 dark:text-stone-300 border border-stone-200/60 dark:border-stone-800">
                      {isEn ? (
                        <>
                          <strong className="text-rose-600 dark:text-rose-400">Knee &amp; Spine Warning:</strong> When overweight, each running stride loads the knee cartilage with 3-4 times body weight. <em>Avoid hard running and high jump rope</em>. Start with steady brisk walking, stationary cycling and easy swimming.
                        </>
                      ) : (
                        <>
                          <strong className="text-rose-600 dark:text-rose-400">Cảnh Báo Khớp Gối &amp; Cột Sống:</strong> Khi thừa cân, mỗi bước chạy dồn lực gấp 3-4 lần trọng lượng cơ thể lên sụn gối. <em>Tuyệt đối không chạy bộ gắng sức hay nhảy dây cao</em>. Hãy bắt đầu bằng đi bộ nhanh đều chân (Brisk Walking), đạp xe tại chỗ và bơi lội nhẹ nhàng!
                        </>
                      )}
                    </div>
                  )}
              </div>
            </div>

            {/* Weekly training targets */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  {isEn ? 'Active minutes / week' : 'Vận động mỗi tuần'}
                </span>
                <span className="text-lg font-black text-stone-900 dark:text-stone-100 tabular-nums">
                  ≥ {calculated.exerciseAdvice.weeklyMinutesGoal} {isEn ? 'min' : 'phút'}
                </span>
                <span className="block text-[10px] text-stone-400 mt-0.5">
                  {isEn ? 'Cardio plus strength, spread over 5-6 days' : 'Gồm cardio và thể lực, rải đều 5-6 ngày'}
                </span>
              </div>
              <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  {isEn ? 'Strength sessions' : 'Buổi tập lực'}
                </span>
                <span className="text-lg font-black text-stone-900 dark:text-stone-100 tabular-nums">
                  {strengthSessionCount} {isEn ? '/ week' : 'buổi/tuần'}
                </span>
                <span className="block text-[10px] text-stone-400 mt-0.5">
                  {calculated.exerciseAdvice.isLowImpact
                    ? isEn ? 'Chair, wall and band work - no jumping' : 'Ghế, tường và dây kháng lực - không nhảy'
                    : isEn ? 'Compound lifts with progressive overload' : 'Bài đa khớp, tăng tải dần'}
                </span>
              </div>
              <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  {isEn ? 'Daily step target' : 'Bước chân mỗi ngày'}
                </span>
                <span className="text-lg font-black text-stone-900 dark:text-stone-100 tabular-nums">
                  {calculated.exerciseAdvice.dailyStepGoal.toLocaleString(locale)}
                </span>
                <span className="block text-[10px] text-stone-400 mt-0.5">
                  {calculated.exerciseAdvice.isLowImpact
                    ? isEn ? 'Flat ground, build up gradually' : 'Mặt phẳng, tăng dần đều'
                    : isEn ? 'Walk after meals to add NEAT' : 'Đi bộ sau bữa để tăng vận động nền'}
                </span>
              </div>
            </div>

            {/* Gain training focus */}
            {goal === 'gain' && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
                <h3 className="font-extrabold text-base text-stone-900 dark:text-stone-100">
                  {isEn ? GAIN_TRAINING_FOCUS.titleEn : GAIN_TRAINING_FOCUS.titleVi}
                </h3>
                <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(isEn ? GAIN_TRAINING_FOCUS.itemsEn : GAIN_TRAINING_FOCUS.itemsVi).map((item, idx) => (
                    <li key={idx} className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/60 text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                      <span className="font-black text-indigo-500 mr-1.5">{idx + 1}.</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Daily Step Target Counter */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-stone-500 uppercase font-bold tracking-wider">
                    {isEn ? `${goalWord} Step Target` : `Mục Tiêu Bước Chân ${goalWord}`}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-stone-900 dark:text-stone-100 tabular-nums">
                      {loggedSteps.toLocaleString(locale)}
                    </span>
                    <span className="text-xs text-stone-500">
                      / {calculated.exerciseAdvice.dailyStepGoal.toLocaleString(locale)} {isEn ? 'steps/day' : 'bước/ngày'}
                    </span>
                    <span className="text-xs font-semibold text-emerald-600">
                      (~{Math.round(loggedSteps * 0.04)} kcal {isEn ? 'burned' : 'tiêu hao'})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleAddSteps(1000)}
                    className="px-3 py-1.5 bg-white hover:bg-stone-100 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-bold transition-colors"
                  >
                    {isEn ? '+1,000 steps' : '+1,000 bước'}
                  </button>
                  <button
                    onClick={() => handleAddSteps(2500)}
                    className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 rounded-lg text-xs font-bold transition-colors"
                  >
                    {isEn ? '+2,500 steps' : '+2,500 bước'}
                  </button>
                </div>
              </div>

              {/* Step Progress Bar */}
              <div className="w-full bg-stone-100 dark:bg-stone-800 rounded-full h-3 mt-4 overflow-hidden">
                <div
                  className="bg-indigo-500 h-full rounded-full transition-[color,background-color,border-color,box-shadow,transform] duration-300"
                  style={{
                    width: `${Math.min(100, (loggedSteps / calculated.exerciseAdvice.dailyStepGoal) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* 7-Day Workout Routine */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-extrabold text-base text-stone-900 dark:text-stone-100">
                    {scheduleTitle}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {scheduleBlurb}
                  </p>
                </div>
                <span className="text-xs font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full">
                  {completedDays.length}/7 {isEn ? 'sessions done' : 'buổi đã tập'}
                </span>
              </div>

              <div className="space-y-3">
                {calculated.exerciseAdvice.weeklySchedule.map((item, idx) => {
                  const isDone = completedDays.includes(item.dayVi);
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-xl border transition-[color,background-color,border-color,box-shadow,transform] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isDone
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                          : 'bg-stone-50 dark:bg-stone-800/40 border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs ${
                          isDone
                            ? 'bg-emerald-500 text-white'
                            : item.type === 'cardio'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                            : item.type === 'strength'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                        }`}>
                          {isEn ? item.dayEn.slice(0, 3) : item.dayShortVi}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                              {isEn ? item.dayEn : item.dayVi}
                            </span>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              item.type === 'cardio'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : item.type === 'strength'
                                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                                : 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                            }`}>
                              {item.type === 'cardio' ? cardioLabel : item.type === 'strength' ? strengthLabel : recoveryLabel}
                            </span>
                            <span className="text-xs text-stone-400">· {isEn ? item.durationEn : item.durationVi}</span>
                          </div>
                          <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                            {isEn ? item.activityEn : item.activityVi}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleToggleWorkoutDay(item.dayVi)}
                        className={`self-end sm:self-auto px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 ${
                          isDone
                            ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                            : 'bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <span>{isDone ? (isEn ? 'Done (+30 XP)' : 'Đã Xong (+30 XP)') : (isEn ? 'Check In' : 'Điểm Danh Tập')}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: INTERACTIVE DAILY HABIT CHECK-IN */}
        {activeTab === 'lifestyle' && (() => {
          const habits = calculated.exerciseAdvice.lifestyleTips;
          const checkedToday = habitWellness.habitsByDate[todayStr] || [];
          const doneTodayCount = habits.filter((_, idx) => checkedToday.includes(`habit-${idx}`)).length;
          const bestStreak = habits.reduce(
            (max, _, idx) => Math.max(max, computeHabitStreak(habitWellness.habitsByDate, `habit-${idx}`, todayStr)),
            0
          );
          const totalSlots7d = habits.length * 7;
          const completedSlots7d = last7HabitDays.reduce((sum, d) => {
            const list = habitWellness.habitsByDate[d.key] || [];
            return sum + habits.filter((_, idx) => list.includes(`habit-${idx}`)).length;
          }, 0);
          const rate7d = totalSlots7d > 0 ? Math.round((completedSlots7d / totalSlots7d) * 100) : 0;

          return (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Habit Summary Strip */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-heading font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                    {isEn ? 'Daily Habit Check-In' : 'Điểm Danh Thói Quen Hằng Ngày'}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    {isEn
                      ? 'Tick off each habit every day to build streaks and earn +10 XP per check-in.'
                      : 'Tích hoàn thành mỗi ngày để tích chuỗi thói quen bền vững và nhận +10 XP mỗi lần điểm danh.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100">
                    {isEn ? `Today: ${doneTodayCount}/${habits.length}` : `Hôm nay: ${doneTodayCount}/${habits.length}`}
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200">
                    {isEn ? `Best streak: ${bestStreak}d` : `Chuỗi dài nhất: ${bestStreak} ngày`}
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200">
                    {isEn ? `7d rate: ${rate7d}%` : `7 ngày: ${rate7d}%`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {habits.map((tip, idx) => {
                  const habitId = `habit-${idx}`;
                  const isDoneToday = checkedToday.includes(habitId);
                  const streak = computeHabitStreak(habitWellness.habitsByDate, habitId, todayStr);

                  return (
                    <div
                      key={habitId}
                      className={`rounded-2xl border p-5 shadow-xs flex flex-col justify-between gap-4 transition-colors ${
                        isDoneToday
                          ? 'bg-stone-50 dark:bg-stone-800/70 border-stone-400 dark:border-stone-600'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 ${
                            isDoneToday
                              ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                              {isEn ? tip.titleEn : tip.titleVi}
                            </h4>
                            {streak > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-[10px] font-bold tabular-nums">
                                {streak} {isEn ? 'd' : 'ngày'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                            {isEn ? tip.bodyEn : tip.bodyVi}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-stone-200/70 dark:border-stone-800 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5" aria-label={isEn ? 'Last 7 days' : '7 ngày gần nhất'}>
                          {last7HabitDays.map((d) => {
                            const done = (habitWellness.habitsByDate[d.key] || []).includes(habitId);
                            return (
                              <span
                                key={d.key}
                                title={`${d.shortLabel}: ${done ? (isEn ? 'Done' : 'Đã xong') : (isEn ? 'Not yet' : 'Chưa điểm danh')}`}
                                className={`w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-bold ${
                                  done
                                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                                    : d.key === todayStr
                                      ? 'border border-dashed border-stone-400 text-stone-400'
                                      : 'bg-stone-100 dark:bg-stone-800 text-stone-400'
                                }`}
                              >
                                {done ? '✓' : d.shortLabel.slice(0, 2)}
                              </span>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleHabit(habitId)}
                          aria-pressed={isDoneToday}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                            isDoneToday
                              ? 'bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900'
                              : 'bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-300 dark:border-stone-700'
                          }`}
                        >
                          {isDoneToday
                            ? isEn
                              ? 'Done today'
                              : 'Đã xong hôm nay'
                            : isEn
                              ? 'Check in'
                              : 'Điểm danh'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
