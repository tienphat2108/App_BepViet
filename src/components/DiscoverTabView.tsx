import React from 'react';
import type { Language, PantryItem, Recipe, RecipePantryMatch, User } from '../types';
import type { WeatherMood } from '../utils/vnCalendar';
import { HERO_FEAST } from '../assets/images';
import { getTranslation } from '../utils/i18n';
import { SmartSearch } from './SmartSearch';
import { RecipeCard } from './RecipeCard';
import { PaginationBar } from './PaginationBar';
import { SeasonalContextBanner } from './SeasonalContextBanner';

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
  onOpenCase,
  onOpenOnboarding,
  onToggleFavorite,
  onToggleDownload,
  onSelectRecipe,
  onStartCooking,
}) => {
  const t = getTranslation(language);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-300">
      {/* Visual Editorial Hero */}
      <section className="relative rounded-3xl overflow-hidden bg-stone-900 shadow-lg border border-stone-800/80">
        <div className="relative min-h-[280px] sm:min-h-0 sm:aspect-[21/9] md:aspect-[24/9] w-full flex items-end">
          <img
            src={HERO_FEAST.src}
            srcSet={HERO_FEAST.srcSet}
            sizes="(min-width: 1536px) 1536px, (min-width: 1280px) 1216px, 100vw"
            alt={language === 'en' ? 'Vietnamese family dinner table' : 'Mâm cơm gia đình Việt Nam'}
            referrerPolicy="no-referrer"
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center hero-settle"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-stone-950/85 via-stone-950/45 to-stone-950/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-transparent to-transparent" />

          <div className="relative z-10 p-6 sm:p-10 flex flex-col justify-end max-w-3xl text-white">
            <h1 className="text-2xl sm:text-4xl md:text-5xl font-heading font-semibold tracking-[-0.025em] leading-[1.12]">
              {language === 'en'
                ? 'Home cooking, balanced every day'
                : 'Nấu cơm nhà, đậm đà tình thân'}
            </h1>

            <p className="mt-2.5 text-stone-200 text-xs sm:text-base leading-relaxed line-clamp-2 sm:line-clamp-none max-w-xl">
              {language === 'en'
                ? 'Explore Vietnamese and world recipes with automatic calorie tracking and one-tap grocery lists.'
                : 'Khám phá công thức món mặn, canh, xào từ 3 miền và thế giới, tính calo tự động và gom danh sách đi chợ trong một chạm.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                onClick={onOpenCase}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl border border-transparent text-xs sm:text-sm font-semibold shadow-sm transition-colors inline-flex items-center justify-center"
              >
                <span>{t.dailyMenuTitle}</span>
              </button>

              <button
                onClick={onOpenOnboarding}
                className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-sm transition-colors border border-white/25 inline-flex items-center justify-center gap-2"
              >
                <span>{language === 'vi' ? 'Thiết lập bếp (60s)' : 'Kitchen Setup (60s)'}</span>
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
