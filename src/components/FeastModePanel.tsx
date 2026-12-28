import { timeLabel } from '../utils/mealDbReview';
import React, { useEffect, useMemo, useState } from 'react';
import { Pin, PinOff, RotateCw } from 'lucide-react';
import { localImageSrcSet, resolveLocalImage } from '../assets/images';
import type { Language, PantryItem, Recipe, ShoppingItem } from '../types';
import { formatVnd } from '../utils/i18n';
import {
  buildFeastMenu,
  buildFeastShoppingItems,
  estimateScaledDishCostVnd,
  summarizeFeastMenu,
  swapFeastSlot,
  type FeastSlot,
  type FeastStyle,
} from '../utils/feastPlanner';
import { buildPlanShareUrl, encodeFeastShareParam } from '../utils/planShareUrl';

interface FeastModePanelProps {
  recipes: Recipe[];
  pantryItems: PantryItem[];
  assumeBasicStaples: boolean;
  language: Language;
  initialSharedFeast?: { guestCount: number; recipes: Recipe[] } | null;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onOpenTimeline: (label: string, dishes: Recipe[]) => void;
  onExportShopping: (items: ShoppingItem[], guestCount: number, dishCount: number) => void;
  onShareLinkCopied?: (message: string) => void;
}

const GUEST_PRESETS = [6, 8, 10, 12, 15, 20];
const DISH_COUNTS = [5, 6, 7, 8];

const STYLE_OPTIONS: Array<{ id: FeastStyle; labelVi: string; labelEn: string }> = [
  { id: 'traditional_vn', labelVi: 'Cỗ truyền thống Việt', labelEn: 'Traditional Vietnamese' },
  { id: 'family_weekend', labelVi: 'Tiệc gia đình cuối tuần', labelEn: 'Family weekend' },
  { id: 'vegetarian', labelVi: 'Mâm cỗ chay', labelEn: 'Vegetarian feast' },
  { id: 'international', labelVi: 'Tiệc món quốc tế', labelEn: 'World feast' },
];

function formatFeastSlotLabel(slot: FeastSlot, style: FeastStyle, isEn: boolean): string {
  if (isEn) {
    return style === 'vegetarian' && slot.role === 'main'
      ? slot.labelEn.replace(/main/i, 'vegetarian main')
      : slot.labelEn;
  }
  if (style !== 'vegetarian') return slot.labelVi;
  return slot.labelVi
    .replace(/Món mặn/gi, 'Món chay')
    .replace(/\/\s*mặn/gi, '/ chay')
    .replace(/\bmặn\b/gi, 'chay');
}

export const FeastModePanel: React.FC<FeastModePanelProps> = ({
  recipes,
  pantryItems,
  assumeBasicStaples,
  language,
  initialSharedFeast,
  onSelectRecipe,
  onStartCooking,
  onOpenTimeline,
  onExportShopping,
  onShareLinkCopied,
}) => {
  const isEn = language === 'en';
  const [guestCount, setGuestCount] = useState(() => initialSharedFeast?.guestCount ?? 10);
  const [dishCount, setDishCount] = useState(() =>
    initialSharedFeast ? Math.min(8, Math.max(5, initialSharedFeast.recipes.length)) : 6,
  );
  const [style, setStyle] = useState<FeastStyle>('traditional_vn');
  const [seed, setSeed] = useState(1);
  const [subtractPantry, setSubtractPantry] = useState(true);
  const [slots, setSlots] = useState<FeastSlot[]>(() => {
    if (initialSharedFeast && initialSharedFeast.recipes.length >= 2) {
      return initialSharedFeast.recipes.map((recipe, idx) => ({
        id: `shared-${idx}-${recipe.id}`,
        role: recipe.category === 'canh' ? 'soup' : recipe.category === 'xao' ? 'stir_fry' : recipe.category === 'trang_mieng' ? 'dessert' : 'main',
        labelVi: `Món mâm tiệc ${idx + 1}`,
        labelEn: `Banquet dish ${idx + 1}`,
        recipe,
        pinned: true,
      }));
    }
    return buildFeastMenu(recipes, { guestCount: 10, dishCount: 6, style: 'traditional_vn', seed: 1 }).slots;
  });

  // Đồng bộ mâm tiệc chia sẻ nếu link ?feast=... nạp xong sau lần render đầu.
  useEffect(() => {
    if (!initialSharedFeast || initialSharedFeast.recipes.length < 2) return;
    setGuestCount(initialSharedFeast.guestCount);
    setDishCount(Math.min(8, Math.max(5, initialSharedFeast.recipes.length)));
    setSlots(
      initialSharedFeast.recipes.map((recipe, idx) => ({
        id: `shared-${idx}-${recipe.id}`,
        role: recipe.category === 'canh' ? 'soup' : recipe.category === 'xao' ? 'stir_fry' : recipe.category === 'trang_mieng' ? 'dessert' : 'main',
        labelVi: `Món mâm tiệc ${idx + 1}`,
        labelEn: `Banquet dish ${idx + 1}`,
        recipe,
        pinned: true,
      })),
    );
  }, [initialSharedFeast]);

  // Giữ danh sách mâm luôn đầy đủ nếu danh mục công thức vừa nạp thêm.
  useEffect(() => {
    if (slots.length === 0 && recipes.length > 0) {
      setSlots(buildFeastMenu(recipes, { guestCount, dishCount, style, seed }).slots);
    }
  }, [recipes, slots.length, guestCount, dishCount, style, seed]);

  const summary = useMemo(
    () => summarizeFeastMenu(slots, guestCount, style),
    [slots, guestCount, style],
  );

  const shoppingPreview = useMemo(
    () =>
      buildFeastShoppingItems(slots, guestCount, {
        pantryItems: subtractPantry ? pantryItems : [],
        assumeBasicStaples: subtractPantry ? assumeBasicStaples : false,
      }),
    [slots, guestCount, subtractPantry, pantryItems, assumeBasicStaples],
  );

  const rebuildMenu = (nextDishCount: number, nextStyle: FeastStyle, nextSeed: number, keepPinned = true) => {
    const built = buildFeastMenu(recipes, {
      guestCount,
      dishCount: nextDishCount,
      style: nextStyle,
      seed: nextSeed,
      pinnedSlots: keepPinned ? slots : [],
    });
    setSlots(built.slots);
  };

  const handleChangeDishCount = (count: number) => {
    setDishCount(count);
    rebuildMenu(count, style, seed, true);
  };

  const handleChangeStyle = (nextStyle: FeastStyle) => {
    setStyle(nextStyle);
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    rebuildMenu(dishCount, nextStyle, nextSeed, false);
  };

  const handleReroll = () => {
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    rebuildMenu(dishCount, style, nextSeed, true);
  };

  const handleTogglePin = (slotId: string) => {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, pinned: !s.pinned } : s)));
  };

  const handleSwapSlot = (slotId: string) => {
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    setSlots((prev) => swapFeastSlot(prev, slotId, recipes, style, nextSeed));
  };

  return (
    <div className="space-y-5">
      {/* Control surface: guest count, dish count, feast style */}
      <section
        aria-label={isEn ? 'Feast configuration' : 'Thiết lập mâm tiệc'}
        className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Guest count (6 - 20) */}
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-600 dark:text-stone-400">
                {isEn ? 'Guest count (6 - 20)' : 'Số khách dự tiệc (6 - 20 người)'}
              </span>
              <div className="inline-flex items-center gap-1.5 tabular-nums">
                <button
                  type="button"
                  onClick={() => setGuestCount((v) => Math.max(6, v - 1))}
                  aria-label={isEn ? 'Decrease guests' : 'Giảm số khách'}
                  className="min-w-11 min-h-11 sm:min-w-8 sm:min-h-8 rounded-lg border border-stone-200 dark:border-stone-700 text-sm font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                >
                  -
                </button>
                <span className="min-w-[4.5rem] text-center text-sm font-semibold text-stone-900 dark:text-stone-50">
                  {guestCount} {isEn ? 'guests' : 'người'}
                </span>
                <button
                  type="button"
                  onClick={() => setGuestCount((v) => Math.min(20, v + 1))}
                  aria-label={isEn ? 'Increase guests' : 'Tăng số khách'}
                  className="min-w-11 min-h-11 sm:min-w-8 sm:min-h-8 rounded-lg border border-stone-200 dark:border-stone-700 text-sm font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                >
                  +
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GUEST_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={guestCount === n}
                  onClick={() => setGuestCount(n)}
                  className={`min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    guestCount === n
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {n} {isEn ? 'ppl' : 'người'}
                </button>
              ))}
            </div>
          </div>

          {/* Dish count (5 - 8) */}
          <div className="lg:col-span-3 space-y-2">
            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              {isEn ? 'Courses on table' : 'Số món trên mâm'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DISH_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={dishCount === count}
                  onClick={() => handleChangeDishCount(count)}
                  className={`min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    dishCount === count
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {count} {isEn ? 'dishes' : 'món'}
                </button>
              ))}
            </div>
          </div>

          {/* Style */}
          <div className="lg:col-span-4 space-y-2">
            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              {isEn ? 'Feast style' : 'Phong cách mâm cỗ'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={style === opt.id}
                  onClick={() => handleChangeStyle(opt.id)}
                  className={`min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium transition-colors ${
                    style === opt.id
                      ? 'bg-amber-700 dark:bg-amber-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {isEn ? opt.labelEn : opt.labelVi}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Metrics + primary actions */}
        <div className="pt-4 border-t border-stone-200 dark:border-stone-800 grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
          <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-4 py-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? `Estimated total (${guestCount} guests)` : `Tổng dự toán (${guestCount} người)`}
            </p>
            <p className="mt-1 text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              {formatVnd(summary.totalCostVnd, language)}
            </p>
          </div>

          <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-4 py-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Cost per guest' : 'Chi phí bình quân / người'}
            </p>
            <p className="mt-1 text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              ~{formatVnd(summary.costPerGuestVnd, language)}
            </p>
          </div>

          <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-4 py-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Parallel prep & cook time' : 'Thời gian nấu song song cả mâm'}
            </p>
            <p className="mt-1 text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              {summary.parallelCookMinutes} {isEn ? 'mins' : 'phút'}
              {summary.savedMinutes > 0 && (
                <span className="ml-2 text-xs font-normal text-emerald-700 dark:text-emerald-400">
                  ({isEn ? `saves ${summary.savedMinutes}m` : `tiết kiệm ${summary.savedMinutes}p`})
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={subtractPantry}
              onChange={(e) => setSubtractPantry(e.target.checked)}
              className="rounded border-stone-300 dark:border-stone-600 text-stone-900 focus:ring-amber-600"
            />
            {isEn
              ? `Subtract virtual fridge items (${shoppingPreview.length} items to buy)`
              : `Trừ nguyên liệu sẵn trong Tủ lạnh (${shoppingPreview.length} món cần mua)`}
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReroll}
              className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              {isEn ? 'Shuffle unpinned dishes' : 'Phối lại mâm mới'}
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenTimeline(
                  isEn
                    ? `Feast table (${guestCount} guests, ${slots.length} dishes)`
                    : `Mâm cỗ ${guestCount} người (${slots.length} món)`,
                  slots.map((s) => s.recipe),
                )
              }
              className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              {isEn ? 'Parallel prep timeline' : 'Lịch sơ chế song song'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const encoded = encodeFeastShareParam(slots, guestCount);
                const shareUrl = buildPlanShareUrl(window.location.href, 'feast', encoded);
                try {
                  if (!navigator.clipboard) throw new Error('no-clipboard');
                  await navigator.clipboard.writeText(shareUrl);
                  onShareLinkCopied?.(
                    isEn
                      ? `Copied share link for ${guestCount}-guest feast (${slots.length} dishes).`
                      : `Đã sao chép link mâm tiệc ${guestCount} người (${slots.length} món) để gửi Zalo/Messenger.`,
                  );
                } catch {
                  onShareLinkCopied?.(
                    isEn
                      ? 'Could not copy automatically. Please allow clipboard permission.'
                      : 'Trình duyệt chặn sao chép tự động. Hãy cấp quyền bộ nhớ tạm rồi thử lại.',
                  );
                }
              }}
              className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              {isEn ? 'Copy share link' : 'Sao chép link tiệc'}
            </button>
            <button
              type="button"
              onClick={() => onExportShopping(shoppingPreview, guestCount, slots.length)}
              className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              {isEn
                ? `Add ${shoppingPreview.length} items to Grocery List`
                : `Gom ${shoppingPreview.length} nguyên liệu đi chợ`}
            </button>
          </div>
        </div>
      </section>

      {/* Feast dishes grid */}
      <section aria-label={isEn ? 'Feast dishes' : 'Danh sách món trên mâm tiệc'} className="space-y-3">
        {slots.length < dishCount && (
          <div
            role="status"
            className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200"
          >
            {isEn
              ? `Only ${slots.length} of ${dishCount} requested dishes match "${STYLE_OPTIONS.find((o) => o.id === style)?.labelEn ?? style}" in the current recipe catalog.`
              : `Kho hiện có ${slots.length}/${dishCount} món phù hợp với phong cách "${STYLE_OPTIONS.find((o) => o.id === style)?.labelVi ?? style}" (đã loại các món không khớp tiêu chí).`}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {slots.map((slot) => {
            const dish = slot.recipe;
            const title = isEn ? dish.titleEn || dish.title : dish.title;
            const dishCost = estimateScaledDishCostVnd(dish, guestCount);
            const imgSrc = resolveLocalImage(dish.image);

            return (
              <article
                key={slot.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    {formatFeastSlotLabel(slot, style, isEn)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(slot.id)}
                      aria-pressed={Boolean(slot.pinned)}
                      aria-label={slot.pinned ? (isEn ? 'Unpin dish' : 'Bỏ ghim món') : (isEn ? 'Pin dish' : 'Ghim giữ món')}
                      className={`min-w-11 min-h-11 sm:min-w-8 sm:min-h-8 rounded-lg inline-flex items-center justify-center transition-colors ${
                        slot.pinned
                          ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                          : 'text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      {slot.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwapSlot(slot.id)}
                      aria-label={isEn ? 'Swap dish' : 'Đổi món khác'}
                      className="min-w-11 min-h-11 sm:min-w-8 sm:min-h-8 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <img
                    src={imgSrc}
                    srcSet={localImageSrcSet(dish.image)}
                    sizes="72px"
                    alt={title}
                    loading="lazy"
                    className="w-18 h-18 rounded-xl object-cover shrink-0 bg-stone-100 dark:bg-stone-800"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">
                      {title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                      <span>{guestCount} {isEn ? 'servings' : 'phần'}</span>
                      <span>~{formatVnd(dishCost, language)}</span>
                      <span>{timeLabel(dish, isEn)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectRecipe(dish)}
                    className="text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 font-medium transition-colors"
                  >
                    {isEn ? 'View recipe' : 'Xem công thức'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCooking(dish)}
                    className="text-stone-900 dark:text-stone-100 font-semibold hover:underline transition-colors"
                  >
                    {isEn ? 'Cook now' : 'Vào bếp'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
