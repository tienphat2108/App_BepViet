import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DailyMealPlan,
  FoodCategory,
  FoodItem,
  FoodLogByDate,
  FoodLogEntry,
  FoodSource,
  Language,
  MacroTargets,
  MealSlot,
  Recipe,
  SavedQuickMeal,
  UserHealthProfile,
  PortionPreset,
} from '../types';
import { FOOD_CATEGORY_LABELS, resolveFoodFallbackImage } from '../data/foods';
import {
  getFoodHealthAdvisory,
  getPortionIntakeWarnings,
  summarizeDailyIntakeWarnings,
} from '../utils/foodHealthAdvisory';
import { portionGrams } from '../services/preferences';
import { playSound } from '../services/sound';
import { FoodPhotoScanner } from './FoodPhotoScanner';
import { PaginationBar } from './PaginationBar';
import { WellnessTrendsPanel } from './WellnessTrendsPanel';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import {
  addWaterIntake,
  cloneMealEntriesForDay,
  getFrequentFoods,
  loadWellnessLog,
  recordWeightEntry,
  saveWellnessLog,
  type DailyWellnessData,
  type FrequentFoodItem,
} from '../services/wellnessLog';
import {
  createLogEntry,
  dateKey,
  defaultAmount,
  guessMealSlotByHour,
  isLiveSearchMuted,
  loadFoodLog,
  loadQuickMeals,
  recipeToFoodItem,
  resetLiveSearchMute,
  resolveMealSlotForRecipe,
  saveFoodLog,
  saveQuickMeals,
  scaleNutrients,
  searchFoods,
  searchFoodsSync,
  summarizeDay,
  syncFoodCatalog,
  updateLogEntryAmount,
  type FoodSearchOutcome,
  type SyncProgress,
} from '../services/foodApi';

interface CalorieTrackerProps {
  language: Language;
  targetCalories: number;
  macroTargets: MacroTargets;
  waterTargetMl: number;
  currentWeightKg?: number;
  tdee: number;
  goal: UserHealthProfile['goal'];
  recipes: Recipe[];
  mealPlan?: DailyMealPlan;
  onWeightUpdated?: (weightKg: number) => void;
  onKitchenActivity?: () => void;
  onAddXP?: (xp: number, reason: string) => void;
  portionPreset?: PortionPreset;
  calorieWarnPercent?: number;
  onOpenPrivacy?: () => void;
}

const MEALS: { id: MealSlot; vi: string; en: string; shortVi: string; shortEn: string; bar: string; text: string }[] = [
  { id: 'sang', vi: 'Bữa sáng', en: 'Breakfast', shortVi: 'Sáng', shortEn: 'Morning', bar: 'bg-amber-400', text: 'text-amber-600 dark:text-amber-400' },
  { id: 'trua', vi: 'Bữa trưa', en: 'Lunch', shortVi: 'Trưa', shortEn: 'Lunch', bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' },
  { id: 'toi', vi: 'Bữa tối', en: 'Dinner', shortVi: 'Tối', shortEn: 'Dinner', bar: 'bg-violet-500', text: 'text-violet-600 dark:text-violet-400' },
  { id: 'phu', vi: 'Bữa phụ', en: 'Snacks', shortVi: 'Phụ', shortEn: 'Snacks', bar: 'bg-sky-400', text: 'text-sky-600 dark:text-sky-400' },
];

const SOURCES: { id: FoodSource | 'all'; vi: string; en: string }[] = [
  { id: 'all', vi: 'Tất cả', en: 'All' },
  { id: 'local', vi: 'Món Việt', en: 'Vietnamese' },
  { id: 'openfoodfacts', vi: 'Thực phẩm đóng gói', en: 'Packaged foods' },
  { id: 'recipe', vi: 'Món trong app', en: 'App recipes' },
];

const FOOD_PAGE_SIZE = 18;
const FOOD_SEARCH_LIMIT = 2000;

function FoodThumb({
  food,
  size = 'md',
}: {
  food: { id?: string; foodId?: string; name?: string; nameEn?: string; category?: FoodCategory; image?: string };
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const box = size === 'lg' ? 'w-16 h-16 rounded-xl' : size === 'sm' ? 'w-9 h-9 rounded-lg' : 'w-13 h-13 rounded-lg';
  const fallback = resolveFoodFallbackImage(food);
  const src = !failed && food.image ? food.image : fallback;
  return (
    <span
      className={`${box} shrink-0 overflow-hidden border border-stone-200 dark:border-stone-700/80 bg-stone-100 dark:bg-stone-800 block`}
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!failed && food.image && food.image !== fallback) {
            setFailed(true);
          }
        }}
        className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.04] motion-reduce:group-hover:scale-100"
      />
    </span>
  );
}

function guessMealSlot(): MealSlot {
  return guessMealSlotByHour();
}

function shiftDay(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  return dateKey(new Date(year, month - 1, day + days));
}

function formatDayLabel(key: string, isEn: boolean): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const today = dateKey();
  if (key === today) return isEn ? 'Today' : 'Hôm nay';
  if (key === shiftDay(today, -1)) return isEn ? 'Yesterday' : 'Hôm qua';
  return `${`${day}`.padStart(2, '0')}/${`${month}`.padStart(2, '0')}/${year}`;
}

export const CalorieTracker: React.FC<CalorieTrackerProps> = ({
  language,
  targetCalories,
  macroTargets,
  waterTargetMl,
  currentWeightKg = 60,
  tdee,
  goal,
  recipes,
  mealPlan,
  onWeightUpdated,
  onKitchenActivity,
  onAddXP,
  portionPreset = 'auto',
  calorieWarnPercent = 100,
  onOpenPrivacy,
}) => {
  const isEn = language === 'en';
  const today = dateKey();
  const foodName = (item: { name: string; nameEn?: string }) => (isEn ? item.nameEn || item.name : item.name);

  const [day, setDay] = useState(today);
  const [log, setLog] = useState<FoodLogByDate>(() => loadFoodLog());
  const [wellness, setWellness] = useState<DailyWellnessData>(() => loadWellnessLog());
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<FoodSource | 'all'>('all');
  const [category, setCategory] = useState<FoodCategory | 'all'>('all');
  const [page, setPage] = useState(1);
  const [outcome, setOutcome] = useState<FoodSearchOutcome | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [amount, setAmount] = useState(100);
  const [meal, setMeal] = useState<MealSlot>(guessMealSlot);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [undoState, setUndoState] = useState<{ entry: FoodLogEntry; day: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [searchNonce, setSearchNonce] = useState(0);
  const undoTimer = useRef<number | null>(null);
  const flashTimer = useRef<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const lookupSectionRef = useRef<HTMLElement>(null);
  const syncAbort = useRef<AbortController | null>(null);

  const recipeFoods = useMemo(() => recipes.map(recipeToFoodItem), [recipes]);
  const recipeImageByFoodId = useMemo(
    () => new Map(recipeFoods.map((item) => [item.id, item.image])),
    [recipeFoods],
  );

  const skipLogSaveRef = useRef(false);
  const skipWellnessSaveRef = useRef(false);

  useEffect(() => {
    if (skipLogSaveRef.current) {
      skipLogSaveRef.current = false;
      return;
    }
    saveFoodLog(log);
  }, [log]);

  useEffect(() => {
    if (skipWellnessSaveRef.current) {
      skipWellnessSaveRef.current = false;
      return;
    }
    saveWellnessLog(wellness);
  }, [wellness]);

  useEffect(() => {
    const syncExternalFoodLog = () => {
      const latest = loadFoodLog();
      setLog((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        skipLogSaveRef.current = true;
        return latest;
      });
    };
    const syncExternalWellness = () => {
      const latest = loadWellnessLog();
      setWellness((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        skipWellnessSaveRef.current = true;
        return latest;
      });
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'bepviet_food_log_v1') syncExternalFoodLog();
      if (!event.key || event.key === 'bepviet_wellness_log_v1') syncExternalWellness();
    };
    window.addEventListener('bepviet:food-log-updated', syncExternalFoodLog);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('bepviet:food-log-updated', syncExternalFoodLog);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [query, category, source]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      const instant = searchFoodsSync('', {
        limit: FOOD_SEARCH_LIMIT,
        category,
        source,
        extraFoods: recipeFoods,
      });
      if (instant) {
        setOutcome(instant);
        setSearching(false);
        return;
      }
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      searchFoods(query, {
        signal: controller.signal,
        limit: FOOD_SEARCH_LIMIT,
        category,
        source,
        extraFoods: recipeFoods,
        onBase: (result) => {
          if (controller.signal.aborted) return;
          setOutcome(result);
          setSearching(false);
        },
      })
        .then((result) => {
          if (!controller.signal.aborted) setOutcome(result);
        })
        .catch(() => {
          /* bị hủy giữa chừng thì giữ kết quả cũ */
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, trimmed ? 320 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, category, source, recipeFoods, searchNonce]);

  useEffect(
    () => () => {
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
      syncAbort.current?.abort();
    },
    [],
  );

  const entries = log[day] || [];
  const summary = useMemo(() => summarizeDay(entries), [entries]);
  const prevDayKey = shiftDay(day, -1);
  const yesterdayEntries = log[prevDayKey] || [];
  const yesterdayCalories = useMemo(
    () => yesterdayEntries.reduce((sum, item) => sum + item.calories, 0),
    [yesterdayEntries]
  );
  const [quickMeals, setQuickMeals] = useState<SavedQuickMeal[]>(() => loadQuickMeals());
  const frequentFoods = useMemo(() => getFrequentFoods(log, 5), [log]);

  const handleLogFromTodayMealPlan = (slot: 'sang' | 'trua' | 'toi') => {
    if (!mealPlan) return;
    const dishes =
      slot === 'sang'
        ? [mealPlan.breakfast].filter(Boolean) as Recipe[]
        : slot === 'trua'
          ? [mealPlan.lunch.man, mealPlan.lunch.canh, mealPlan.lunch.xao].filter(Boolean) as Recipe[]
          : [mealPlan.dinner.man, mealPlan.dinner.canh, mealPlan.dinner.xao].filter(Boolean) as Recipe[];
    if (dishes.length === 0) return;
    const newEntries = dishes.map((dish) => createLogEntry(recipeToFoodItem(dish), 1, slot));
    setLog((prev) => ({ ...prev, [day]: [...newEntries, ...(prev[day] || [])] }));
    playSound('success');
    onKitchenActivity?.();
    const totalKcal = newEntries.reduce((sum, e) => sum + e.calories, 0);
    showFlash(
      isEn
        ? `Logged ${dishes.length} planned dish(es) (+${totalKcal} kcal)`
        : `Đã ghi ${dishes.length} món từ Thực đơn (+${totalKcal} kcal)`
    );
  };

  const handleSaveMealAsQuickCombo = (slot: MealSlot, mealEntries: FoodLogEntry[]) => {
    if (mealEntries.length === 0) return;
    const slotLabel = MEALS.find((m) => m.id === slot);
    const comboName =
      mealEntries.length === 1
        ? mealEntries[0].name
        : `${isEn ? slotLabel?.shortEn : slotLabel?.shortVi}: ${mealEntries.map((e) => e.name).slice(0, 2).join(' + ')}`;
    const nextCombo: SavedQuickMeal = {
      id: `qmeal-${Date.now()}`,
      name: comboName,
      meal: slot,
      items: mealEntries.map((e) => ({
        foodId: e.foodId,
        name: e.name,
        nameEn: e.nameEn,
        amount: e.amount,
        unit: e.unit,
        calories: e.calories,
        protein: e.protein,
        carbs: e.carbs,
        fat: e.fat,
        fiber: e.fiber,
        source: e.source,
      })),
      createdAt: new Date().toISOString(),
    };
    const nextList = [nextCombo, ...quickMeals].slice(0, 12);
    setQuickMeals(nextList);
    saveQuickMeals(nextList);
    showFlash(isEn ? `Saved quick meal "${comboName}"` : `Đã lưu bữa quen "${comboName}"`);
  };

  const handleApplyQuickMeal = (combo: SavedQuickMeal) => {
    const nowIso = new Date().toISOString();
    const cloned: FoodLogEntry[] = combo.items.map((item, idx) => ({
      ...item,
      id: `log-qm-${Date.now()}-${idx}`,
      meal: combo.meal,
      loggedAt: nowIso,
    }));
    setLog((prev) => ({ ...prev, [day]: [...cloned, ...(prev[day] || [])] }));
    playSound('success');
    onKitchenActivity?.();
    showFlash(isEn ? `Logged "${combo.name}"` : `Đã ghi nhanh "${combo.name}"`);
  };

  const handleAdjustEntryAmount = (entry: FoodLogEntry, delta: number) => {
    const step = entry.unit === 'g' ? 50 : 0.5;
    const nextAmount = Math.max(entry.unit === 'g' ? 25 : 0.5, entry.amount + delta * step);
    const updated = updateLogEntryAmount(entry, nextAmount, entry.meal);
    setLog((prev) => ({
      ...prev,
      [day]: (prev[day] || []).map((item) => (item.id === entry.id ? updated : item)),
    }));
  };
  const remaining = targetCalories - summary.calories;
  const isOver = remaining < 0;
  const consumedPercent = targetCalories > 0 ? Math.min(100, (summary.calories / targetCalories) * 100) : 0;
  const rawPercent = targetCalories > 0 ? (summary.calories / targetCalories) * 100 : 0;
  const warnReached = !isOver && rawPercent >= calorieWarnPercent;

  const macroRows = [
    { key: 'protein', vi: 'Đạm', en: 'Protein', consumed: summary.protein, target: macroTargets.protein, bar: 'bg-rose-500' },
    { key: 'carbs', vi: 'Tinh bột', en: 'Carbs', consumed: summary.carbs, target: macroTargets.carbs, bar: 'bg-amber-500' },
    { key: 'fat', vi: 'Chất béo', en: 'Fat', consumed: summary.fat, target: macroTargets.fat, bar: 'bg-sky-500' },
    { key: 'fiber', vi: 'Chất xơ', en: 'Fiber', consumed: summary.fiber, target: macroTargets.fiber, bar: 'bg-stone-500' },
  ];

  const showFlash = (message: string) => {
    setFlash(message);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 2600);
  };

  const openFood = (food: FoodItem) => {
    setSelected(food);
    setAmount(food.basis === '100g' ? portionGrams(portionPreset, food.servingGrams) : defaultAmount(food));
    if (food.source === 'recipe') {
      const recipeId = food.id.replace(/^recipe-/, '');
      const matchedRecipe = recipes.find((r) => r.id === recipeId);
      setMeal(matchedRecipe ? resolveMealSlotForRecipe(matchedRecipe, mealPlan) : guessMealSlot());
      return;
    }
    setMeal(guessMealSlot());
  };

  const handleAddWater = (deltaMl: number) => {
    const before = wellness.waterByDate[day] || 0;
    const next = addWaterIntake(wellness, day, deltaMl, today);
    const after = next.waterByDate[day] || 0;
    const waterXpKey = `water-goal:${day}`;
    const awardedKeys = next.xpAwardedKeys ?? [];
    const shouldAwardWaterXp =
      deltaMl > 0 && before < waterTargetMl && after >= waterTargetMl && !awardedKeys.includes(waterXpKey);
    const finalWellness = shouldAwardWaterXp
      ? { ...next, xpAwardedKeys: [...awardedKeys, waterXpKey].slice(-200) }
      : next;
    setWellness(finalWellness);
    playSound('tap');
    if (shouldAwardWaterXp) {
      onAddXP?.(10, isEn ? 'Reached daily water goal' : 'Hoàn thành mục tiêu uống nước');
      showFlash(
        isEn
          ? `Water goal reached (${after} ml)! +10 XP`
          : `Đạt mục tiêu uống nước hôm nay (${after.toLocaleString('vi-VN')} ml)! +10 XP`
      );
    }
  };

  const handleLogWeight = (weightKg: number) => {
    setWellness((prev) => recordWeightEntry(prev, day, weightKg));
    onWeightUpdated?.(weightKg);
    onKitchenActivity?.();
    playSound('tap');
    showFlash(isEn ? `Recorded weight: ${weightKg} kg` : `Đã ghi cân nặng: ${weightKg} kg`);
  };

  const handleRepeatYesterday = () => {
    if (yesterdayEntries.length === 0) return;
    const cloned = cloneMealEntriesForDay(yesterdayEntries);
    setLog((prev) => ({ ...prev, [day]: [...(prev[day] || []), ...cloned] }));
    playSound('tap');
    onAddXP?.(5, isEn ? 'Repeated previous day meals' : 'Lặp lại bữa hôm trước');
    showFlash(
      isEn
        ? `Copied ${cloned.length} items (${yesterdayCalories} kcal) from ${formatDayLabel(prevDayKey, true)}`
        : `Đã chép ${cloned.length} món (${yesterdayCalories} kcal) từ ${formatDayLabel(prevDayKey, false)}`
    );
  };

  const handleQuickLogFrequent = (item: FrequentFoodItem) => {
    const newEntry: FoodLogEntry = {
      id: `log-fav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      foodId: item.foodId,
      name: item.name,
      nameEn: item.nameEn,
      amount: item.amount,
      unit: item.unit,
      meal: guessMealSlot(),
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber,
      source: item.source,
      loggedAt: new Date().toISOString(),
    };
    setLog((prev) => ({ ...prev, [day]: [...(prev[day] || []), newEntry] }));
    playSound('tap');
    onAddXP?.(5, isEn ? 'Quick-logged favorite food' : 'Ghi nhanh món quen thuộc');
    showFlash(
      isEn
        ? `Quick-logged ${foodName(item)} · +${item.calories} kcal`
        : `Đã ghi nhanh ${item.name} · +${item.calories} kcal`
    );
  };

  const handleAdd = () => {
    if (!selected || !(amount > 0)) return;
    const entry = createLogEntry(selected, amount, meal);
    setLog((prev) => ({ ...prev, [day]: [...(prev[day] || []), entry] }));
    playSound('tap');
    onAddXP?.(5, isEn ? 'Logged a meal' : 'Ghi nhật ký ăn uống');
    showFlash(
      isEn
        ? `Added ${foodName(entry)} · +${entry.calories} kcal`
        : `Đã thêm ${entry.name} · +${entry.calories} kcal`,
    );
    setSelected(null);
  };

  const handleRemove = (entry: FoodLogEntry) => {
    setLog((prev) => ({ ...prev, [day]: (prev[day] || []).filter((item) => item.id !== entry.id) }));
    setUndoState({ entry, day });
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndoState(null), 7000);
  };

  const handleUndo = () => {
    if (!undoState) return;
    const { entry, day: entryDay } = undoState;
    setLog((prev) => ({ ...prev, [entryDay]: [...(prev[entryDay] || []), entry] }));
    setUndoState(null);
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
  };

  const handleSync = async () => {
    const controller = new AbortController();
    syncAbort.current = controller;
    setSyncing(true);
    setSyncError(null);
    setSyncProgress({ page: 0, pages: 1, count: 0, done: false });
    try {
      const result = await syncFoodCatalog((progress) => setSyncProgress(progress), controller.signal);
      showFlash(
        isEn
          ? `Synced ${result.count} products from Open Food Facts`
          : `Đã đồng bộ ${result.count} sản phẩm từ Open Food Facts`,
      );
      const refreshed = await searchFoods(query, { limit: FOOD_SEARCH_LIMIT, category, source, extraFoods: recipeFoods, skipLive: true });
      setOutcome(refreshed);
    } catch (error) {
      if (controller.signal.aborted) {
        showFlash(
          isEn
            ? 'Sync stopped. Foods already on this device still work.'
            : 'Đã dừng đồng bộ. Thực phẩm đã có trên máy vẫn tra cứu bình thường.',
        );
      } else {
        setSyncError(
          isEn
            ? `Could not reach Open Food Facts (${(error as Error).message}). The bundled catalog still works.`
            : `Không gọi được Open Food Facts (${(error as Error).message}). Dữ liệu đóng gói sẵn vẫn dùng bình thường.`,
        );
      }
    } finally {
      syncAbort.current = null;
      setSyncing(false);
    }
  };

  const retryLive = () => {
    resetLiveSearchMute();
    setSearchNonce((prev) => prev + 1);
  };

  const preview = selected ? scaleNutrients(selected, amount > 0 ? amount : 0) : null;
  const selectedAdvisory = useMemo(() => (selected ? getFoodHealthAdvisory(selected) : null), [selected]);
  const portionWarnings = useMemo(
    () =>
      selected && preview
        ? getPortionIntakeWarnings({
            food: selected,
            amount,
            previewCalories: preview.calories,
            todaySummaryCalories: summary.calories,
            targetCalories,
            todayEntries: entries,
          })
        : [],
    [selected, preview, amount, summary.calories, targetCalories, entries],
  );
  const dailyWarnings = useMemo(
    () => summarizeDailyIntakeWarnings({ entries, summary, macroTargets }),
    [entries, summary, macroTargets],
  );
  const allFoodItems = outcome?.items ?? [];
  const totalFoodPages = Math.max(1, Math.ceil(allFoodItems.length / FOOD_PAGE_SIZE));
  const currentFoodPage = Math.min(page, totalFoodPages);
  const pagedFoodItems = useMemo(
    () => allFoodItems.slice((currentFoodPage - 1) * FOOD_PAGE_SIZE, currentFoodPage * FOOD_PAGE_SIZE),
    [allFoodItems, currentFoodPage],
  );
  const handleFoodPageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalFoodPages, nextPage));
    setPage(clamped);
    const top = lookupSectionRef.current?.getBoundingClientRect().top;
    if (typeof top === 'number' && top < 72) {
      lookupSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const maxAmount = selected?.basis === '100g' ? 5000 : 20;
  const amountValid = amount > 0 && amount <= maxAmount;
  const quickAmounts =
    selected?.basis === '100g'
      ? Array.from(new Set([selected.servingGrams || 100, 50, 100, 150, 200, 300])).filter((value) => value > 0)
      : [0.5, 1, 1.5, 2, 3];

  return (
    <div className="space-y-5">
      {/* Energy balance of the selected day */}
      <section className="rounded-3xl border border-stone-800 bg-gradient-to-br from-stone-900 via-stone-900 to-rose-950/50 p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDay((prev) => shiftDay(prev, -1))}
              aria-label={isEn ? 'Previous day' : 'Ngày trước đó'}
              className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 flex items-center gap-2 min-h-11">
              <span className="text-sm font-bold">{formatDayLabel(day, isEn)}</span>
              <span className="text-[13px] text-stone-300 tabular-nums">{day}</span>
            </div>
            <button
              type="button"
              onClick={() => setDay((prev) => shiftDay(prev, 1))}
              disabled={day >= today}
              aria-label={isEn ? 'Next day' : 'Ngày tiếp theo'}
              className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center transition-colors disabled:opacity-30 disabled:hover:bg-white/10"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {day !== today && (
              <button
                type="button"
                onClick={() => setDay(today)}
                className="ml-1 px-3 min-h-11 rounded-xl text-sm font-bold bg-rose-600 hover:bg-rose-500 transition-colors"
              >
                {isEn ? 'Today' : 'Hôm nay'}
              </button>
            )}
          </div>
          <span className="text-[13px] font-semibold uppercase tracking-wider text-stone-300">
            {isEn ? 'Energy balance' : 'Cân bằng năng lượng'}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className={`text-4xl sm:text-5xl font-black tabular-nums leading-none ${isOver ? 'text-rose-400' : 'text-emerald-300'}`}>
              {Math.abs(remaining)}
            </span>
            <span className="ml-2 text-sm font-semibold text-stone-300">
              {isOver ? (isEn ? 'kcal over target' : 'kcal vượt mục tiêu') : isEn ? 'kcal left today' : 'kcal còn lại'}
            </span>
            <p className="mt-2 text-sm text-stone-300">
              {isEn ? 'Consumed' : 'Đã nạp'} <strong className="text-stone-100 tabular-nums">{summary.calories}</strong>
              {' / '}
              {isEn ? 'target' : 'mục tiêu'} <strong className="text-stone-100 tabular-nums">{targetCalories}</strong> kcal
              {' · '}
              {isEn ? 'burn' : 'tiêu hao'} <strong className="text-stone-100 tabular-nums">{tdee}</strong> kcal
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-white/5 border border-white/10">
            <div className="leading-tight">
              <span className="block text-[13px] text-stone-300">{isEn ? 'Goal' : 'Mục tiêu'}</span>
              <span className="block text-sm font-bold">
                {goal === 'lose' ? (isEn ? 'Lose weight' : 'Giảm cân') : goal === 'gain' ? (isEn ? 'Gain weight' : 'Tăng cân') : isEn ? 'Maintain' : 'Giữ cân'}
              </span>
            </div>
          </div>
        </div>

        {/* Stacked meal bar */}
        <div className="mt-4">
          <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden flex" role="img"
            aria-label={isEn ? `${summary.calories} of ${targetCalories} kcal consumed` : `Đã nạp ${summary.calories} trên ${targetCalories} kcal`}>
            {MEALS.map((item) => {
              const value = summary.byMeal[item.id].calories;
              const width = targetCalories > 0 ? Math.min(100, (value / targetCalories) * 100) : 0;
              return width > 0 ? <div key={item.id} className={`${item.bar} h-full transition-[color,background-color,border-color,box-shadow,transform] duration-500`} style={{ width: `${width}%` }} /> : null;
            })}
          </div>
          <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MEALS.map((item) => (
              <div key={item.id} className="flex items-center gap-2 text-[13px]">
                <span className={`w-2.5 h-2.5 rounded-full ${item.bar} shrink-0`} />
                <span className="text-stone-300 truncate">{isEn ? item.en : item.vi}</span>
                <span className="ml-auto font-bold tabular-nums text-stone-200">{summary.byMeal[item.id].calories}</span>
              </div>
            ))}
          </div>
          {warnReached && (
            <p className="mt-3 text-[11px] text-amber-300">
              {isEn
                ? `You have reached ${rawPercent.toFixed(0)}% of the target (warning set at ${calorieWarnPercent}%). Only ${remaining} kcal left today.`
                : `Đã chạm ${rawPercent.toFixed(0)}% mục tiêu (ngưỡng báo ${calorieWarnPercent}%). Hôm nay chỉ còn ${remaining} kcal.`}
            </p>
          )}
          {isOver && (
            <p className="mt-3 text-[11px] text-rose-300">
              {isEn
                ? `Over by ${Math.abs(remaining)} kcal. Walk it off (~${Math.round(Math.abs(remaining) / 4)} minutes of brisk walking) or adjust tomorrow.`
                : `Vượt ${Math.abs(remaining)} kcal. Đi bộ nhanh khoảng ${Math.round(Math.abs(remaining) / 4)} phút để bù lại, hoặc điều chỉnh ngày mai.`}
            </p>
          )}
          <p className="sr-only" aria-live="polite">
            {isEn ? `${consumedPercent.toFixed(0)} percent of target consumed` : `Đã nạp ${consumedPercent.toFixed(0)} phần trăm mục tiêu`}
          </p>
        </div>
      </section>

      {/* Macro progress */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {macroRows.map((row) => {
          const percent = row.target > 0 ? Math.min(100, (row.consumed / row.target) * 100) : 0;
          return (
            <div key={row.key} className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 shadow-xs">
              <span className="block text-xs font-bold text-stone-700 dark:text-stone-200">{isEn ? row.en : row.vi}</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-lg font-black tabular-nums text-stone-900 dark:text-stone-100">{row.consumed}</span>
                <span className="text-[11px] text-stone-400 tabular-nums">/ {row.target} g</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                <div className={`h-full ${row.bar} transition-[color,background-color,border-color,box-shadow,transform] duration-500`} style={{ width: `${percent}%` }} />
              </div>
            </div>
          );
        })}
      </section>

      <WellnessTrendsPanel
        language={language}
        day={day}
        today={today}
        waterTargetMl={waterTargetMl}
        targetCalories={targetCalories}
        tdee={tdee}
        currentWeightKg={currentWeightKg}
        foodLog={log}
        wellness={wellness}
        onAddWater={handleAddWater}
        onLogWeight={handleLogWeight}
      />

      {!selected && (
        <FoodPhotoScanner
          language={language}
          recipes={recipes}
          onOpenPrivacy={onOpenPrivacy}
          onPickFood={(food, grams) => {
            openFood(food);
            setAmount(grams);
          }}
        />
      )}

      {/* Food search + portion editor */}
      <section ref={lookupSectionRef} className="scroll-mt-20 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 shadow-xs">
        {selected ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-rose-600 dark:text-stone-400 dark:hover:text-rose-400 transition-colors min-h-11"
            >
              <ArrowLeft className="w-4 h-4" />
              {isEn ? 'Back to results' : 'Quay lại kết quả'}
            </button>

            <div className="flex items-start gap-3">
              <FoodThumb key={selected.id} food={selected} size="lg" />
              <div className="min-w-0">
                <h4 className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100 leading-snug">{foodName(selected)}</h4>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                  {selected.brand ? `${selected.brand} · ` : ''}
                  {selected.source === 'ai'
                    ? isEn ? 'Estimated from your photo' : 'Ước tính từ ảnh của bạn'
                    : selected.source === 'openfoodfacts'
                      ? isEn ? 'Open Food Facts' : 'Open Food Facts'
                      : selected.source === 'recipe'
                        ? isEn ? 'Recipe in this app' : 'Món nấu trong app'
                        : isEn ? 'Vietnamese food table' : 'Bảng thành phần món Việt'}
                </p>
                <p className="text-[11px] text-stone-400 mt-1 tabular-nums">
                  {selected.basis === '100g'
                    ? `${selected.calories} kcal · P ${selected.protein}g · C ${selected.carbs}g · F ${selected.fat}g / 100 ${selected.category === 'do-uong' ? 'ml' : 'g'}`
                    : isEn
                      ? `${selected.calories} kcal · P ${selected.protein}g · C ${selected.carbs}g · F ${selected.fat}g per serving`
                      : `${selected.calories} kcal · P ${selected.protein}g · C ${selected.carbs}g · F ${selected.fat}g mỗi phần`}
                </p>
              </div>
            </div>

            {selectedAdvisory && (
              <div
                role="note"
                className={`rounded-xl border p-3 flex items-start gap-2.5 text-xs leading-relaxed ${
                  selectedAdvisory.level === 'limit'
                    ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900/70 text-rose-800 dark:text-rose-200'
                    : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/70 text-amber-900 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-bold">
                    {isEn ? selectedAdvisory.titleEn : selectedAdvisory.titleVi}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    {isEn ? selectedAdvisory.adviceEn : selectedAdvisory.adviceVi}
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-4 space-y-4">
              <div>
                <label htmlFor="food-amount" className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-2">
                  {selected.basis === '100g' ? (isEn ? 'Amount eaten (grams)' : 'Số lượng đã ăn (gram)') : isEn ? 'Servings eaten' : 'Số phần đã ăn'}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAmount((prev) => Math.max(selected.basis === '100g' ? 10 : 0.5, Math.round(((Number.isFinite(prev) ? prev : 0) - (selected.basis === '100g' ? 10 : 0.5)) * 10) / 10))}
                    aria-label={isEn ? 'Decrease amount' : 'Giảm số lượng'}
                    className="w-11 h-11 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:border-rose-400 hover:text-rose-600 transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="flex-1 flex items-center gap-2 px-3 h-11 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 focus-within:border-rose-500">
                    <input
                      id="food-amount"
                      type="number"
                      inputMode="decimal"
                      min={selected.basis === '100g' ? 1 : 0.5}
                      max={maxAmount}
                      step={selected.basis === '100g' ? 10 : 0.5}
                      value={Number.isFinite(amount) ? amount : ''}
                      onChange={(event) => setAmount(Number.parseFloat(event.target.value))}
                      className="w-full bg-transparent text-base font-black tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none"
                    />
                    <span className="text-xs font-bold text-stone-400 shrink-0">
                      {selected.basis === '100g' ? (selected.category === 'do-uong' ? 'ml' : 'g') : isEn ? 'servings' : 'phần'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAmount((prev) => Math.min(maxAmount, Math.round(((Number.isFinite(prev) ? prev : 0) + (selected.basis === '100g' ? 10 : 0.5)) * 10) / 10))}
                    aria-label={isEn ? 'Increase amount' : 'Tăng số lượng'}
                    className="w-11 h-11 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:border-rose-400 hover:text-rose-600 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {quickAmounts.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAmount(value)}
                      className={`px-3 min-h-9 rounded-lg text-[11px] font-bold border transition-colors ${
                        amount === value
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-rose-400'
                      }`}
                    >
                      {value === selected.servingGrams && selected.basis === '100g'
                        ? isEn ? `Serving · ${value} g` : `${selected.servingLabelVi} · ${value} g`
                        : selected.basis === '100g'
                          ? `${value} g`
                          : `${value} ${isEn ? 'srv' : 'phần'}`}
                    </button>
                  ))}
                </div>
                {!amountValid && (
                  <p className="mt-2 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {isEn ? `Enter an amount between 1 and ${maxAmount}.` : `Nhập số lượng từ 1 đến ${maxAmount}.`}
                  </p>
                )}
              </div>

              <div>
                <span className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-2">{isEn ? 'Meal' : 'Bữa ăn'}</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {MEALS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMeal(item.id)}
                      aria-pressed={meal === item.id}
                      className={`min-h-10 px-2 rounded-xl text-xs font-bold border flex items-center justify-center transition-colors ${
                        meal === item.id
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-stone-400'
                      }`}
                    >
                      <span className="leading-tight text-center">{isEn ? item.shortEn : item.shortVi}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-200 dark:border-stone-700 flex flex-wrap items-end justify-between gap-3" aria-live="polite">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block">{isEn ? 'Will be logged' : 'Sẽ ghi vào nhật ký'}</span>
                  <span className="text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400">{preview?.calories ?? 0}</span>
                  <span className="ml-1.5 text-xs font-semibold text-stone-500">kcal</span>
                  <span className="ml-3 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    P {preview?.protein ?? 0}g · C {preview?.carbs ?? 0}g · F {preview?.fat ?? 0}g
                  </span>
                </div>
                <span className="text-[11px] text-stone-400 tabular-nums">
                  {targetCalories > 0 ? `${Math.round(((preview?.calories ?? 0) / targetCalories) * 100)}% ${isEn ? 'of daily target' : 'mục tiêu ngày'}` : ''}
                </span>
              </div>
            </div>

            {portionWarnings.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/40 p-3 space-y-1.5 text-[11px] text-rose-800 dark:text-rose-200"
              >
                {portionWarnings.map((warning) => (
                  <p key={warning.id} className="flex items-start gap-2 font-semibold leading-relaxed">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    <span>{isEn ? warning.textEn : warning.textVi}</span>
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleAdd}
                disabled={!amountValid}
                className="flex-1 min-h-12 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:hover:bg-rose-600 text-white text-sm font-bold shadow-md transition-colors flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                {isEn ? 'Add to food log' : 'Thêm vào nhật ký'}
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-12 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-sm font-bold transition-colors"
              >
                {isEn ? 'Cancel' : 'Hủy'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Search className="w-4 h-4 text-rose-500" />
                {isEn ? 'Look up real food' : 'Tra cứu thực phẩm thật'}
              </h4>
              <div className="flex flex-wrap gap-1">
                {SOURCES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSource(item.id)}
                    aria-pressed={source === item.id}
                    className={`px-2.5 min-h-9 rounded-lg text-[11px] font-bold border transition-colors ${
                      source === item.id
                        ? 'bg-stone-800 dark:bg-amber-600/20 border-stone-800 dark:border-amber-500/60 text-white dark:text-amber-200'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:border-stone-400'
                    }`}
                  >
                    {isEn ? item.en : item.vi}
                  </button>
                ))}
              </div>
            </div>

            {/* 1-Tap Log from Today's Meal Plan + Saved Quick Meals */}
            {(mealPlan || quickMeals.length > 0) && (
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3 space-y-2">
                {mealPlan && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 mr-1">
                      {isEn ? '1-tap log from menu:' : 'Ghi 1 chạm từ Thực đơn:'}
                    </span>
                    {mealPlan.breakfast && (
                      <button
                        type="button"
                        onClick={() => handleLogFromTodayMealPlan('sang')}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-emerald-500 transition-colors"
                      >
                        + {isEn ? 'Breakfast' : 'Bữa sáng'}
                      </button>
                    )}
                    {(mealPlan.lunch.man || mealPlan.lunch.canh || mealPlan.lunch.xao) && (
                      <button
                        type="button"
                        onClick={() => handleLogFromTodayMealPlan('trua')}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-emerald-500 transition-colors"
                      >
                        + {isEn ? 'Lunch (3 dishes)' : 'Bữa trưa (cả mâm)'}
                      </button>
                    )}
                    {(mealPlan.dinner.man || mealPlan.dinner.canh || mealPlan.dinner.xao) && (
                      <button
                        type="button"
                        onClick={() => handleLogFromTodayMealPlan('toi')}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-emerald-500 transition-colors"
                      >
                        + {isEn ? 'Dinner (3 dishes)' : 'Bữa tối (cả mâm)'}
                      </button>
                    )}
                  </div>
                )}

                {quickMeals.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-emerald-200/60 dark:border-emerald-900/50">
                    <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 mr-1">
                      {isEn ? 'Saved meals:' : 'Bữa quen đã lưu:'}
                    </span>
                    {quickMeals.map((qm) => (
                      <button
                        key={qm.id}
                        type="button"
                        onClick={() => handleApplyQuickMeal(qm)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:border-amber-400 transition-colors"
                      >
                        + {qm.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(yesterdayEntries.length > 0 || frequentFoods.length > 0) && (
              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-800/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-stone-600 dark:text-stone-300">
                    {isEn ? '1-Tap Quick Log' : 'Ghi nhanh 1 chạm'}
                  </span>
                  {yesterdayEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRepeatYesterday}
                      className="px-2.5 py-1 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-[11px] font-bold transition-colors"
                    >
                      {isEn
                        ? `Repeat ${formatDayLabel(prevDayKey, true)} (${yesterdayEntries.length} · ${yesterdayCalories} kcal)`
                        : `Lặp lại ${formatDayLabel(prevDayKey, false)} (${yesterdayEntries.length} món · ${yesterdayCalories} kcal)`}
                    </button>
                  )}
                </div>
                {frequentFoods.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {frequentFoods.map((item) => (
                      <button
                        key={`${item.foodId}-${item.amount}-${item.unit}`}
                        type="button"
                        onClick={() => handleQuickLogFrequent(item)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-amber-400 text-[11px] font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3 h-3 text-rose-500 shrink-0" />
                        <span className="truncate max-w-[160px]">{foodName(item)}</span>
                        <span className="text-[10px] font-bold text-stone-400 tabular-nums">
                          {item.calories} kcal
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={isEn ? 'Search "cơm gà", "sữa chua", "Hảo Hảo"...' : 'Thử "cơm gà", "sữa chua", "Hảo Hảo"...'}
                  aria-label={isEn ? 'Search food' : 'Tìm thực phẩm'}
                  className="w-full min-h-12 pl-10 pr-10 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-rose-500 focus:bg-white dark:focus:bg-stone-900 transition-colors"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => { setQuery(''); searchRef.current?.focus(); }}
                    aria-label={isEn ? 'Clear search' : 'Xóa từ khóa'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-stone-400 hover:text-rose-600 hover:bg-stone-100 dark:hover:bg-stone-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBarcodeModalOpen(true)}
                title={isEn ? 'Scan or lookup barcode' : 'Quét hoặc nhập mã vạch sản phẩm đóng gói'}
                className="min-h-12 px-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <ScanBarcode className="w-4 h-4" />
                <span className="hidden sm:inline">{isEn ? 'Barcode' : 'Mã vạch'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategory('all')}
                aria-pressed={category === 'all'}
                className={`shrink-0 px-3 min-h-9 rounded-full text-[11px] font-bold border transition-colors ${
                  category === 'all' ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:border-rose-300'
                }`}
              >
                {isEn ? 'All groups' : 'Tất cả nhóm'}
              </button>
              {(Object.keys(FOOD_CATEGORY_LABELS) as FoodCategory[]).map((key) => {
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    aria-pressed={active}
                    className={`shrink-0 px-3 min-h-9 rounded-full text-[11px] font-bold border transition-colors ${
                      active ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:border-rose-300'
                    }`}
                  >
                    {isEn ? FOOD_CATEGORY_LABELS[key].en : FOOD_CATEGORY_LABELS[key].vi}
                  </button>
                );
              })}
            </div>

            {outcome?.notice && (
              <div className={`rounded-xl border p-3 flex items-start gap-2.5 text-[11px] leading-relaxed ${
                outcome.notice.tone === 'warning'
                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
                  : 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-200'
              }`}>
                <span className="flex-1">{isEn ? outcome.notice.en : outcome.notice.vi}</span>
                {isLiveSearchMuted() && (
                  <button type="button" onClick={retryLive} className="shrink-0 font-bold underline underline-offset-2 hover:no-underline">
                    {isEn ? 'Retry' : 'Thử lại'}
                  </button>
                )}
              </div>
            )}

            {searching && !outcome ? (
              <div className="py-10 flex flex-col items-center gap-2 text-stone-400" role="status">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-xs font-semibold">{isEn ? 'Loading food data...' : 'Đang tải dữ liệu thực phẩm...'}</span>
              </div>
            ) : pagedFoodItems.length > 0 ? (
              <>
                <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 items-stretch">
                  {pagedFoodItems.map((food) => {
                  const advisory = getFoodHealthAdvisory(food);
                  const subtitle =
                    food.brand ||
                    (isEn ? FOOD_CATEGORY_LABELS[food.category].en : FOOD_CATEGORY_LABELS[food.category].vi);
                  const sourceSuffix =
                    food.source === 'recipe'
                      ? isEn ? ' · app recipe' : ' · món trong app'
                      : food.source === 'ai'
                        ? isEn ? ' · from a photo' : ' · từ ảnh'
                        : '';
                  return (
                    <li key={food.id} className="h-full">
                      <button
                        type="button"
                        onClick={() => openFood(food)}
                        className="w-full h-full text-left rounded-xl border border-stone-200 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-800/40 hover:bg-white dark:hover:bg-stone-800/80 hover:border-rose-400 dark:hover:border-rose-500/70 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 p-3 transition-[color,background-color,border-color,transform] duration-200 ease-out flex items-center gap-3 group"
                      >
                        <FoodThumb key={food.id} food={food} />
                        <span className="min-w-0 flex-1 flex flex-col gap-1">
                          <span className="flex items-center justify-between gap-2 min-w-0">
                            <span
                              title={foodName(food)}
                              className="text-xs font-semibold text-stone-800 dark:text-stone-100 leading-tight truncate group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors"
                            >
                              {foodName(food)}
                            </span>
                            <Plus className="w-4 h-4 text-stone-300 dark:text-stone-500 group-hover:text-rose-500 shrink-0 transition-colors" />
                          </span>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate leading-tight">
                            {subtitle}
                            {sourceSuffix}
                          </span>
                          <span className="mt-0.5 flex items-center justify-between gap-2 min-w-0 min-h-[18px]">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-bold tabular-nums leading-none">
                                {food.calories} kcal/{food.basis === '100g' ? (food.category === 'do-uong' ? '100ml' : '100g') : isEn ? 'serving' : 'phần'}
                              </span>
                              <span className="text-[10px] text-stone-400 tabular-nums truncate">
                                {food.basis === '100g'
                                  ? food.source === 'openfoodfacts'
                                    ? `${food.servingGrams} ${food.category === 'do-uong' ? 'ml' : 'g'}`
                                    : isEn ? (food.servingLabelEn || food.servingLabelVi) : food.servingLabelVi
                                  : isEn ? '1 serving' : '1 phần ăn'}
                              </span>
                            </span>
                            {advisory && (
                              <span
                                title={isEn ? advisory.adviceEn : advisory.adviceVi}
                                className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium leading-none whitespace-nowrap ${
                                  advisory.level === 'limit'
                                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
                                    : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                <AlertTriangle className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                <span>{isEn ? advisory.badgeEn : advisory.badgeVi}</span>
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                </ul>
                <PaginationBar
                  currentPage={currentFoodPage}
                  totalPages={totalFoodPages}
                  totalItems={allFoodItems.length}
                  pageSize={FOOD_PAGE_SIZE}
                  onPageChange={handleFoodPageChange}
                  language={language}
                  itemLabelVi="thực phẩm"
                  itemLabelEn="foods"
                  className="pt-3 border-t border-stone-100 dark:border-stone-800"
                />
              </>
            ) : (
              <div className="py-10 text-center">
                <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                  {isEn ? 'No match. Try another keyword or switch the source filter.' : 'Không tìm thấy món khớp. Thử từ khóa khác hoặc đổi bộ lọc nguồn.'}
                </p>
                {source !== 'all' && (
                  <button type="button" onClick={() => setSource('all')} className="mt-2 text-[11px] font-bold text-rose-600 dark:text-rose-400 underline underline-offset-2">
                    {isEn ? 'Search all sources' : 'Tìm trong tất cả nguồn'}
                  </button>
                )}
              </div>
            )}

            {/* Live sync */}
            <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="shrink-0 px-3 min-h-10 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white disabled:opacity-50 text-white dark:text-stone-900 text-[11px] font-bold transition-colors flex items-center gap-1.5"
              >
                {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {syncing
                  ? isEn ? `Syncing ${syncProgress?.page ?? 0}/${syncProgress?.pages ?? 1} · ${syncProgress?.count ?? 0}` : `Đang tải ${syncProgress?.page ?? 0}/${syncProgress?.pages ?? 1} · ${syncProgress?.count ?? 0}`
                  : isEn ? 'Load more foods' : 'Cập nhật thêm món'}
              </button>
              {syncing && (
                <button
                  type="button"
                  onClick={() => syncAbort.current?.abort()}
                  className="shrink-0 px-3 min-h-10 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-bold transition-colors"
                >
                  {isEn ? 'Stop' : 'Dừng'}
                </button>
              )}
            </div>
            {syncError && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{syncError}</p>}
          </div>
        )}
      </section>

      {/* Day log grouped by meal */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100">
            {isEn ? `Food log · ${formatDayLabel(day, true)}` : `Nhật ký ăn uống · ${formatDayLabel(day, false)}`}
          </h4>
          <span className="text-[11px] font-bold text-stone-400 tabular-nums">
            {entries.length} {isEn ? 'items' : 'món'} · {summary.calories} kcal
          </span>
        </div>

        {dailyWarnings.length > 0 && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 p-3 space-y-2"
          >
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {isEn ? 'Daily intake alerts' : 'Cảnh báo sức khỏe trong ngày'}
            </p>
            <ul className="space-y-1.5">
              {dailyWarnings.map((warning) => (
                <li
                  key={warning.id}
                  className={`text-[11px] leading-relaxed font-semibold flex items-start gap-2 ${
                    warning.level === 'limit'
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${
                      warning.level === 'limit' ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{isEn ? warning.textEn : warning.textVi}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {entries.length === 0 ? (
          <div className="py-8 text-center rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-dashed border-stone-200 dark:border-stone-700">
            <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
              {isEn ? 'Nothing logged for this day yet.' : 'Chưa ghi món nào cho ngày này.'}
            </p>
            <p className="mt-1 text-[11px] text-stone-400">
              {isEn ? 'Search a food above, set the portion and add it here.' : 'Tra cứu món ở trên, chọn khẩu phần rồi thêm vào đây.'}
            </p>
            <button
              type="button"
              onClick={() => searchRef.current?.focus()}
              className="mt-3 px-4 min-h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              {isEn ? 'Log the first meal' : 'Ghi bữa đầu tiên'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {MEALS.map((item) => {
              const mealEntries = entries.filter((entry) => entry.meal === item.id);
              const mealCalories = mealEntries.reduce((total, entry) => total + entry.calories, 0);
              return (
                <div key={item.id} className="rounded-xl border border-stone-100 dark:border-stone-800 overflow-hidden">
                  <div className="px-3 py-2 bg-stone-50 dark:bg-stone-800/60 flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${item.bar}`} aria-hidden="true" />
                    <span className="text-xs font-bold text-stone-700 dark:text-stone-200">{isEn ? item.en : item.vi}</span>
                    <span className="ml-auto text-[11px] font-black tabular-nums text-stone-500 dark:text-stone-400">{mealCalories} kcal</span>
                    {mealEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSaveMealAsQuickCombo(item.id, mealEntries)}
                        title={isEn ? 'Save as reusable quick meal' : 'Lưu thành bữa quen để ghi 1 chạm lần sau'}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[10px] font-semibold text-stone-600 dark:text-stone-300 hover:border-amber-400 transition-colors"
                      >
                        {isEn ? 'Save combo' : 'Lưu bữa quen'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setMeal(item.id); searchRef.current?.focus(); }}
                      aria-label={isEn ? `Add food to ${item.en}` : `Thêm món vào ${item.vi.toLowerCase()}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-stone-400 hover:text-rose-600 hover:bg-white dark:hover:bg-stone-900 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {mealEntries.length === 0 ? (
                    <p className="px-3 py-2.5 text-[11px] text-stone-400">{isEn ? 'Not logged yet' : 'Chưa ghi'}</p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                      {mealEntries.map((entry) => {
                        const entryImage = entry.image || recipeImageByFoodId.get(entry.foodId);
                        const entryAdvisory = getFoodHealthAdvisory(entry);
                        return (
                          <li key={entry.id} className="px-3 py-2.5 flex items-center gap-3">
                            <FoodThumb
                              key={`${entry.id}-${entryImage || ''}`}
                              food={{
                                foodId: entry.foodId,
                                name: entry.name,
                                nameEn: entry.nameEn,
                                image: entryImage,
                              }}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p className="text-xs font-bold text-stone-800 dark:text-stone-100 truncate">{foodName(entry)}</p>
                                {entryAdvisory && (
                                  <span
                                    title={isEn ? entryAdvisory.adviceEn : entryAdvisory.adviceVi}
                                    className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                      entryAdvisory.level === 'limit'
                                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {isEn ? entryAdvisory.badgeEn : entryAdvisory.badgeVi}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-stone-400 tabular-nums mt-0.5">
                                {entry.amount} {entry.unit === 'g' ? 'g' : isEn ? 'servings' : 'phần'} · P {entry.protein}g · C {entry.carbs}g · F {entry.fat}g
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleAdjustEntryAmount(entry, -1)}
                                aria-label={isEn ? 'Decrease portion' : 'Giảm khẩu phần'}
                                className="w-6 h-6 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs font-bold hover:bg-stone-200"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustEntryAmount(entry, 1)}
                                aria-label={isEn ? 'Increase portion' : 'Tăng khẩu phần'}
                                className="w-6 h-6 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs font-bold hover:bg-stone-200"
                              >
                                +
                              </button>
                            </div>
                            <span className="text-xs font-black tabular-nums text-stone-700 dark:text-stone-200 shrink-0">{entry.calories} kcal</span>
                            <button
                              type="button"
                              onClick={() => handleRemove(entry)}
                              aria-label={isEn ? `Remove ${foodName(entry)}` : `Xóa ${entry.name}`}
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-stone-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Flash + undo */}
      {(flash || undoState) && (
        <div className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex flex-col items-end gap-2 pointer-events-none">
          {flash && (
            <div className="pointer-events-auto px-4 py-2.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold shadow-xl flex items-center gap-2 max-w-full">
              <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
              <span className="truncate">{flash}</span>
            </div>
          )}
          {undoState && (
            <div className="pointer-events-auto px-4 py-2.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold shadow-xl flex items-center gap-3 max-w-full">
              <span className="truncate">{isEn ? `Removed ${foodName(undoState.entry)}` : `Đã xóa ${undoState.entry.name}`}</span>
              <button type="button" onClick={handleUndo} className="shrink-0 font-black text-rose-400 dark:text-rose-600 underline underline-offset-2">
                {isEn ? 'Undo' : 'Hoàn tác'}
              </button>
            </div>
          )}
        </div>
      )}

      {barcodeModalOpen && (
        <BarcodeScannerModal
          language={language}
          onClose={() => setBarcodeModalOpen(false)}
          onFound={(food) => {
            setBarcodeModalOpen(false);
            openFood(food);
            showFlash(
              isEn ? `Found ${foodName(food)}` : `Đã tìm thấy: ${food.name}`
            );
          }}
        />
      )}
    </div>
  );
};