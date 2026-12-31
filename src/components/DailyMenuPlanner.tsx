import { timeLabel } from '../utils/mealDbReview';
import { getFallbackDishImage, handleRecipeImageError, resolveLocalImage } from '../assets/images';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCw,
  Pin,
  PinOff,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  AisleType,
  DailyMealPlan,
  MealCuisinePreference,
  MealDietPreset,
  PantryItem,
  Recipe,
  Language,
  ShoppingItem,
  WeekdayKey,
  WeeklyMealPlan,
  UserDietaryProfile,
  ChatGroup,
} from '../types';
import { formatVnd, getTranslation } from '../utils/i18n';
import { localDateKey } from '../utils/localDate';
import {
  calculateDailyMealPlanCalories,
  collectShoppingItemsFromPlans,
  estimateDailyMealPlanCostVnd,
  generateDailyMealPlan,
  generateWeeklyMealPlan,
  getNextWeekdayKey,
  getPlanRescuedExpiringItems,
  getRecipeSlot,
  filterSavedPlan,
  getTodayWeekdayKey,
  isDinnerCarriedOverToNextLunch,
  MEAL_DIET_PRESETS,
  MEAL_PLANNER_VERSION,
  pickReplacementRecipe,
  setRecipeSlot,
  toggleCarryOverDinnerToNextLunch,
  WEEKDAY_ORDER,
  type MealSlotKey,
} from '../utils/mealRandomizer';
import { findExpiringItemsWithinDays } from '../utils/pantry';
import { loadAuthSession, loadUser, loadWeeklyMealPlan, saveWeeklyMealPlan } from '../services/storage';
import { DishPickerModal } from './DishPickerModal';
import { MealPrepTimelineModal } from './MealPrepTimelineModal';
import { FamilyKitchenPanel } from './FamilyKitchenPanel';
import { FeastModePanel } from './FeastModePanel';
import { BatchPrepPanel } from './BatchPrepPanel';
import {
  buildWeeklyMenuPrintHtml,
  exportWeeklyMenuCardPng,
  printHtmlDocument,
} from '../utils/exportPrintAndCard';
import { buildPlanShareUrl, encodeDailyPlanShareParam } from '../utils/planShareUrl';
import type { FamilyKitchenState } from '../services/familyKitchen';

interface DailyMenuPlannerProps {
  todayDateKey?: string;
  excludedAllergens?: string[];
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
  chatGroups?: ChatGroup[];
  onSendDishToGroup?: (groupId: string, recipe: Recipe) => void;
  onCreateGroupAndSendDish?: (groupName: string, recipe: Recipe) => void;
  onStartBackgroundTimer?: (label: string, seconds: number, recipeTitle?: string, reminders?: import('../types').KitchenTimer['reminders']) => void;
  dietaryProfile?: UserDietaryProfile;
  onEditKitchenProfile?: () => void;
  onBrowseMatchingRecipes?: () => void;
  initialSharedFeast?: { guestCount: number; recipes: Recipe[] } | null;
  language: Language;
}

const REGION_LABELS: Record<string, { vi: string; en: string }> = {
  all: { vi: 'Cả 3 miền', en: 'All 3 regions' },
  bac: { vi: 'Miền Bắc', en: 'Northern' },
  trung: { vi: 'Miền Trung', en: 'Central' },
  nam: { vi: 'Miền Nam', en: 'Southern' },
};

const GOAL_LABELS: Record<string, { vi: string; en: string }> = {
  balanced: { vi: 'Cơm nhà cân bằng', en: 'Balanced home meals' },
  budget: { vi: 'Tiết kiệm tiền chợ', en: 'Budget friendly' },
  eat_clean: { vi: 'Eat Clean & kiểm soát cân nặng', en: 'Eat Clean' },
  low_carb: { vi: 'Giảm tinh bột', en: 'Low-carb' },
  vegetarian: { vi: 'Ăn chay lành mạnh', en: 'Vegetarian' },
  kids: { vi: 'Nhà có trẻ nhỏ', en: 'Kid-friendly' },
  family_kids: { vi: 'Nhà có trẻ nhỏ', en: 'Kid-friendly' },
};

const APPLIANCE_LABELS: Record<string, { vi: string; en: string }> = {
  air_fryer: { vi: 'Nồi chiên không dầu', en: 'Air fryer' },
  rice_cooker: { vi: 'Nồi cơm điện', en: 'Rice cooker' },
  single_stove: { vi: 'Bếp đơn / phòng trọ', en: 'Single burner' },
  single_burner: { vi: 'Bếp đơn / phòng trọ', en: 'Single burner' },
  no_oven: { vi: 'Không có lò nướng', en: 'No oven' },
};

const ALLERGEN_LABELS: Record<string, { vi: string; en: string }> = {
  seafood: { vi: 'Hải sản', en: 'Seafood' },
  dairy: { vi: 'Sữa & phô mai', en: 'Dairy' },
  nuts: { vi: 'Đậu phộng & hạt', en: 'Nuts' },
  eggs: { vi: 'Trứng', en: 'Eggs' },
};

const DISLIKE_LABELS: Record<string, { vi: string; en: string }> = {
  scallion: { vi: 'Hành lá', en: 'Scallions' },
  cilantro: { vi: 'Rau mùi / ngò rí', en: 'Cilantro' },
  bitter_melon: { vi: 'Mướp đắng / khổ qua', en: 'Bitter melon' },
  shrimp_paste: { vi: 'Mắm tôm / mắm ruốc', en: 'Shrimp paste' },
  offal: { vi: 'Nội tạng', en: 'Offal' },
  spicy: { vi: 'Đồ cay / ớt', en: 'Spicy / Chili' },
};

function resolveWeeklyBudgetStorage(): { storage: Storage; owner: string } | null {
  try {
    if (loadAuthSession()) {
      const user = loadUser();
      const email = user.email?.trim().toLowerCase();
      if (email && user.provider !== 'guest' && user.id !== 'guest') {
        return { storage: window.localStorage, owner: email };
      }
    }
    return { storage: window.sessionStorage, owner: 'guest' };
  } catch {
    return null;
  }
}

function readStoredWeeklyBudget(weekStartDate: string): number | null {
  const ctx = resolveWeeklyBudgetStorage();
  if (!ctx) return null;
  try {
    const raw = ctx.storage.getItem(`bepviet_weekly_budget_v1:${ctx.owner}:${weekStartDate}`);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 100_000 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredWeeklyBudget(weekStartDate: string, budgetVnd: number): void {
  const ctx = resolveWeeklyBudgetStorage();
  if (!ctx || !Number.isFinite(budgetVnd) || budgetVnd < 100_000) return;
  try {
    ctx.storage.setItem(`bepviet_weekly_budget_v1:${ctx.owner}:${weekStartDate}`, String(budgetVnd));
  } catch {
    // ignore storage quota errors
  }
}

function getReadableProfileLabel(
  labels: Record<string, { vi: string; en: string }>,
  key: string,
  isEn: boolean
): string {
  const entry = labels[key];
  if (entry) return isEn ? entry.en : entry.vi;
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const DailyMenuPlanner: React.FC<DailyMenuPlannerProps> = ({
  todayDateKey,
  excludedAllergens = [],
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
  chatGroups = [],
  onSendDishToGroup,
  onCreateGroupAndSendDish,
  onStartBackgroundTimer,
  dietaryProfile,
  onEditKitchenProfile,
  onBrowseMatchingRecipes,
  initialSharedFeast,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const activeDateKey = todayDateKey ?? localDateKey();
  const todayKey = useMemo(() => getTodayWeekdayKey(new Date(`${activeDateKey}T12:00:00`)), [activeDateKey]);

  const [boxCount, setBoxCount] = useState<3 | 4 | 5>(5);
  const [viewMode, setViewMode] = useState<'today' | 'week' | 'feast' | 'batch'>(() =>
    initialSharedFeast ? 'feast' : 'today',
  );

  useEffect(() => {
    if (initialSharedFeast) setViewMode('feast');
  }, [initialSharedFeast]);
  const [selectedWeekday, setSelectedWeekday] = useState<WeekdayKey>(todayKey);
  const [householdSize, setHouseholdSize] = useState<number>(() =>
    Math.min(8, Math.max(1, plan.householdSize ?? defaultHouseholdSize))
  );

  useEffect(() => {
    if (typeof plan.householdSize === 'number' && plan.householdSize >= 1) {
      setHouseholdSize(Math.min(8, Math.max(1, plan.householdSize)));
    }
  }, [plan.householdSize]);
  const [subtractPantryOnExport, setSubtractPantryOnExport] = useState(true);
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(true);
  const [storedWeek, setWeeklyPlan] = useState<WeeklyMealPlan>(() =>
    loadWeeklyMealPlan(recipes, targetDailyCalories, plan, dietaryProfile)
  );
  const [weeklyBudgetVnd, setWeeklyBudgetVnd] = useState<number>(() => {
    const saved = readStoredWeeklyBudget(storedWeek.weekStartDate);
    if (saved !== null) return saved;
    return dietaryProfile?.monthlyBudgetVnd
      ? Math.max(300_000, Math.round(dietaryProfile.monthlyBudgetVnd / 4 / 50_000) * 50_000)
      : 1_200_000;
  });
  const [optimizedWeek, setOptimizedWeek] = useState<WeeklyMealPlan | null>(null);
  const [showWeeklyGroceryPreview, setShowWeeklyGroceryPreview] = useState(true);
  const [copiedWeeklyList, setCopiedWeeklyList] = useState(false);
  const [timelineState, setTimelineState] = useState<{ label: string; dishes: Recipe[] } | null>(null);
  const hasProfileFilters =
    excludedAllergens.length > 0 ||
    (dietaryProfile?.dislikedIngredients?.length ?? 0) > 0 ||
    (dietaryProfile?.kitchenAppliances?.length ?? 0) > 0;
  const weeklyPlan = useMemo(() => {
    if (!hasProfileFilters && storedWeek.diet !== 'vegetarian') return storedWeek;
    const days = { ...storedWeek.days };
    for (const { key } of WEEKDAY_ORDER) {
      days[key] = filterSavedPlan(days[key], excludedAllergens, recipes, dietaryProfile);
    }
    return { ...storedWeek, days };
  }, [storedWeek, recipes, excludedAllergens, dietaryProfile, hasProfileFilters]);

  // Nếu mở lại tab sang ngày mới, tự làm mới thực đơn ngẫu nhiên từ toàn bộ Khám phá hợp lệ.
  useEffect(() => {
    if (plan.date === activeDateKey || recipes.length === 0) return;
    onUpdatePlan(
      generateDailyMealPlan(recipes, {
        dateStr: activeDateKey,
        targetCalories: targetDailyCalories,
        cuisine: plan.cuisine === 'all' ? 'all' : 'vietnam',
        diet: plan.diet || 'balanced',
        previousPlan: plan,
        profile: dietaryProfile,
      }),
    );
  }, [activeDateKey, plan, recipes, targetDailyCalories, dietaryProfile, onUpdatePlan]);
  const [pickerState, setPickerState] = useState<{
    slot: MealSlotKey;
    label: string;
  } | null>(null);
  const [shoppingNotice, setShoppingNotice] = useState<string | null>(null);
  const [shareFallbackUrl, setShareFallbackUrl] = useState<string | null>(null);

  useEffect(() => {
    saveWeeklyMealPlan(storedWeek);
  }, [storedWeek]);

  const handleSelectWeeklyBudget = (nextBudget: number) => {
    setWeeklyBudgetVnd(nextBudget);
    writeStoredWeeklyBudget(weeklyPlan.weekStartDate, nextBudget);
    setOptimizedWeek(null);
  };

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

  const expiringPantryItems = useMemo(
    () => findExpiringItemsWithinDays(pantryItems, 3),
    [pantryItems]
  );

  const rescuedByActivePlan = useMemo(
    () => getPlanRescuedExpiringItems(activePlan, pantryItems),
    [activePlan, pantryItems]
  );

  const activeWeekdayKey: WeekdayKey = viewMode === 'today' ? todayKey : selectedWeekday;
  const nextWeekdayKey: WeekdayKey = getNextWeekdayKey(activeWeekdayKey);
  const nextWeekdayMeta = WEEKDAY_ORDER.find((d) => d.key === nextWeekdayKey);
  const isDinnerCarriedOver = useMemo(
    () => isDinnerCarriedOverToNextLunch(weeklyPlan, activeWeekdayKey),
    [weeklyPlan, activeWeekdayKey]
  );

  const noticeTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const shareRequest = useRef<symbol | null>(null);
  const invalidateShare = React.useCallback(() => {
    if (!shareRequest.current) return;
    shareRequest.current = null;
    setShareFallbackUrl(null);
    setShoppingNotice(null);
  }, []);
  const planParam = useMemo(
    () => encodeDailyPlanShareParam(activePlan, householdSize),
    [activePlan, householdSize]
  );
  useEffect(invalidateShare, [invalidateShare, viewMode, activeWeekdayKey, planParam]);

  const showShoppingFlash = (msg: string, fallbackUrl?: string, request?: symbol) => {
    if (request && request !== shareRequest.current) return;
    shareRequest.current = request ?? null;
    setShoppingNotice(msg);
    setShareFallbackUrl(fallbackUrl ?? null);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    if (!fallbackUrl) {
      noticeTimerRef.current = window.setTimeout(() => setShoppingNotice(null), 3500);
    }
  };

  const shareLink = async (url: string, success: string) => {
    invalidateShare();
    const request = Symbol();
    shareRequest.current = request;
    try {
      await navigator.clipboard.writeText(url);
      showShoppingFlash(success, undefined, request);
    } catch {
      showShoppingFlash(
        isEn ? 'Automatic copy was blocked. Select and copy the link below:'
          : 'Trình duyệt chặn sao chép tự động. Chạm vào ô bên dưới để sao chép liên kết.',
        url, request,
      );
    }
  };

  const handleToggleCarryOverDinner = () => {
    // Đồng bộ activePlan hiện tại vào weeklyPlan trước khi chừa phần sang trưa hôm sau
    const syncedWeek: WeeklyMealPlan = {
      ...weeklyPlan,
      days: {
        ...weeklyPlan.days,
        [activeWeekdayKey]: activePlan,
      },
    };
    const { nextWeek, carriedOver, nextDayKey, dishTitle } = toggleCarryOverDinnerToNextLunch(
      syncedWeek,
      activeWeekdayKey
    );
    setWeeklyPlan(nextWeek);
    if (nextDayKey === todayKey) {
      onUpdatePlan(nextWeek.days[todayKey]);
    }
    const nextLabel = WEEKDAY_ORDER.find((d) => d.key === nextDayKey);
    if (carriedOver && dishTitle) {
      showShoppingFlash(
        isEn
          ? `Saved "${dishTitle}" for ${nextLabel?.labelEn ?? 'tomorrow'} lunch (skipped in duplicate grocery export).`
          : `Đã chừa "${dishTitle}" cho bữa trưa ${nextLabel?.labelVi ?? 'ngày mai'} (không tính trùng khi gom đi chợ).`
      );
    } else if (dishTitle) {
      showShoppingFlash(
        isEn
          ? `Removed tomorrow lunch carry-over for "${dishTitle}".`
          : `Đã tắt chừa phần ăn trưa ${nextLabel?.shortVi ?? 'mai'} cho "${dishTitle}".`
      );
    }
  };

  const handleRescueExpiringPlan = () => {
    setPrioritizeExpiring(true);
    if (viewMode === 'week') {
      const nextWeek = generateWeeklyMealPlan(recipes, {
        weekStartDate: weeklyPlan.weekStartDate,
        targetCalories: targetDailyCalories,
        cuisine: activeCuisine,
        diet: activeDiet,
        previousWeek: weeklyPlan,
        prioritizeExpiringPantry: pantryItems,
        profile: dietaryProfile,
      });
      setWeeklyPlan(nextWeek);
      onUpdatePlan(nextWeek.days[todayKey]);
      const rescuedCount = getPlanRescuedExpiringItems(nextWeek.days[selectedWeekday], pantryItems).length;
      showShoppingFlash(
        isEn
          ? `Generated a fridge-rescue week plan using ${rescuedCount} expiring ingredient(s).`
          : `Đã tạo thực đơn ưu tiên giải cứu ${rescuedCount} nguyên liệu sắp hết hạn trong tủ lạnh.`
      );
      return;
    }

    const nextPlan = generateDailyMealPlan(recipes, {
      dateStr: activePlan.date,
      targetCalories: targetDailyCalories,
      cuisine: activeCuisine,
      diet: activeDiet,
      pinnedSlots: activePlan.pinnedSlots,
      previousPlan: activePlan,
      prioritizeExpiringPantry: pantryItems,
      profile: dietaryProfile,
    });
    commitActivePlan(nextPlan);
    const rescuedCount = getPlanRescuedExpiringItems(nextPlan, pantryItems).length;
    showShoppingFlash(
      isEn
        ? `Updated today's menu to rescue ${rescuedCount} expiring ingredient(s).`
        : `Đã tạo thực đơn hôm nay ưu tiên dùng ${rescuedCount} nguyên liệu sắp hết hạn.`
    );
  };

  const handleChangeCuisine = (nextCuisine: MealCuisinePreference) => {
    if (nextCuisine === activeCuisine) return;
    const expiringList = prioritizeExpiring ? pantryItems : undefined;
    if (viewMode === 'week') {
      const nextWeek = generateWeeklyMealPlan(recipes, {
        weekStartDate: weeklyPlan.weekStartDate,
        targetCalories: targetDailyCalories,
        cuisine: nextCuisine,
        diet: activeDiet,
        previousWeek: weeklyPlan,
        prioritizeExpiringPantry: expiringList,
        profile: dietaryProfile,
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
        prioritizeExpiringPantry: expiringList,
        profile: dietaryProfile,
      })
    );
  };

  const handleChangeDiet = (nextDiet: MealDietPreset) => {
    const expiringList = prioritizeExpiring ? pantryItems : undefined;
    if (viewMode === 'week') {
      const nextWeek = generateWeeklyMealPlan(recipes, {
        weekStartDate: weeklyPlan.weekStartDate,
        targetCalories: targetDailyCalories,
        cuisine: activeCuisine,
        diet: nextDiet,
        previousWeek: weeklyPlan,
        prioritizeExpiringPantry: expiringList,
        profile: dietaryProfile,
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
        prioritizeExpiringPantry: expiringList,
        profile: dietaryProfile,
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
        prioritizeExpiringPantry: prioritizeExpiring ? pantryItems : undefined,
        profile: dietaryProfile,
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
      prioritizeExpiringPantry: prioritizeExpiring ? pantryItems : undefined,
      profile: dietaryProfile,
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
      profile: dietaryProfile,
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

  const handleRemoveSlot = (slot: MealSlotKey) => {
    const nextPinned = (activePlan.pinnedSlots || []).filter((s) => s !== slot);
    commitActivePlan({
      ...setRecipeSlot(activePlan, slot, null),
      pinnedSlots: nextPinned,
      cuisine: activeCuisine,
      diet: activeDiet,
      plannerVersion: MEAL_PLANNER_VERSION,
    });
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

  const weeklyShoppingSummary = useMemo(() => {
    if (viewMode !== 'week') {
      return {
        grossCount: 0,
        dailyCosts: [] as number[],
        netItems: [] as ShoppingItem[],
        subtractedCount: 0,
        netCostVnd: 0,
        savedByPantryVnd: 0,
        byAisle: [] as Array<{ aisle: AisleType; items: ShoppingItem[]; costVnd: number }>,
      };
    }
    const allDays = WEEKDAY_ORDER.map((d) => weeklyPlan.days[d.key]);
    const grossItems = collectShoppingItemsFromPlans(allDays, {
      householdSize,
      pantryItems: [],
      assumeBasicStaples: false,
    });
    const netItems = collectShoppingItemsFromPlans(allDays, {
      householdSize,
      pantryItems: subtractPantryOnExport ? pantryItems : [],
      assumeBasicStaples: subtractPantryOnExport ? assumeBasicStaples : false,
    });
    const netCostVnd = netItems.reduce((sum, item) => sum + (item.estimatedPriceVnd || 0), 0);
    const dailyCosts = allDays.map(day => collectShoppingItemsFromPlans([day], {
      householdSize,
      pantryItems: subtractPantryOnExport ? pantryItems : [],
      assumeBasicStaples: subtractPantryOnExport && assumeBasicStaples,
    }).reduce((sum, item) => sum + (item.estimatedPriceVnd || 0), 0));
    const grossCostVnd = grossItems.reduce((sum, item) => sum + (item.estimatedPriceVnd || 0), 0);
    const aisleOrder: AisleType[] = ['meat', 'seafood', 'vegetable', 'spice', 'pantry'];
    const byAisle = aisleOrder
      .map((aisle) => {
        const items = netItems.filter((item) => item.aisle === aisle);
        return {
          aisle,
          items,
          costVnd: items.reduce((sum, item) => sum + (item.estimatedPriceVnd || 0), 0),
        };
      })
      .filter((group) => group.items.length > 0);
    return {
      grossCount: grossItems.length,
      dailyCosts,
      netItems,
      subtractedCount: Math.max(0, grossItems.length - netItems.length),
      netCostVnd,
      savedByPantryVnd: Math.max(0, grossCostVnd - netCostVnd),
      byAisle,
    };
  }, [viewMode, weeklyPlan, householdSize, subtractPantryOnExport, pantryItems, assumeBasicStaples]);

  const weeklyAisleLabels: Record<AisleType, { vi: string; en: string }> = {
    meat: { vi: 'Thịt & Trứng', en: 'Meat & Eggs' },
    seafood: { vi: 'Cá & Hải sản', en: 'Seafood' },
    vegetable: { vi: 'Rau củ tươi', en: 'Vegetables' },
    spice: { vi: 'Gia vị & Nước chấm', en: 'Spices & Sauces' },
    pantry: { vi: 'Đồ khô & Lương thực', en: 'Pantry & Grains' },
  };

  const estimateWeeklyNetCost = (targetWeek: WeeklyMealPlan): number => {
    const allDays = WEEKDAY_ORDER.map((d) => targetWeek.days[d.key]);
    const netItems = collectShoppingItemsFromPlans(allDays, {
      householdSize,
      pantryItems: subtractPantryOnExport ? pantryItems : [],
      assumeBasicStaples: subtractPantryOnExport ? assumeBasicStaples : false,
    });
    return netItems.reduce((sum, item) => sum + (item.estimatedPriceVnd || 0), 0);
  };

  const overageVnd = weeklyShoppingSummary.netCostVnd - weeklyBudgetVnd;
  const handleOptimizeWeekForBudgetAndBody = () => {
    writeStoredWeeklyBudget(weeklyPlan.weekStartDate, weeklyBudgetVnd);
    const nextWeek = generateWeeklyMealPlan(recipes, {
      weekStartDate: weeklyPlan.weekStartDate,
      targetCalories: targetDailyCalories,
      cuisine: activeCuisine,
      diet: activeDiet,
      previousWeek: weeklyPlan,
      weeklyBudgetVnd,
      estimateWeekCost: estimateWeeklyNetCost,
      prioritizeExpiringPantry: prioritizeExpiring ? pantryItems : undefined,
      profile: dietaryProfile,
    });
    setWeeklyPlan(nextWeek);
    setOptimizedWeek(nextWeek);
    onUpdatePlan(nextWeek.days[todayKey]);
  };

  const handleCopyWeeklyShoppingList = async () => {
    const lines: string[] = [
      isEn
        ? `WEEKLY GROCERY LIST (${weeklyPlan.weekStartDate} - ${householdSize} people)`
        : `DANH SÁCH ĐI CHỢ CẢ TUẦN (${weeklyPlan.weekStartDate} - ${householdSize} người)`,
      '--------------------------------',
    ];
    for (const group of weeklyShoppingSummary.byAisle) {
      lines.push(`[${isEn ? weeklyAisleLabels[group.aisle].en : weeklyAisleLabels[group.aisle].vi}]`);
      for (const item of group.items) {
        lines.push(`- ${isEn && item.nameEn ? item.nameEn : item.name}: ${item.quantity}`);
      }
    }
    lines.push('--------------------------------');
    lines.push(
      isEn
        ? `Estimated total: ~${formatVnd(weeklyShoppingSummary.netCostVnd, language)}`
        : `Dự toán cả tuần: ~${formatVnd(weeklyShoppingSummary.netCostVnd, language)}`
    );
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedWeeklyList(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopiedWeeklyList(false), 2500);
    } catch {
      showShoppingFlash(isEn ? 'Could not copy to clipboard.' : 'Không thể sao chép vào bộ nhớ tạm.');
    }
  };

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
    const label = isEn ? subLabelEn : subLabelVi;
    if (!dish) {
      return (
        <div className="rounded-2xl p-4 border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50/50 dark:bg-stone-900/40 flex flex-col items-start justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">{label}</span>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'No dish in this slot.' : 'Chưa có món trong ô này.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerState({ slot, label })}
              className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
            >
              {isEn ? 'Choose dish' : 'Chọn món'}
            </button>
            <button
              type="button"
              onClick={() => handleRerollSingle(slot)}
              className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-medium transition-colors"
            >
              {isEn ? 'Suggest' : 'Gợi ý lại'}
            </button>
          </div>
        </div>
      );
    }
    const title = isEn && dish.titleEn ? dish.titleEn : dish.title;
    const isPinned = pinnedSlots.has(slot);
    const slotState = activePlan.slotStates?.[slot] ?? 'normal';

    return (
      <div
        className={`rounded-2xl p-3.5 border flex flex-col justify-between transition-colors ${
          slotState === 'skip'
            ? 'bg-stone-100/80 dark:bg-stone-900/50 border-dashed border-stone-300 dark:border-stone-700 opacity-70'
            : slotState === 'leftover'
              ? 'bg-stone-100/90 dark:bg-stone-800/80 border-stone-400 dark:border-stone-600'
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
                className="px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[10px] font-medium text-stone-600 dark:text-stone-300 hover:border-stone-400 shrink-0"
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
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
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
              <button
                type="button"
                onClick={() => handleRemoveSlot(slot)}
                title={isEn ? 'Remove dish from meal' : 'Xóa món khỏi bữa này'}
                aria-label={isEn ? 'Remove dish from meal' : 'Xóa món khỏi bữa này'}
                className="p-1.5 hover:bg-stone-200/80 dark:hover:bg-stone-700 rounded-lg text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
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
              src={resolveLocalImage(dish.image) || getFallbackDishImage(dish)}
              alt={title}
              referrerPolicy="no-referrer"
              onError={(e) => handleRecipeImageError(e, dish)}
              className="w-16 h-16 rounded-xl object-cover shrink-0 group-hover:scale-[1.03] transition-transform"
            />
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                {title}
              </h4>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
                <span className="font-medium text-stone-700 dark:text-stone-300">{dish.calories} kcal</span>
                <span>{dish.protein}g {isEn ? 'protein' : 'đạm'}</span>
                <span>{timeLabel(dish, isEn)}</span>
              </div>
            </div>
          </div>
        </div>

        {slot === 'lunch.man' && slotState === 'leftover' && (
          <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-stone-200/70 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-300">
            {isEn
              ? 'Carried over from last night dinner - excluded from duplicate grocery items'
              : 'Từ bữa tối hôm trước - không tính trùng nguyên liệu khi đi chợ'}
          </div>
        )}

        {slot === 'dinner.man' && (
          <div className="mt-2.5">
            <button
              type="button"
              aria-pressed={isDinnerCarriedOver}
              onClick={handleToggleCarryOverDinner}
              className={`w-full h-8 px-3 rounded-lg text-xs font-semibold transition-[color,background-color,border-color,transform] active:scale-[0.98] ${
                isDinnerCarriedOver
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                  : 'bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              {isDinnerCarriedOver
                ? isEn
                  ? `Saved for ${nextWeekdayMeta?.shortEn ?? 'next'} lunch`
                  : `Đã chừa cho trưa ${nextWeekdayMeta?.shortVi ?? 'mai'}`
                : isEn
                  ? 'Cook extra for tomorrow lunch'
                  : 'Chừa phần ăn trưa mai'}
            </button>
          </div>
        )}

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
            className="text-stone-900 dark:text-stone-100 font-semibold hover:underline text-xs transition-colors"
          >
            {isEn ? 'Cook now' : 'Nấu ngay'}
          </button>
        </div>
      </div>
    );
  };

  const activeDayMeta = WEEKDAY_ORDER.find((d) => d.key === selectedWeekday);

  return (
    <div className="space-y-6 max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px]">
      {/* Saved Kitchen Profile Card - permanent home for 60s setup */}
      {dietaryProfile ? (
        <section
          id="kitchen-profile-summary"
          aria-label={isEn ? 'Your saved kitchen profile' : 'Hồ sơ căn bếp của bạn'}
          className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              {isEn ? 'Your Kitchen Profile (Active)' : 'Hồ Sơ Căn Bếp Của Bạn (Đang áp dụng)'}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-800 dark:text-stone-200 tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 font-semibold">
                {dietaryProfile.householdSize} {isEn ? 'people' : 'người ăn'}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 font-semibold">
                {formatVnd(dietaryProfile.monthlyBudgetVnd, language)}/{isEn ? 'mo' : 'tháng'}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 font-medium">
                {getReadableProfileLabel(REGION_LABELS, dietaryProfile.regionPreference, isEn)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 font-medium">
                {getReadableProfileLabel(GOAL_LABELS, dietaryProfile.dietGoal, isEn)}
              </span>
              {dietaryProfile.kitchenAppliances.map((ap) => (
                <span key={ap} className="px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                  {getReadableProfileLabel(APPLIANCE_LABELS, ap, isEn)}
                </span>
              ))}
              {dietaryProfile.excludedAllergens.length > 0 && (
                <span className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-medium">
                  {isEn ? 'Avoids: ' : 'Tránh dị ứng: '}
                  {dietaryProfile.excludedAllergens
                    .map((al) => getReadableProfileLabel(ALLERGEN_LABELS, al, isEn))
                    .join(', ')}
                </span>
              )}
              {(dietaryProfile.dislikedIngredients?.length ?? 0) > 0 && (
                <span className="px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 font-medium">
                  {isEn ? 'Dislikes: ' : 'Không ăn: '}
                  {(dietaryProfile.dislikedIngredients ?? [])
                    .map((dl) => getReadableProfileLabel(DISLIKE_LABELS, dl, isEn))
                    .join(', ')}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onBrowseMatchingRecipes && (
              <button
                type="button"
                onClick={onBrowseMatchingRecipes}
                className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
              >
                {isEn ? 'Browse matching dishes' : 'Xem món hợp căn bếp'}
              </button>
            )}
            {onEditKitchenProfile && (
              <button
                type="button"
                onClick={onEditKitchenProfile}
                className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-colors"
              >
                {isEn ? 'Edit kitchen profile' : 'Chỉnh sửa hồ sơ bếp'}
              </button>
            )}
          </div>
        </section>
      ) : onEditKitchenProfile ? (
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-stone-600 dark:text-stone-300">
            {isEn
              ? 'Personalize servings, budget, allergies and regional palate in under 60 seconds.'
              : 'Cá nhân hóa số người ăn, ngân sách, dị ứng và khẩu vị vùng miền cho thực đơn nhà bạn.'}
          </span>
          <button
            type="button"
            onClick={onEditKitchenProfile}
            className="min-h-9 py-1.5 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold transition-colors"
          >
            {isEn ? 'Set up kitchen profile' : 'Thiết lập hồ sơ bếp'}
          </button>
        </div>
      ) : null}

      {/* Editorial Planner Header Card */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-4 sm:p-6 border border-stone-200 dark:border-stone-800 shadow-xs space-y-5">
        <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl sm:text-3xl font-heading font-semibold text-stone-900 dark:text-stone-50 tracking-tight">
                {viewMode === 'batch'
                  ? isEn
                    ? `Sunday Batch Prep & ${boxCount}-Day Lunchboxes`
                    : `Cơm hộp ${boxCount} ngày (T2-T${boxCount + 1})`
                  : viewMode === 'feast'
                    ? isEn
                      ? 'Family Feast & Banquet Mode (6 - 20 Guests)'
                      : 'Chế Độ Nấu Tiệc / Mâm Cỗ Gia Đình (6 - 20 Người)'
                    : viewMode === 'week'
                      ? isEn
                        ? 'Weekly Meal Planner (Mon - Sun)'
                        : 'Thực Đơn Cả Tuần (T2 - CN)'
                      : t.dailyMenuTitle}
              </h2>
            </div>
            <p className="mt-1.5 text-stone-600 dark:text-stone-300 text-sm leading-relaxed">
              {viewMode === 'batch'
                ? isEn
                  ? 'Cook once on Sunday for 3 - 5 office lunchboxes with fridge/freezer split, reheat tips, and consolidated groceries.'
                  : 'Nấu gộp một buổi Chủ Nhật cho 3 - 5 hộp cơm văn phòng T2 - T6, chia sẵn ngăn mát/ngăn đông và mẹo hâm nóng không bị khô.'
                : viewMode === 'feast'
                  ? isEn
                    ? 'Compose a 5-8 dish banquet for 6 to 20 guests, estimate per-person cost, plan parallel prep, and export scaled groceries.'
                    : 'Phối mâm 5 - 8 món cho 6 đến 20 khách, dự toán chi phí bình quân theo người, xem lịch sơ chế song song và gom nguyên liệu đi chợ.'
                  : viewMode === 'week'
                    ? isEn
                      ? 'Plan all 7 days aligned with your TDEE, pin favorites, swap any slot manually, and export the full week to Grocery List.'
                      : 'Lập thực đơn 7 ngày bám sát TDEE, ghim giữ món yêu thích, chọn món thủ công và gom toàn bộ nguyên liệu cả tuần sang Đi Chợ.'
                    : t.dailyMenuSubtitle}
            </p>
          </div>

          {/* Mode switch: Today vs 7-Day Week */}
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div
              role="tablist"
              aria-label={isEn ? 'Planner scope' : 'Chế độ lập thực đơn'}
              className="grid grid-cols-2 sm:grid-cols-4 w-full sm:w-auto p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'today'}
                onClick={() => setViewMode('today')}
                className={`px-2 py-2.5 rounded-lg text-sm font-bold transition-colors ${
                  viewMode === 'today'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? 'Today' : 'Hôm nay'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'week'}
                onClick={() => setViewMode('week')}
                className={`px-2 py-2.5 rounded-lg text-sm font-bold transition-colors ${
                  viewMode === 'week'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? '7-Day Week' : 'Cả tuần (7 ngày)'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'feast'}
                onClick={() => setViewMode('feast')}
                className={`px-2 py-2.5 rounded-lg text-sm font-bold transition-colors ${
                  viewMode === 'feast'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? 'Feast / Banquet' : 'Nấu tiệc / Mâm cỗ'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'batch'}
                onClick={() => setViewMode('batch')}
                className={`px-2 py-2.5 rounded-lg text-sm font-bold transition-colors ${
                  viewMode === 'batch'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? `${boxCount}-Day Prep` : `Cơm hộp ${boxCount} ngày`}
              </button>
            </div>

            {viewMode !== 'feast' && viewMode !== 'batch' && (
            <div
              role="group"
              aria-label={isEn ? 'Cuisine preference' : 'Gu ẩm thực'}
              className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
            >
              <button
                type="button"
                aria-pressed={activeCuisine === 'vietnam'}
                onClick={() => handleChangeCuisine('vietnam')}
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  activeCuisine === 'vietnam'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? 'Vietnamese' : 'Cơm Việt'}
              </button>
              <button
                type="button"
                aria-pressed={activeCuisine === 'all'}
                onClick={() => handleChangeCuisine('all')}
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  activeCuisine === 'all'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? 'Global' : 'Quốc tế'}
              </button>
            </div>
            )}
          </div>
        </div>

        {/* Diet Preset Chips + Primary Actions */}
        {viewMode !== 'feast' && viewMode !== 'batch' && (
        <div className="pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label={isEn ? 'Diet presets' : 'Chế độ ăn'}>
            {MEAL_DIET_PRESETS.map((preset) => {
              const selected = activeDiet === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleChangeDiet(preset.id)}
                  title={isEn ? preset.descEn : preset.descVi}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${
                    selected
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 shadow-xs'
                      : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-stone-400'
                  }`}
                >
                  {isEn ? preset.labelEn : preset.labelVi}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={viewMode === 'week' ? handleRerollEntireWeek : handleRerollEntireDay}
              className="min-h-10 py-2 px-4 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl font-semibold text-sm transition-colors"
            >
              {viewMode === 'week'
                ? isEn
                  ? 'Regenerate week'
                  : 'Đổi cả tuần'
                : pinnedSlots.size > 0
                  ? isEn
                    ? `Reroll unpinned (${7 - pinnedSlots.size})`
                    : `Đổi món chưa ghim (${7 - pinnedSlots.size})`
                  : t.rerollAll}
            </button>

            <button
              type="button"
              onClick={viewMode === 'week' ? handleAddWeekToShopping : handleAddDayToShopping}
              className="min-h-10 py-2 px-4 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 rounded-xl font-semibold text-sm transition-colors"
            >
              {viewMode === 'week'
                ? isEn
                  ? `Export 7 days (${weeklyShoppingSummary.netItems.length})`
                  : `Gom cả tuần (${weeklyShoppingSummary.netItems.length} mục cần mua)`
                : t.addMenuToShopping}
            </button>

            <button
              type="button"
              onClick={() => shareLink(
                buildPlanShareUrl(window.location.href, 'plan', planParam),
                isEn ? 'Copied shareable menu link. Anyone can open it without signing in.'
                  : 'Đã sao chép link chia sẻ thực đơn. Gửi qua Zalo/Messenger để cả nhà xem ngay không cần đăng nhập.',
              )}
              className="h-9 px-3.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-xl font-medium text-sm transition-colors"
            >
              {isEn ? 'Copy link' : 'Chia sẻ link'}
            </button>
          </div>
        </div>
        )}
      </div>

      {shoppingNotice && (
        <div
          role="status"
          className="rounded-2xl border border-stone-800 dark:border-stone-200 bg-stone-900 dark:bg-stone-100 px-4 py-3 text-xs font-semibold text-white dark:text-stone-900 animate-in fade-in duration-150 space-y-2"
        >
          <p>{shoppingNotice}</p>
          {shareFallbackUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareFallbackUrl}
                aria-label={isEn ? 'Shareable menu link' : 'Liên kết chia sẻ thực đơn'}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="min-h-11 flex-1 min-w-[200px] rounded-xl bg-white px-3 text-xs font-normal text-stone-900 select-all dark:bg-stone-800 dark:text-stone-100"
              />
              <button
                type="button"
                onClick={invalidateShare}
                className="min-h-11 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                {isEn ? 'Close' : 'Đóng'}
              </button>
            </div>
          )}
        </div>
      )}

      {viewMode === 'batch' ? (
        <BatchPrepPanel
          boxCount={boxCount}
          setBoxCount={setBoxCount}
          recipes={recipes}
          pantryItems={pantryItems}
          assumeBasicStaples={assumeBasicStaples}
          language={language}
          onSelectRecipe={onSelectRecipe}
          onStartCooking={onStartCooking}
          onOpenTimeline={(label, dishes) => setTimelineState({ label, dishes })}
          onExportShopping={(items, count) => {
            onAddIngredientsToShopping(items);
            showShoppingFlash(
              isEn
                ? `Added ${items.length} ingredients for ${count} lunchboxes to Grocery List.`
                : `Đã gom ${items.length} nguyên liệu cho ${count} hộp cơm tuần sang Đi Chợ.`,
            );
          }}
        />
      ) : viewMode === 'feast' ? (
        <FeastModePanel
          recipes={recipes}
          pantryItems={pantryItems}
          assumeBasicStaples={assumeBasicStaples}
          language={language}
          initialSharedFeast={initialSharedFeast}
          onSelectRecipe={onSelectRecipe}
          onStartCooking={onStartCooking}
          onOpenTimeline={(label, dishes) => setTimelineState({ label, dishes })}
          onShare={shareLink}
          onMenuChange={invalidateShare}
          onExportShopping={(items, guests, count) => {
            onAddIngredientsToShopping(items);
            showShoppingFlash(
              isEn
                ? `Added ${items.length} scaled ingredients for ${guests} guests (${count} dishes) to Grocery List.`
                : `Đã gom ${items.length} nguyên liệu cho mâm ${guests} người (${count} món) sang Đi Chợ.`,
            );
          }}
        />
      ) : (
      <>
      {/* Expiring-Pantry Rescue Strip (Cook expiring fridge items first) */}
      {expiringPantryItems.length > 0 && (
        <section
          aria-label={isEn ? 'Expiring pantry meal rescue' : 'Ưu tiên nguyên liệu sắp hết hạn'}
          className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 animate-in fade-in duration-150"
        >
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-stone-900 dark:text-stone-50">
                  {isEn
                    ? `Expiring soon in fridge (${expiringPantryItems.length})`
                    : `Nguyên liệu sắp hết hạn trong tủ lạnh (${expiringPantryItems.length})`}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-300 tabular-nums">
                  {rescuedByActivePlan.length > 0
                    ? isEn
                      ? `Using ${rescuedByActivePlan.length}/${expiringPantryItems.length} in this plan`
                      : `Thực đơn này đang dùng ${rescuedByActivePlan.length}/${expiringPantryItems.length} món`
                    : isEn
                      ? 'Not yet used in this plan'
                      : 'Chưa được đưa vào thực đơn hiện tại'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {expiringPantryItems.slice(0, 6).map((entry) => {
                  const isRescued = rescuedByActivePlan.some((r) => r.pantryItemId === entry.item.id);
                  return (
                    <span
                      key={entry.item.id}
                      className={`px-2.5 py-1 rounded-lg text-[11px] tabular-nums border ${
                        isRescued
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 font-semibold'
                          : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-medium'
                      }`}
                    >
                      {entry.item.name} -{' '}
                      {entry.daysLeft === 0
                        ? isEn
                          ? 'today'
                          : 'hôm nay'
                        : isEn
                          ? `${entry.daysLeft}d`
                          : `còn ${entry.daysLeft} ngày`}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                aria-pressed={prioritizeExpiring}
                onClick={() => setPrioritizeExpiring((prev) => !prev)}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                  prioritizeExpiring
                    ? 'bg-stone-100 dark:bg-stone-800 border-stone-400 dark:border-stone-600 text-stone-900 dark:text-stone-100'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                }`}
              >
                {prioritizeExpiring
                  ? isEn
                    ? 'Auto-prioritize: On'
                    : 'Tự động ưu tiên: Bật'
                  : isEn
                    ? 'Auto-prioritize: Off'
                    : 'Tự động ưu tiên: Tắt'}
              </button>
              <button
                type="button"
                onClick={handleRescueExpiringPlan}
                className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-[color,background-color,transform] active:scale-[0.98]"
              >
                {isEn ? 'Build fridge-rescue menu' : 'Tạo thực đơn giải cứu tủ lạnh'}
              </button>
            </div>
          </section>
        )}

      {/* Weekly Budget, Body-Type & One-Trip Grocery Hub (shown in Week mode) */}
      {viewMode === 'week' && (
        <section
          aria-label={isEn ? 'Weekly budget and consolidated grocery hub' : 'Tổng hợp thực đơn tuần và đi chợ 1 lần'}
          className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs space-y-4"
        >
          {/* Header + Budget presets */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-heading font-semibold text-stone-900 dark:text-stone-50">
                {isEn
                  ? `Week of ${weeklyPlan.weekStartDate} - Budget & One-Trip Shopping`
                  : `Thực Đơn Tuần (${weeklyPlan.weekStartDate}) - Ngân Sách & Đi Chợ 1 Lần`}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                {isEn
                  ? `Avg ${weeklyStats.avg.toLocaleString('en-US')} kcal/day (target ${targetDailyCalories.toLocaleString('en-US')} kcal) · ${householdSize} people`
                  : `Trung bình ${weeklyStats.avg.toLocaleString('vi-VN')} kcal/ngày (mục tiêu ${targetDailyCalories.toLocaleString('vi-VN')} kcal) · ${householdSize} người ăn`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 mr-1">
                {isEn ? 'Weekly budget:' : 'Định mức tuần:'}
              </span>
              {[600_000, 900_000, 1_200_000, 1_800_000].map((preset) => {
                const active = weeklyBudgetVnd === preset;
                const label = preset < 1_000_000 ? `${preset / 1000}k`
                  : isEn ? `${preset / 1_000_000}M` : `${(preset / 1_000_000).toString().replace('.', ',')}tr`;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectWeeklyBudget(preset)}
                    className={`min-h-11 min-w-11 sm:min-h-7 px-2.5 rounded-lg text-[11px] font-semibold border tabular-nums transition-colors ${
                      active
                        ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 Weekly KPI Cards */}
          {optimizedWeek === storedWeek && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                overageVnd > 0
                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                  : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {overageVnd > 0
                ? (isEn ? 'This plan still exceeds the budget by +' : 'Thực đơn vẫn vượt hạn mức +') + formatVnd(overageVnd, language)
                : (isEn ? 'This plan is within budget.' : 'Thực đơn trong hạn mức.')}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                <span>{isEn ? 'Est. 7-day grocery spend' : 'Dự toán đi chợ 7 ngày'}</span>
                <span className={`font-semibold ${weeklyShoppingSummary.netCostVnd <= weeklyBudgetVnd ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {weeklyShoppingSummary.netCostVnd <= weeklyBudgetVnd
                    ? (isEn ? 'Within budget' : 'Trong định mức')
                    : (isEn ? `Over ${formatVnd(weeklyShoppingSummary.netCostVnd - weeklyBudgetVnd, language)}` : `Vượt ${formatVnd(weeklyShoppingSummary.netCostVnd - weeklyBudgetVnd, language)}`)}
                </span>
              </div>
              <div className="text-lg font-bold text-stone-900 dark:text-stone-50 tabular-nums">
                ~{formatVnd(weeklyShoppingSummary.netCostVnd, language)}
                <span className="text-xs font-normal text-stone-500 ml-1">/ {formatVnd(weeklyBudgetVnd, language)}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, Math.round((weeklyShoppingSummary.netCostVnd / Math.max(1, weeklyBudgetVnd)) * 100))}%` }}
                  className={`h-full rounded-full transition-[width] duration-300 ${weeklyShoppingSummary.netCostVnd <= weeklyBudgetVnd ? 'bg-stone-900 dark:bg-stone-100' : 'bg-rose-500'}`}
                />
              </div>
            </div>

            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 p-3.5 space-y-1">
              <span className="text-[11px] text-stone-500 dark:text-stone-400 block">
                {isEn ? 'Consolidated items (duplicates merged)' : 'Nguyên liệu gộp trùng cả tuần'}
              </span>
              <div className="text-lg font-bold text-stone-900 dark:text-stone-50 tabular-nums">
                {weeklyShoppingSummary.netItems.length} {isEn ? 'items to buy' : 'mục cần mua'}
              </div>
              <span className="text-[11px] text-stone-500 dark:text-stone-400 block tabular-nums">
                {weeklyShoppingSummary.subtractedCount > 0
                  ? pantryItems.length > 0
                    ? isEn
                      ? `Auto-subtracted ${weeklyShoppingSummary.subtractedCount} fridge & staple items (~${weeklyShoppingSummary.savedByPantryVnd.toLocaleString('en-US')} VND)`
                      : `Đã trừ ${weeklyShoppingSummary.subtractedCount} món sẵn có trong Tủ lạnh & gia vị cơ bản (~${weeklyShoppingSummary.savedByPantryVnd.toLocaleString('vi-VN')} đ)`
                    : isEn
                      ? `Auto-subtracted ${weeklyShoppingSummary.subtractedCount} basic kitchen staples (~${weeklyShoppingSummary.savedByPantryVnd.toLocaleString('en-US')} VND)`
                      : `Đã trừ ${weeklyShoppingSummary.subtractedCount} gia vị cơ bản có sẵn trong bếp (~${weeklyShoppingSummary.savedByPantryVnd.toLocaleString('vi-VN')} đ)`
                  : isEn
                    ? 'Grouped into 5 market aisles for one trip'
                    : 'Chia sẵn theo 5 quầy chợ để đi 1 lần'}
              </span>
            </div>

            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                <span>{isEn ? 'Quick weekly actions' : 'Thao tác nhanh cả tuần'}</span>
                <span className="tabular-nums">{weeklyStats.total.toLocaleString('vi-VN')} kcal</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleOptimizeWeekForBudgetAndBody}
                  className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                >
                  {isEn ? 'Optimize budget & BMI' : 'Tối ưu ngân sách & BMI'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWeeklyGroceryPreview((v) => !v)}
                  aria-expanded={showWeeklyGroceryPreview}
                  className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-colors"
                >
                  {showWeeklyGroceryPreview
                    ? (isEn ? 'Hide aisle list' : 'Ẩn bảng đi chợ')
                    : (isEn ? 'Preview aisle list' : 'Xem bảng đi chợ')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void exportWeeklyMenuCardPng(weeklyPlan, { householdSize, language }).then(() => {
                      showShoppingFlash(
                        isEn
                          ? 'Downloaded 7-day meal plan PNG card.'
                          : 'Đã tải thẻ ảnh Thực đơn 7 ngày (PNG).',
                      );
                    });
                  }}
                  className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-medium transition-colors"
                >
                  {isEn ? 'Save PNG card' : 'Tải thẻ ảnh'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printHtmlDocument(
                      buildWeeklyMenuPrintHtml(weeklyPlan, {
                        householdSize,
                        weeklyBudgetVnd,
                        language,
                      }),
                    )
                  }
                  className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-medium transition-colors"
                >
                  {isEn ? 'Print A4' : 'In bản A4'}
                </button>
              </div>
            </div>
          </div>

          {/* 7-Day Selector Strip */}
          <p className="text-sm text-stone-700 dark:text-stone-300">
            {isEn ? 'Daily estimates price each day separately. Weekly costs merge amounts before rounding and applying the 2,000 VND minimum per item.'
              : 'Các ô ngày tính giá nếu mua riêng từng ngày. Dự toán tuần gộp lượng nguyên liệu trước khi làm tròn và áp mức tối thiểu 2.000 đ mỗi mục.'}
          </p>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 sm:gap-2">
            {WEEKDAY_ORDER.map((dayInfo, dayIndex) => {
              const dPlan = weeklyPlan.days[dayInfo.key];
              const dKcal = calculateDailyMealPlanCalories(dPlan).total;
              const dCost = weeklyShoppingSummary.dailyCosts[dayIndex];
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
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 shadow-xs'
                      : isToday
                        ? 'bg-stone-100 dark:bg-stone-800 border-stone-400 dark:border-stone-600 text-stone-900 dark:text-stone-100'
                        : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                  }`}
                >
                  <span className="text-xs font-extrabold">
                    {isEn ? dayInfo.shortEn : dayInfo.shortVi}
                  </span>
                  <span className={`text-[10px] tabular-nums ${isSelected ? 'opacity-80' : 'text-stone-500 dark:text-stone-400'}`}>
                    {dKcal} kcal
                  </span>
                  <span className={`hidden sm:block text-[10px] tabular-nums ${isSelected ? 'opacity-75' : 'text-stone-400 dark:text-stone-500'}`}>
                    ~{Math.round(dCost / 1000)}k
                  </span>
                  {pinCount > 0 && (
                    <span className={`text-[9px] font-bold ${isSelected ? '' : 'text-stone-700 dark:text-stone-300'}`}>
                      {pinCount} {isEn ? 'pinned' : 'ghim'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Consolidated 1-Trip Weekly Grocery Preview grouped by Aisle */}
          {showWeeklyGroceryPreview && (
            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {isEn ? 'One-Trip Weekly Grocery Breakdown by Aisle' : 'Danh Sách Đi Chợ Cả Tuần Theo Quầy (Đã Gộp Trùng)'}
                  </h4>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {isEn
                      ? 'Duplicate ingredients across 7 days are combined automatically; leftover carry-over slots are excluded.'
                      : 'Nguyên liệu trùng giữa 7 ngày được gộp sẵn định lượng; các bữa ăn đồ dư chừa từ tối hôm trước không bị tính trùng.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyWeeklyShoppingList}
                    className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-colors"
                  >
                    {copiedWeeklyList
                      ? (isEn ? 'Copied!' : 'Đã sao chép!')
                      : (isEn ? 'Copy list' : 'Sao chép danh sách')}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddWeekToShopping}
                    className="h-8 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                  >
                    {isEn
                      ? `Send ${weeklyShoppingSummary.netItems.length} items to Grocery List`
                      : `Đẩy ${weeklyShoppingSummary.netItems.length} món sang Đi Chợ`}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {weeklyShoppingSummary.byAisle.map((group) => (
                  <div
                    key={group.aisle}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-stone-900 dark:text-stone-100">
                        {isEn ? weeklyAisleLabels[group.aisle].en : weeklyAisleLabels[group.aisle].vi} ({group.items.length})
                      </span>
                      <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                        ~{formatVnd(group.costVnd, language)}
                      </span>
                    </div>
                    <ul className="space-y-1 max-h-40 overflow-y-auto pr-1 text-[11px]">
                      {group.items.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2 text-stone-700 dark:text-stone-300">
                          <span className="truncate">{isEn && item.nameEn ? item.nameEn : item.name}</span>
                          <span className="text-stone-500 dark:text-stone-400 tabular-nums shrink-0">{item.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Overweight / Obese recommendation banner */}
      {userBmi && userBmi >= 23 && activeDiet !== 'eat_clean' && (
        <div className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
              Gợi Ý Dành Cho Thể Trạng Thừa Cân (BMI: {userBmi})
            </h4>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              Nên ưu tiên chế độ Eat Clean hoặc Low-Carb giàu đạm và rau xanh, kết hợp vận động 30-40 phút mỗi ngày.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleChangeDiet('eat_clean')}
              className="h-9 px-3.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-semibold transition-colors"
            >
              Bật Eat Clean
            </button>
            {onSwitchToNutritionTab && (
              <button
                type="button"
                onClick={onSwitchToNutritionTab}
                className="h-9 px-3.5 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-semibold transition-colors"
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
            <div className="text-stone-900 dark:text-stone-100 font-bold text-base">
              {viewMode === 'week' && activeDayMeta
                ? isEn
                  ? `${activeDayMeta.labelEn} (${activePlan.date})`
                  : `${activeDayMeta.labelVi} (${activePlan.date})`
                : t.totalEstimatedCalories}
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
                {viewMode === 'week' ? (isEn ? 'Selected day' : 'Tổng ngày đang xem') : (isEn ? "Today's menu" : 'Thực đơn hôm nay')}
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
                <span className="w-2 h-2 rounded-full bg-amber-400" /> {isEn ? 'Breakfast' : 'Sáng'} ({caloriesBreakdown.breakfast} kcal)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-600" /> {isEn ? 'Lunch' : 'Trưa'} ({caloriesBreakdown.lunch} kcal)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-600" /> {isEn ? 'Dinner' : 'Tối'} ({caloriesBreakdown.dinner} kcal)
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isOnTarget ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-semibold tabular-nums">
                  {isEn ? 'Aligned with TDEE' : 'Chuẩn mục tiêu TDEE'} (
                  {diffCalories >= 0 ? `-${diffCalories}` : `+${Math.abs(diffCalories)}`} kcal)
                </span>
              ) : isOverTarget ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold tabular-nums">
                    {isEn ? `Over by ${Math.abs(diffCalories)} kcal` : `Vượt ${Math.abs(diffCalories)} kcal`}
                  </span>
                  <button
                    type="button"
                    onClick={handleRerollEntireDay}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 font-semibold transition-colors"
                  >
                    {isEn ? 'Align to TDEE' : 'Cân bằng theo TDEE'}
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
          <div>
            <h3 className="font-heading font-semibold text-stone-900 dark:text-stone-100 text-base">
              {t.breakfastSection}
            </h3>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Warm morning dish to start the day' : 'Món điểm tâm khởi đầu ngày mới'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleTogglePin('breakfast')}
              aria-pressed={pinnedSlots.has('breakfast')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                pinnedSlots.has('breakfast')
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                  : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200'
              }`}
            >
              {pinnedSlots.has('breakfast') ? (isEn ? 'Pinned' : 'Đã ghim') : (isEn ? 'Pin' : 'Ghim')}
            </button>
            <button
              type="button"
              onClick={() => setPickerState({ slot: 'breakfast', label: isEn ? 'Breakfast' : 'Bữa sáng' })}
              className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-xs text-stone-700 dark:text-stone-200 font-medium transition-colors"
            >
              {isEn ? 'Choose' : 'Chọn món'}
            </button>
            <button
              type="button"
              onClick={() => handleRerollSingle('breakfast')}
              className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-xs text-stone-700 dark:text-stone-200 font-medium transition-colors"
            >
              {t.rerollDish}
            </button>
            {activePlan.breakfast && (
              <button
                type="button"
                onClick={() => handleRemoveSlot('breakfast')}
                title={isEn ? 'Remove breakfast dish' : 'Xóa món bữa sáng'}
                aria-label={isEn ? 'Remove breakfast dish' : 'Xóa món bữa sáng'}
                className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {!activePlan.breakfast && (
          <div className="rounded-2xl p-4 border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50/50 dark:bg-stone-900/40 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'No dish selected for breakfast.' : 'Chưa có món cho bữa sáng.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPickerState({ slot: 'breakfast', label: isEn ? 'Breakfast' : 'Bữa sáng' })}
                className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
              >
                {isEn ? 'Choose dish' : 'Chọn món'}
              </button>
              <button
                type="button"
                onClick={() => handleRerollSingle('breakfast')}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-medium"
              >
                {isEn ? 'Suggest' : 'Gợi ý lại'}
              </button>
            </div>
          </div>
        )}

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
                src={resolveLocalImage(activePlan.breakfast.image)}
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
                    {timeLabel(activePlan.breakfast, isEn)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-stone-200/70 dark:border-stone-700/60">
                <button
                  type="button"
                  onClick={() => onStartCooking(activePlan.breakfast!)}
                  className="px-3.5 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                >
                  {isEn ? 'Cook now' : 'Nấu ngay'}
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
            <span className="font-medium text-stone-700 dark:text-stone-200">
              {isEn ? 'Household:' : 'Số người ăn:'}
            </span>
            <div className="inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setHouseholdSize((n) => Math.max(1, n - 1))}
                className="w-7 h-7 bg-stone-50 dark:bg-stone-800 font-semibold hover:bg-stone-100 dark:hover:bg-stone-700"
              >
                -
              </button>
              <span className="px-2.5 font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                {householdSize}
              </span>
              <button
                type="button"
                onClick={() => setHouseholdSize((n) => Math.min(8, n + 1))}
                className="w-7 h-7 bg-stone-50 dark:bg-stone-800 font-semibold hover:bg-stone-100 dark:hover:bg-stone-700"
              >
                +
              </button>
            </div>
          </div>

          <div className="inline-flex items-center px-3 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-semibold tabular-nums">
            {isEn ? 'Est. day cost:' : 'Dự toán hôm nay:'} ~{formatVnd(estimatedDayCostVnd, language)}
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-stone-700 dark:text-stone-300 cursor-pointer">
          <input
            type="checkbox"
            checked={subtractPantryOnExport}
            onChange={(e) => setSubtractPantryOnExport(e.target.checked)}
            className="w-4 h-4 accent-stone-900 dark:accent-stone-100 rounded"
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
          <button
            type="button"
            onClick={() =>
              setTimelineState({
                label: isEn ? 'Lunch Trio' : 'Bữa Trưa (3 món)',
                dishes: [activePlan.lunch.man, activePlan.lunch.canh, activePlan.lunch.xao].filter(Boolean) as Recipe[],
              })
            }
            className="h-8 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
          >
            {isEn ? 'Cook all 3 together' : 'Nấu song song cả mâm'}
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
          <button
            type="button"
            onClick={() =>
              setTimelineState({
                label: isEn ? 'Dinner Trio' : 'Bữa Tối (3 món)',
                dishes: [activePlan.dinner.man, activePlan.dinner.canh, activePlan.dinner.xao].filter(Boolean) as Recipe[],
              })
            }
            className="h-8 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
          >
            {isEn ? 'Cook all 3 together' : 'Nấu song song cả mâm'}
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
          chatGroups={chatGroups}
          onSendDishToGroup={onSendDishToGroup}
          onCreateGroupAndSendDish={onCreateGroupAndSendDish}
          onApplyWinnerToDinner={(winner) => {
            const liveWinner = recipes.find((r) => r.id === winner.id);
            if (!liveWinner || liveWinner.ingredients.length === 0) {
              showShoppingFlash(
                isEn
                  ? `Cannot set "${winner.titleEn || winner.title}" because it is no longer eligible for this household.`
                  : `Không thể chốt "${winner.title}" vì món không còn nằm trong danh sách phù hợp của gia đình.`
              );
              return;
            }
            const candidatePlan: DailyMealPlan = {
              ...setRecipeSlot(activePlan, 'dinner.man', liveWinner),
              cuisine: activeCuisine,
              diet: activeDiet,
              plannerVersion: MEAL_PLANNER_VERSION,
            };
            const validatedPlan = filterSavedPlan(candidatePlan, excludedAllergens, recipes);
            if (validatedPlan.dinner.man?.id !== liveWinner.id) {
              showShoppingFlash(
                isEn
                  ? `Cannot set "${liveWinner.titleEn || liveWinner.title}" because it conflicts with current dietary or allergen settings.`
                  : `Không thể chốt "${liveWinner.title}" vì không phù hợp với chế độ ăn hoặc dị ứng hiện tại.`
              );
              return;
            }
            commitActivePlan(validatedPlan);
            showShoppingFlash(
              isEn
                ? `Updated tonight dinner main dish to "${liveWinner.titleEn || liveWinner.title}".`
                : `Đã chốt "${liveWinner.title}" vào món mặn Bữa Tối hôm nay.`
            );
          }}
        />
      )}
      </>
      )}

      {timelineState && (
        <MealPrepTimelineModal
          open={Boolean(timelineState)}
          mealLabel={timelineState.label}
          dishes={timelineState.dishes}
          language={language}
          onStartTimer={(label, seconds, recipeTitle, reminders) => {
            onStartBackgroundTimer?.(label, seconds, recipeTitle, reminders);
          }}
          onClose={() => setTimelineState(null)}
        />
      )}

      {/* Weekly 7-Day At-a-Glance Overview (in Week mode) */}
      {viewMode === 'week' && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-3">
          <h3 className="font-heading font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100">
            {isEn ? '7-Day Overview' : 'Bảng Tổng Quan Cả Tuần (T2 - CN)'}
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
