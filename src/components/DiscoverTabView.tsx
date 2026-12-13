import React from 'react';
import type { Language, PantryItem, Recipe, RecipePantryMatch, User } from '../types';
import type { WeatherMood } from '../utils/vnCalendar';
import { HERO_FEAST } from '../assets/images';
import { getTranslation } from '../utils/i18n';
import { SmartSearch } from './SmartSearch';
import { RecipeCard } from './RecipeCard';
import { PaginationBar } from './PaginationBar';
import { SeasonalContextBanner } from './SeasonalContextBanner';
import { ProgressRing } from './ui/ProgressRing';

interface DiscoverPaginationState {
  topAnchorRef: React.RefObject<HTMLDivElement | null>;
  pagedRecipes: Recipe[];
  currentPage: number;
  totalPages: number;
  pageSize: number;
  goToPage: (page: number) => void;
}

interface DiscoverTabViewProps {
  language: Language;
  authed: boolean;
  user: User;
  publicRecipes: Recipe[];
  filteredRecipes: Recipe[];
  onFilteredResults: (results: Recipe[]) => void;
  pantryItems: PantryItem[];
  pantryMatchMap: Map<string, RecipePantryMatch>;
  cookFromPantryOnly: boolean;
  onToggleCookFromPantry: (value: boolean) => void;
  onOpenPantry: () => void;
  effectiveExcludedAllergens: string[];
  weatherMood: WeatherMood;
  onSelectWeatherMood: (mood: WeatherMood) => void;
  onApplyVegetarianMenu: () => void;
  catalogUnavailable: boolean;
  onRetryCatalog: () => void;
  hasMorePublished: boolean;
  loadingMorePublished: boolean;
  onLoadMorePublished: () => void;
  cachedOfflineRecipeIds: Set<string>;
  downloadedRecipeIds: string[];
  discoverPagination: DiscoverPaginationState;
  todayMenuCalories: number;
  shoppingCount: number;
  onSelectTab: (tab: string) => void;
  onOpenCommandPalette: () => void;
  onOpenCase: () => void;
  onOpenOnboarding: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleDownload: (recipe: Recipe, action?: 'remove' | 'download') => void | Promise<boolean | undefined>;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe, servings?: number) => void;
}

/** Tab Khám phá: Hero, gợi ý theo mùa/âm lịch, tìm kiếm thông minh và lưới công thức có phân trang. */
export const DiscoverTabView: React.FC<DiscoverTabViewProps> = ({
  language,
  authed,
  user,
  publicRecipes,
  filteredRecipes,
  onFilteredResults,
  pantryItems,
  pantryMatchMap,
  cookFromPantryOnly,
  onToggleCookFromPantry,
  onOpenPantry,
  effectiveExcludedAllergens,
  weatherMood,
  onSelectWeatherMood,
  onApplyVegetarianMenu,
  catalogUnavailable,
  onRetryCatalog,
  hasMorePublished,
  loadingMorePublished,
  onLoadMorePublished,
  cachedOfflineRecipeIds,
  downloadedRecipeIds,
  discoverPagination,
  todayMenuCalories,
  shoppingCount,
  onSelectTab,
  onOpenCommandPalette,
  onOpenCase,
  onOpenOnboarding,
  onToggleFavorite,
  onToggleDownload,
  onSelectRecipe,
  onStartCooking,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const targetKcal = Math.max(1200, user.healthProfile.targetDailyCalories || 2000);
  const menuProgressPct = Math.min(100, Math.round((todayMenuCalories / targetKcal) * 100));

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-300">
      {/* Editorial Bento Grid Overview */}
      <section
        aria-label={isEn ? 'Kitchen editorial overview' : 'Tổng quan căn bếp hôm nay'}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* Primary Spanning Hero Tile (8 cols) */}
        <div className="lg:col-span-8 relative rounded-3xl overflow-hidden bg-stone-900 shadow-lg border border-stone-800/80 min-h-[290px] sm:min-h-[340px] flex items-end">
          <img
            src={HERO_FEAST.src}
            srcSet={HERO_FEAST.srcSet}
            sizes="(min-width: 1280px) 840px, 100vw"
            alt={isEn ? 'Vietnamese family dinner table' : 'Mâm cơm gia đình Việt Nam'}
            referrerPolicy="no-referrer"
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center hero-settle"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-stone-950/88 via-stone-950/50 to-stone-950/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent" />

          <div className="relative z-10 p-6 sm:p-8 lg:p-9 flex flex-col justify-end max-w-2xl text-white">
            <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-heading font-semibold tracking-[-0.025em] leading-[1.1]">
              {isEn
                ? 'Home cooking, balanced every day'
                : 'Nấu cơm nhà, đậm đà tình thân'}
            </h1>

            <p className="mt-2.5 text-stone-200 text-xs sm:text-sm lg:text-base leading-relaxed line-clamp-2 sm:line-clamp-none max-w-xl">
              {isEn
                ? 'Explore Vietnamese and world recipes with automatic calorie tracking and one-tap grocery lists.'
                : 'Khám phá công thức món mặn, canh, xào từ 3 miền và thế giới, tính calo tự động và gom danh sách đi chợ trong một chạm.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenCase}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl border border-transparent text-xs sm:text-sm font-semibold shadow-sm transition-colors inline-flex items-center justify-center"
              >
                <span>{t.dailyMenuTitle}</span>
              </button>

              <button
                type="button"
                onClick={onOpenOnboarding}
                className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-sm transition-colors border border-white/25 inline-flex items-center justify-center"
              >
                <span>{isEn ? 'Kitchen Setup (60s)' : 'Thiết lập bếp (60s)'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Companion Bento Column (4 cols: 2 unified-radius opaque tiles) */}
        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {/* Tile 1: Daily Menu & Calorie Progress Ring */}
          <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 p-5 flex items-center justify-between gap-4 shadow-xs">
            <div className="min-w-0 space-y-1.5">
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400 dark:text-stone-500">
                {isEn ? "Today's Kitchen" : 'Mâm cơm hôm nay'}
              </span>
              <p className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50 tabular-nums leading-tight">
                {todayMenuCalories.toLocaleString(isEn ? 'en-US' : 'vi-VN')}{' '}
                <span className="text-xs font-sans font-normal text-stone-500 dark:text-stone-400">
                  / {targetKcal.toLocaleString(isEn ? 'en-US' : 'vi-VN')} kcal
                </span>
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                {isEn
                  ? 'Aligned with your daily energy target.'
                  : 'Bám sát mức năng lượng mục tiêu trong ngày.'}
              </p>
              <button
                type="button"
                onClick={() => onSelectTab('daily-menu')}
                className="pt-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 transition-colors"
              >
                {isEn ? 'Open meal planner' : 'Xem thực đơn hôm nay'}
              </button>
            </div>
            <ProgressRing
              value={menuProgressPct}
              size={68}
              strokeWidth={6}
              tone={menuProgressPct >= 85 ? 'sage' : 'terracotta'}
              label={
                isEn
                  ? `Daily menu covers ${menuProgressPct}% of calorie target`
                  : `Thực đơn hôm nay đạt ${menuProgressPct}% mục tiêu calo`
              }
            />
          </div>

          {/* Tile 2: Quick Command Launcher & Pantry/Shopping Pulse */}
          <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 p-5 flex flex-col justify-between gap-3.5 shadow-xs">
            <div className="space-y-2">
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400 dark:text-stone-500">
                {isEn ? 'Quick Launcher' : 'Truy cập nhanh'}
              </span>
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="w-full h-10 px-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/80 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300 transition-colors"
              >
                <span className="truncate">
                  {isEn ? 'Jump to recipe or tool...' : 'Tìm nhanh món, trang hoặc thao tác...'}
                </span>
                <kbd className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-white dark:bg-stone-900 text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-stone-700">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-center">
              <div className="py-1">
                <span className="block text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {publicRecipes.length}
                </span>
                <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                  {isEn ? 'Recipes' : 'Công thức'}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenPantry}
                className="py-1 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <span className="block text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {pantryItems.length}
                </span>
                <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                  {isEn ? 'Fridge' : 'Tủ lạnh'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('shopping')}
                className="py-1 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <span className="block text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {shoppingCount}
                </span>
                <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                  {isEn ? 'Grocery' : 'Đi chợ'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {catalogUnavailable && (
        <p role="status" className="text-xs text-stone-600 dark:text-stone-300">
          {language === 'en'
            ? 'New dishes are temporarily unavailable. Existing recipes still work.'
            : 'Tạm chưa tải được món mới từ máy chủ. Các công thức hiện có vẫn dùng được.'}
          <button type="button" className="ml-2 min-h-10 underline underline-offset-2" onClick={onRetryCatalog}>
            {language === 'en' ? 'Retry' : 'Thử lại'}
          </button>
        </p>
      )}

      {/* Seasonal, Weather & Vietnamese Lunar Calendar Banner */}
      <SeasonalContextBanner
        activeMood={weatherMood}
        onSelectMood={onSelectWeatherMood}
        onApplyVegetarianMenu={onApplyVegetarianMenu}
        language={language}
      />

      {/* Smart Search & Fridge Ingredients Engine (Public recipes only) */}
      <div data-reveal>
        <SmartSearch
          recipes={publicRecipes}
          onFilteredResults={onFilteredResults}
          language={language}
          canDownloadOffline={authed}
          pantryItems={pantryItems}
          pantryMatchMap={pantryMatchMap}
          cookFromPantryOnly={cookFromPantryOnly}
          onToggleCookFromPantry={onToggleCookFromPantry}
          onOpenPantry={onOpenPantry}
          initialAllergens={effectiveExcludedAllergens}
          initialDislikes={user.dietaryProfile?.dislikedIngredients ?? []}
          initialRegion={user.dietaryProfile?.regionPreference}
          weatherMood={weatherMood}
        />
      </div>

      {/* Recipe Grid + Responsive Pagination (PC & Mobile) */}
      <div ref={discoverPagination.topAnchorRef} className="scroll-mt-24" />
      {filteredRecipes.length > 0 ? (
        <div className="space-y-6">
          <div data-reveal-group className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
            {discoverPagination.pagedRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
                isDownloaded={cachedOfflineRecipeIds.has(recipe.id)}
                isOfflineMarked={downloadedRecipeIds.includes(recipe.id)}
                pantryMatch={pantryMatchMap.get(recipe.id)}
                hasPantryItems={pantryItems.length > 0}
                onToggleFavorite={onToggleFavorite}
                onToggleDownload={onToggleDownload}
                onSelectRecipe={onSelectRecipe}
                onStartCooking={onStartCooking}
                language={language}
              />
            ))}
          </div>
          <PaginationBar
            currentPage={discoverPagination.currentPage}
            totalPages={discoverPagination.totalPages}
            totalItems={filteredRecipes.length}
            pageSize={discoverPagination.pageSize}
            onPageChange={discoverPagination.goToPage}
            language={language}
          />
          {hasMorePublished && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMorePublished}
                onClick={onLoadMorePublished}
                className="h-9 px-4 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-semibold transition-colors disabled:opacity-60"
              >
                {loadingMorePublished
                  ? language === 'en'
                    ? 'Loading more dishes...'
                    : 'Đang tải thêm món...'
                  : language === 'en'
                    ? 'Load more from cloud catalog'
                    : 'Tải thêm món từ kho trực tuyến'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 text-center">
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">
            {t.noResults}
          </h3>
          <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
            Hãy thử gõ nguyên liệu khác hoặc nhấn &quot;Đặt Lại Bộ Lọc&quot; để khám phá thêm món ngon.
          </p>
        </div>
      )}
    </div>
  );
};
