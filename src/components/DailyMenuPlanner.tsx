import React from 'react';
import { 
  Sparkles, 
  RotateCw, 
  ShoppingCart, 
  Flame, 
  ChefHat, 
  Info, 
  SunMedium, 
  Sun, 
  Moon,
  Apple
} from 'lucide-react';
import { DailyMealPlan, Recipe, Language, ShoppingItem } from '../types';
import { getTranslation } from '../utils/i18n';
import { getRandomRecipe, calculateDailyMealPlanCalories } from '../utils/mealRandomizer';

interface DailyMenuPlannerProps {
  plan: DailyMealPlan;
  recipes: Recipe[];
  onUpdatePlan: (updatedPlan: DailyMealPlan) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onAddIngredientsToShopping: (items: ShoppingItem[]) => void;
  targetDailyCalories: number;
  userBmi?: number;
  onSwitchToNutritionTab?: () => void;
  language: Language;
}

export const DailyMenuPlanner: React.FC<DailyMenuPlannerProps> = ({
  plan,
  recipes,
  onUpdatePlan,
  onSelectRecipe,
  onStartCooking,
  onAddIngredientsToShopping,
  targetDailyCalories,
  userBmi,
  onSwitchToNutritionTab,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const caloriesBreakdown = calculateDailyMealPlanCalories(plan);
  const diffCalories = targetDailyCalories - caloriesBreakdown.total;

  // Re-roll entire day
  const handleRerollEntireDay = () => {
    const manPool = recipes.filter((r) => r.category === 'man');
    const canhPool = recipes.filter((r) => r.category === 'canh');
    const xaoPool = recipes.filter((r) => r.category === 'xao');
    const sangPool = recipes.filter((r) => r.category === 'sang' || r.mealTime === 'sang');

    const newBreakfast = sangPool[Math.floor(Math.random() * sangPool.length)] || recipes[0];
    const newLMan = manPool[Math.floor(Math.random() * manPool.length)] || recipes[0];
    const newLCanh = canhPool[Math.floor(Math.random() * canhPool.length)] || recipes[1];
    const newLXao = xaoPool[Math.floor(Math.random() * xaoPool.length)] || recipes[2];

    const dManPool = manPool.filter((r) => r.id !== newLMan?.id);
    const newDMan = (dManPool.length > 0 ? dManPool : manPool)[Math.floor(Math.random() * (dManPool.length || manPool.length))] || recipes[0];

    const dCanhPool = canhPool.filter((r) => r.id !== newLCanh?.id);
    const newDCanh = (dCanhPool.length > 0 ? dCanhPool : canhPool)[Math.floor(Math.random() * (dCanhPool.length || canhPool.length))] || recipes[1];

    const dXaoPool = xaoPool.filter((r) => r.id !== newLXao?.id);
    const newDXao = (dXaoPool.length > 0 ? dXaoPool : xaoPool)[Math.floor(Math.random() * (dXaoPool.length || xaoPool.length))] || recipes[2];

    onUpdatePlan({
      ...plan,
      breakfast: newBreakfast,
      lunch: { man: newLMan, canh: newLCanh, xao: newLXao },
      dinner: { man: newDMan, canh: newDCanh, xao: newDXao },
    });
  };

  // Generate lightweight, healthy weight-loss meal day
  const handleGenerateWeightLossDay = () => {
    const manPool = recipes.filter(
      (r) =>
        r.category === 'man' &&
        (r.calories <= 320 ||
          r.tags?.some((t) => t.includes('giảm cân') || t.includes('eat clean') || t.includes('món hấp')))
    );
    const canhPool = recipes.filter(
      (r) => r.category === 'canh' && (r.calories <= 220 || r.tags?.some((t) => t.includes('thanh nhiệt')))
    );
    const xaoPool = recipes.filter(
      (r) => r.category === 'xao' && (r.calories <= 200 || r.tags?.some((t) => t.includes('rau') || t.includes('eat clean')))
    );
    const sangPool = recipes.filter(
      (r) => (r.category === 'sang' || r.mealTime === 'sang') && r.calories <= 400
    );

    const safeMan = manPool.length > 0 ? manPool : recipes.filter((r) => r.category === 'man');
    const safeCanh = canhPool.length > 0 ? canhPool : recipes.filter((r) => r.category === 'canh');
    const safeXao = xaoPool.length > 0 ? xaoPool : recipes.filter((r) => r.category === 'xao');
    const safeSang = sangPool.length > 0 ? sangPool : recipes;

    const newBreakfast = safeSang[Math.floor(Math.random() * safeSang.length)];
    const newLMan = safeMan[Math.floor(Math.random() * safeMan.length)];
    const newLCanh = safeCanh[Math.floor(Math.random() * safeCanh.length)];
    const newLXao = safeXao[Math.floor(Math.random() * safeXao.length)];

    const dManPool = safeMan.filter((r) => r.id !== newLMan?.id);
    const newDMan = (dManPool.length > 0 ? dManPool : safeMan)[Math.floor(Math.random() * (dManPool.length || safeMan.length))];

    const dCanhPool = safeCanh.filter((r) => r.id !== newLCanh?.id);
    const newDCanh = (dCanhPool.length > 0 ? dCanhPool : safeCanh)[Math.floor(Math.random() * (dCanhPool.length || safeCanh.length))];

    const dXaoPool = safeXao.filter((r) => r.id !== newLXao?.id);
    const newDXao = (dXaoPool.length > 0 ? dXaoPool : safeXao)[Math.floor(Math.random() * (dXaoPool.length || safeXao.length))];

    onUpdatePlan({
      ...plan,
      breakfast: newBreakfast,
      lunch: { man: newLMan, canh: newLCanh, xao: newLXao },
      dinner: { man: newDMan, canh: newDCanh, xao: newDXao },
    });
  };

  // Re-roll individual item
  const handleRerollSingle = (
    meal: 'breakfast' | 'lunch.man' | 'lunch.canh' | 'lunch.xao' | 'dinner.man' | 'dinner.canh' | 'dinner.xao'
  ) => {
    if (meal === 'breakfast') {
      const sangPool = recipes.filter((r) => r.category === 'sang' || r.mealTime === 'sang');
      const pick = getRandomRecipe(sangPool, undefined, plan.breakfast ? [plan.breakfast.id] : []);
      onUpdatePlan({ ...plan, breakfast: pick || plan.breakfast });
      return;
    }

    const [mealTime, subCat] = meal.split('.') as ['lunch' | 'dinner', 'man' | 'canh' | 'xao'];
    const currentId = plan[mealTime][subCat]?.id;
    const pool = recipes.filter((r) => r.category === subCat);
    const pick = getRandomRecipe(pool, subCat, currentId ? [currentId] : []);
    
    if (pick) {
      onUpdatePlan({
        ...plan,
        [mealTime]: {
          ...plan[mealTime],
          [subCat]: pick,
        },
      });
    }
  };

  // Add all ingredients from current plan to shopping list
  const handleAddAllToShopping = () => {
    const allDishes = [
      plan.breakfast,
      plan.lunch.man,
      plan.lunch.canh,
      plan.lunch.xao,
      plan.dinner.man,
      plan.dinner.canh,
      plan.dinner.xao,
    ].filter(Boolean) as Recipe[];

    const newItems: ShoppingItem[] = [];
    allDishes.forEach((dish) => {
      dish.ingredients.forEach((ing) => {
        newItems.push({
          id: `shop-${dish.id}-${ing.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: ing.name,
          nameEn: ing.nameEn,
          quantity: `${ing.amount} ${ing.unit}`,
          aisle: ing.aisle,
          checked: false,
          recipeOrigin: dish.title,
          estimatedPriceVnd: 15000,
        });
      });
    });

    onAddIngredientsToShopping(newItems);
  };

  const renderDishMiniCard = (
    dish: Recipe | null,
    subLabelVi: string,
    subLabelEn: string,
    onReroll: () => void
  ) => {
    if (!dish) return null;
    const title = isEn && dish.titleEn ? dish.titleEn : dish.title;

    return (
      <div className="bg-stone-50 dark:bg-stone-800/80 rounded-xl p-3 border border-stone-200/80 dark:border-stone-700/80 flex flex-col justify-between hover:border-amber-400 dark:hover:border-amber-600 transition-colors">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
              {isEn ? subLabelEn : subLabelVi}
            </span>
            <button
              onClick={onReroll}
              title={t.rerollDish}
              className="p-1 hover:bg-stone-200 dark:hover:bg-stone-700 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div 
            className="flex items-center gap-3 cursor-pointer group"
            onClick={() => onSelectRecipe(dish)}
          >
            <img loading="lazy" decoding="async"
              src={dish.image}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-lg object-cover shrink-0 group-hover:scale-105 transition-transform"
            />
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate group-hover:text-amber-600 dark:group-hover:text-amber-400">
                {title}
              </h4>
              <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                <span className="tabular-nums font-medium">{dish.calories} kcal</span>
                <span aria-hidden="true">·</span>
                <span>{dish.prepTimeMinutes + dish.cookTimeMinutes}p</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-stone-200/60 dark:border-stone-700/60 flex items-center justify-between text-xs">
          <button
            onClick={() => onSelectRecipe(dish)}
            className="text-stone-600 dark:text-stone-300 hover:underline text-[11px] font-medium"
          >
            {isEn ? 'View recipe' : 'Xem công thức'}
          </button>
          <button
            onClick={() => onStartCooking(dish)}
            className="text-amber-600 dark:text-amber-400 font-semibold hover:underline text-[11px] flex items-center gap-1"
          >
            <ChefHat className="w-3 h-3" />
            <span>{isEn ? 'Cook' : 'Nấu'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-amber-600 to-orange-500 rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            {isEn ? 'Smart Vietnamese Meal Engine' : 'Gợi Ý Mâm Cơm Việt Chuẩn Vị'}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t.dailyMenuTitle}
          </h2>
          <p className="mt-2 text-amber-50 text-sm sm:text-base leading-relaxed">
            {t.dailyMenuSubtitle}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={handleRerollEntireDay}
              className="px-4 py-2.5 bg-white text-stone-900 hover:bg-stone-100 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all"
            >
              <RotateCw className="w-4 h-4 text-amber-600" />
              <span>{t.rerollAll}</span>
            </button>

            <button
              onClick={handleGenerateWeightLossDay}
              className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all"
              title="Tự động chọn các món ít calo, giàu đạm và rau xanh"
            >
              <Apple className="w-4 h-4" />
              <span>Gợi Ý Mâm Giảm Cân (Eat Clean)</span>
            </button>

            <button
              onClick={handleAddAllToShopping}
              className="px-4 py-2.5 bg-black/25 hover:bg-black/35 text-white rounded-xl font-semibold text-xs sm:text-sm flex items-center gap-2 backdrop-blur-md transition-all border border-white/20"
            >
              <ShoppingCart className="w-4 h-4 text-amber-300" />
              <span>{t.addMenuToShopping}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Overweight / Obese recommendation banner */}
      {userBmi && userBmi >= 23 && (
        <div className="bg-gradient-to-r from-amber-50 to-rose-50 dark:from-amber-950/30 dark:to-rose-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Apple className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                Gợi Ý Dành Cho Thể Trạng Thừa Cân / Béo Phì (BMI: {userBmi})
              </h4>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                Nên ưu tiên thực đơn dưới 1,300 kcal (ức gà, cá hấp, canh bí đao, rau luộc) và tập thể dục 30-40 phút mỗi ngày để giảm mỡ an toàn.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleGenerateWeightLossDay}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tạo Mâm Giảm Mỡ</span>
            </button>
            {onSwitchToNutritionTab && (
              <button
                onClick={onSwitchToNutritionTab}
                className="px-3.5 py-2 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-bold transition-colors"
              >
                Lịch Tập Thể Dục
              </button>
            )}
          </div>
        </div>
      )}

      {/* Calorie Balance Summary Card */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-stone-900 dark:text-stone-100 font-bold text-base">
              <Flame className="w-5 h-5 text-orange-500" />
              <span>{t.totalEstimatedCalories}</span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Dựa trên khẩu phần tiêu chuẩn cho gia đình 3-4 người
            </p>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right">
              <span className="text-xs text-stone-500 dark:text-stone-400 block">Thực đơn hôm nay</span>
              <span className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {caloriesBreakdown.total} <span className="text-xs font-normal text-stone-500">kcal</span>
              </span>
            </div>

            <div className="h-8 w-px bg-stone-200 dark:bg-stone-800" />

            <div>
              <span className="text-xs text-stone-500 dark:text-stone-400 block">{t.targetCalories}</span>
              <span className="text-xl sm:text-2xl font-black text-stone-800 dark:text-stone-200 tabular-nums">
                {targetDailyCalories} <span className="text-xs font-normal text-stone-500">kcal</span>
              </span>
            </div>
          </div>
        </div>

        {/* Visual Calorie Meter */}
        <div className="mt-4">
          <div className="w-full bg-stone-100 dark:bg-stone-800 h-2.5 rounded-full overflow-hidden flex">
            <div
              style={{ width: `${Math.min(100, (caloriesBreakdown.breakfast / targetDailyCalories) * 100)}%` }}
              className="bg-amber-400 h-full"
              title={`Sáng: ${caloriesBreakdown.breakfast} kcal`}
            />
            <div
              style={{ width: `${Math.min(100, (caloriesBreakdown.lunch / targetDailyCalories) * 100)}%` }}
              className="bg-amber-600 h-full"
              title={`Trưa: ${caloriesBreakdown.lunch} kcal`}
            />
            <div
              style={{ width: `${Math.min(100, (caloriesBreakdown.dinner / targetDailyCalories) * 100)}%` }}
              className="bg-orange-600 h-full"
              title={`Tối: ${caloriesBreakdown.dinner} kcal`}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Sáng ({caloriesBreakdown.breakfast} kcal)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-600" /> Trưa ({caloriesBreakdown.lunch} kcal)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-600" /> Tối ({caloriesBreakdown.dinner} kcal)
              </span>
            </div>
            <span className="font-medium text-stone-700 dark:text-stone-300">
              {diffCalories >= 0 ? `Còn dư ${diffCalories} kcal` : `Vượt ${Math.abs(diffCalories)} kcal`}
            </span>
          </div>
        </div>
      </div>

      {/* 1. Bữa Sáng */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <SunMedium className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                {t.breakfastSection}
              </h3>
              <span className="text-xs text-stone-500">Món điểm tâm thơm lừng khởi đầu ngày mới</span>
            </div>
          </div>
          <button
            onClick={() => handleRerollSingle('breakfast')}
            className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
          >
            <RotateCw className="w-3 h-3" />
            <span>{t.rerollDish}</span>
          </button>
        </div>

        <div className="max-w-md">
          {renderDishMiniCard(plan.breakfast, 'Món Sáng', 'Breakfast', () => handleRerollSingle('breakfast'))}
        </div>
      </div>

      {/* 2. Bữa Trưa (1 Mặn - 1 Canh - 1 Xào) */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <Sun className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                {t.lunchSection}
              </h3>
              <span className="text-xs text-stone-500">Bộ 3 món kinh điển mâm cơm Việt (1 Mặn, 1 Canh, 1 Xào)</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderDishMiniCard(plan.lunch.man, 'Món Mặn (Đậm Đà)', 'Savory Course', () => handleRerollSingle('lunch.man'))}
          {renderDishMiniCard(plan.lunch.canh, 'Món Canh (Thanh Mát)', 'Soup Course', () => handleRerollSingle('lunch.canh'))}
          {renderDishMiniCard(plan.lunch.xao, 'Món Xào (Giòn Xanh)', 'Stir-fry Course', () => handleRerollSingle('lunch.xao'))}
        </div>
      </div>

      {/* 3. Bữa Tối (1 Mặn - 1 Canh - 1 Xào) */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Moon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                {t.dinnerSection}
              </h3>
              <span className="text-xs text-stone-500">Mâm cơm sum vầy ấm cúng sau ngày dài làm việc</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderDishMiniCard(plan.dinner.man, 'Món Mặn (Kho/Rim/Áp chảo)', 'Savory Course', () => handleRerollSingle('dinner.man'))}
          {renderDishMiniCard(plan.dinner.canh, 'Món Canh (Giải Nhiệt)', 'Soup Course', () => handleRerollSingle('dinner.canh'))}
          {renderDishMiniCard(plan.dinner.xao, 'Món Xào (Tươi Giòn)', 'Stir-fry Course', () => handleRerollSingle('dinner.xao'))}
        </div>
      </div>
    </div>
  );
};
