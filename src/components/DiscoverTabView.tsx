import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GripHorizontal, Search, X } from 'lucide-react';
import type { Language, PantryItem, Recipe, RecipePantryMatch, User } from '../types';
import type { WeatherMood } from '../utils/vnCalendar';
import { HERO_FEAST } from '../assets/images';
import { getTranslation } from '../utils/i18n';
import { MAX_COMPARE_RECIPES, toggleCompareRecipeId } from '../utils/recipeCompare';
import { useDiscoverPagination } from '../hooks/useDiscoverPagination';
import { SmartSearch } from './SmartSearch';
import { RecipeCard } from './RecipeCard';
import { PaginationBar } from './PaginationBar';
import { SeasonalContextBanner } from './SeasonalContextBanner';
import { ProgressRing } from './ui/ProgressRing';

const RecipeCompareModal = React.lazy(() =>
  import('./RecipeCompareModal').then((m) => ({ default: m.RecipeCompareModal })),
);

function sameRecipeList(a: Recipe[], b: Recipe[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

interface DiscoverTabViewProps {
  language: Language;
  authed: boolean;
  user: User;
  publicRecipes: Recipe[];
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
  todayLoggedCalories: number;
  todayLoggedCount: number;
  shoppingCount: number;
  onSelectTab: (tab: string) => void;
  onOpenCommandPalette: () => void;
  onOpenWorldAtlas: () => void;
  onOpenHandbook?: () => void;
  onOpenCase: () => void;
  onOpenOnboarding: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleDownload: (recipe: Recipe, action?: 'remove' | 'download') => void | Promise<boolean | undefined>;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe, servings?: number) => void;
  onRepairRecipeImage?: (recipe: Recipe, force?: boolean) => Promise<string | null>;
  recentRecipeIds?: string[];
  onClearRecentRecipes?: () => void;
}

/** Tab Khám phá: Hero, gợi ý theo mùa/âm lịch, tìm kiếm thông minh và lưới công thức có phân trang. */
export const DiscoverTabView: React.FC<DiscoverTabViewProps> = React.memo(({
  language,
  authed,
  user,
  publicRecipes,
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
  todayLoggedCalories,
  todayLoggedCount,
  shoppingCount,
  onSelectTab,
  onOpenCommandPalette,
  onOpenWorldAtlas,
  onOpenHandbook,
  onOpenCase,
  onOpenOnboarding,
  onToggleFavorite,
  onToggleDownload,
  onSelectRecipe,
  onStartCooking,
  onRepairRecipeImage,
  recentRecipeIds = [],
  onClearRecentRecipes,
}) => {
  const [filteredRecipes, setFilteredRecipes] = useState<Recipe[]>(publicRecipes);
  const handleFilteredResults = useCallback((next: Recipe[]) => {
    startTransition(() => {
      setFilteredRecipes((prev) => (sameRecipeList(prev, next) ? prev : next));
    });
  }, []);
  const discoverPagination = useDiscoverPagination(filteredRecipes);
  const t = getTranslation(language);
  const isEn = language === 'en';
  const targetKcal = Math.max(1200, user.healthProfile.targetDailyCalories || 2000);
  const rawIntakePct = Math.round((todayLoggedCalories / targetKcal) * 100);
  const intakeProgressPct = Math.min(100, Math.max(0, rawIntakePct));
  const remainingKcal = targetKcal - todayLoggedCalories;
  const intakeTone: 'neutral' | 'sage' | 'terracotta' =
    todayLoggedCount === 0
      ? 'neutral'
      : rawIntakePct >= 80 && rawIntakePct <= 110
        ? 'sage'
        : 'terracotta';
  const [compareIds, setCompareIds] = useState<string[]>([]);
  // WebKit có thể tải ảnh dự phòng trước khi React gắn <picture> vào trang.
  const [phoneHero, setPhoneHero] = useState(() => window.matchMedia('(max-width: 480px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 480px)');
    const update = () => setPhoneHero(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [comparePos, setComparePos] = useState<{ x: number; y: number; width: number } | null>(null);
  const [draggingCompare, setDraggingCompare] = useState(false);
  const compareBarRef = useRef<HTMLDivElement | null>(null);
  const compareDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (compareIds.length === 0) setComparePos(null);
  }, [compareIds.length]);

  useEffect(() => {
    if (!comparePos) return;
    const onResize = () => {
      const el = compareBarRef.current;
      const w = el ? el.offsetWidth : comparePos.width;
      const h = el ? el.offsetHeight : 56;
      setComparePos((prev) =>
        prev
          ? {
              x: Math.max(8, Math.min(prev.x, window.innerWidth - w - 8)),
              y: Math.max(8, Math.min(prev.y, window.innerHeight - h - 8)),
              width: Math.min(prev.width, window.innerWidth - 16),
            }
          : null,
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [comparePos !== null]);

  const handleComparePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const el = compareBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    compareDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      width: Math.min(rect.width, 680, window.innerWidth - 16),
      height: rect.height,
      moved: false,
    };
  };

  const handleComparePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = compareDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    setDraggingCompare(true);
    const maxX = Math.max(8, window.innerWidth - drag.width - 8);
    const maxY = Math.max(8, window.innerHeight - drag.height - 8);
    setComparePos({
      x: Math.max(8, Math.min(drag.originX + dx, maxX)),
      y: Math.max(8, Math.min(drag.originY + dy, maxY)),
      width: drag.width,
    });
  };

  const handleComparePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = compareDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    compareDragRef.current = null;
    setDraggingCompare(false);
  };

  const favoriteIdSet = useMemo(() => new Set(user.favoriteRecipeIds), [user.favoriteRecipeIds]);
  const downloadedIdSet = useMemo(() => new Set(downloadedRecipeIds), [downloadedRecipeIds]);
  const compareIdSet = useMemo(() => new Set(compareIds), [compareIds]);

  const comparedRecipes = useMemo(() => {
    if (compareIds.length === 0) return [];
    const byId = new Map(publicRecipes.map((r) => [r.id, r]));
    return compareIds.map((id) => byId.get(id)).filter((r): r is Recipe => Boolean(r));
  }, [compareIds, publicRecipes]);

  const recentRecipes = useMemo(() => {
    if (recentRecipeIds.length === 0) return [];
    const byId = new Map(publicRecipes.map((r) => [r.id, r]));
    return recentRecipeIds.map((id) => byId.get(id)).filter((r): r is Recipe => Boolean(r));
  }, [recentRecipeIds, publicRecipes]);

  const handleToggleCompare = useCallback((recipeId: string) => {
    setCompareIds((prev) => toggleCompareRecipeId(prev, recipeId).nextIds);
  }, []);

  return (
    <div className="space-y-8 max-lg:[&_button]:min-h-[44px] max-lg:[&_button]:min-w-[44px]">
      {/* Editorial Bento Grid Overview */}
      <section
        aria-label={isEn ? 'Kitchen editorial overview' : 'Tổng quan căn bếp hôm nay'}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* Primary Spanning Hero Tile (8 cols) */}
        <div className="lg:col-span-8 relative rounded-3xl overflow-hidden bg-stone-900 shadow-lg border border-stone-800/80 min-h-[232px] sm:min-h-[300px] flex items-end">
          <img
            src={phoneHero ? '/images/dishes/hero-feast-768w.webp' : HERO_FEAST.src}
            srcSet={phoneHero ? undefined : HERO_FEAST.srcSet}
            sizes="(min-width: 1280px) 840px, 100vw"
            alt={isEn ? 'Vietnamese family dinner table' : 'Mâm cơm gia đình Việt Nam'}
            referrerPolicy="no-referrer"
            fetchPriority="high"
            decoding="sync"
            className="absolute inset-0 w-full h-full object-cover object-center hero-settle"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-stone-950/88 via-stone-950/50 to-stone-950/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent" />

          <div className="relative z-10 w-full p-5 sm:p-8 lg:p-9 flex flex-col justify-end max-w-2xl text-white">
            <h1 className="text-[26px] text-balance sm:text-4xl lg:text-[42px] font-heading font-semibold tracking-[-0.025em] leading-[1.1]">
              {isEn
                ? 'Home cooking, balanced every day'
                : 'Nấu cơm nhà, đậm đà tình thân'}
            </h1>

            <p className="mt-2.5 hidden sm:block text-stone-100 text-sm lg:text-base leading-relaxed max-w-xl">
              {isEn
                ? 'Explore Vietnamese and world recipes with automatic calorie tracking and one-tap grocery lists.'
                : 'Khám phá công thức món mặn, canh, xào từ 3 miền và thế giới, tính calo tự động và gom danh sách đi chợ trong một chạm.'}
            </p>

            <button type="button" className="mt-4 flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 text-sm font-medium text-stone-700 active:bg-stone-100 lg:hidden"
              onClick={() => {
                const input = document.getElementById('discover-recipe-search');
                input?.focus({ preventScroll: true });
                input?.scrollIntoView({ block: 'start', behavior: 'instant' });
              }}>
              <Search aria-hidden="true" className="size-5 shrink-0" />
              {isEn ? 'Search recipes or ingredients' : 'Tìm món hoặc nguyên liệu'}
            </button>
            <div className="mt-3 sm:mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenCase}
                className="min-h-11 px-3 sm:px-5 py-2.5 bg-amber-700 hover:bg-amber-800 text-white rounded-xl border border-transparent text-sm font-semibold shadow-sm transition-colors inline-flex items-center justify-center"
              >
                <span>{isEn ? 'Suggest a dish' : 'Gợi ý món'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenOnboarding}
                className="min-h-11 px-3 sm:px-4 py-2.5 bg-stone-950/60 sm:bg-stone-950/45 hover:bg-white/25 text-white rounded-xl text-sm font-semibold sm:backdrop-blur-sm transition-colors border border-white/25 inline-flex items-center justify-center"
              >
                <span>{user.dietaryProfile ? (isEn ? 'Edit kitchen' : 'Sửa hồ sơ bếp') : (isEn ? 'Kitchen setup' : 'Thiết lập bếp')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Companion Bento Column (4 cols: 2 unified-radius opaque tiles) */}
        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {/* Tile 1: Real Today's Calorie Intake Progress Ring */}
          <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 p-5 max-[360px]:pl-3 max-[360px]:pr-16 flex items-center justify-between gap-4 max-[360px]:gap-2 shadow-xs">
            <div className="min-w-0 space-y-1.5">
              <span className="block text-xs font-bold uppercase tracking-[0.08em] text-stone-600 dark:text-stone-300">
                {isEn ? "Today's Kitchen" : 'Mâm cơm hôm nay'}
              </span>
              <p className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50 tabular-nums leading-tight">
                {todayLoggedCalories.toLocaleString(isEn ? 'en-US' : 'vi-VN')}{' '}
                <span className="text-xs font-sans font-normal text-stone-500 dark:text-stone-400">
                  / {targetKcal.toLocaleString(isEn ? 'en-US' : 'vi-VN')} kcal
                </span>
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                {todayLoggedCount === 0
                  ? isEn
                    ? 'No meals logged today yet.'
                    : 'Chưa ghi bữa ăn nào hôm nay.'
                  : remainingKcal < 0
                    ? isEn
                      ? `${todayLoggedCount} logged · ${Math.abs(remainingKcal).toLocaleString('en-US')} kcal over target.`
                      : `Đã ghi ${todayLoggedCount} món · vượt ${Math.abs(remainingKcal).toLocaleString('vi-VN')} kcal mục tiêu.`
                    : rawIntakePct >= 80
                      ? isEn
                        ? `${todayLoggedCount} logged · on track for today.`
                        : `Đã ghi ${todayLoggedCount} món · bám sát mục tiêu ngày.`
                      : isEn
                        ? `${todayLoggedCount} logged · ${remainingKcal.toLocaleString('en-US')} kcal left.`
                        : `Đã ghi ${todayLoggedCount} món · còn ${remainingKcal.toLocaleString('vi-VN')} kcal.`}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <button
                  type="button"
                  onClick={() => onSelectTab('nutrition')}
                  className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 transition-colors"
                >
                  {todayLoggedCount === 0
                    ? isEn ? 'Log today meal' : 'Ghi bữa ăn hôm nay'
                    : isEn ? 'Update food log' : 'Cập nhật nhật ký'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab('daily-menu')}
                  className="text-xs font-medium text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:underline underline-offset-4 transition-colors"
                >
                  {isEn ? 'Meal plan' : 'Xem thực đơn'}
                </button>
              </div>
            </div>
            <ProgressRing
              value={intakeProgressPct}
              centerText={`${rawIntakePct}%`}
              size={68}
              strokeWidth={6}
              tone={intakeTone}
              label={
                isEn
                  ? `Today logged intake is ${rawIntakePct}% of calorie target`
                  : `Hôm nay đã nạp ${rawIntakePct}% mục tiêu calo`
              }
            />
          </div>

          {/* Tile 2: Quick Command Launcher & Pantry/Shopping Pulse */}
          <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 p-5 flex flex-col justify-between gap-3.5 shadow-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-stone-600 dark:text-stone-300">
                  {isEn ? 'Quick Launcher' : 'Truy cập nhanh'}
                </span>
                {onOpenHandbook && (
                  <button
                    type="button"
                    onClick={onOpenHandbook}
                    className="text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline"
                  >
                    {isEn ? 'Handbook & Converter' : 'Sổ tay quy đổi'}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="w-full h-11 px-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/80 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 text-sm text-stone-600 dark:text-stone-300 transition-colors"
              >
                <span className="truncate">
                  {isEn ? 'Jump to recipe or tool...' : 'Tìm nhanh món, trang hoặc thao tác...'}
                </span>
                <kbd className="hidden lg:inline shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-white dark:bg-stone-900 text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-stone-700">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-center">
              <button
                type="button"
                onClick={onOpenWorldAtlas}
                title={isEn ? 'Open World Food Atlas' : 'Mở Bản đồ & Hộ chiếu ẩm thực thế giới'}
                className="py-1 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <span className="block text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {publicRecipes.length}
                </span>
                <span className="block text-xs text-amber-700 dark:text-amber-400 font-medium">
                  {isEn ? 'World Atlas' : 'Bản đồ món'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenPantry}
                className="py-1 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <span className="block text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {pantryItems.length}
                </span>
                <span className="block text-xs text-stone-500 dark:text-stone-400">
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
                <span className="block text-xs text-stone-500 dark:text-stone-400">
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
      <div>
        <SmartSearch
          recipes={publicRecipes}
          onFilteredResults={handleFilteredResults}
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
      {recentRecipes.length > 0 && (
        <div
          role="region"
          aria-label={isEn ? 'Recently viewed dishes' : 'Món vừa xem gần đây'}
          className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white/80 dark:bg-stone-900/70 px-3.5 py-2"
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400 mr-1 shrink-0">
            {isEn ? 'Recently viewed' : 'Vừa xem gần đây'}
          </span>
          {recentRecipes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRecipe(r)}
              className="max-w-[200px] truncate px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-stone-200/80 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:text-amber-800 dark:hover:text-amber-300 transition-colors"
            >
              {isEn && r.titleEn ? r.titleEn : r.title}
            </button>
          ))}
          {onClearRecentRecipes && (
            <button
              type="button"
              onClick={onClearRecentRecipes}
              className="ml-auto text-[11px] font-semibold text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors shrink-0"
            >
              {isEn ? 'Clear' : 'Xóa'}
            </button>
          )}
        </div>
      )}
      {comparedRecipes.length > 0 && (
        <div
          ref={compareBarRef}
          role="region"
          aria-label={isEn ? 'Selected dishes for comparison' : 'Danh sách món đang chọn so sánh'}
          onPointerDown={handleComparePointerDown}
          onPointerMove={handleComparePointerMove}
          onPointerUp={handleComparePointerEnd}
          onPointerCancel={handleComparePointerEnd}
          onDoubleClick={(e) => {
            if (!(e.target as HTMLElement).closest('button')) setComparePos(null);
          }}
          title={
            isEn
              ? 'Drag to move anywhere · Double-click to snap back'
              : 'Giữ kéo để di chuyển tùy ý · Nhấp đúp để đưa về vị trí cũ'
          }
          style={
            comparePos
              ? { left: comparePos.x, top: comparePos.y, width: comparePos.width }
              : undefined
          }
          className={`${
            comparePos
              ? 'fixed z-30 shadow-2xl'
              : `sticky ${authed ? 'top-[64px]' : 'top-[98px]'} z-20 w-full shadow-lg`
          } rounded-2xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border border-stone-800 dark:border-stone-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 touch-none select-none ${
            draggingCompare ? 'cursor-grabbing ring-2 ring-amber-500/60' : 'cursor-grab'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              aria-hidden="true"
              className="inline-flex items-center justify-center w-6 h-6 rounded-md text-white/55 dark:text-stone-900/55 shrink-0"
            >
              <GripHorizontal className="w-4 h-4" />
            </span>
            {comparedRecipes.map((r) => (
              <span
                key={r.id}
                className="inline-flex items-center gap-1.5 max-w-[180px] px-2.5 py-1 rounded-lg bg-white/10 dark:bg-stone-900/10 text-xs font-medium"
              >
                <span className="truncate">{isEn && r.titleEn ? r.titleEn : r.title}</span>
                <button
                  type="button"
                  onClick={() => handleToggleCompare(r.id)}
                  aria-label={isEn ? `Remove ${r.title}` : `Bỏ ${r.title}`}
                  className="opacity-70 hover:opacity-100 shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {comparedRecipes.length < 2 && (
              <span className="text-xs opacity-75">
                {isEn ? 'Pick 1 more dish to compare' : 'Chọn thêm ít nhất 1 món để so sánh'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCompareIds([]);
                setIsCompareOpen(false);
              }}
              className="h-8 px-2.5 rounded-lg text-xs font-medium opacity-80 hover:opacity-100 transition-opacity"
            >
              {isEn ? 'Clear' : 'Xóa'}
            </button>
            <button
              type="button"
              disabled={comparedRecipes.length < 2}
              onClick={() => setIsCompareOpen(true)}
              className="h-8 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold tabular-nums disabled:opacity-40 transition-colors"
            >
              {isEn
                ? `Compare (${comparedRecipes.length}/${MAX_COMPARE_RECIPES})`
                : `So sánh ngay (${comparedRecipes.length}/${MAX_COMPARE_RECIPES})`}
            </button>
          </div>
        </div>
      )}

      {filteredRecipes.length > 0 ? (
        <div className="space-y-6">
          <div data-reveal-group className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
            {discoverPagination.pagedRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                isFavorite={favoriteIdSet.has(recipe.id)}
                isDownloaded={cachedOfflineRecipeIds.has(recipe.id)}
                isOfflineMarked={downloadedIdSet.has(recipe.id)}
                isCompared={compareIdSet.has(recipe.id)}
                pantryMatch={pantryMatchMap.get(recipe.id)}
                hasPantryItems={pantryItems.length > 0}
                onToggleFavorite={onToggleFavorite}
                onToggleDownload={onToggleDownload}
                onToggleCompare={handleToggleCompare}
                onSelectRecipe={onSelectRecipe}
                onStartCooking={onStartCooking}
                onRepairImage={onRepairRecipeImage}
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

      {isCompareOpen && comparedRecipes.length > 0 && (
        <React.Suspense fallback={null}>
          <RecipeCompareModal
            open={isCompareOpen}
            recipes={comparedRecipes}
            pantryMatchMap={pantryMatchMap}
            hasPantryItems={pantryItems.length > 0}
            language={language}
            onRemoveRecipe={(id) => {
              const next = compareIds.filter((item) => item !== id);
              setCompareIds(next);
              if (next.length === 0) setIsCompareOpen(false);
            }}
            onSelectRecipe={onSelectRecipe}
            onStartCooking={onStartCooking}
            onClose={() => setIsCompareOpen(false)}
          />
        </React.Suspense>
      )}
    </div>
  );
});
DiscoverTabView.displayName = 'DiscoverTabView';
