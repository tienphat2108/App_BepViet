import React, { useState } from 'react';
import { 
  Activity, 
  HeartPulse, 
  Scale, 
  Flame, 
  CheckCircle2, 
  HelpCircle,
  Apple,
  ShieldCheck,
  AlertTriangle,
  Dumbbell,
  Footprints,
  Calendar,
  Sparkles,
  ShoppingCart,
  ChevronRight,
  Eye,
  ChefHat,
  Award,
  Zap,
  Info
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserHealthProfile, Language, Recipe, WeightLossMealCombo, ShoppingItem } from '../types';
import { calculateHealthMetrics, CURATED_WEIGHT_LOSS_COMBOS } from '../utils/nutrition';
import { getTranslation } from '../utils/i18n';

interface HealthCalculatorProps {
  healthProfile: UserHealthProfile;
  onUpdateProfile: (updated: UserHealthProfile) => void;
  recipes?: Recipe[];
  onApplyMealCombo?: (combo: WeightLossMealCombo) => void;
  onSelectRecipe?: (recipe: Recipe) => void;
  onStartCooking?: (recipe: Recipe) => void;
  onAddIngredientsToShopping?: (items: ShoppingItem[]) => void;
  onAddXP?: (xp: number, reason: string) => void;
  language: Language;
}

export const HealthCalculator: React.FC<HealthCalculatorProps> = ({
  healthProfile,
  onUpdateProfile,
  recipes = [],
  onApplyMealCombo,
  onSelectRecipe,
  onStartCooking,
  onAddIngredientsToShopping,
  onAddXP,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [gender, setGender] = useState<'male' | 'female'>(healthProfile.gender);
  const [age, setAge] = useState<number>(healthProfile.age);
  const [weight, setWeight] = useState<number>(healthProfile.weight);
  const [height, setHeight] = useState<number>(healthProfile.height);
  const [activity, setActivity] = useState<UserHealthProfile['activityLevel']>(healthProfile.activityLevel);
  const [goal, setGoal] = useState<UserHealthProfile['goal']>(healthProfile.goal);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Weight Loss Interactive State
  const [selectedComboId, setSelectedComboId] = useState<string>('combo-1-eat-clean');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [loggedSteps, setLoggedSteps] = useState<number>(7500);
  const [completedDays, setCompletedDays] = useState<string[]>(['Thứ Hai']);
  const [activeTab, setActiveTab] = useState<'menus' | 'exercise' | 'lifestyle'>('menus');

  // Computed metrics live
  const calculated = calculateHealthMetrics(gender, age, weight, height, activity, goal);
  const isOverweightOrObese = calculated.isOverweightOrObese || goal === 'lose';

  const handleSave = () => {
    const updated: UserHealthProfile = {
      gender,
      age,
      weight,
      height,
      activityLevel: activity,
      goal,
      bmi: calculated.bmi,
      bmr: calculated.bmr,
      tdee: calculated.tdee,
      targetDailyCalories: calculated.targetDailyCalories,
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

  const selectedCombo =
    CURATED_WEIGHT_LOSS_COMBOS.find((c) => c.id === selectedComboId) ||
    CURATED_WEIGHT_LOSS_COMBOS[0];

  const getDish = (dishId: string): Recipe | undefined => {
    return recipes.find((r) => r.id === dishId);
  };

  // Apply combo directly to daily meal planner
  const handleApplyCombo = (combo: WeightLossMealCombo) => {
    if (onApplyMealCombo) {
      onApplyMealCombo(combo);
      setActionNotice(`Đã áp dụng "${combo.titleVi}" vào Thực Đơn Hôm Nay! Bạn có thể chuyển sang tab "Thực Đơn Hôm Nay" để xem.`);
      try {
        confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } });
      } catch {
        // ignore
      }
      setTimeout(() => setActionNotice(null), 5000);
    }
  };

  // Add all ingredients of this combo to shopping list
  const handleAddComboToShopping = (combo: WeightLossMealCombo) => {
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
        newItems.push({
          id: `shop-wl-${dish.id}-${ing.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: ing.name,
          nameEn: ing.nameEn,
          quantity: `${ing.amount} ${ing.unit}`,
          aisle: ing.aisle,
          checked: false,
          recipeOrigin: `${dish.title} (${combo.titleVi.split(':')[0]})`,
          estimatedPriceVnd: 15000,
        });
      });
    });

    if (onAddIngredientsToShopping) {
      onAddIngredientsToShopping(newItems);
      setActionNotice(`Đã thêm ${newItems.length} nguyên liệu của thực đơn giảm cân vào Danh Sách Đi Chợ!`);
      try {
        confetti({ particleCount: 35, spread: 50, origin: { y: 0.8 } });
      } catch {
        // ignore
      }
      setTimeout(() => setActionNotice(null), 5000);
    }
  };

  // Complete workout day
  const handleToggleWorkoutDay = (dayName: string) => {
    if (completedDays.includes(dayName)) {
      setCompletedDays(completedDays.filter((d) => d !== dayName));
    } else {
      setCompletedDays([...completedDays, dayName]);
      if (onAddXP) {
        onAddXP(30, `Hoàn thành buổi tập ${dayName}`);
      }
      try {
        confetti({ particleCount: 50, spread: 70, origin: { y: 0.6 } });
      } catch {
        // ignore
      }
      setActionNotice(`Tuyệt vời! Bạn đã hoàn thành buổi tập ${dayName} (+30 XP thưởng)!`);
      setTimeout(() => setActionNotice(null), 4000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
                {t.nutritionTitle}
              </h2>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                {t.nutritionSubtitle}
              </p>
            </div>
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
              BMI: {calculated.bmi} • {calculated.bmiClassification.statusVi}
            </span>
          </div>
        </div>
      </div>

      {/* Action Notification Toast */}
      {actionNotice && (
        <div className="bg-amber-500 text-white p-4 rounded-2xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold">{actionNotice}</span>
          </div>
          <button
            onClick={() => setActionNotice(null)}
            className="text-white/80 hover:text-white text-xs font-bold px-2 py-1 rounded-lg hover:bg-white/10"
          >
            Đóng
          </button>
        </div>
      )}

      {/* OVERWEIGHT / OBESITY ALERT BANNER */}
      {isOverweightOrObese && (
        <div className={`rounded-2xl p-6 border shadow-sm ${
          calculated.bmi >= 25
            ? 'bg-gradient-to-br from-rose-50 via-orange-50 to-amber-50 dark:from-stone-900 dark:via-rose-950/20 dark:to-stone-900 border-rose-200 dark:border-rose-800/60'
            : 'bg-gradient-to-br from-amber-50 via-orange-50 to-stone-50 dark:from-stone-900 dark:via-amber-950/20 dark:to-stone-900 border-amber-200 dark:border-amber-800/60'
        }`}>
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                calculated.bmi >= 25 
                  ? 'bg-rose-500 text-white shadow-md' 
                  : 'bg-amber-500 text-white shadow-md'
              }`}>
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                    calculated.bmi >= 25
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    Chỉ Định Y Khoa & Dinh Dưỡng
                  </span>
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    Chuẩn WHO Châu Á - Thái Bình Dương
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100 mt-1">
                  {calculated.bmi >= 25 
                    ? `Thể trạng BÉO PHÌ (BMI: ${calculated.bmi}) - Cần kiểm soát calo & tập luyện điều độ` 
                    : `Thể trạng THỪA CÂN (BMI: ${calculated.bmi}) - Bật chế độ giảm mỡ thâm hụt lành mạnh`}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mt-1.5 leading-relaxed max-w-3xl">
                  {calculated.bmiClassification.adviceVi}
                </p>
              </div>
            </div>

            {/* Quick action buttons */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto pt-2 md:pt-0">
              <button
                type="button"
                onClick={() => setActiveTab('menus')}
                className="flex-1 md:flex-initial px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold text-center transition-colors flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Apple className="w-4 h-4" />
                <span>Xem Thực Đơn</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('exercise')}
                className="flex-1 md:flex-initial px-4 py-2 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-bold text-center transition-colors flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Dumbbell className="w-4 h-4" />
                <span>Lịch Tập Thể Dục</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Input Form (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-5">
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-500" />
            <span>Thông Số Thể Trạng Cá Nhân</span>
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
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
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
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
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
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                {t.weight}
              </label>
              <input
                type="number"
                min="30"
                max="180"
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                {t.height}
              </label>
              <input
                type="number"
                min="120"
                max="220"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>

          {/* Age */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {t.age} (năm)
            </label>
            <input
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
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {t.activity}
            </label>
            <select
              value={activity}
              onChange={(e) => setActivity(e.target.value as any)}
              className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200 focus:outline-none"
            >
              <option value="sedentary">{t.activitySedentary}</option>
              <option value="light">{t.activityLight}</option>
              <option value="moderate">{t.activityModerate}</option>
              <option value="active">{t.activityActive}</option>
              <option value="very_active">{t.activityVeryActive}</option>
            </select>
          </div>

          {/* Weight Goal */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              {t.goal}
            </label>
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value as any)}
              className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200 focus:outline-none font-medium"
            >
              <option value="lose">{t.goalLose}</option>
              <option value="maintain">{t.goalMaintain}</option>
              <option value="gain">{t.goalGain}</option>
            </select>
          </div>

          <button
            onClick={handleSave}
            className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-xs transition-colors flex items-center justify-center gap-2"
          >
            {savedSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã lưu thành công!</span>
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
            <div className={`rounded-2xl border p-5 shadow-xs transition-all ${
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
              <span className="text-[11px] text-stone-400 block mt-1">Chuẩn WHO Châu Á (18.5 - 22.9)</span>
            </div>

            {/* BMR Card */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">Chỉ Số BMR</span>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl sm:text-3xl font-black text-stone-900 dark:text-stone-100 tabular-nums">
                  {calculated.bmr}
                </span>
                <span className="text-xs text-stone-500 font-medium">kcal</span>
              </div>
              <span className="text-[11px] text-stone-400 block mt-1">Năng lượng tĩnh duy trì sống</span>
            </div>

            {/* TDEE Card */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">Chỉ Số TDEE</span>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {calculated.tdee}
                </span>
                <span className="text-xs text-stone-500 font-medium">kcal</span>
              </div>
              <span className="text-[11px] text-stone-400 block mt-1">Tổng tiêu hao thực tế/ngày</span>
            </div>
          </div>

          {/* Calorie Goal Banner */}
          <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-stone-900 dark:to-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 p-5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider block">
                  {t.targetCalorieTitle}
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                    {calculated.targetDailyCalories}
                  </span>
                  <span className="text-sm font-semibold text-stone-600 dark:text-stone-300">kcal / ngày</span>
                  {isOverweightOrObese && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-full">
                      Thâm hụt -450 kcal
                    </span>
                  )}
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Flame className="w-7 h-7" />
              </div>
            </div>

            {/* Nutritional Doctor Advice */}
            <div className="mt-4 pt-4 border-t border-amber-200/60 dark:border-amber-800/40 text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                {isEn ? calculated.bmiClassification.adviceEn : calculated.bmiClassification.adviceVi}
              </span>
            </div>
          </div>

          {/* Traditional Vietnamese Meal Macro Distribution */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
            <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100 mb-3 flex items-center gap-2">
              <Apple className="w-4 h-4 text-emerald-500" />
              <span>{t.mealCalorieSplit}</span>
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
                <span className="text-[11px] text-stone-500 block">{t.splitBreakfast}</span>
                <span className="text-base font-bold text-stone-800 dark:text-stone-200 tabular-nums mt-0.5 block">
                  ~{breakfastKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-400 block mt-0.5">Phở nhỏ, cháo, đậu hũ</span>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200/50 dark:border-amber-900/50">
                <span className="text-[11px] text-amber-700 dark:text-amber-400 block font-semibold">{t.splitLunch}</span>
                <span className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
                  ~{lunchKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-500 block mt-0.5">1 Mặn, 1 Canh, 1 Xào</span>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
                <span className="text-[11px] text-stone-500 block">{t.splitDinner}</span>
                <span className="text-base font-bold text-stone-800 dark:text-stone-200 tabular-nums mt-0.5 block">
                  ~{dinnerKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-400 block mt-0.5">Cá hấp, canh chua, rau luộc</span>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
                <span className="text-[11px] text-stone-500 block">{t.splitSnack}</span>
                <span className="text-base font-bold text-stone-800 dark:text-stone-200 tabular-nums mt-0.5 block">
                  ~{snackKcal} <span className="text-[10px] font-normal text-stone-400">kcal</span>
                </span>
                <span className="text-[10px] text-stone-400 block mt-0.5">Bưởi, dưa hấu, ổi</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* DEDICATED WEIGHT LOSS MEAL PLANS & EXERCISE HUB FOR OVERWEIGHT/OBESE USERS */}
      <div id="weight-loss-hub" className="space-y-6 pt-4">
        {/* Navigation tabs for Weight-Loss Hub */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-lg font-black text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              <span>Chương Trình Giảm Cân & Thon Gọn Bếp Việt</span>
            </span>
            {isOverweightOrObese && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                Ưu tiên cho BMI {calculated.bmi}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('menus')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'menus'
                  ? 'bg-white dark:bg-stone-900 text-amber-600 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              <Apple className="w-3.5 h-3.5" />
              <span>Thực Đơn Giảm Cân</span>
            </button>
            <button
              onClick={() => setActiveTab('exercise')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'exercise'
                  ? 'bg-white dark:bg-stone-900 text-rose-600 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              <Dumbbell className="w-3.5 h-3.5" />
              <span>Lời Khuyên & Lịch Tập</span>
            </button>
            <button
              onClick={() => setActiveTab('lifestyle')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'lifestyle'
                  ? 'bg-white dark:bg-stone-900 text-emerald-600 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Nguyên Tắc Vàng</span>
            </button>
          </div>
        </div>

        {/* TAB 1: CURATED WEIGHT LOSS MEAL PLANS */}
        {activeTab === 'menus' && (
          <div id="weight-loss-menus" className="space-y-6 animate-in fade-in duration-200">
            {/* Header with combo pills */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Apple className="w-5 h-5 text-emerald-500" />
                    <span>Bộ Thực Đơn Giảm Mỡ Chuẩn Vị Việt (1,140 - 1,315 kcal)</span>
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Các món ăn quen thuộc, ít dầu mỡ, nhiều canh rau giải nhiệt và đạm nạc giúp bạn no lâu mà vẫn thâm hụt calo hiệu quả.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleApplyCombo(selectedCombo)}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Áp Dụng Vào Thực Đơn Hôm Nay</span>
                  </button>
                  <button
                    onClick={() => handleAddComboToShopping(selectedCombo)}
                    className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Thêm Vào Đi Chợ</span>
                  </button>
                </div>
              </div>

              {/* Combo Selection Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                {CURATED_WEIGHT_LOSS_COMBOS.map((combo) => {
                  const isSelected = combo.id === selectedComboId;
                  const deficit = calculated.tdee - combo.totalCalories;
                  return (
                    <button
                      key={combo.id}
                      onClick={() => setSelectedComboId(combo.id)}
                      className={`p-3 rounded-xl text-left border transition-all ${
                        isSelected
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 shadow-xs ring-1 ring-amber-400'
                          : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-800 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                          {combo.totalCalories} kcal
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Thâm hụt -{deficit} kcal
                        </span>
                      </div>
                      <h4 className="font-bold text-xs text-stone-900 dark:text-stone-100 line-clamp-1">
                        {combo.titleVi.split(':')[1] || combo.titleVi}
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                        {combo.highlightVi}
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
                    {selectedCombo.titleVi}
                  </span>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                    {selectedCombo.descriptionVi}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="text-xs text-stone-500 block">Năng lượng combo</span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {selectedCombo.totalCalories} kcal
                    </span>
                  </div>
                  <div className="text-right border-l pl-3 border-emerald-200 dark:border-emerald-800">
                    <span className="text-xs text-stone-500 block">Thâm hụt an toàn</span>
                    <span className="text-lg font-black text-rose-600 dark:text-rose-400 tabular-nums">
                      -{calculated.tdee - selectedCombo.totalCalories} kcal
                    </span>
                  </div>
                </div>
              </div>

              {/* Meal Breakdown for Selected Combo */}
              <div className="space-y-4">
                {/* 1. Bữa Sáng */}
                <div>
                  <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span>Bữa Sáng Thanh Nhẹ (~200 - 250 kcal)</span>
                  </h4>
                  {(() => {
                    const dish = getDish(selectedCombo.breakfastDishId);
                    if (!dish) return null;
                    return (
                      <div className="flex items-center justify-between p-3.5 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60 hover:border-amber-400 transition-colors">
                        <div className="flex items-center gap-3">
                          <img
                            src={dish.image}
                            alt={dish.title}
                            className="w-14 h-14 rounded-lg object-cover"
                          />
                          <div>
                            <span className="text-[10px] font-bold text-amber-600 uppercase">Món Điểm Tâm</span>
                            <h5 className="font-bold text-sm text-stone-900 dark:text-stone-100">{dish.title}</h5>
                            <span className="text-xs text-stone-500">{dish.calories} kcal • {dish.protein}g đạm • {dish.prepTimeMinutes + dish.cookTimeMinutes} phút</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {onSelectRecipe && (
                            <button
                              onClick={() => onSelectRecipe(dish)}
                              className="p-2 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                              title="Xem chi tiết"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {onStartCooking && (
                            <button
                              onClick={() => onStartCooking(dish)}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                            >
                              <ChefHat className="w-3.5 h-3.5" />
                              <span>Nấu</span>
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
                    <span>Bữa Trưa Chuẩn Việt (1 Mặn · 1 Canh · 1 Xào)</span>
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { role: 'Món Mặn (Đạm cao)', dishId: selectedCombo.lunchManDishId },
                      { role: 'Món Canh (Thanh nhiệt)', dishId: selectedCombo.lunchCanhDishId },
                      { role: 'Món Xào / Luộc (Nhiều xơ)', dishId: selectedCombo.lunchXaoDishId },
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
                              <img
                                src={dish.image}
                                alt={dish.title}
                                className="w-full h-28 rounded-lg object-cover"
                              />
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs">
                                {item.role}
                              </span>
                            </div>
                            <h5 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 line-clamp-1">
                              {dish.title}
                            </h5>
                            <div className="flex items-center justify-between text-xs text-stone-500 mt-1">
                              <span className="font-semibold text-amber-600">{dish.calories} kcal</span>
                              <span>{dish.protein}g đạm</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-stone-200/50 dark:border-stone-700/50">
                            {onSelectRecipe && (
                              <button
                                onClick={() => onSelectRecipe(dish)}
                                className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-medium"
                              >
                                Chi tiết
                              </button>
                            )}
                            {onStartCooking && (
                              <button
                                onClick={() => onStartCooking(dish)}
                                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-md text-xs font-bold"
                              >
                                Nấu món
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
                    <span>Bữa Tối Dễ Tiêu Hóa (1 Mặn Hấp/Rim · 1 Canh Nhẹ · 1 Đĩa Xanh)</span>
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { role: 'Món Mặn (Cá / Gà ít mỡ)', dishId: selectedCombo.dinnerManDishId },
                      { role: 'Món Canh (Thải độc)', dishId: selectedCombo.dinnerCanhDishId },
                      { role: 'Món Xào / Salad (No lâu)', dishId: selectedCombo.dinnerXaoDishId },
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
                              <img
                                src={dish.image}
                                alt={dish.title}
                                className="w-full h-28 rounded-lg object-cover"
                              />
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs">
                                {item.role}
                              </span>
                            </div>
                            <h5 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 line-clamp-1">
                              {dish.title}
                            </h5>
                            <div className="flex items-center justify-between text-xs text-stone-500 mt-1">
                              <span className="font-semibold text-amber-600">{dish.calories} kcal</span>
                              <span>{dish.protein}g đạm</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-stone-200/50 dark:border-stone-700/50">
                            {onSelectRecipe && (
                              <button
                                onClick={() => onSelectRecipe(dish)}
                                className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-medium"
                              >
                                Chi tiết
                              </button>
                            )}
                            {onStartCooking && (
                              <button
                                onClick={() => onStartCooking(dish)}
                                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-md text-xs font-bold"
                              >
                                Nấu món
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
              <div className="flex items-start gap-3">
                <Dumbbell className={`w-5 h-5 mt-0.5 shrink-0 ${
                  calculated.bmi >= 28 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                }`} />
                <div>
                  <h4 className="font-bold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                    Lời Khuyên Tập Luyện Y Khoa Cho Chỉ Số BMI {calculated.bmi}
                  </h4>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 mt-1 leading-relaxed">
                    {calculated.exerciseAdvice.workoutSummaryVi}
                  </p>
                  {calculated.bmi >= 25 && (
                    <div className="mt-2.5 p-3 bg-white/80 dark:bg-stone-900/80 rounded-xl text-xs text-stone-700 dark:text-stone-300 border border-stone-200/60 dark:border-stone-800">
                      <strong className="text-rose-600 dark:text-rose-400">Cảnh Báo Khớp Gối & Cột Sống:</strong> Khi thừa cân, mỗi bước chạy dồn lực gấp 3-4 lần trọng lượng cơ thể lên sụn gối. <em>Tuyệt đối không chạy bộ gắng sức hay nhảy dây cao</em>. Hãy bắt đầu bằng đi bộ nhanh đều chân (Brisk Walking), đạp xe tại chỗ và bơi lội nhẹ nhàng!
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Daily Step Target Counter */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Footprints className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-xs text-stone-500 uppercase font-bold tracking-wider">
                      Mục Tiêu Bước Chân Giảm Cân
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-stone-900 dark:text-stone-100 tabular-nums">
                        {loggedSteps.toLocaleString()}
                      </span>
                      <span className="text-xs text-stone-500">
                        / {calculated.exerciseAdvice.dailyStepGoal.toLocaleString()} bước/ngày
                      </span>
                      <span className="text-xs font-semibold text-emerald-600">
                        (~{Math.round(loggedSteps * 0.04)} kcal tiêu hao)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setLoggedSteps((prev) => prev + 1000)}
                    className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-lg text-xs font-bold"
                  >
                    +1,000 bước
                  </button>
                  <button
                    onClick={() => setLoggedSteps((prev) => prev + 2500)}
                    className="px-3 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold"
                  >
                    +2,500 bước
                  </button>
                </div>
              </div>

              {/* Step Progress Bar */}
              <div className="w-full bg-stone-100 dark:bg-stone-800 rounded-full h-3 mt-4 overflow-hidden">
                <div
                  className="bg-indigo-500 h-full rounded-full transition-all duration-300"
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
                  <h3 className="font-extrabold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-amber-500" />
                    <span>Lịch Tập Luyện Giảm Cân 7 Ngày Trong Tuần</span>
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Được thiết kế khoa học: xen kẽ Cardio đốt mỡ, Thể lực tăng cơ và Ngày phục hồi bảo vệ khớp.
                  </p>
                </div>
                <span className="text-xs font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full">
                  {completedDays.length}/7 buổi đã tập
                </span>
              </div>

              <div className="space-y-3">
                {calculated.exerciseAdvice.weeklySchedule.map((item, idx) => {
                  const isDone = completedDays.includes(item.dayVi);
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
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
                          {item.dayVi.replace('Thứ ', 'T')}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                              {item.dayVi}
                            </span>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              item.type === 'cardio'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : item.type === 'strength'
                                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                                : 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                            }`}>
                              {item.type === 'cardio' ? 'Cardio Đốt Mỡ' : item.type === 'strength' ? 'Thể Lực Tăng Cơ' : 'Phục Hồi Khớp'}
                            </span>
                            <span className="text-xs text-stone-400">· {item.duration}</span>
                          </div>
                          <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                            {item.activityVi}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleToggleWorkoutDay(item.dayVi)}
                        className={`self-end sm:self-auto px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                          isDone
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-stone-600 hover:border-emerald-500'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isDone ? 'Đã Xong (+30 XP)' : 'Điểm Danh Tập'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: GOLDEN LIFESTYLE RULES */}
        {activeTab === 'lifestyle' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in duration-200">
            {calculated.exerciseAdvice.lifestyleTipsVi.map((tip, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex items-start gap-3.5"
              >
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 font-black text-sm flex items-center justify-center shrink-0">
                  {idx + 1}
                </div>
                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 mb-1">
                    {idx === 0 && 'Uống Nước Đúng Thời Điểm'}
                    {idx === 1 && 'Trình Tự Ăn Khoa Học'}
                    {idx === 2 && 'Cắt Giảm Đồ Uống Ngọt'}
                    {idx === 3 && 'Giấc Ngủ & Hormone Ghrelin'}
                  </h4>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {tip}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
