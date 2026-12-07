import React, { useEffect, useMemo, useState } from 'react';
import {
  UtensilsCrossed,
  RotateCw,
  ShoppingCart,
  Flame,
  ChefHat,
  SunMedium,
  Sun,
  Moon,
  Apple,
  CheckCircle2,
  Target,
  Compass,
  Pin,
  PinOff,
  CalendarRange,
  Calendar,
  SlidersHorizontal,
  Users,
  Wallet,
  Timer,
} from 'lucide-react';
import {
  DailyMealPlan,
  MealCuisinePreference,
  MealDietPreset,
  PantryItem,
  Recipe,
  Language,
  ShoppingItem,
  WeekdayKey,
  WeeklyMealPlan,
} from '../types';
import { getTranslation } from '../utils/i18n';
import {
  calculateDailyMealPlanCalories,
  collectShoppingItemsFromPlans,
  estimateDailyMealPlanCostVnd,
  generateDailyMealPlan,
  generateWeeklyMealPlan,
  getRecipeSlot,
  getTodayWeekdayKey,
  MEAL_DIET_PRESETS,
  MEAL_PLANNER_VERSION,
  pickReplacementRecipe,
  setRecipeSlot,
  WEEKDAY_ORDER,
  type MealSlotKey,
} from '../utils/mealRandomizer';
import { loadWeeklyMealPlan, saveWeeklyMealPlan } from '../services/storage';
import { DishPickerModal } from './DishPickerModal';
import { MealPrepTimelineModal } from './MealPrepTimelineModal';
import { FamilyKitchenPanel } from './FamilyKitchenPanel';
import type { FamilyKitchenState } from '../services/familyKitchen';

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
  pantryItems?: PantryItem[];
  assumeBasicStaples?: boolean;
  defaultHouseholdSize?: number;
  familyKitchen?: FamilyKitchenState;
  onUpdateFamilyKitchen?: (next: FamilyKitchenState) => void;
  onStartBackgroundTimer?: (label: string, seconds: number, recipeTitle?: string) => void;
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
  pantryItems = [],
  assumeBasicStaples = true,
  defaultHouseholdSize = 3,
  familyKitchen,
  onUpdateFamilyKitchen,
  onStartBackgroundTimer,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const todayKey = useMemo(() => getTodayWeekdayKey(), []);

  const [viewMode, setViewMode] = useState<'today' | 'week'>('today');
  const [selectedWeekday, setSelectedWeekday] = useState<WeekdayKey>(todayKey);
  const [householdSize, setHouseholdSize] = useState<number>(() =>
    Math.min(8, Math.max(1, plan.householdSize ?? defaultHouseholdSize))
  );
  const [subtractPantryOnExport, setSubtractPantryOnExport] = useState(true);
  const [timelineState, setTimelineState] = useState<{ label: string; dishes: Recipe[] } | null>(null);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyMealPlan>(() =>
    loadWeeklyMealPlan(recipes, targetDailyCalories, plan)
  );
  const [pickerState, setPickerState] = useState<{
    slot: MealSlotKey;
    label: string;
  } | null>(null);
  const [shoppingNotice, setShoppingNotice] = useState<string | null>(null);

  useEffect(() => {
    saveWeeklyMealPlan(weeklyPlan);
  }, [weeklyPlan]);

  // Đồng bộ 2 chiều giữa ngày hôm nay ở chế độ 1 ngày và ngày hôm nay trong lịch tuần
  const activePlan: DailyMealPlan =
    viewMode === 'today' ? plan : weeklyPlan.days[selectedWeekday] || plan;

  const activeCuisine: MealCuisinePreference =
    (viewMode === 'week' ? weeklyPlan.cuisine : activePlan.cuisine) === 'all' ? 'all' : 'vietnam';
  const activeDiet: MealDietPreset =
    (viewMode === 'week' ? weeklyPlan.diet : activePlan.diet) || 'balanced';
  const pinnedSlots = useMemo(() => new Set<MealSlotKey>(activePlan.pinnedSlots || []), [activePlan.pinnedSlots]);

  const commitActivePlan = (nextPlan: DailyMealPlan) => {
    if (viewMode === 'today') {
      onUpdatePlan(nextPlan);
      setWeeklyPlan((prev) => ({
        ...prev,
        cuisine: nextPlan.cuisine ?? prev.cuisine,
        diet: nextPlan.diet ?? prev.diet,
        days: {
          ...prev.days,
          [todayKey]: nextPlan,
        },
      }));
    } else {
      setWeeklyPlan((prev) => ({
        ...prev,
        cuisine: nextPlan.cuisine ?? prev.cuisine,
        diet: nextPlan.diet ?? prev.diet,
        days: {
          ...prev.days,
          [selectedWeekday]: nextPlan,
        },
      }));
      if (selectedWeekday === todayKey) {
        onUpdatePlan(nextPlan);
      }
    }
  };

  const caloriesBreakdown = calculateDailyMealPlanCalories(activePlan);
  const diffCalories = targetDailyCalories - caloriesBreakdown.total;
  const isOnTarget = Math.abs(diffCalories) <= 150;
  const isOverTarget = diffCalories < -150;
  const meterDenominator = Math.max(targetDailyCalories, caloriesBreakdown.total, 1);

  const weeklyStats = useMemo(() => {
    const totals = WEEKDAY_ORDER.map((d) =>
      calculateDailyMealPlanCalories(weeklyPlan.days[d.key]).total
    );
    const sum = totals.reduce((a, b) => a + b, 0);
    return {
      total: sum,
      avg: Math.round(sum / 7),
    };
  }, [weeklyPlan]);

  const showShoppingFlash = (msg: string) => {
    setShoppingNotice(msg);
    window.setTimeout(() => setShoppingNotice(null), 3500);
  };

  const handleChangeCuisine = (nextCuisine: MealCuisinePreference) => {
    if (nextCuisine === activeCuisine) return;
    if (viewMode === 'week') {
      const nextWeek = generateWeeklyMealPlan(recipes, {
        weekStartDate: weeklyPlan.weekStartDate,
        targetCalories: targetDailyCalories,
        cuisine: nextCuisine,
        diet: activeDiet,
        previousWeek: weeklyPlan,
      });
      setWeeklyPlan(nextWeek);
      onUpdatePlan(nextWeek.days[todayKey]);
      return;
    }
    commitActivePlan(
      generateDailyMealPlan(recipes, {
        dateStr: activePlan.date,
        targetCalories: targetDailyCalories,
        cuisine: nextCuisine,
        diet: activeDiet,
        pinnedSlots: activePlan.pinnedSlots,
        previousPlan: activePlan,
      })
    );
  };

  const handleChangeDiet = (nextDiet: MealDietPreset) => {
    if (viewMode === 'week') {
      const nextWeek = generateWeeklyMealPlan(recipes, {
        weekStartDate: weeklyPlan.weekStartDate,
        targetCalories: targetDailyCalories,
        cuisine: activeCuisine,
        diet: nextDiet,
        previousWeek: weeklyPlan,
      });
      setWeeklyPlan(nextWeek);
      onUpdatePlan(nextWeek.days[todayKey]);
      return;
    }
    commitActivePlan(
      generateDailyMealPlan(recipes, {
        dateStr: activePlan.date,
        targetCalories: targetDailyCalories,
        cuisine: activeCuisine,
        diet: nextDiet,
        pinnedSlots: activePlan.pinnedSlots,
        previousPlan: activePlan,
      })
    );
  };

  const handleRerollEntireDay = () => {
    commitActivePlan(
      generateDailyMealPlan(recipes, {
        dateStr: activePlan.date,
        targetCalories: targetDailyCalories,
        cuisine: activeCuisine,
        diet: activeDiet,
        pinnedSlots: activePlan.pinnedSlots,
        previousPlan: activePlan,
      })
    );
  };

  const handleRerollEntireWeek = () => {
    const nextWeek = generateWeeklyMealPlan(recipes, {
      weekStartDate: weeklyPlan.weekStartDate,
      targetCalories: targetDailyCalories,
      cuisine: activeCuisine,
      diet: activeDiet,
      previousWeek: weeklyPlan,
    });
    setWeeklyPlan(nextWeek);
    onUpdatePlan(nextWeek.days[todayKey]);
  };

  const handleTogglePin = (slot: MealSlotKey) => {
    const current = activePlan.pinnedSlots || [];
    const nextPinned = current.includes(slot)
      ? current.filter((s) => s !== slot)
      : [...current, slot];
    commitActivePlan({
      ...activePlan,
      pinnedSlots: nextPinned,
      plannerVersion: MEAL_PLANNER_VERSION,
    });
  };

  const handleRerollSingle = (slot: MealSlotKey) => {
    const pick = pickReplacementRecipe(recipes, slot, activePlan, {
      targetCalories: targetDailyCalories,
      cuisine: activeCuisine,
      diet: activeDiet,
    });
    if (!pick) return;

    commitActivePlan({
      ...setRecipeSlot(activePlan, slot, pick),
      cuisine: activeCuisine,
      diet: activeDiet,
      plannerVersion: MEAL_PLANNER_VERSION,
    });
  };

  const handleManualPick = (recipe: Recipe) => {
    if (!pickerState) return;
    commitActivePlan({
      ...setRecipeSlot(activePlan, pickerState.slot, recipe),
      cuisine: activeCuisine,
      diet: activeDiet,
      plannerVersion: MEAL_PLANNER_VERSION,
    });
    setPickerState(null);
  };

  const handleAddDayToShopping = () => {
    const merged = collectShoppingItemsFromPlans([activePlan], {
      householdSize,
      pantryItems: subtractPantryOnExport ? pantryItems : [],
      assumeBasicStaples: subtractPantryOnExport ? assumeBasicStaples : false,
    });
    onAddIngredientsToShopping(merged);
    showShoppingFlash(
      isEn
        ? `Added ${merged.length} ingredients for ${householdSize} people${subtractPantryOnExport && pantryItems.length > 0 ? ' (pantry stock subtracted)' : ''}.`
        : `Đã gom ${merged.length} nguyên liệu cho ${householdSize} người${subtractPantryOnExport && pantryItems.length > 0 ? ' (đã trừ đồ có sẵn trong Tủ lạnh)' : ''}.`
    );
  };

  const handleAddWeekToShopping = () => {
    const allDays = WEEKDAY_ORDER.map((d) => weeklyPlan.days[d.key]);
    const merged = collectShoppingItemsFromPlans(allDays, {
      householdSize,
      pantryItems: subtractPantryOnExport ? pantryItems : [],
      assumeBasicStaples: subtractPantryOnExport ? assumeBasicStaples : false,
    });
    onAddIngredientsToShopping(merged);
    showShoppingFlash(
      isEn
        ? `Consolidated ${merged.length} ingredients for 7 days (${householdSize} people) into Grocery List.`
        : `Đã gom ${merged.length} nguyên liệu cho 7 ngày (${householdSize} người)${subtractPantryOnExport && pantryItems.length > 0 ? ' đã trừ Tủ lạnh' : ''}.`
    );
  };

  const estimatedDayCostVnd = useMemo(
    () => estimateDailyMealPlanCostVnd(activePlan, householdSize),
    [activePlan, householdSize]
  );

  const handleCycleSlotState = (slot: MealSlotKey) => {
    const current = activePlan.slotStates?.[slot] ?? 'normal';
    const next = current === 'normal' ? 'skip' : current === 'skip' ? 'leftover' : 'normal';
    commitActivePlan({
      ...activePlan,
      householdSize,
      slotStates: {
        ...(activePlan.slotStates ?? {}),
        [slot]: next,
      },
    });
  };

  const renderDishMiniCard = (
    dish: Recipe | null,
    slot: MealSlotKey,
    subLabelVi: string,
    subLabelEn: string
  ) => {
    if (!dish) return null;
    const title = isEn && dish.titleEn ? dish.titleEn : dish.title;
    const isPinned = pinnedSlots.has(slot);
    const slotState = activePlan.slotStates?.[slot] ?? 'normal';
    const label = isEn ? subLabelEn : subLabelVi;

    return (
      <div
        className={`rounded-2xl p-3.5 border flex flex-col justify-between transition-colors ${
          slotState === 'skip'
            ? 'bg-stone-100/80 dark:bg-stone-900/50 border-dashed border-stone-300 dark:border-stone-700 opacity-70'
            : slotState === 'leftover'
              ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
              : isPinned
                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400/90 dark:border-amber-700'
                : 'bg-stone-50/80 dark:bg-stone-800/70 border-stone-200/80 dark:border-stone-700/80 hover:border-amber-400/80 dark:hover:border-amber-600/80'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400 truncate">
                {label}
              </span>
              <button
                type="button"
                onClick={() => handleCycleSlotState(slot)}
                title={isEn ? 'Switch slot status: Normal / Eat out / Leftover' : 'Đổi trạng thái ô: Nấu mới / Ăn ngoài / Ăn đồ dư'}
                className="px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[10px] font-medium text-stone-600 dark:text-stone-300 hover:border-amber-400 shrink-0"
              >
                {slotState === 'skip'
                  ? (isEn ? 'Eat out' : 'Ăn ngoài')
                  : slotState === 'leftover'
                    ? (isEn ? 'Leftover' : 'Ăn đồ dư')
                    : (isEn ? 'Cook' : 'Nấu')}
              </button>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleTogglePin(slot)}
                aria-pressed={isPinned}
                title={
                  isPinned
                    ? isEn
                      ? 'Unpin dish'
                      : 'Bỏ ghim món này'
                    : isEn
                      ? 'Pin dish so reroll keeps it'
                      : 'Ghim giữ món này khi đổi thực đơn'
                }
                aria-label={isPinned ? 'Bỏ ghim món' : 'Ghim giữ món'}
                className={`p-1.5 rounded-lg transition-colors ${
                  isPinned
                    ? 'bg-amber-500 text-white'
                    : 'text-stone-400 hover:bg-stone-200/80 dark:hover:bg-stone-700 hover:text-stone-700 dark:hover:text-stone-200'
                }`}
              >
                {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setPickerState({ slot, label })}
                title={isEn ? 'Choose dish manually' : 'Chọn món thủ công'}
                aria-label={isEn ? 'Choose dish manually' : 'Chọn món thủ công'}
                className="p-1.5 hover:bg-stone-200/80 dark:hover:bg-stone-700 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleRerollSingle(slot)}
                title={t.rerollDish}
                aria-label={t.rerollDish}
                className="p-1.5 hover:bg-stone-200/80 dark:hover:bg-stone-700 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className="flex items-start gap-3 cursor-pointer group"
            onClick={() => onSelectRecipe(dish)}
          >
            <img
              loading="lazy"
              decoding="async"
              src={dish.image}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover shrink-0 group-hover:scale-[1.03] transition-transform"
            />
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                {title}
              </h4>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
                <span className="font-medium text-stone-700 dark:text-stone-300">{dish.calories} kcal</span>
                <span>{dish.protein}g {isEn ? 'protein' : 'đạm'}</span>
                <span>{dish.prepTimeMinutes + dish.cookTimeMinutes}p</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-stone-200/70 dark:border-stone-700/60 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => onSelectRecipe(dish)}
            className="text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 hover:underline text-xs font-medium transition-colors"
          >
            {isEn ? 'View recipe' : 'Xem công thức'}
          </button>
          <button
            type="button"
            onClick={() => onStartCooking(dish)}
            className="text-amber-700 dark:text-amber-400 font-semibold hover:underline text-xs flex items-center gap-1 transition-colors"
          >
            <ChefHat className="w-3.5 h-3.5" />
            <span>{isEn ? 'Cook' : 'Nấu ngay'}</span>
          </button>
        </div>
      </div>
    );
  };

  const activeDayMeta = WEEKDAY_ORDER.find((d) => d.key === selectedWeekday);

  return (
    <div className="space-y-6">
      {/* Editorial Planner Header Card */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 sm:p-8 border border-stone-200 dark:border-stone-800 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl sm:text-3xl font-heading font-semibold text-stone-900 dark:text-stone-50 tracking-tight">
                {viewMode === 'week'
                  ? isEn
                    ? 'Weekly Meal Planner (Mon - Sun)'
                    : 'Thực Đơn Cả Tuần (T2 - CN)'
                  : t.dailyMenuTitle}
              </h2>
            </div>
            <p className="mt-1.5 text-stone-600 dark:text-stone-400 text-sm leading-relaxed">
              {viewMode === 'week'
                ? isEn
                  ? 'Plan all 7 days aligned with your TDEE, pin favorites, swap any slot manually, and export the full week to Grocery List.'
                  : 'Lập thực đơn 7 ngày bám sát TDEE, ghim giữ món yêu thích, chọn món thủ công và gom toàn bộ nguyên liệu cả tuần sang Đi Chợ.'
                : t.dailyMenuSubtitle}
            </p>
          </div>

          {/* Mode switch: Today vs 7-Day Week */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label={isEn ? 'Planner scope' : 'Chế độ lập thực đơn'}
              className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'today'}
                onClick={() => setViewMode('today')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  viewMode === 'today'
                    ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{isEn ? 'Today' : 'Hôm nay'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'week'}
                onClick={() => setViewMode('week')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  viewMode === 'week'
                    ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>{isEn ? '7-Day Week' : 'Cả tuần (7 ngày)'}</span>
              </button>
            </div>

            <div
              role="group"
              aria-label={isEn ? 'Cuisine preference' : 'Gu ẩm thực'}
              className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
            >
              <button
                type="button"
                aria-pressed={activeCuisine === 'vietnam'}
                onClick={() => handleChangeCuisine('vietnam')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  activeCuisine === 'vietnam'
                    ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>{isEn ? 'Vietnamese' : 'Cơm Việt'}</span>
              </button>
              <button
                type="button"
                aria-pressed={activeCuisine === 'all'}
                onClick={() => handleChangeCuisine('all')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  activeCuisine === 'all'
                    ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{isEn ? 'Global' : 'Quốc tế'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Diet Preset Chips + Primary Actions */}
        <div className="pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isEn ? 'Diet presets' : 'Chế độ ăn'}>
            {MEAL_DIET_PRESETS.map((preset) => {
              const selected = activeDiet === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleChangeDiet(preset.id)}
                  title={isEn ? preset.descEn : preset.descVi}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    selected
                      ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                      : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-amber-400'
                  }`}
                >
                  {isEn ? preset.labelEn : preset.labelVi}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={viewMode === 'week' ? handleRerollEntireWeek : handleRerollEntireDay}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>
                {viewMode === 'week'
                  ? isEn
                    ? 'Regenerate week'
                    : 'Đổi cả tuần'
                  : pinnedSlots.size > 0
                    ? isEn
                      ? `Reroll unpinned (${7 - pinnedSlots.size})`
                      : `Đổi món chưa ghim (${7 - pinnedSlots.size})`
                    : t.rerollAll}
              </span>
            </button>

            <button
              type="button"
              onClick={viewMode === 'week' ? handleAddWeekToShopping : handleAddDayToShopping}
              className="px-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                {viewMode === 'week'
                  ? isEn
                    ? 'Export 7 days to Grocery'
                    : 'Gom cả tuần vào Đi Chợ'
                  : t.addMenuToShopping}
              </span>
            </button>
          </div>
        </div>
      </div>

      {shoppingNotice && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{shoppingNotice}</span>
        </div>
      )}

      {/* Weekly Day Strip (shown in Week mode) */}
      {viewMode === 'week' && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-stone-800 dark:text-stone-200">
              {isEn
                ? `Week of ${weeklyPlan.weekStartDate} · Avg ${weeklyStats.avg.toLocaleString()} kcal/day`
                : `Tuần từ ${weeklyPlan.weekStartDate} · Trung bình ${weeklyStats.avg.toLocaleString('vi-VN')} kcal/ngày`}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {isEn
                ? `Weekly total: ${weeklyStats.total.toLocaleString()} kcal`
                : `Tổng cả tuần: ${weeklyStats.total.toLocaleString('vi-VN')} kcal`}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {WEEKDAY_ORDER.map((dayInfo) => {
              const dPlan = weeklyPlan.days[dayInfo.key];
              const dKcal = calculateDailyMealPlanCalories(dPlan).total;
              const isSelected = selectedWeekday === dayInfo.key;
              const isToday = dayInfo.key === todayKey;
              const pinCount = dPlan.pinnedSlots?.length || 0;

              return (
                <button
                  key={dayInfo.key}
                  type="button"
                  onClick={() => setSelectedWeekday(dayInfo.key)}
                  aria-pressed={isSelected}
                  className={`p-2 sm:p-2.5 rounded-xl border text-center transition-colors flex flex-col items-center gap-0.5 ${
                    isSelected
                      ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                      : isToday
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-stone-900 dark:text-stone-100'
                        : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-400'
                  }`}
                >
                  <span className="text-xs font-extrabold">
                    {isEn ? dayInfo.shortEn : dayInfo.shortVi}
                  </span>
                  <span className={`text-[10px] tabular-nums ${isSelected ? 'text-amber-100' : 'text-stone-500 dark:text-stone-400'}`}>
                    {dKcal} kcal
                  </span>
                  {pinCount > 0 && (
                    <span className={`text-[9px] font-bold ${isSelected ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`}>
                      {pinCount} {isEn ? 'pinned' : 'ghim'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Overweight / Obese recommendation banner */}
      {userBmi && userBmi >= 23 && activeDiet !== 'eat_clean' && (
        <div className="bg-gradient-to-r from-amber-50 to-rose-50 dark:from-amber-950/30 dark:to-rose-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Apple className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                Gợi Ý Dành Cho Thể Trạng Thừa Cân (BMI: {userBmi})
              </h4>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                Nên ưu tiên chế độ Eat Clean hoặc Low-Carb giàu đạm và rau xanh, kết hợp vận động 30-40 phút mỗi ngày.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleChangeDiet('eat_clean')}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>Bật Eat Clean</span>
            </button>
            {onSwitchToNutritionTab && (
              <button
                type="button"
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
              <span>
                {viewMode === 'week' && activeDayMeta
                  ? isEn
                    ? `${activeDayMeta.labelEn} (${activePlan.date})`
                    : `${activeDayMeta.labelVi} (${activePlan.date})`
                  : t.totalEstimatedCalories}
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? `Per-person portion aligned with TDEE · ${activeCuisine === 'vietnam' ? 'Vietnamese' : 'Global'} · ${MEAL_DIET_PRESETS.find((p) => p.id === activeDiet)?.labelEn}`
                : `1 khẩu phần cá nhân bám sát TDEE · ${activeCuisine === 'vietnam' ? 'Cơm Việt' : 'Quốc tế'} · ${MEAL_DIET_PRESETS.find((p) => p.id === activeDiet)?.labelVi}`}
            </p>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right">
              <span className="text-xs text-stone-500 dark:text-stone-400 block">
                {viewMode === 'week' ? (isEn ? 'Selected day' : 'Tổng ngày đang xem') : 'Thực đơn hôm nay'}
              </span>
              <span className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {caloriesBreakdown.total.toLocaleString()} <span className="text-xs font-normal text-stone-500">kcal</span>
              </span>
            </div>

            <div className="h-8 w-px bg-stone-200 dark:bg-stone-800" />

            <div>
              <span className="text-xs text-stone-500 dark:text-stone-400 block">{t.targetCalories}</span>
              <span className="text-xl sm:text-2xl font-black text-stone-800 dark:text-stone-200 tabular-nums">
                {targetDailyCalories.toLocaleString()} <span className="text-xs font-normal text-stone-500">kcal</span>
              </span>
            </div>
          </div>
        </div>

        {/* Visual Calorie Meter */}
        <div className="mt-4">
          <div className="w-full bg-stone-100 dark:bg-stone-800 h-2.5 rounded-full overflow-hidden flex">
            <div
              style={{ width: `${Math.min(100, (caloriesBreakdown.breakfast / meterDenominator) * 100)}%` }}
              className="bg-amber-400 h-full transition-[width] duration-300"
              title={`Sáng: ${caloriesBreakdown.breakfast} kcal`}
            />
            <div
              style={{ width: `${Math.min(100, (caloriesBreakdown.lunch / meterDenominator) * 100)}%` }}
              className="bg-amber-600 h-full transition-[width] duration-300"
              title={`Trưa: ${caloriesBreakdown.lunch} kcal`}
            />
            <div
              style={{ width: `${Math.min(100, (caloriesBreakdown.dinner / meterDenominator) * 100)}%` }}
              className="bg-orange-600 h-full transition-[width] duration-300"
              title={`Tối: ${caloriesBreakdown.dinner} kcal`}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
            <div className="flex flex-wrap items-center gap-3">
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

            <div className="flex items-center gap-2">
              {isOnTarget ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Aligned with TDEE' : 'Chuẩn mục tiêu TDEE'} (
                    {diffCalories >= 0 ? `-${diffCalories}` : `+${Math.abs(diffCalories)}`} kcal)
                  </span>
                </span>
              ) : isOverTarget ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold tabular-nums">
                    {isEn ? `Over by ${Math.abs(diffCalories)} kcal` : `Vượt ${Math.abs(diffCalories)} kcal`}
                  </span>
                  <button
                    type="button"
                    onClick={handleRerollEntireDay}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors"
                  >
                    <Target className="w-3 h-3" />
                    <span>{isEn ? 'Align to TDEE' : 'Cân bằng theo TDEE'}</span>
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold tabular-nums">
                  {isEn ? `${diffCalories} kcal remaining` : `Còn dư ${diffCalories} kcal`}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 1. Bữa Sáng */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
              <SunMedium className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-semibold text-stone-900 dark:text-stone-100 text-base">
                {t.breakfastSection}
              </h3>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                {isEn ? 'Warm morning dish to start the day' : 'Món điểm tâm khởi đầu ngày mới'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleTogglePin('breakfast')}
              aria-pressed={pinnedSlots.has('breakfast')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                pinnedSlots.has('breakfast')
                  ? 'bg-amber-500 text-white'
                  : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200'
              }`}
            >
              {pinnedSlots.has('breakfast') ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
              <span>{pinnedSlots.has('breakfast') ? (isEn ? 'Pinned' : 'Đã ghim') : (isEn ? 'Pin' : 'Ghim')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPickerState({ slot: 'breakfast', label: isEn ? 'Breakfast' : 'Bữa sáng' })}
              className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-xs text-stone-700 dark:text-stone-200 flex items-center gap-1.5 font-medium transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{isEn ? 'Choose' : 'Chọn món'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRerollSingle('breakfast')}
              className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-xs text-stone-700 dark:text-stone-200 flex items-center gap-1.5 font-medium transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{t.rerollDish}</span>
            </button>
          </div>
        </div>

        {activePlan.breakfast && (
          <div
            className={`rounded-2xl p-4 border flex flex-col sm:flex-row items-stretch sm:items-center gap-4 transition-colors ${
              pinnedSlots.has('breakfast')
                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400/90 dark:border-amber-700'
                : 'bg-stone-50/80 dark:bg-stone-800/70 border-stone-200/80 dark:border-stone-700/80 hover:border-amber-400/80 dark:hover:border-amber-600/80'
            }`}
          >
            <div
              onClick={() => onSelectRecipe(activePlan.breakfast!)}
              className="w-full sm:w-44 aspect-[16/10] sm:aspect-[4/3] rounded-xl overflow-hidden bg-stone-200 dark:bg-stone-700 shrink-0 cursor-pointer group"
            >
              <img
                loading="lazy"
                decoding="async"
                src={activePlan.breakfast.image}
                alt={isEn && activePlan.breakfast.titleEn ? activePlan.breakfast.titleEn : activePlan.breakfast.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
              />
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
              <div onClick={() => onSelectRecipe(activePlan.breakfast!)} className="cursor-pointer group">
                <h4 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                  {isEn && activePlan.breakfast.titleEn ? activePlan.breakfast.titleEn : activePlan.breakfast.title}
                </h4>
                <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-300 line-clamp-2 leading-relaxed">
                  {isEn && activePlan.breakfast.descriptionEn ? activePlan.breakfast.descriptionEn : activePlan.breakfast.description}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="px-2.5 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700 font-semibold text-stone-800 dark:text-stone-200">
                    {activePlan.breakfast.calories} kcal
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                    {activePlan.breakfast.protein}g {isEn ? 'protein' : 'đạm'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                    {activePlan.breakfast.prepTimeMinutes + activePlan.breakfast.cookTimeMinutes} {isEn ? 'mins' : 'phút'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-stone-200/70 dark:border-stone-700/60">
                <button
                  type="button"
                  onClick={() => onStartCooking(activePlan.breakfast!)}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Cook now' : 'Nấu ngay'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectRecipe(activePlan.breakfast!)}
                  className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-medium transition-colors"
                >
                  {isEn ? 'View recipe' : 'Xem công thức'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Household size + Daily VND Cost + Smart Pantry Subtraction Bar */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-600" />
            <span className="font-medium text-stone-700 dark:text-stone-200">
              {isEn ? 'Household:' : 'Số người ăn:'}
            </span>
            <div className="inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setHouseholdSize((n) => Math.max(1, n - 1))}
                className="w-7 h-7 bg-stone-50 dark:bg-stone-800 font-semibold hover:bg-stone-100"
              >
                -
              </button>
              <span className="px-2.5 font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                {householdSize}
              </span>
              <button
                type="button"
                onClick={() => setHouseholdSize((n) => Math.min(8, n + 1))}
                className="w-7 h-7 bg-stone-50 dark:bg-stone-800 font-semibold hover:bg-stone-100"
              >
                +
              </button>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 font-semibold tabular-nums">
            <Wallet className="w-3.5 h-3.5" />
            <span>
              {isEn ? 'Est. day cost:' : 'Dự toán hôm nay:'} ~{estimatedDayCostVnd.toLocaleString('vi-VN')} đ
            </span>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-stone-700 dark:text-stone-300 cursor-pointer">
          <input
            type="checkbox"
            checked={subtractPantryOnExport}
            onChange={(e) => setSubtractPantryOnExport(e.target.checked)}
            className="accent-emerald-600 rounded"
          />
          <span>
            {isEn
              ? `Subtract Fridge items (${pantryItems.length}) when exporting grocery list`
              : `Tự trừ nguyên liệu đã có trong Tủ lạnh (${pantryItems.length}) khi gom đi chợ`}
          </span>
        </label>
      </div>

      {/* 2. Bữa Trưa */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <Sun className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-semibold text-stone-900 dark:text-stone-100 text-base">
                {t.lunchSection}
              </h3>
              <span className="text-xs text-stone-500">
                {isEn
                  ? 'Classic 3-course Vietnamese family meal (Savory, Soup, Stir-fry)'
                  : 'Bộ 3 món kinh điển mâm cơm Việt (1 Mặn, 1 Canh, 1 Xào)'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setTimelineState({
                label: isEn ? 'Lunch Trio' : 'Bữa Trưa (3 món)',
                dishes: [activePlan.lunch.man, activePlan.lunch.canh, activePlan.lunch.xao].filter(Boolean) as Recipe[],
              })
            }
            className="h-8 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 transition-colors"
          >
            <Timer className="w-3.5 h-3.5" />
            <span>{isEn ? 'Cook all 3 together' : 'Nấu song song cả mâm'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderDishMiniCard(activePlan.lunch.man, 'lunch.man', 'Món Mặn (Đậm Đà)', 'Savory Course')}
          {renderDishMiniCard(activePlan.lunch.canh, 'lunch.canh', 'Món Canh (Thanh Mát)', 'Soup Course')}
          {renderDishMiniCard(activePlan.lunch.xao, 'lunch.xao', 'Món Xào (Giòn Xanh)', 'Stir-fry Course')}
        </div>
      </div>

      {/* 3. Bữa Tối */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Moon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-semibold text-stone-900 dark:text-stone-100 text-base">
                {t.dinnerSection}
              </h3>
              <span className="text-xs text-stone-500">
                {isEn
                  ? 'Warm family dinner after a busy day'
                  : 'Mâm cơm sum vầy ấm cúng sau ngày dài làm việc'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setTimelineState({
                label: isEn ? 'Dinner Trio' : 'Bữa Tối (3 món)',
                dishes: [activePlan.dinner.man, activePlan.dinner.canh, activePlan.dinner.xao].filter(Boolean) as Recipe[],
              })
            }
            className="h-8 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 transition-colors"
          >
            <Timer className="w-3.5 h-3.5" />
            <span>{isEn ? 'Cook all 3 together' : 'Nấu song song cả mâm'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderDishMiniCard(activePlan.dinner.man, 'dinner.man', 'Món Mặn (Kho/Rim/Áp chảo)', 'Savory Course')}
          {renderDishMiniCard(activePlan.dinner.canh, 'dinner.canh', 'Món Canh (Giải Nhiệt)', 'Soup Course')}
          {renderDishMiniCard(activePlan.dinner.xao, 'dinner.xao', 'Món Xào (Tươi Giòn)', 'Stir-fry Course')}
        </div>
      </div>

      {/* Shared Family Kitchen & Dinner Poll */}
      {familyKitchen && onUpdateFamilyKitchen && (
        <FamilyKitchenPanel
          state={familyKitchen}
          recipes={recipes}
          language={language}
          onUpdateState={onUpdateFamilyKitchen}
          onApplyWinnerToDinner={(winner) => {
            commitActivePlan({
              ...setRecipeSlot(activePlan, 'dinner.man', winner),
              cuisine: activeCuisine,
              diet: activeDiet,
              plannerVersion: MEAL_PLANNER_VERSION,
            });
            showShoppingFlash(
              isEn
                ? `Updated tonight dinner main dish to "${winner.titleEn || winner.title}".`
                : `Đã chốt "${winner.title}" vào món mặn Bữa Tối hôm nay.`
            );
          }}
        />
      )}

      {timelineState && (
        <MealPrepTimelineModal
          open={Boolean(timelineState)}
          mealLabel={timelineState.label}
          dishes={timelineState.dishes}
          language={language}
          onStartTimer={(label, seconds, recipeTitle) => {
            onStartBackgroundTimer?.(label, seconds, recipeTitle);
          }}
          onClose={() => setTimelineState(null)}
        />
      )}

      {/* Weekly 7-Day At-a-Glance Overview (in Week mode) */}
      {viewMode === 'week' && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-3">
          <h3 className="font-heading font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>{isEn ? '7-Day Overview' : 'Bảng Tổng Quan Cả Tuần (T2 - CN)'}</span>
          </h3>
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {WEEKDAY_ORDER.map((dayInfo) => {
              const dPlan = weeklyPlan.days[dayInfo.key];
              const dKcal = calculateDailyMealPlanCalories(dPlan).total;
              const isSelected = selectedWeekday === dayInfo.key;
              return (
                <button
                  key={dayInfo.key}
                  type="button"
                  onClick={() => setSelectedWeekday(dayInfo.key)}
                  className={`w-full text-left py-2.5 px-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-amber-50/80 dark:bg-amber-950/30'
                      : 'hover:bg-stone-50 dark:hover:bg-stone-800/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-7 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-extrabold text-stone-700 dark:text-stone-200 flex items-center justify-center shrink-0">
                      {isEn ? dayInfo.shortEn : dayInfo.shortVi}
                    </span>
                    <span className="text-xs text-stone-700 dark:text-stone-300 truncate">
                      <strong>{dPlan.breakfast?.title}</strong> · {dPlan.lunch.man?.title} · {dPlan.dinner.man?.title}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                    {dKcal.toLocaleString('vi-VN')} kcal
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {pickerState && (
        <DishPickerModal
          language={language}
          slot={pickerState.slot}
          slotLabel={pickerState.label}
          currentRecipeId={getRecipeSlot(activePlan, pickerState.slot)?.id}
          recipes={recipes}
          cuisine={activeCuisine}
          baseCaloriesWithoutSlot={
            caloriesBreakdown.total - (getRecipeSlot(activePlan, pickerState.slot)?.calories || 0)
          }
          targetDailyCalories={targetDailyCalories}
          onSelect={handleManualPick}
          onClose={() => setPickerState(null)}
        />
      )}
    </div>
  );
};
