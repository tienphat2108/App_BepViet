import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, 
  SlidersHorizontal, 
  X, 
  Check,
  ChevronLeft,
  ChevronRight,
  Refrigerator,
  Clock,
  ArrowUpDown,
  ShieldAlert,
  Wallet
} from 'lucide-react';
import { Recipe, Language, PantryItem, RecipePantryMatch, KitchenAppliance } from '../types';
import { getTranslation } from '../utils/i18n';
import { COUNTRIES, CUISINE_ZONES } from '../data/countries';
import { countExpiringPantryItems, sortRecipesByPantryMatch } from '../utils/pantry';
import { normalizeIngredientName } from '../utils/shopping';
import { estimateRecipeCostVnd } from '../utils/mealRandomizer';
import { recipeMatchesWeatherMood, type WeatherMood } from '../utils/vnCalendar';
import {
  ALLERGEN_OPTIONS,
  BUDGET_OPTIONS,
  matchesBudgetTier,
  recipeHasAllergen,
  type AllergenKey,
  type BudgetTier,
  type RecipeSortOption,
} from '../utils/cookingHelpers';

interface SmartSearchProps {
  recipes: Recipe[];
  onFilteredResults: (results: Recipe[]) => void;
  language: Language;
  canDownloadOffline: boolean;
  pantryItems?: PantryItem[];
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  cookFromPantryOnly?: boolean;
  onToggleCookFromPantry?: (next: boolean) => void;
  onOpenPantry?: () => void;
  initialAllergens?: string[];
  initialRegion?: string;
  weatherMood?: WeatherMood;
}

const COMMON_PANTRY_INGREDIENTS = [
  'Thịt heo', 'Thịt bò', 'Cá', 'Tôm', 'Mực', 
  'Trứng', 'Đậu phụ', 'Cà chua', 'Rau muống', 
  'Dứa', 'Hành lá', 'Tỏi', 'Nước dừa', 'Ngao', 'Khổ qua',
  'Mì Ý Spaghetti', 'Phô mai', 'Bơ lạt', 'Kim chi', 'Sốt cà chua', 'Sả'
];

export const SmartSearch: React.FC<SmartSearchProps> = ({
  recipes,
  onFilteredResults,
  language,
  canDownloadOffline,
  pantryItems = [],
  pantryMatchMap,
  cookFromPantryOnly = false,
  onToggleCookFromPantry,
  onOpenPantry,
  initialAllergens = [],
  initialRegion = 'all',
  weatherMood = 'auto',
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const pantryAlerts = useMemo(() => countExpiringPantryItems(pantryItems), [pantryItems]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>(initialRegion || 'all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCuisineZone, setSelectedCuisineZone] = useState<string>('all');
  const [showOnlyOffline, setShowOnlyOffline] = useState(false);
  const [maxTime, setMaxTime] = useState<number>(240);
  const [maxCalories, setMaxCalories] = useState<number>(800);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([]);
  const [ingredientMatchMode, setIngredientMatchMode] = useState<'or' | 'and'>('or');
  const [selectedAppliance, setSelectedAppliance] = useState<'all' | KitchenAppliance>('all');
  const [customIngredientInput, setCustomIngredientInput] = useState('');
  const [sortBy, setSortBy] = useState<RecipeSortOption>('default');
  const [excludedAllergens, setExcludedAllergens] = useState<AllergenKey[]>(
    () => initialAllergens.filter((a): a is AllergenKey => ['seafood', 'dairy', 'nuts', 'eggs'].includes(a))
  );
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('all');

  useEffect(() => {
    const valid = initialAllergens.filter((a): a is AllergenKey =>
      ['seafood', 'dairy', 'nuts', 'eggs'].includes(a)
    );
    if (valid.length > 0) setExcludedAllergens(valid);
  }, [initialAllergens.join(',')]);

  useEffect(() => {
    if (initialRegion && initialRegion !== 'all') setSelectedRegion(initialRegion);
  }, [initialRegion]);

  const recipeCostMap = useMemo(() => {
    const map = new Map<string, number>();
    recipes.forEach((r) => map.set(r.id, estimateRecipeCostVnd(r)));
    return map;
  }, [recipes]);

  const toggleAllergen = (key: AllergenKey) => {
    setExcludedAllergens((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  // Khách chưa đăng nhập không có mục tải ngoại tuyến; bỏ luôn bộ lọc đang bật.
  useEffect(() => {
    if (!canDownloadOffline && showOnlyOffline) setShowOnlyOffline(false);
  }, [canDownloadOffline, showOnlyOffline]);

  // Scroll refs for smooth horizontal scrolling
  const zoneScrollRef = useRef<HTMLDivElement>(null);
  const countryScrollRef = useRef<HTMLDivElement>(null);

  const scrollContainer = (ref: React.RefObject<HTMLDivElement | null>, offset: number) => {
    if (ref.current) {
      ref.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  // Handle toggling pantry ingredient
  const toggleIngredient = (ing: string) => {
    setSelectedIngredients((prev: string[]) =>
      prev.includes(ing) ? prev.filter((item: string) => item !== ing) : [...prev, ing]
    );
  };

  const addCustomIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customIngredientInput.trim();
    if (clean && !selectedIngredients.includes(clean)) {
      setSelectedIngredients((prev: string[]) => [...prev, clean]);
      setCustomIngredientInput('');
    }
  };

  const removeIngredient = (ing: string) => {
    setSelectedIngredients((prev: string[]) => prev.filter((item: string) => item !== ing));
  };

  const resetAllFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedDifficulty('all');
    setSelectedRegion('all');
    setSelectedCountry('all');
    setSelectedCuisineZone('all');
    setShowOnlyOffline(false);
    setMaxTime(240);
    setMaxCalories(800);
    setSelectedIngredients([]);
    setIngredientMatchMode('or');
    setSelectedAppliance('all');
    setCustomIngredientInput('');
    setSortBy('default');
    setExcludedAllergens([]);
    setBudgetTier('all');
    onToggleCookFromPantry?.(false);
  };

  // Perform filtration
  const filtered = useMemo(() => {
    const matched = recipes.filter((r) => {
      // Cook from pantry mode: chi giu mon co it nhat 1 nguyen lieu trong tu lanh khop.
      if (cookFromPantryOnly && pantryItems.length > 0 && pantryMatchMap) {
        const match = pantryMatchMap.get(r.id);
        if (!match || match.pantryMatchedCount === 0) return false;
      }
      // Keyword search (hỗ trợ gõ không dấu tiếng Việt, VD: "thit kho" = "Thịt kho")
      if (searchTerm.trim()) {
        const query = normalizeIngredientName(searchTerm);
        const titleMatch =
          normalizeIngredientName(r.title).includes(query) ||
          Boolean(r.titleEn && normalizeIngredientName(r.titleEn).includes(query));
        const descMatch = normalizeIngredientName(r.description).includes(query);
        const countryMatch = Boolean(r.country && normalizeIngredientName(r.country).includes(query));
        const tagMatch = r.tags.some((tag) => normalizeIngredientName(tag).includes(query));
        const ingMatch = r.ingredients.some((i) => normalizeIngredientName(i.name).includes(query));
        if (!titleMatch && !descMatch && !countryMatch && !tagMatch && !ingMatch) return false;
      }

      // Seasonal / Weather mood filter
      if (weatherMood !== 'auto' && !recipeMatchesWeatherMood(r, weatherMood)) {
        return false;
      }

      // Kitchen appliance filter
      if (selectedAppliance !== 'all') {
        const hay = normalizeIngredientName(
          `${r.title} ${r.description} ${(r.tags || []).join(' ')} ${r.steps.map((s) => s.instruction).join(' ')}`
        );
        if (selectedAppliance === 'air_fryer' && !/(noi chien khong dau|air fry|nuong)/.test(hay)) return false;
        if (selectedAppliance === 'rice_cooker' && !/(noi com dien|chao|xoi|hap)/.test(hay)) return false;
        if (selectedAppliance === 'single_stove' && (r.prepTimeMinutes + r.cookTimeMinutes > 35 || r.difficulty === 'hard')) return false;
        if (selectedAppliance === 'no_oven' && /(lo nuong|oven|bake at)/.test(hay)) return false;
      }

      // Offline filter
      if (showOnlyOffline && !r.isDownloadedOffline) {
        return false;
      }

      // Country filter
      if (selectedCountry !== 'all') {
        const matchCountry =
          (r.countryCode && r.countryCode.toLowerCase() === selectedCountry.toLowerCase()) ||
          (r.country && r.country.toLowerCase().includes(selectedCountry.toLowerCase()));
        if (!matchCountry) return false;
      }

      // Cuisine Zone filter
      if (selectedCuisineZone !== 'all') {
        if (selectedCuisineZone === 'western') {
          const isWestern = r.cuisineZone === 'western' || ['IT', 'FR', 'GB', 'DE', 'ES', 'GR'].includes(r.countryCode || '');
          if (!isWestern) return false;
        } else if (r.cuisineZone !== selectedCuisineZone) {
          return false;
        }
      }

      // Category filter
      if (selectedCategory !== 'all' && r.category !== selectedCategory) {
        return false;
      }

      // Difficulty filter
      if (selectedDifficulty !== 'all' && r.difficulty !== selectedDifficulty) {
        return false;
      }

      // Region filter
      if (selectedRegion !== 'all' && r.region !== 'all' && r.region !== selectedRegion) {
        return false;
      }

      // Max Time
      const totalTime = r.prepTimeMinutes + r.cookTimeMinutes;
      if (totalTime > maxTime) return false;

      // Calories
      if (r.calories > maxCalories) return false;

      // Smart ingredient matching (AND = đủ tất cả, OR = có ít nhất 1)
      if (selectedIngredients.length > 0) {
        const checkMatch = (userIng: string) => {
          const norm = normalizeIngredientName(userIng);
          return r.ingredients.some((recipeIng) =>
            normalizeIngredientName(recipeIng.name).includes(norm)
          );
        };
        const hasMatchedIng =
          ingredientMatchMode === 'and'
            ? selectedIngredients.every(checkMatch)
            : selectedIngredients.some(checkMatch);
        if (!hasMatchedIng) return false;
      }

      // Allergen exclusion filter
      if (excludedAllergens.length > 0) {
        const hasExcluded = excludedAllergens.some((allergen) => recipeHasAllergen(r, allergen));
        if (hasExcluded) return false;
      }

      // Budget tier filter
      if (budgetTier !== 'all') {
        const cost = recipeCostMap.get(r.id) ?? 0;
        if (!matchesBudgetTier(cost, budgetTier)) return false;
      }

      return true;
    });

    if (sortBy === 'pantry' || (sortBy === 'default' && cookFromPantryOnly && pantryItems.length > 0 && pantryMatchMap)) {
      if (pantryMatchMap) return sortRecipesByPantryMatch(matched, pantryMatchMap);
    }

    if (sortBy === 'fastest') {
      return [...matched].sort(
        (a, b) => a.prepTimeMinutes + a.cookTimeMinutes - (b.prepTimeMinutes + b.cookTimeMinutes)
      );
    }
    if (sortBy === 'popular') {
      return [...matched].sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
    }
    if (sortBy === 'budget') {
      return [...matched].sort(
        (a, b) => (recipeCostMap.get(a.id) ?? 0) - (recipeCostMap.get(b.id) ?? 0)
      );
    }

    return matched;
  }, [
    recipes,
    searchTerm,
    selectedCategory,
    selectedDifficulty,
    selectedRegion,
    selectedCountry,
    selectedCuisineZone,
    showOnlyOffline,
    maxTime,
    maxCalories,
    selectedIngredients,
    ingredientMatchMode,
    selectedAppliance,
    weatherMood,
    excludedAllergens,
    budgetTier,
    sortBy,
    recipeCostMap,
    cookFromPantryOnly,
    pantryItems.length,
    pantryMatchMap,
  ]);

  // Notify parent on change
  React.useEffect(() => {
    onFilteredResults(filtered);
  }, [filtered, onFilteredResults]);

  const categories: { id: string; label: string }[] = [
    { id: 'all', label: t.filterAll },
    { id: 'man', label: t.filterMan },
    { id: 'canh', label: t.filterCanh },
    { id: 'xao', label: t.filterXao },
    { id: 'chay', label: t.filterChay },
    { id: 'sang', label: t.filterBreakfast },
    { id: 'trang_mieng', label: t.filterDessert },
  ];

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/90 dark:border-stone-800 p-4 sm:p-6 mb-8 shadow-xs">
      {/* Primary Search Bar */}
      <div className="relative flex items-center">
        <Search className="absolute left-4 w-5 h-5 text-stone-400 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="w-full pl-11 pr-24 py-3 bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 transition-[color,background-color,border-color,box-shadow,transform]"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="absolute right-12 text-stone-400 hover:text-stone-600 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className={`absolute right-3 p-2 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors ${
            showAdvanced || selectedIngredients.length > 0
              ? 'bg-amber-600 text-white'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
          }`}
          title="Bộ lọc nâng cao"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="mt-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedCategory(c.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
              selectedCategory === c.id
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Geographical Region (Cuisine Zone) Filter Bar */}
      <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
            {isEn ? 'Region' : 'Khu vực'}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Quick Cook-from-Pantry Toggle */}
            <button
              type="button"
              onClick={() => {
                if (pantryItems.length === 0) {
                  onOpenPantry?.();
                } else {
                  onToggleCookFromPantry?.(!cookFromPantryOnly);
                }
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                cookFromPantryOnly && pantryItems.length > 0
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-amber-50 dark:hover:bg-amber-950/50'
              }`}
              title={
                pantryItems.length === 0
                  ? isEn
                    ? 'Add ingredients to your virtual fridge to match recipes'
                    : 'Thêm đồ vào Tủ lạnh ảo để lọc món phù hợp'
                  : isEn
                    ? 'Sort & filter recipes matching ingredients in your fridge'
                    : 'Ưu tiên lọc và sắp xếp món nấu từ nguyên liệu trong Tủ lạnh'
              }
            >
              <Refrigerator className="w-3.5 h-3.5" />
              <span>
                {isEn ? 'Cook from Fridge' : 'Nấu từ tủ lạnh'}
                {pantryItems.length > 0 ? ` (${pantryItems.length})` : ''}
              </span>
              {pantryAlerts.totalAlert > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white tabular-nums">
                  <Clock className="w-2.5 h-2.5" />
                  {pantryAlerts.totalAlert}
                </span>
              )}
              {cookFromPantryOnly && pantryItems.length > 0 && <Check className="w-3 h-3" />}
            </button>

            {/* Quick Offline Download Filter Toggle - chỉ hiện khi đã đăng nhập */}
            {canDownloadOffline && (
              <button
                type="button"
                onClick={() => setShowOnlyOffline(!showOnlyOffline)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-1.5 ${
                  showOnlyOffline
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
                title="Chỉ hiển thị các món ăn đã tải về xem ngoại tuyến"
              >
                <span>{isEn ? 'Offline Saved' : 'Đã Tải Ngoại Tuyến'}</span>
                {showOnlyOffline && <Check className="w-3 h-3" />}
              </button>
            )}
          </div>
        </div>

        {/* Zone buttons with left/right scroll controls */}
        <div className="relative group/zone">
          <button
            type="button"
            onClick={() => scrollContainer(zoneScrollRef, -180)}
            className="hidden sm:flex absolute left-0 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/95 dark:bg-stone-800/95 shadow-sm border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-75 hover:opacity-100 transition-opacity"
            title="Cuộn sang trái"
            aria-label={isEn ? 'Scroll regions left' : 'Cuộn khu vực sang trái'}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div
            ref={zoneScrollRef}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 px-0.5 sm:px-8 scroll-smooth"
          >
            {CUISINE_ZONES.map((zone) => (
              <button
                key={zone.id}
                onClick={() => {
                  setSelectedCuisineZone(zone.id);
                  if (zone.id === 'vietnam') setSelectedCountry('VN');
                  else if (selectedCountry !== 'all' && zone.id !== 'all') {
                    // check if current country belongs to this zone
                    const ct = COUNTRIES.find((c) => c.code === selectedCountry);
                    if (ct && ct.cuisineZone !== zone.id) {
                      setSelectedCountry('all');
                    }
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors shrink-0 border ${
                  selectedCuisineZone === zone.id
                    ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 border-transparent text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                <span>{isEn ? zone.nameEn : zone.nameVi}</span>
              </button>
            ))}
          </div>

          <div aria-hidden="true" className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white dark:from-stone-900 to-transparent" />
          <button
            type="button"
            onClick={() => scrollContainer(zoneScrollRef, 180)}
            className="hidden sm:flex absolute right-0 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/95 dark:bg-stone-800/95 shadow-sm border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-85 hover:opacity-100 transition-opacity"
            title="Cuộn sang phải"
            aria-label={isEn ? 'Scroll regions right' : 'Cuộn khu vực sang phải'}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Country Filter Bar */}
      <div className="relative group/country mt-2.5">
        <div className="mb-1.5">
          <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
            {isEn ? 'Country' : 'Quốc gia'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => scrollContainer(countryScrollRef, -200)}
          className="hidden sm:flex absolute left-0 bottom-1.5 z-10 w-7 h-7 rounded-full bg-white/95 dark:bg-stone-800/95 shadow-sm border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-75 hover:opacity-100 transition-opacity"
          title="Cuộn sang trái"
          aria-label={isEn ? 'Scroll countries left' : 'Cuộn quốc gia sang trái'}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div
          ref={countryScrollRef}
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 px-0.5 sm:px-8 scroll-smooth"
        >
          {COUNTRIES.filter((ct) => {
            if (selectedCuisineZone === 'all') return true;
            if (ct.code === 'all') return true;
            return ct.cuisineZone === selectedCuisineZone;
          }).map((ct) => (
            <button
              key={ct.code}
              onClick={() => setSelectedCountry(ct.code)}
              className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-colors inline-flex items-center gap-1 shrink-0 border ${
                selectedCountry === ct.code
                  ? 'bg-amber-600 border-amber-600 text-white shadow-xs font-semibold'
                  : 'bg-stone-50 dark:bg-stone-800/60 text-stone-700 dark:text-stone-300 border-stone-200/80 dark:border-stone-700/60 hover:bg-stone-100 dark:hover:bg-stone-700 font-medium'
              }`}
            >
              <span>{isEn ? ct.nameEn : ct.name.replace(/\s*\([^)]*\)$/, '')}</span>
            </button>
          ))}
        </div>

        <div aria-hidden="true" className="pointer-events-none hidden sm:block absolute bottom-0 right-0 h-9 w-10 bg-gradient-to-l from-white dark:from-stone-900 to-transparent" />
        <button
          type="button"
          onClick={() => scrollContainer(countryScrollRef, 200)}
          className="hidden sm:flex absolute right-0 bottom-1.5 z-10 w-7 h-7 rounded-full bg-white/95 dark:bg-stone-800/95 shadow-sm border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-85 hover:opacity-100 transition-opacity"
          title="Cuộn sang phải"
          aria-label={isEn ? 'Scroll countries right' : 'Cuộn quốc gia sang phải'}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Advanced Filter Collapsible Area */}
      {showAdvanced && (
        <div className="mt-5 pt-5 border-t border-stone-100 dark:border-stone-800 space-y-5 animate-in fade-in duration-200">
          {/* Smart Fridge Ingredient Selector */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                {t.smartIngredientTitle}
              </span>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => setIngredientMatchMode('or')}
                    className={`px-2 py-0.5 font-medium transition-colors ${
                      ingredientMatchMode === 'or'
                        ? 'bg-amber-600 text-white'
                        : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {isEn ? 'Any (OR)' : 'Ít nhất 1'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIngredientMatchMode('and')}
                    className={`px-2 py-0.5 font-medium transition-colors ${
                      ingredientMatchMode === 'and'
                        ? 'bg-amber-600 text-white'
                        : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {isEn ? 'All (AND)' : 'Đủ tất cả'}
                  </button>
                </div>
                {selectedIngredients.length > 0 && (
                  <button
                    onClick={() => setSelectedIngredients([])}
                    className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    {isEn ? `Clear (${selectedIngredients.length})` : `Bỏ chọn (${selectedIngredients.length})`}
                  </button>
                )}
              </div>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mb-2.5">
              {t.smartIngredientDesc}
            </p>

            {/* Quick chips */}
            <div className="flex flex-wrap gap-1.5">
              {COMMON_PANTRY_INGREDIENTS.map((item) => {
                const isSelected = selectedIngredients.includes(item);
                return (
                  <button
                    key={item}
                    onClick={() => toggleIngredient(item)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors flex items-center gap-1 ${
                      isSelected
                        ? 'bg-amber-500 text-white font-medium shadow-xs'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>

            {/* Add custom ingredient to fridge */}
            <form onSubmit={addCustomIngredient} className="mt-3 flex items-center gap-2 max-w-sm">
              <input
                type="text"
                value={customIngredientInput}
                onChange={(e) => setCustomIngredientInput(e.target.value)}
                placeholder={isEn ? "Add another ingredient..." : "Thêm nguyên liệu khác..."}
                className="flex-1 px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200 font-medium rounded-lg hover:bg-stone-300 dark:hover:bg-stone-600 transition-colors flex items-center gap-1"
              >
                <span>Thêm</span>
              </button>
            </form>
          </div>

          {/* Granular Sliders & Selects */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            {/* Max Cooking Time */}
            <div>
              <div className="flex justify-between text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                <span>{t.prepTime}:</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  &le; {maxTime} {isEn ? 'mins' : 'phút'}
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="240"
                step="5"
                value={maxTime}
                onChange={(e) => setMaxTime(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            {/* Calories Slider */}
            <div>
              <div className="flex justify-between text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                <span>{t.calories}:</span>
                <span className="font-semibold text-orange-500 tabular-nums">
                  &le; {maxCalories} kcal
                </span>
              </div>
              <input
                type="range"
                min="100"
                max="800"
                step="25"
                value={maxCalories}
                onChange={(e) => setMaxCalories(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            {/* Kitchen Appliance Select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                {isEn ? 'Kitchen appliance' : 'Dụng cụ bếp'}
              </label>
              <select
                value={selectedAppliance}
                onChange={(e) => setSelectedAppliance(e.target.value as 'all' | KitchenAppliance)}
                className="w-full px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                <option value="all">{t.filterAll}</option>
                <option value="air_fryer">{isEn ? 'Air fryer' : 'Nồi chiên không dầu'}</option>
                <option value="rice_cooker">{isEn ? 'Rice cooker' : 'Nồi cơm điện'}</option>
                <option value="single_stove">{isEn ? 'Quick single burner' : 'Bếp đơn / nhanh <= 35p'}</option>
                <option value="no_oven">{isEn ? 'No oven needed' : 'Không cần lò nướng'}</option>
              </select>
            </div>

            {/* Difficulty select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                {t.difficulty}
              </label>
              <select
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                <option value="all">{t.filterAll}</option>
                <option value="easy">{t.difficultyEasy}</option>
                <option value="medium">{t.difficultyMedium}</option>
                <option value="hard">{t.difficultyHard}</option>
              </select>
            </div>

            {/* Region select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                Vùng miền Việt Nam
              </label>
              <select
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                <option value="all">{t.allRegions}</option>
                <option value="bac">{t.regionBac}</option>
                <option value="trung">{t.regionTrung}</option>
                <option value="nam">{t.regionNam}</option>
              </select>
            </div>

            {/* Country select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                Quốc gia & Xuất xứ
              </label>
              <select
                value={selectedCountry}
                onChange={(e) => setSelectedCountry(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                {COUNTRIES.map((ct) => (
                  <option key={ct.code} value={ct.code}>
                    {isEn ? ct.nameEn : ct.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Cuisine Zone select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                Vùng ẩm thực thế giới
              </label>
              <select
                value={selectedCuisineZone}
                onChange={(e) => setSelectedCuisineZone(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                {CUISINE_ZONES.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {isEn ? zone.nameEn : zone.nameVi}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Allergens & Budget Filters */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-stone-100 dark:border-stone-800">
            <div>
              <span className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5 mb-2">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                <span>{isEn ? 'Exclude allergens' : 'Tránh nguyên liệu dị ứng'}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGEN_OPTIONS.map((opt) => {
                  const active = excludedAllergens.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(opt.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-rose-400'
                      }`}
                    >
                      {isEn ? `No ${opt.labelEn}` : `Không ${opt.labelVi}`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5 mb-2">
                <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{isEn ? 'Estimated budget per dish' : 'Ngân sách ước tính mỗi món'}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BUDGET_OPTIONS.map((opt) => {
                  const active = budgetTier === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setBudgetTier(opt.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-400'
                      }`}
                    >
                      {isEn ? opt.labelEn : opt.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Reset Action */}
          <div className="flex justify-end pt-2">
            <button
              onClick={resetAllFilters}
              className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 flex items-center gap-1 transition-colors"
            >
              <span>{t.clearFilter}</span>
            </button>
          </div>
        </div>
      )}

      {/* Result Counter & Active Filter Pills summary */}
      <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
        <span>
          {isEn ? 'Found ' : 'Tìm thấy '}
          <strong className="text-amber-600 dark:text-amber-400 tabular-nums">{filtered.length}</strong>
          {isEn ? ' recipes' : ' món ăn'}
          {cookFromPantryOnly && pantryItems.length > 0 && (
            <span className="ml-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              {isEn ? '· sorted by fridge match & expiring first' : '· xếp theo độ khớp tủ lạnh & đồ sắp hết hạn'}
            </span>
          )}
        </span>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative inline-flex items-center">
            <ArrowUpDown
              aria-hidden="true"
              className="w-3.5 h-3.5 text-stone-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <select
              aria-label={isEn ? 'Sort recipes' : 'Sắp xếp món ăn'}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as RecipeSortOption)}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold leading-tight text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/30 hover:border-amber-400 dark:hover:border-amber-600 transition-colors cursor-pointer"
            >
              <option value="default">{isEn ? 'Sort: Default' : 'Sắp xếp: Mặc định'}</option>
              <option value="fastest">{isEn ? 'Fastest first' : 'Nhanh nhất'}</option>
              <option value="popular">{isEn ? 'Most loved' : 'Yêu thích cao'}</option>
              <option value="pantry">{isEn ? 'Best fridge match' : 'Khớp tủ lạnh nhất'}</option>
              <option value="budget">{isEn ? 'Most affordable' : 'Tiết kiệm nhất'}</option>
            </select>
          </div>

          {cookFromPantryOnly && onOpenPantry && (
            <button
              type="button"
              onClick={onOpenPantry}
              className="text-amber-600 dark:text-amber-400 font-semibold hover:underline"
            >
              {isEn ? 'Manage fridge' : 'Chỉnh Tủ lạnh'}
            </button>
          )}

          {selectedIngredients.length > 0 && (
            <div className="flex items-center gap-1">
              <span>{isEn ? 'Ingredients:' : 'Nguyên liệu:'}</span>
              <span className="text-stone-700 dark:text-stone-300 font-medium">
                {selectedIngredients.join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
