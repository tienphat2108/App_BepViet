import { unverifiedDuration } from '../utils/mealDbReview';
import React, { startTransition, useState, useMemo, useEffect, useRef, useDeferredValue } from 'react';
import { createPortal } from 'react-dom';
import { CustomSelect } from './ui/CustomSelect';
import {
  Search,
  SlidersHorizontal,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from 'lucide-react';
import { Recipe, Language, PantryItem, RecipePantryMatch, KitchenAppliance, RecipeCollection, RecipeCategory, CuisineZone } from '../types';
import type { CatalogSearchParams } from '../services/recipeCatalogApi';
import { getTranslation } from '../utils/i18n';
import { COUNTRIES, CUISINE_ZONES } from '../data/countries';
import { countExpiringPantryItems, sortRecipesByPantryMatch } from '../utils/pantry';
import { normalizeIngredientName } from '../utils/shopping';
import { indexRecipe, matchesRecipe, searchWords } from '../utils/recipeSearch';
import { estimateRecipeCostVnd } from '../utils/mealRandomizer';
import { recipeMatchesWeatherMood, type WeatherMood } from '../utils/vnCalendar';
import { isPublicUserRecipe } from '../utils/communityPosts';
import {
  ALLERGEN_OPTIONS,
  BUDGET_OPTIONS,
  DISLIKE_OPTIONS,
  matchesBudgetTier,
  PRACTICAL_MEAL_TAG_OPTIONS,
  matchesDietaryExclusions,
  recipeHasDislike,
  recipeMatchesPracticalTag,
  type AllergenKey,
  type BudgetTier,
  type PracticalMealTag,
  type RecipeSortOption,
} from '../utils/cookingHelpers';
import {
  DIETARY_GUARD_OPTIONS,
  recipeMatchesDietaryGuard,
  type DietaryGuardMode,
} from '../utils/dietaryGuard';
import { useModalA11y } from '../hooks/useModalA11y';

interface SmartSearchProps {
  recipes: Recipe[];
  onFilteredResults: (results: Recipe[]) => void;
  language: Language;
  canDownloadOffline: boolean;
  downloadedRecipeIds?: string[];
  favoriteRecipeIds?: string[];
  cookedRecipeIds?: string[];
  recipeCollections?: RecipeCollection[];
  pantryItems?: PantryItem[];
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  cookFromPantryOnly?: boolean;
  onToggleCookFromPantry?: (next: boolean) => void;
  onOpenPantry?: () => void;
  initialAllergens?: string[];
  initialDislikes?: string[];
  initialRegion?: string;
  weatherMood?: WeatherMood;
  onRemoteSearch?: (params: CatalogSearchParams) => void;
  isRemoteSearching?: boolean;
}

type RecipeSearchEntry = ReturnType<typeof indexRecipe>;

// Lưu đệm chỉ mục tìm kiếm và giá ước tính theo từng đối tượng Recipe để khi phân trang +24 món không phải tính lại cả 590+ món cũ.
const recipeCostPerItem = new WeakMap<Recipe, number>();
const recipeSearchPerItem = new WeakMap<Recipe, RecipeSearchEntry>();
const recipeAppliancePerItem = new WeakMap<Recipe, string>();
const EMPTY_COST_MAP = new Map<string, number>();
const EMPTY_SEARCH_INDEX = new Map<string, RecipeSearchEntry>();
const EMPTY_APPLIANCE_INDEX = new Map<string, string>();

function getRecipeCostMap(recipes: Recipe[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of recipes) {
    let cost = recipeCostPerItem.get(r);
    if (cost === undefined) {
      cost = estimateRecipeCostVnd(r);
      recipeCostPerItem.set(r, cost);
    }
    map.set(r.id, cost);
  }
  return map;
}

function getRecipeSearchIndex(recipes: Recipe[]): Map<string, RecipeSearchEntry> {
  const map = new Map<string, RecipeSearchEntry>();
  for (const r of recipes) {
    let entry = recipeSearchPerItem.get(r);
    if (entry === undefined) {
      entry = indexRecipe(r);
      recipeSearchPerItem.set(r, entry);
    }
    map.set(r.id, entry);
  }
  return map;
}

function getRecipeApplianceIndex(recipes: Recipe[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const r of recipes) {
    let hay = recipeAppliancePerItem.get(r);
    if (hay === undefined) {
      hay = normalizeIngredientName(
        `${r.title} ${r.description} ${(r.tags || []).join(' ')} ${r.steps.map((s) => s.instruction).join(' ')}`
      );
      recipeAppliancePerItem.set(r, hay);
    }
    map.set(r.id, hay);
  }
  return map;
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
  downloadedRecipeIds,
  favoriteRecipeIds = [],
  cookedRecipeIds = [],
  recipeCollections = [],
  pantryItems = [],
  pantryMatchMap,
  cookFromPantryOnly = false,
  onToggleCookFromPantry,
  onOpenPantry,
  initialAllergens = [],
  initialDislikes = [],
  initialRegion = 'all',
  weatherMood = 'auto',
  onRemoteSearch,
  isRemoteSearching = false,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const pantryAlerts = useMemo(() => countExpiringPantryItems(pantryItems), [pantryItems]);
  const downloadedIdSet = useMemo(
    () => (downloadedRecipeIds ? new Set(downloadedRecipeIds) : null),
    [downloadedRecipeIds]
  );
  const favoriteIdSet = useMemo(() => new Set(favoriteRecipeIds), [favoriteRecipeIds]);
  const cookedIdSet = useMemo(() => new Set(cookedRecipeIds), [cookedRecipeIds]);

  const [searchTerm, setSearchTerm] = useState('');
  const [expandSearchFilters, setExpandSearchFilters] = useState(false);
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>(initialRegion || 'all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCuisineZone, setSelectedCuisineZone] = useState<string>('all');
  const [showOnlyOffline, setShowOnlyOffline] = useState(false);
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
  const [cookedStatus, setCookedStatus] = useState<'all' | 'cooked' | 'uncooked'>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('all');
  const [maxTime, setMaxTime] = useState<number>(240);
  const [maxCalories, setMaxCalories] = useState<number>(800);
  const [showAdvanced, setShowAdvanced] = useState(false);
  useModalA11y(showAdvanced, () => setShowAdvanced(false));
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([]);
  const [ingredientMatchMode, setIngredientMatchMode] = useState<'or' | 'and'>('or');
  const [selectedAppliance, setSelectedAppliance] = useState<'all' | KitchenAppliance>('all');
  const [customIngredientInput, setCustomIngredientInput] = useState('');
  const [sortBy, setSortBy] = useState<RecipeSortOption>('default');
  const [excludedAllergens, setExcludedAllergens] = useState<AllergenKey[]>(
    () => initialAllergens.filter((a): a is AllergenKey => ['seafood', 'dairy', 'nuts', 'eggs'].includes(a))
  );
  const [excludedDislikes, setExcludedDislikes] = useState<string[]>(() => initialDislikes);
  const [customDislikeInput, setCustomDislikeInput] = useState('');
  const [selectedPracticalTags, setSelectedPracticalTags] = useState<PracticalMealTag[]>([]);
  const [selectedGuards, setSelectedGuards] = useState<DietaryGuardMode[]>([]);
  const activeQuickFilters = selectedPracticalTags.length + selectedGuards.length +
    Number(cookFromPantryOnly) + Number(showOnlyOffline) +
    Number(showOnlyFavorites) + Number(cookedStatus !== 'all') + Number(selectedCollectionId !== 'all');
  const compactSearch = Boolean(searchTerm.trim());

  const [budgetTier, setBudgetTier] = useState<BudgetTier>('all');

  const profileAllergensKey = initialAllergens.join(',');
  const profileDislikesKey = initialDislikes.join(',');
  const profileInitRef = useRef({
    allergens: profileAllergensKey,
    dislikes: profileDislikesKey,
    region: initialRegion || 'all',
  });

  useEffect(() => {
    if (profileInitRef.current.allergens === profileAllergensKey) return;
    profileInitRef.current.allergens = profileAllergensKey;
    const valid = initialAllergens.filter((a): a is AllergenKey =>
      ['seafood', 'dairy', 'nuts', 'eggs'].includes(a)
    );
    setExcludedAllergens(valid);
  }, [profileAllergensKey]);

  useEffect(() => {
    if (profileInitRef.current.dislikes === profileDislikesKey) return;
    profileInitRef.current.dislikes = profileDislikesKey;
    setExcludedDislikes(initialDislikes);
  }, [profileDislikesKey]);

  useEffect(() => {
    const nextRegion = initialRegion || 'all';
    if (profileInitRef.current.region === nextRegion) return;
    profileInitRef.current.region = nextRegion;
    setSelectedRegion(nextRegion);
  }, [initialRegion]);

  const needsCostIndex = budgetTier !== 'all' || sortBy === 'budget';
  const needsTextIndex = Boolean(deferredSearchTerm.trim()) || selectedIngredients.length > 0;
  const needsApplianceIndex = selectedAppliance !== 'all';

  const recipeCostMap = useMemo(
    () => (needsCostIndex ? getRecipeCostMap(recipes) : EMPTY_COST_MAP),
    [recipes, needsCostIndex]
  );
  const recipeSearchIndex = useMemo(
    () => (needsTextIndex ? getRecipeSearchIndex(recipes) : EMPTY_SEARCH_INDEX),
    [recipes, needsTextIndex]
  );
  const recipeApplianceIndex = useMemo(
    () => (needsApplianceIndex ? getRecipeApplianceIndex(recipes) : EMPTY_APPLIANCE_INDEX),
    [recipes, needsApplianceIndex]
  );

  const toggleAllergen = (key: AllergenKey) => {
    setExcludedAllergens((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const toggleDislike = (key: string) => {
    setExcludedDislikes((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleAddCustomDislike = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customDislikeInput.trim();
    if (!clean) return;
    if (!excludedDislikes.some((d) => normalizeIngredientName(d) === normalizeIngredientName(clean))) {
      setExcludedDislikes((prev) => [...prev, clean]);
    }
    setCustomDislikeInput('');
  };

  const togglePracticalTag = (tag: PracticalMealTag) => {
    setSelectedPracticalTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const toggleDietaryGuard = (mode: DietaryGuardMode) => {
    setSelectedGuards((prev) =>
      prev.includes(mode) ? prev.filter((item) => item !== mode) : [...prev, mode]
    );
  };

  // Khách chưa đăng nhập không có mục tải ngoại tuyến; bỏ luôn bộ lọc đang bật.
  useEffect(() => {
    if (!canDownloadOffline && showOnlyOffline) setShowOnlyOffline(false);
  }, [canDownloadOffline, showOnlyOffline]);

  useEffect(() => {
    if (selectedCollectionId !== 'all' && !recipeCollections.some((c) => c.id === selectedCollectionId)) {
      setSelectedCollectionId('all');
    }
  }, [recipeCollections, selectedCollectionId]);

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
    setShowOnlyFavorites(false);
    setCookedStatus('all');
    setSelectedCollectionId('all');
    setMaxTime(240);
    setMaxCalories(800);
    setSelectedIngredients([]);
    setIngredientMatchMode('or');
    setSelectedAppliance('all');
    setCustomIngredientInput('');
    setSortBy('default');
    setExcludedAllergens([]);
    setExcludedDislikes([]);
    setCustomDislikeInput('');
    setSelectedPracticalTags([]);
    setSelectedGuards([]);
    setBudgetTier('all');
    onToggleCookFromPantry?.(false);
  };

  // Perform filtration
  const filtered = useMemo(() => {
    const normalizedQuery = searchWords(deferredSearchTerm);
    const normalizedSelectedIngredients =
      selectedIngredients.map(searchWords).filter(Boolean);

    const matched = recipes.filter((r) => {
      // Cook from pantry mode: chi giu mon co it nhat 1 nguyen lieu trong tu lanh khop.
      if (cookFromPantryOnly && pantryItems.length > 0 && pantryMatchMap) {
        const match = pantryMatchMap.get(r.id);
        if (!match || match.pantryMatchedCount === 0) return false;
      }
      // Keyword search (hỗ trợ gõ không dấu tiếng Việt, VD: "thit kho" = "Thịt kho")
      if (normalizedQuery) {
        const indexed = recipeSearchIndex.get(r.id);
        if (!indexed || !matchesRecipe(indexed, normalizedQuery)) return false;
      }

      // Seasonal / Weather mood filter
      if (weatherMood !== 'auto' && !recipeMatchesWeatherMood(r, weatherMood)) {
        return false;
      }

      // Kitchen appliance filter
      if (selectedAppliance !== 'all') {
        const hay = recipeApplianceIndex.get(r.id) || '';
        if (selectedAppliance === 'air_fryer' && !/(noi chien khong dau|air fry|nuong)/.test(hay)) return false;
        if (selectedAppliance === 'rice_cooker' && !/(noi com dien|chao|xoi|hap)/.test(hay)) return false;
        if (selectedAppliance === 'single_stove' && (unverifiedDuration(r) || r.prepTimeMinutes + r.cookTimeMinutes > 35 || r.difficulty === 'hard')) return false;
        if (selectedAppliance === 'no_oven' && /(lo nuong|oven|bake at)/.test(hay)) return false;
      }

      // Offline filter: bám sát danh sách món tài khoản hiện tại đã chủ động lưu.
      if (showOnlyOffline) {
        const isSavedByUser = downloadedIdSet ? downloadedIdSet.has(r.id) : Boolean(r.isDownloadedOffline);
        if (!isSavedByUser) return false;
      }

      // Personal filters (Favorites, Cooked / Uncooked, Collection)
      if (showOnlyFavorites && !favoriteIdSet.has(r.id)) {
        return false;
      }
      if (cookedStatus === 'cooked' && !cookedIdSet.has(r.id)) {
        return false;
      }
      if (cookedStatus === 'uncooked' && cookedIdSet.has(r.id)) {
        return false;
      }
      if (selectedCollectionId !== 'all') {
        const col = recipeCollections.find((item) => item.id === selectedCollectionId);
        if (!col || !col.recipeIds.includes(r.id)) return false;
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

      // Category filter ("user" = các công thức do người dùng đăng công khai hiển thị trên Cộng đồng & Khám phá)
      if (selectedCategory === 'user') {
        if (!isPublicUserRecipe(r)) return false;
      } else if (selectedCategory !== 'all' && r.category !== selectedCategory) {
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

      // Max Time (240 = không giới hạn)
      const totalTime = r.prepTimeMinutes + r.cookTimeMinutes;
      if (maxTime < 240 && (unverifiedDuration(r) || totalTime > maxTime)) return false;

      // Calories (800 = không giới hạn)
      if (maxCalories < 800 && r.calories > maxCalories) return false;

      // Smart ingredient matching (AND = đủ tất cả, OR = có ít nhất 1)
      if (normalizedSelectedIngredients.length > 0) {
        const indexedIngs = recipeSearchIndex.get(r.id)?.ingredientNames || [];
        const checkMatch = (norm: string) => indexedIngs.some((name) => name.includes(' ' + norm + ' '));
        const hasMatchedIng =
          ingredientMatchMode === 'and'
            ? normalizedSelectedIngredients.every(checkMatch)
            : normalizedSelectedIngredients.some(checkMatch);
        if (!hasMatchedIng) return false;
      }

      // Allergen exclusion filter
      if (matchesDietaryExclusions(r, excludedAllergens)) return false;

      // Disliked ingredient exclusion filter (distinct from medical allergens)
      if (excludedDislikes.length > 0) {
        const hasDisliked = excludedDislikes.some((dislike) => recipeHasDislike(r, dislike));
        if (hasDisliked) return false;
      }

      // Practical home-cooking tags (lunchbox, reheat-friendly, freezable, one-pot)
      if (selectedPracticalTags.length > 0) {
        const matchesAllTags = selectedPracticalTags.every((tag) => recipeMatchesPracticalTag(r, tag));
        if (!matchesAllTags) return false;
      }

      if (selectedGuards.length > 0) {
        const matchesAllGuards = selectedGuards.every((mode) => recipeMatchesDietaryGuard(r, mode));
        if (!matchesAllGuards) return false;
      }

      // Budget tier filter (bỏ qua món tóm tắt Catalog API chưa tải nguyên liệu để tránh xếp nhầm vào nhóm 0đ)
      if (budgetTier !== 'all') {
        if (r.detailLoaded === false && r.ingredients.length === 0) return false;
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
        (a, b) => (unverifiedDuration(a) ? Infinity : a.prepTimeMinutes + a.cookTimeMinutes) - (unverifiedDuration(b) ? Infinity : b.prepTimeMinutes + b.cookTimeMinutes)
      );
    }
    if (sortBy === 'popular') {
      return [...matched].sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
    }
    if (sortBy === 'budget') {
      return [...matched].sort((a, b) => {
        const costA = a.detailLoaded === false && a.ingredients.length === 0 ? Infinity : (recipeCostMap.get(a.id) ?? 0);
        const costB = b.detailLoaded === false && b.ingredients.length === 0 ? Infinity : (recipeCostMap.get(b.id) ?? 0);
        return costA - costB;
      });
    }

    return matched;
  }, [
    recipes,
    recipeSearchIndex,
    recipeApplianceIndex,
    recipeCostMap,
    deferredSearchTerm,
    selectedCategory,
    selectedDifficulty,
    selectedRegion,
    selectedCountry,
    selectedCuisineZone,
    showOnlyOffline,
    downloadedIdSet,
    showOnlyFavorites,
    favoriteIdSet,
    cookedStatus,
    cookedIdSet,
    selectedCollectionId,
    recipeCollections,
    maxTime,
    maxCalories,
    selectedIngredients,
    ingredientMatchMode,
    selectedAppliance,
    weatherMood,
    excludedAllergens,
    excludedDislikes,
    selectedPracticalTags,
    selectedGuards,
    budgetTier,
    sortBy,
    cookFromPantryOnly,
    pantryItems.length,
    pantryMatchMap,
  ]);

  // Notify parent on change (non-blocking so search input stays responsive)
  const prevFilteredRef = useRef<Recipe[] | null>(null);
  React.useEffect(() => {
    const prev = prevFilteredRef.current;
    if (prev && prev.length === filtered.length && prev.every((item, idx) => item === filtered[idx])) {
      return;
    }
    prevFilteredRef.current = filtered;
    startTransition(() => {
      onFilteredResults(filtered);
    });
  }, [filtered, onFilteredResults]);

  // Truy van bo sung tu Catalog API phia server (debounce 220ms) khi bat Supabase va nguoi dung tim/loc.
  useEffect(() => {
    if (!onRemoteSearch) return;
    const trimmed = deferredSearchTerm.trim();
    const hasFilter =
      trimmed.length >= 2 ||
      (selectedCategory !== 'all' && selectedCategory !== 'user') ||
      selectedCountry !== 'all' ||
      selectedCuisineZone !== 'all' ||
      maxCalories < 800 ||
      maxTime < 240 ||
      selectedIngredients.length > 0;
    if (!hasFilter) return;

    const timer = window.setTimeout(() => {
      onRemoteSearch({
        query: trimmed || undefined,
        category: selectedCategory !== 'all' && selectedCategory !== 'user' ? (selectedCategory as RecipeCategory) : undefined,
        countryCode: selectedCountry !== 'all' ? selectedCountry : undefined,
        cuisineZone: selectedCuisineZone !== 'all' ? (selectedCuisineZone as CuisineZone) : undefined,
        maxCalories: maxCalories < 800 ? maxCalories : undefined,
        maxMinutes: maxTime < 240 ? maxTime : undefined,
        ingredients: selectedIngredients.length > 0 ? selectedIngredients : undefined,
      });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [
    onRemoteSearch,
    deferredSearchTerm,
    selectedCategory,
    selectedCountry,
    selectedCuisineZone,
    maxCalories,
    maxTime,
    selectedIngredients,
  ]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Phím tắt nhanh: nhấn '/' (khi không đang gõ chữ) để nhảy thẳng vào ô lọc món (Ctrl+K dành cho Command Palette)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (e.key === '/' && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const userRecipeCount = useMemo(
    () => recipes.filter((r) => isPublicUserRecipe(r)).length,
    [recipes]
  );

  const categories: { id: string; label: string }[] = [
    { id: 'all', label: t.filterAll },
    { id: 'man', label: t.filterMan },
    { id: 'canh', label: t.filterCanh },
    { id: 'xao', label: t.filterXao },
    { id: 'chay', label: t.filterChay },
    { id: 'sang', label: t.filterBreakfast },
    { id: 'trang_mieng', label: t.filterDessert },
    {
      id: 'user',
      label:
        userRecipeCount > 0
          ? isEn
            ? `Users (${userRecipeCount})`
            : `Người dùng (${userRecipeCount})`
          : isEn
            ? 'Users'
            : 'Người dùng',
    },
  ];

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/90 dark:border-stone-800 p-4 sm:p-6 mb-8 shadow-xs">
      {/* Primary Search Bar */}
      <div className="relative flex items-center">
        <Search className="absolute left-4 w-5 h-5 text-stone-400 pointer-events-none" />
        <input
          ref={searchInputRef}
          id="discover-recipe-search"
          aria-label={isEn ? 'Search recipes or ingredients' : 'Tìm món hoặc nguyên liệu'}
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              if (searchTerm) {
                setSearchTerm('');
              } else {
                searchInputRef.current?.blur();
              }
            }
          }}
          placeholder={t.searchPlaceholder}
          className="scroll-mt-36 w-full pl-11 pr-24 sm:pr-36 py-3 bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 text-stone-900 dark:text-stone-100 placeholder:text-stone-500 dark:placeholder:text-stone-400 transition-[color,background-color,border-color,box-shadow,transform]"
        />
        {!searchTerm && (
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-[10px] font-semibold text-stone-400 absolute right-14 pointer-events-none select-none">
            /
          </kbd>
        )}
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            aria-label={isEn ? 'Clear search' : 'Xóa từ khóa tìm kiếm'}
            className="absolute right-12 size-11 grid place-items-center text-stone-600 dark:text-stone-300 hover:text-stone-600 dark:hover:text-stone-200 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className={`absolute right-1 size-11 justify-center p-2 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors ${
            showAdvanced || selectedIngredients.length > 0
              ? 'bg-amber-600 text-white'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
          }`}
          title={isEn ? 'Advanced filters' : 'Bộ lọc nâng cao'}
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

      {isRemoteSearching && (
        <p role="status" aria-live="polite" className="mt-2 text-xs text-amber-700 dark:text-amber-300 font-medium">
          {isEn ? 'Searching additional recipes in the online catalog...' : 'Đang tìm thêm công thức trong kho trực tuyến...'}
        </p>
      )}
      {selectedCategory === 'chay' && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-stone-700 dark:text-stone-200">
          <span>{isEn ? 'Vegetarian dishes may include eggs or dairy.' : 'Món chay có thể dùng trứng hoặc sữa. Đây không phải bộ lọc thuần chay.'}</span>
          <button type="button" aria-pressed={excludedAllergens.includes('eggs')} onClick={() => toggleAllergen('eggs')}
            className="rounded-lg border px-3 py-2 font-semibold aria-pressed:bg-stone-900 aria-pressed:text-white dark:aria-pressed:bg-stone-100 dark:aria-pressed:text-stone-900">
            {excludedAllergens.includes('eggs') ? '✓ ' : ''}{isEn ? 'Exclude listed eggs' : 'Ẩn món có trứng'}
          </button>
        </div>
      )}
      {/* Practical Home-Cooking & Quick Filters */}
      {compactSearch && (
        <div className="mt-2 flex items-center justify-between gap-2 text-sm lg:hidden">
          <span role="status" className="tabular-nums">{filtered.length} {isEn ? 'results' : 'kết quả'}</span>
          <button type="button" aria-expanded={expandSearchFilters} aria-controls="quick-recipe-filters"
            onClick={() => setExpandSearchFilters(value => !value)}
            className="min-h-11 font-semibold text-amber-800 dark:text-amber-300">
            {expandSearchFilters ? (isEn ? 'Hide filters' : 'Thu gọn bộ lọc') : (isEn ? 'Quick filters' : 'Lọc nhanh')}
            {activeQuickFilters > 0 && ' (' + activeQuickFilters + ')'}
          </button>
        </div>
      )}
      <div id="quick-recipe-filters" className={(compactSearch && !expandSearchFilters ? 'hidden lg:block ' : '') +
        'mt-4 pt-3.5 border-t border-stone-200/70 dark:border-stone-800/80'}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <span className="text-[13px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-300">
            {isEn ? 'Quick home filters' : 'Lọc nhanh cơm nhà'}
          </span>

          <div className="flex flex-wrap items-center gap-2.5">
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
              className={`min-h-9 px-3 rounded-lg text-[13px] font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                cookFromPantryOnly && pantryItems.length > 0
                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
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
              <span>
                {isEn ? 'Cook from Fridge' : 'Nấu từ tủ lạnh'}
                {pantryItems.length > 0 ? ` (${pantryItems.length})` : ''}
              </span>
              {pantryAlerts.totalAlert > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white tabular-nums">
                  {pantryAlerts.totalAlert}
                </span>
              )}
            </button>

            {/* Quick Offline Download Filter Toggle - chỉ hiện khi đã đăng nhập */}
            {canDownloadOffline && (
              <button
                type="button"
                aria-pressed={showOnlyOffline}
                onClick={() => setShowOnlyOffline(!showOnlyOffline)}
                className={`min-h-9 px-3 rounded-lg text-[13px] font-semibold border transition-[color,background-color,border-color,box-shadow,transform] inline-flex items-center gap-1.5 ${
                  showOnlyOffline
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700/80 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
                title="Chỉ hiển thị các món ăn đã tải về xem ngoại tuyến"
              >
                <span>{isEn ? 'Offline Saved' : 'Đã Tải Ngoại Tuyến'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Personal Kitchen Filters: Favorites, Cooked / Uncooked, Collection */}
        <div
          role="group"
          aria-label={isEn ? 'Personal recipe filters' : 'Bộ lọc cá nhân'}
          className="flex flex-wrap items-center gap-2 mb-3"
        >
          <button
            type="button"
            aria-pressed={showOnlyFavorites}
            onClick={() => setShowOnlyFavorites((prev) => !prev)}
            className={`min-h-9 px-3 rounded-lg text-[13px] font-medium border transition-colors ${
              showOnlyFavorites
                ? 'bg-rose-600 border-rose-600 text-white font-semibold'
                : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            {isEn ? 'Favorites' : 'Yêu thích'}
            {favoriteRecipeIds.length > 0 ? ` (${favoriteRecipeIds.length})` : ''}
          </button>
          <button
            type="button"
            aria-pressed={cookedStatus === 'uncooked'}
            onClick={() => setCookedStatus((prev) => (prev === 'uncooked' ? 'all' : 'uncooked'))}
            className={`min-h-9 px-3 rounded-lg text-[13px] font-medium border transition-colors ${
              cookedStatus === 'uncooked'
                ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 font-semibold'
                : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            {isEn ? 'Uncooked' : 'Chưa thử'}
          </button>
          <button
            type="button"
            aria-pressed={cookedStatus === 'cooked'}
            onClick={() => setCookedStatus((prev) => (prev === 'cooked' ? 'all' : 'cooked'))}
            className={`min-h-9 px-3 rounded-lg text-[13px] font-medium border transition-colors ${
              cookedStatus === 'cooked'
                ? 'bg-emerald-700 border-emerald-700 text-white font-semibold'
                : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            {isEn ? 'Cooked' : 'Đã nấu'}
            {cookedRecipeIds.length > 0 ? ` (${cookedRecipeIds.length})` : ''}
          </button>
          {recipeCollections.length > 0 && (
            <div className="min-w-0 max-w-full">
              <CustomSelect
                ariaLabel={isEn ? 'Recipe collection' : 'Bộ sưu tập'}
                size="sm"
                value={selectedCollectionId}
                onChange={setSelectedCollectionId}
                options={[
                  { value: 'all', label: isEn ? 'All collections' : 'Tất cả bộ sưu tập' },
                  ...recipeCollections.map((col) => ({
                    value: col.id,
                    label: `${col.name} (${col.recipeIds.length})`,
                  })),
                ]}
                buttonClassName="min-h-9 max-w-[220px] px-3 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[13px] font-medium text-stone-700 dark:text-stone-200"
              />
            </div>
          )}
        </div>

        {/* Practical Home-Cooking Filter Strip (Lunchbox, Reheat, Freezable, One-pot) */}
        <div
          role="group"
          aria-label={isEn ? 'Practical home cooking filters' : 'Nhãn cơm nhà thực tế'}
          className="flex flex-wrap items-center gap-2.5"
        >
          {PRACTICAL_MEAL_TAG_OPTIONS.map((tag) => {
            const active = selectedPracticalTags.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                aria-pressed={active}
                onClick={() => togglePracticalTag(tag.id)}
                className={`min-h-9 px-3 rounded-lg text-[13px] font-medium border active:scale-[0.98] transition-[color,background-color,border-color,transform] ${
                  active
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 font-semibold'
                    : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {isEn ? tag.labelEn : tag.labelVi}
              </button>
            );
          })}
          {DIETARY_GUARD_OPTIONS.map((guard) => {
            const active = selectedGuards.includes(guard.id);
            return (
              <button
                key={guard.id}
                type="button"
                aria-pressed={active}
                title={isEn ? guard.hintEn : guard.hintVi}
                onClick={() => toggleDietaryGuard(guard.id)}
                className={`min-h-9 px-3 rounded-lg text-[13px] font-medium border active:scale-[0.98] transition-[color,background-color,border-color,transform] ${
                  active
                    ? 'bg-emerald-700 dark:bg-emerald-600 border-emerald-700 dark:border-emerald-600 text-white font-semibold'
                    : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:border-emerald-500 dark:hover:border-emerald-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {isEn ? guard.labelEn : guard.labelVi}
              </button>
            );
          })}
        </div>
      </div>

      {/* Slide-Over Filter Drawer (Portal ra document.body để luôn phủ lên trên thanh đáy di động ở mọi độ rộng) */}
      {showAdvanced &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-stone-950/55 backdrop-blur-xs flex items-end lg:items-stretch lg:justify-end"
            role="dialog"
            aria-modal="true"
            aria-label={isEn ? 'Advanced recipe filters' : 'Bộ lọc công thức chuyên sâu'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAdvanced(false);
            }}
          >
          <div className="w-full lg:max-w-lg max-h-[88vh] lg:max-h-none lg:h-full bg-[#FAF8F4] dark:bg-[#161412] border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-stone-800 rounded-t-3xl lg:rounded-t-none lg:rounded-l-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-stone-900">
              <div>
                <h3 className="text-base font-heading font-semibold text-stone-900 dark:text-stone-50">
                  {isEn ? 'Filters & Cuisines' : 'Bộ lọc & Quốc gia'}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  {isEn ? `${filtered.length} matching recipes` : `${filtered.length} món phù hợp`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced(false)}
                aria-label={isEn ? 'Close filters' : 'Đóng bộ lọc'}
                className="w-9 h-9 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
      {/* Geographical Region (Cuisine Zone) Filter Bar */}
      <div>
        <div className="mb-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {isEn ? 'Region' : 'Khu vực'}
          </span>
        </div>

        {/* Zone buttons with dedicated flanking scroll controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollContainer(zoneScrollRef, -180)}
            className="hidden sm:inline-flex shrink-0 w-8 h-8 rounded-lg bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 items-center justify-center text-stone-500 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 hover:text-stone-900 dark:hover:text-white transition-colors"
            title="Cuộn sang trái"
            aria-label={isEn ? 'Scroll regions left' : 'Cuộn khu vực sang trái'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative flex-1 min-w-0">
            <div
              ref={zoneScrollRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 pr-6 scroll-smooth"
            >
              {CUISINE_ZONES.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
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
                  className={`h-8 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors shrink-0 border ${
                    selectedCuisineZone === zone.id
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 shadow-xs'
                      : 'bg-stone-100/80 dark:bg-stone-800/70 border-transparent text-stone-600 dark:text-stone-300 hover:bg-stone-200/80 dark:hover:bg-stone-700'
                  }`}
                >
                  <span>{isEn ? zone.nameEn : zone.nameVi}</span>
                </button>
              ))}
            </div>
            <div aria-hidden="true" className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white dark:from-stone-900 to-transparent" />
          </div>

          <button
            type="button"
            onClick={() => scrollContainer(zoneScrollRef, 180)}
            className="hidden sm:inline-flex shrink-0 w-8 h-8 rounded-lg bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 items-center justify-center text-stone-500 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 hover:text-stone-900 dark:hover:text-white transition-colors"
            title="Cuộn sang phải"
            aria-label={isEn ? 'Scroll regions right' : 'Cuộn khu vực sang phải'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Country Filter Bar */}
      <div className="mt-4 pt-3.5 border-t border-stone-200/70 dark:border-stone-800/80">
        <div className="mb-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {isEn ? 'Country' : 'Quốc gia'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollContainer(countryScrollRef, -200)}
            className="hidden sm:inline-flex shrink-0 w-8 h-8 rounded-lg bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 items-center justify-center text-stone-500 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 hover:text-stone-900 dark:hover:text-white transition-colors"
            title="Cuộn sang trái"
            aria-label={isEn ? 'Scroll countries left' : 'Cuộn quốc gia sang trái'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative flex-1 min-w-0">
            <div
              ref={countryScrollRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 pr-6 scroll-smooth"
            >
              {COUNTRIES.filter((ct) => {
                if (selectedCuisineZone === 'all') return true;
                if (ct.code === 'all') return true;
                return ct.cuisineZone === selectedCuisineZone;
              }).map((ct) => (
                <button
                  key={ct.code}
                  type="button"
                  onClick={() => setSelectedCountry(ct.code)}
                  className={`h-8 px-3 rounded-lg text-xs whitespace-nowrap transition-colors inline-flex items-center gap-1 shrink-0 border ${
                    selectedCountry === ct.code
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 shadow-xs font-semibold'
                      : 'bg-stone-50/70 dark:bg-stone-800/50 text-stone-700 dark:text-stone-300 border-stone-200/80 dark:border-stone-700/70 hover:bg-stone-100 dark:hover:bg-stone-700 font-medium'
                  }`}
                >
                  <span>{isEn ? ct.nameEn : ct.name.replace(/\s*\([^)]*\)$/, '')}</span>
                </button>
              ))}
            </div>
            <div aria-hidden="true" className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white dark:from-stone-900 to-transparent" />
          </div>

          <button
            type="button"
            onClick={() => scrollContainer(countryScrollRef, 200)}
            className="hidden sm:inline-flex shrink-0 w-8 h-8 rounded-lg bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 items-center justify-center text-stone-500 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 hover:text-stone-900 dark:hover:text-white transition-colors"
            title="Cuộn sang phải"
            aria-label={isEn ? 'Scroll countries right' : 'Cuộn quốc gia sang phải'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Advanced Filter Controls inside Drawer */}
      <div className="pt-4 border-t border-stone-200/80 dark:border-stone-800 space-y-5">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-2">
            {/* Max Cooking Time */}
            <div className="flex flex-col justify-end">
              <div className="flex flex-wrap justify-between gap-x-2 text-sm text-stone-700 dark:text-stone-200 mb-2 font-medium">
                <span>{t.prepTime}:</span>
                <span className="whitespace-nowrap font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                  {maxTime >= 240 ? (isEn ? 'Any' : 'Không giới hạn') : (<>&le; {maxTime} {isEn ? 'mins' : 'phút'}</>)}
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="240"
                aria-label={t.prepTime}
                step="5"
                value={maxTime}
                onChange={(e) => setMaxTime(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            {/* Calories Slider */}
            <div className="flex flex-col justify-end">
              <div className="flex flex-wrap justify-between gap-x-2 text-sm text-stone-700 dark:text-stone-200 mb-2 font-medium">
                <span>{t.calories}:</span>
                <span className="whitespace-nowrap font-semibold text-orange-800 dark:text-orange-300 tabular-nums">
                  {maxCalories >= 800 ? (isEn ? 'Any' : 'Không giới hạn') : (<>&le; {maxCalories} kcal</>)}
                </span>
              </div>
              <input
                type="range"
                min="100"
                max="800"
                aria-label={t.calories}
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
              <CustomSelect<'all' | KitchenAppliance>
                ariaLabel={isEn ? 'Kitchen appliance' : 'Dụng cụ bếp'}
                size="sm"
                value={selectedAppliance}
                onChange={setSelectedAppliance}
                options={[
                  { value: 'all', label: t.filterAll },
                  { value: 'air_fryer', label: isEn ? 'Air fryer' : 'Nồi chiên không dầu' },
                  { value: 'rice_cooker', label: isEn ? 'Rice cooker' : 'Nồi cơm điện' },
                  { value: 'single_stove', label: isEn ? 'Quick single burner' : 'Bếp đơn / nhanh <= 35p' },
                  { value: 'no_oven', label: isEn ? 'No oven needed' : 'Không cần lò nướng' },
                ]}
                buttonClassName="h-9 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>

            {/* Difficulty select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                {t.difficulty}
              </label>
              <CustomSelect
                ariaLabel={t.difficulty}
                size="sm"
                value={selectedDifficulty}
                onChange={setSelectedDifficulty}
                options={[
                  { value: 'all', label: t.filterAll },
                  { value: 'easy', label: t.difficultyEasy },
                  { value: 'medium', label: t.difficultyMedium },
                  { value: 'hard', label: t.difficultyHard },
                ]}
                buttonClassName="h-9 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>

            {/* Region select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                Vùng miền Việt Nam
              </label>
              <CustomSelect
                ariaLabel="Vùng miền Việt Nam"
                size="sm"
                value={selectedRegion}
                onChange={setSelectedRegion}
                options={[
                  { value: 'all', label: t.allRegions },
                  { value: 'bac', label: t.regionBac },
                  { value: 'trung', label: t.regionTrung },
                  { value: 'nam', label: t.regionNam },
                ]}
                buttonClassName="h-9 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>

            {/* Country select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                Quốc gia & Xuất xứ
              </label>
              <CustomSelect
                ariaLabel="Quốc gia & Xuất xứ"
                size="sm"
                value={selectedCountry}
                onChange={setSelectedCountry}
                options={COUNTRIES.map((ct) => ({
                  value: ct.code,
                  label: isEn ? ct.nameEn : ct.name,
                }))}
                buttonClassName="h-9 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>

            {/* Cuisine Zone select */}
            <div>
              <label className="block text-xs text-stone-600 dark:text-stone-300 mb-1 font-medium">
                Vùng ẩm thực thế giới
              </label>
              <CustomSelect
                ariaLabel="Vùng ẩm thực thế giới"
                size="sm"
                value={selectedCuisineZone}
                onChange={setSelectedCuisineZone}
                options={CUISINE_ZONES.map((zone) => ({
                  value: zone.id,
                  label: isEn ? zone.nameEn : zone.nameVi,
                }))}
                buttonClassName="h-9 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>
          </div>

          {/* Allergens, Dislikes & Budget Filters */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-3 border-t border-stone-100 dark:border-stone-800">
            <div>
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block mb-2">
                {isEn ? 'Exclude allergens (medical)' : 'Tránh dị ứng (y khoa)'}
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
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                      }`}
                    >
                      {isEn ? `No ${opt.labelEn}` : `Không ${opt.labelVi}`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block">
                {isEn ? 'Disliked ingredients (exclude)' : 'Không thích ăn (loại trừ)'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DISLIKE_OPTIONS.map((opt) => {
                  const active = excludedDislikes.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDislike(opt.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                      }`}
                    >
                      {isEn ? `No ${opt.labelEn}` : `Không ${opt.labelVi}`}
                    </button>
                  );
                })}
                {excludedDislikes
                  .filter((d) => !DISLIKE_OPTIONS.some((opt) => opt.id === d))
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleDislike(custom)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 inline-flex items-center gap-1"
                    >
                      <span>{isEn ? `No ${custom}` : `Không ${custom}`}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>
              <form onSubmit={handleAddCustomDislike} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customDislikeInput}
                  onChange={(e) => setCustomDislikeInput(e.target.value)}
                  placeholder={isEn ? 'Exclude other (e.g. ginger)...' : 'Loại trừ thêm (VD: gừng, nấm)...'}
                  className="flex-1 h-8 px-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100 focus:outline-none focus:border-stone-500"
                />
                <button
                  type="submit"
                  disabled={!customDislikeInput.trim()}
                  className="h-8 px-2.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 disabled:opacity-40 text-xs font-semibold"
                >
                  {isEn ? 'Exclude' : 'Loại'}
                </button>
              </form>
            </div>

            <div>
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block mb-2">
                {isEn ? 'Estimated budget per dish' : 'Ngân sách ước tính mỗi món'}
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
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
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
            </div>
            </div>

            <div className="px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex items-center justify-between gap-3 shrink-0 safe-bottom">
              <button
                type="button"
                onClick={resetAllFilters}
                className="h-9 px-3 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                {t.clearFilter}
              </button>
              <button
                type="button"
                onClick={() => setShowAdvanced(false)}
                className="h-9 px-5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold tabular-nums hover:opacity-90 transition-opacity"
              >
                {isEn ? `Show ${filtered.length} recipes` : `Xem ${filtered.length} món phù hợp`}
              </button>
            </div>
          </div>
        </div>,
          document.body,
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
              className="w-3.5 h-3.5 text-stone-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10"
            />
            <CustomSelect<RecipeSortOption>
              ariaLabel={isEn ? 'Sort recipes' : 'Sắp xếp món ăn'}
              size="sm"
              align="right"
              menuMinWidth={190}
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: 'default', label: isEn ? 'Sort: Default' : 'Sắp xếp: Mặc định' },
                { value: 'fastest', label: isEn ? 'Fastest first' : 'Nhanh nhất' },
                { value: 'popular', label: isEn ? 'Most loved' : 'Yêu thích cao' },
                { value: 'pantry', label: isEn ? 'Best fridge match' : 'Khớp tủ lạnh nhất' },
                { value: 'budget', label: isEn ? 'Most affordable' : 'Tiết kiệm nhất' },
              ]}
              buttonClassName="h-8 pl-8 pr-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold leading-tight text-stone-700 dark:text-stone-200 hover:border-amber-400 dark:hover:border-amber-600"
            />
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
