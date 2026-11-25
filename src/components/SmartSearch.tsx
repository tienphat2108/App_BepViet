import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, 
  SlidersHorizontal, 
  X, 
  Check,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Recipe, RecipeCategory, Difficulty, Region, Language, CuisineZone } from '../types';
import { getTranslation } from '../utils/i18n';
import { COUNTRIES, CUISINE_ZONES } from '../data/countries';

interface SmartSearchProps {
  recipes: Recipe[];
  onFilteredResults: (results: Recipe[]) => void;
  language: Language;
  canDownloadOffline: boolean;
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
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCuisineZone, setSelectedCuisineZone] = useState<string>('all');
  const [showOnlyOffline, setShowOnlyOffline] = useState(false);
  const [maxTime, setMaxTime] = useState<number>(120);
  const [maxCalories, setMaxCalories] = useState<number>(700);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([]);
  const [customIngredientInput, setCustomIngredientInput] = useState('');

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
    setMaxTime(120);
    setMaxCalories(700);
    setSelectedIngredients([]);
    setCustomIngredientInput('');
  };

  // Perform filtration
  const filtered = useMemo(() => {
    return recipes.filter((r) => {
      // Keyword search
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const titleMatch = r.title.toLowerCase().includes(query) || (r.titleEn && r.titleEn.toLowerCase().includes(query));
        const descMatch = r.description.toLowerCase().includes(query);
        const countryMatch = Boolean(r.country && r.country.toLowerCase().includes(query));
        const tagMatch = r.tags.some((tag) => tag.toLowerCase().includes(query));
        const ingMatch = r.ingredients.some((i) => i.name.toLowerCase().includes(query));
        if (!titleMatch && !descMatch && !countryMatch && !tagMatch && !ingMatch) return false;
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

      // Smart ingredient matching:
      // If user selected ingredients, recipe must contain at least one of them
      if (selectedIngredients.length > 0) {
        const hasMatchedIng = selectedIngredients.some((userIng: string) => {
          const lower = userIng.toLowerCase();
          return r.ingredients.some((recipeIng) =>
            recipeIng.name.toLowerCase().includes(lower)
          );
        });
        if (!hasMatchedIng) return false;
      }

      return true;
    });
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
          className="w-full pl-11 pr-24 py-3 bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 transition-all"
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
      <div className="mt-4 flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-2">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedCategory(c.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              selectedCategory === c.id
                ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900 shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Geographical Region (Cuisine Zone) Filter Bar */}
      <div className="mt-3.5 pt-3 border-t border-stone-100 dark:border-stone-800/80">
        <div className="flex items-center justify-between mb-2">            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <span>{isEn ? 'Geographical Region:' : 'Khu Vực Địa Lý & Châu Lục:'}</span>
          </span>

          {/* Quick Offline Download Filter Toggle - chỉ hiện khi đã đăng nhập */}
          {canDownloadOffline && (
            <button
              onClick={() => setShowOnlyOffline(!showOnlyOffline)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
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

        {/* Zone buttons with left/right scroll controls */}
        <div className="relative group/zone">
          <button
            type="button"
            onClick={() => scrollContainer(zoneScrollRef, -180)}
            className="hidden sm:flex absolute -left-2 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-stone-800 shadow-md border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-0 group-hover/zone:opacity-100 transition-opacity"
            title="Cuộn sang trái"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div 
            ref={zoneScrollRef}
            className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-2 px-0.5 scroll-smooth"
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
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                  selectedCuisineZone === zone.id
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                <span>{isEn ? zone.nameEn : zone.nameVi}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollContainer(zoneScrollRef, 180)}
            className="hidden sm:flex absolute -right-2 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-stone-800 shadow-md border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-0 group-hover/zone:opacity-100 transition-opacity"
            title="Cuộn sang phải"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Country Filter Bar with clear country names (Việt Nam, Pháp, Nhật Bản, Ý, Mỹ, v.v.) */}
      <div className="relative group/country mt-2.5">
        <button
          type="button"
          onClick={() => scrollContainer(countryScrollRef, -200)}
          className="hidden sm:flex absolute -left-2 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-stone-800 shadow-md border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-0 group-hover/country:opacity-100 transition-opacity"
          title="Cuộn sang trái"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div 
          ref={countryScrollRef}
          className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-2 px-0.5 scroll-smooth"
        >
          <span className="text-[11px] font-bold text-stone-400 pl-1 pr-1 shrink-0">
            {isEn ? 'Country:' : 'Quốc gia:'}
          </span>
          {COUNTRIES.filter((ct) => {
            if (selectedCuisineZone === 'all') return true;
            if (ct.code === 'all') return true;
            return ct.cuisineZone === selectedCuisineZone;
          }).map((ct) => (
            <button
              key={ct.code}
              onClick={() => setSelectedCountry(ct.code)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1 shrink-0 ${
                selectedCountry === ct.code
                  ? 'bg-amber-600 text-white shadow-xs font-bold'
                  : 'bg-stone-50 dark:bg-stone-800/60 text-stone-700 dark:text-stone-300 border border-stone-200/80 dark:border-stone-700/60 hover:bg-stone-100 dark:hover:bg-stone-700'
              }`}
            >
              <span>{isEn ? ct.nameEn : ct.name}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollContainer(countryScrollRef, 200)}
          className="hidden sm:flex absolute -right-2 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-stone-800 shadow-md border border-stone-200 dark:border-stone-700 items-center justify-center text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 opacity-0 group-hover/country:opacity-100 transition-opacity"
          title="Cuộn sang phải"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Advanced Filter Collapsible Area */}
      {showAdvanced && (
        <div className="mt-5 pt-5 border-t border-stone-100 dark:border-stone-800 space-y-5 animate-in fade-in duration-200">
          {/* Smart Fridge Ingredient Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-200 uppercase tracking-wider flex items-center gap-1.5">
                {t.smartIngredientTitle}
              </span>
              {selectedIngredients.length > 0 && (
                <button
                  onClick={() => setSelectedIngredients([])}
                  className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Bỏ chọn ({selectedIngredients.length})
                </button>
              )}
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
                max="120"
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
                max="600"
                step="25"
                value={maxCalories}
                onChange={(e) => setMaxCalories(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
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
      <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
        <span>
          Tìm thấy <strong className="text-amber-600 dark:text-amber-400 tabular-nums">{filtered.length}</strong> món ăn
        </span>

        {selectedIngredients.length > 0 && (
          <div className="flex items-center gap-1">
            <span>Nguyên liệu:</span>
            <span className="text-stone-700 dark:text-stone-300 font-medium">
              {selectedIngredients.join(', ')}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
