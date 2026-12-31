import { handleRecipeImageError, resolveLocalImage } from '../assets/images';
import React, { useMemo, useRef, useState } from 'react';
import { CustomSelect } from './ui/CustomSelect';
import {
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import type { AisleType, Language, PantryItem, PantryZone, Recipe, RecipePantryMatch, ShoppingItem } from '../types';
import { PantryScannerPanel } from './PantryScannerPanel';
import {
  QUICK_PANTRY_PRESETS,
  addDaysToIsoDate,
  extendExpiryDate,
  countExpiringPantryItems,
  defaultExpiryDaysForAisle,
  defaultZoneForAisle,
  getExpiryStatus,
  getRescueRecipesForExpiringItems,
  type QuickPantryPreset,
} from '../utils/pantry';
import { classifyIngredientAisle, normalizeIngredientName, validShoppingQuantity } from '../utils/shopping';
import { leftoverIdeas } from '../services/kitchenStories';

interface PantrySectionProps {
  items: PantryItem[];
  assumeBasicStaples: boolean;
  onToggleAssumeBasicStaples: (next: boolean) => void;
  onAddItems: (items: PantryItem[]) => void;
  onRecordReceiptSpend?: (items: ShoppingItem[]) => void;
  onUpdateItem: (id: string, patch: Partial<PantryItem>) => void;
  onDeleteItem: (id: string) => void;
  onRestockToShopping?: (item: PantryItem) => void;
  onClearExpired: () => void;
  onCookFromPantry: () => void;
  recipes?: Recipe[];
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  onSelectRecipe?: (recipe: Recipe) => void;
  onStartCooking?: (recipe: Recipe) => void;
  language: Language;
  suggestedNames?: string[];
}

type ZoneFilter = 'all' | PantryZone | 'expiring' | 'expired';

export const PantrySection: React.FC<PantrySectionProps> = ({
  items,
  assumeBasicStaples,
  onToggleAssumeBasicStaples,
  onAddItems,
  onRecordReceiptSpend,
  onUpdateItem,
  onDeleteItem,
  onRestockToShopping,
  onClearExpired,
  onCookFromPantry,
  recipes = [],
  pantryMatchMap,
  onSelectRecipe,
  onStartCooking,
  language,
  suggestedNames = [],
}) => {
  const isEn = language === 'en';

  const [inputName, setInputName] = useState('');
  const [inputQuantity, setInputQuantity] = useState(() => (isEn ? '1 portion' : '1 phần'));
  const [inputAisle, setInputAisle] = useState<AisleType>('vegetable');
  const [aisleManuallySet, setAisleManuallySet] = useState(false);
  const [inputZone, setInputZone] = useState<PantryZone>('fridge');
  const [inputExpiresAt, setInputExpiresAt] = useState<string>('');
  const [addQuantityError, setAddQuantityError] = useState<string | null>(null);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [qtyEditError, setQtyEditError] = useState<{ id: string; message: string } | null>(null);
  const skipBlurCommitRef = useRef<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [quickAisle, setQuickAisle] = useState<AisleType | 'all'>('all');
  const [showQuickAdd, setShowQuickAdd] = useState(items.length === 0);

  const alerts = useMemo(() => countExpiringPantryItems(items), [items]);
  const cleanAddQuantity = inputQuantity.trim() || (isEn ? '1 portion' : '1 phần');
  const addQuantityValid = validShoppingQuantity(cleanAddQuantity);
  const activeZoneFilter: ZoneFilter =
    (zoneFilter === 'expired' && alerts.expired === 0) ||
    (zoneFilter === 'expiring' && alerts.soon === 0)
      ? 'all'
      : zoneFilter;
  const rescuePlan = useMemo(
    () =>
      pantryMatchMap && recipes.length > 0
        ? getRescueRecipesForExpiringItems(recipes, items, pantryMatchMap, { maxDays: 3, limit: 3 })
        : { expiringItems: [], suggestions: [] },
    [recipes, items, pantryMatchMap],
  );
  const leftoverSuggestions = useMemo(
    () => (recipes.length > 0 ? leftoverIdeas(items, recipes) : []),
    [items, recipes],
  );

  const existingNames = useMemo(
    () => new Set(items.map((item) => normalizeIngredientName(item.name))),
    [items],
  );

  const aisleLabels: Record<AisleType, { vi: string; en: string }> = {
    meat: { vi: 'Thịt & Trứng', en: 'Meat & Eggs' },
    seafood: { vi: 'Cá & Hải Sản', en: 'Seafood' },
    vegetable: { vi: 'Rau Củ Tươi', en: 'Vegetables' },
    spice: { vi: 'Gia Vị & Nước Mắm', en: 'Spices & Sauces' },
    pantry: { vi: 'Đồ Khô & Lương Thực', en: 'Pantry & Grains' },
  };

  const zoneLabels: Record<PantryZone, { vi: string; en: string }> = {
    fridge: { vi: 'Ngăn mát', en: 'Fridge' },
    freezer: { vi: 'Ngăn đông', en: 'Freezer' },
    pantry: { vi: 'Tủ khô', en: 'Dry Pantry' },
  };

  const datalistNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const preset of QUICK_PANTRY_PRESETS) {
      map.set(normalizeIngredientName(preset.name), isEn ? preset.nameEn : preset.name);
    }
    for (const name of suggestedNames) {
      const clean = name.trim();
      if (!clean) continue;
      const key = normalizeIngredientName(clean);
      if (!map.has(key)) map.set(key, clean);
    }
    return Array.from(map.values()).slice(0, 120);
  }, [suggestedNames, isEn]);

  const handleNameChange = (nextName: string) => {
    setInputName(nextName);
    if (!nextName.trim()) {
      setAisleManuallySet(false);
      return;
    }
    if (!aisleManuallySet) {
      const detected = classifyIngredientAisle(nextName, 'vegetable');
      setInputAisle(detected);
      setInputZone(defaultZoneForAisle(detected));
    }
  };

  const handleAisleChange = (nextAisle: AisleType) => {
    setInputAisle(nextAisle);
    setInputZone(defaultZoneForAisle(nextAisle));
    setAisleManuallySet(true);
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputName.trim();
    if (!clean) return;
    if (!addQuantityValid) {
      setAddQuantityError(
        isEn
          ? 'Invalid quantity. Use a positive amount (e.g. 500 g, 1.5 kg, 2 bunches).'
          : 'Số lượng không hợp lệ. Hãy nhập số dương (vd: 500 g, 1.5 kg, 2 bó).',
      );
      return;
    }
    setAddQuantityError(null);
    const resolvedAisle = aisleManuallySet ? inputAisle : classifyIngredientAisle(clean, inputAisle);
    const defaultDays = defaultExpiryDaysForAisle(resolvedAisle);
    const newItem: PantryItem = {
      id: `pantry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      quantity: cleanAddQuantity,
      aisle: resolvedAisle,
      zone: inputZone,
      expiresAt: inputExpiresAt.trim() || (defaultDays ? addDaysToIsoDate(defaultDays) : undefined),
      addedAt: new Date().toISOString(),
    };
    onAddItems([newItem]);
    setInputName('');
    setInputQuantity(isEn ? '1 portion' : '1 phần');
    setInputExpiresAt('');
    setAisleManuallySet(false);
  };

  const handleInlineQuantityChange = (item: PantryItem, nextValue: string) => {
    // Only hold the draft while typing; commit valid values on Enter/blur so intermediate keystrokes never overwrite stock.
    setQtyDrafts((prev) => ({ ...prev, [item.id]: nextValue }));
    if (qtyEditError?.id === item.id) setQtyEditError(null);
  };

  const handleInlineQuantityCommit = (item: PantryItem) => {
    const draft = qtyDrafts[item.id];
    if (draft === undefined) return;
    const trimmed = draft.trim();
    if (trimmed && validShoppingQuantity(trimmed)) {
      if (trimmed !== item.quantity) {
        onUpdateItem(item.id, { quantity: trimmed });
      }
      if (qtyEditError?.id === item.id) setQtyEditError(null);
    } else {
      setQtyEditError({
        id: item.id,
        message: isEn
          ? `Invalid quantity for "${item.name}". Restored "${item.quantity}".`
          : `Số lượng "${item.name}" không hợp lệ. Đã giữ nguyên "${item.quantity}".`,
      });
    }
    setQtyDrafts((prev) => {
      if (!(item.id in prev)) return prev;
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
  };

  const handleQuickAddPreset = (preset: QuickPantryPreset) => {
    const days = preset.defaultDays ?? defaultExpiryDaysForAisle(preset.aisle);
    const newItem: PantryItem = {
      id: `pantry-quick-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: preset.name,
      nameEn: preset.nameEn,
      quantity: preset.defaultQuantity,
      aisle: preset.aisle,
      zone: preset.zone,
      expiresAt: days ? addDaysToIsoDate(days) : undefined,
      addedAt: new Date().toISOString(),
    };
    onAddItems([newItem]);
  };

  const filteredItems = useMemo(() => {
    const list = items.filter((item) => {
      if (activeZoneFilter === 'all') return true;
      if (activeZoneFilter === 'expired') {
        return getExpiryStatus(item.expiresAt).state === 'expired';
      }
      if (activeZoneFilter === 'expiring') {
        return getExpiryStatus(item.expiresAt).state === 'soon';
      }
      return item.zone === activeZoneFilter;
    });

    // Sap xep do da het han / sap het han len dau de de xu ly.
    return [...list].sort((a, b) => {
      const sa = getExpiryStatus(a.expiresAt);
      const sb = getExpiryStatus(b.expiresAt);
      const rank = (s: typeof sa.state) => (s === 'expired' ? 0 : s === 'soon' ? 1 : s === 'fresh' ? 2 : 3);
      if (rank(sa.state) !== rank(sb.state)) return rank(sa.state) - rank(sb.state);
      if (sa.daysLeft !== null && sb.daysLeft !== null && sa.daysLeft !== sb.daysLeft) {
        return sa.daysLeft - sb.daysLeft;
      }
      return b.addedAt.localeCompare(a.addedAt);
    });
  }, [items, activeZoneFilter]);

  const quickPresets = useMemo(
    () =>
      quickAisle === 'all'
        ? QUICK_PANTRY_PRESETS
        : QUICK_PANTRY_PRESETS.filter((preset) => preset.aisle === quickAisle),
    [quickAisle],
  );

  const renderExpiryBadge = (expiresAt?: string) => {
    const { state, daysLeft } = getExpiryStatus(expiresAt);
    if (state === 'none' || daysLeft === null) return null;
    if (state === 'expired') {
      const overdue = Math.abs(daysLeft);
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
          {isEn ? `Expired ${overdue}d ago` : `Quá hạn ${overdue} ngày`}
        </span>
      );
    }
    if (state === 'soon') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          {daysLeft === 0
            ? isEn
              ? 'Expires today'
              : 'Hết hạn hôm nay'
            : isEn
              ? `${daysLeft}d left`
              : `Còn ${daysLeft} ngày`}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300">
        {isEn ? `${daysLeft}d left` : `Còn ${daysLeft} ngày`}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <PantryScannerPanel
        language={language}
        onImportPantryItems={onAddItems}
        onRecordReceiptSpend={onRecordReceiptSpend}
      />

      {/* Leftover Transformation Ideas */}
      {leftoverSuggestions.length > 0 && (
        <section
          aria-label={isEn ? 'Leftover transformation ideas' : 'Biến tấu đồ dư tối qua'}
          className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-3"
        >
          <div>
            <h3 className="font-heading font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100">
              {isEn ? 'Transform last night leftovers' : 'Biến tấu đồ dư thành bữa mới'}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? 'Fresh recipes matched from your kitchen catalog for saved leftovers.'
                : 'Gợi ý món mới từ danh mục phù hợp hồ sơ bếp cho phần đồ dư đang trữ.'}
            </p>
          </div>
          <div className="space-y-3">
            {leftoverSuggestions.map(({ item, recipes: matched }) => (
              <div key={item.id} className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-stone-800 dark:text-stone-200">
                  <span>{isEn && item.nameEn ? item.nameEn : item.name}</span>
                  <span className="text-[11px] font-normal text-stone-500 dark:text-stone-400">({item.quantity})</span>
                  {renderExpiryBadge(item.expiresAt)}
                </div>
                {matched.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {matched.map((recipe) => {
                    const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
                    return (
                      <div
                        key={`${item.id}-${recipe.id}`}
                        className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/50 p-2.5 flex items-center gap-2.5"
                      >
                        <img
                          src={resolveLocalImage(recipe.image)}
                          alt={title}
                          loading="lazy"
                          onError={(e) => handleRecipeImageError(e, recipe)}
                          className="w-12 h-12 rounded-lg object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => onSelectRecipe?.(recipe)}
                            className="text-left text-xs font-semibold text-stone-900 dark:text-stone-100 hover:underline line-clamp-1 block w-full"
                          >
                            {title}
                          </button>
                          {onStartCooking && (
                            <button
                              type="button"
                              onClick={() => onStartCooking(recipe)}
                              className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              {isEn ? 'Cook now' : 'Nấu ngay'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                ) : (
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {isEn
                      ? 'No matching transformation recipe in your filtered catalog yet. Reheat safely or enjoy as a side.'
                      : 'Chưa có món biến tấu khớp hồ sơ bếp cho lô đồ dư này. Bạn có thể hâm nóng dùng sớm trong hạn.'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Rescue Expiring Food Banner (<= 3 days) */}
      {rescuePlan.expiringItems.length > 0 && (
        <div className="rounded-2xl border border-amber-300/90 dark:border-amber-800 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white dark:from-amber-950/40 dark:via-stone-900 dark:to-stone-900 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-heading font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                {isEn
                  ? `Cook Now: ${rescuePlan.expiringItems.length} ingredient${rescuePlan.expiringItems.length > 1 ? 's' : ''} expiring within 3 days`
                  : `Giải cứu thực phẩm sắp hết hạn (${rescuePlan.expiringItems.length} món ≤ 3 ngày)`}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                {isEn
                  ? 'Prioritize recipes below to use these ingredients before they spoil.'
                  : 'Ưu tiên nấu các món bên dưới để tận dụng nguyên liệu sắp hỏng, tránh lãng phí.'}
              </p>
            </div>

            <button
              type="button"
              onClick={onCookFromPantry}
              className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center shadow-xs transition-colors shrink-0"
            >
              {isEn ? 'See all matching dishes' : 'Xem tất cả món khớp'}
            </button>
          </div>

          {/* Urgent ingredient chips */}
          <div className="flex flex-wrap gap-1.5">
            {rescuePlan.expiringItems.map(({ item, daysLeft }) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-800/80 text-stone-800 dark:text-stone-200"
              >
                <span>{isEn && item.nameEn ? item.nameEn : item.name}</span>
                <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                  {daysLeft === 0
                    ? isEn
                      ? 'Today'
                      : 'Hôm nay'
                    : isEn
                      ? `${daysLeft}d left`
                      : `Còn ${daysLeft} ngày`}
                </span>
              </span>
            ))}
          </div>

          {/* Top Rescue Recipe Cards inline */}
          {rescuePlan.suggestions.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {rescuePlan.suggestions.map(({ recipe, match, rescuedItems }) => {
                const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
                const rescuedLabel = rescuedItems
                  .map((r) => (isEn && r.item.nameEn ? r.item.nameEn : r.item.name))
                  .join(', ');

                return (
                  <div
                    key={recipe.id}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-amber-200/80 dark:border-stone-800 p-3 flex flex-col justify-between gap-2.5 shadow-xs"
                  >
                    <div
                      className="flex items-start gap-2.5 cursor-pointer group"
                      onClick={() => onSelectRecipe?.(recipe)}
                    >
                      <img
                        loading="lazy"
                        decoding="async"
                        src={resolveLocalImage(recipe.image)}
                        alt={title}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleRecipeImageError(e, recipe)}
                        className="w-14 h-14 rounded-xl object-cover shrink-0 group-hover:scale-[1.03] transition-transform"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 line-clamp-2 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                          {title}
                        </h4>
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5 line-clamp-1">
                          {isEn ? `Rescues: ${rescuedLabel}` : `Giải cứu: ${rescuedLabel}`}
                        </p>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                          {isEn ? `${match.matchPercent}% pantry match` : `Khớp ${match.matchPercent}% tủ lạnh`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-[11px]">
                      {onSelectRecipe && (
                        <button
                          type="button"
                          onClick={() => onSelectRecipe(recipe)}
                          className="text-stone-600 dark:text-stone-300 hover:underline font-medium"
                        >
                          {isEn ? 'View recipe' : 'Xem món'}
                        </button>
                      )}
                      {onStartCooking && (
                        <button
                          type="button"
                          onClick={() => onStartCooking(recipe)}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center transition-colors ml-auto"
                        >
                          {isEn ? 'Cook now' : 'Nấu ngay'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Top Action & Expiry Alert Strip */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              {isEn
                ? `${items.length} ingredient${items.length === 1 ? '' : 's'} currently in your kitchen`
                : `Đang có ${items.length} nguyên liệu trong bếp`}
            </p>
            <div className="space-y-1 text-xs">
              {alerts.expired > 0 && (
                <p className="text-rose-700 dark:text-rose-300 font-medium">
                  {isEn
                    ? `${alerts.expired} expired item${alerts.expired > 1 ? 's' : ''}. Inspect and clear instead of cooking with them.`
                    : `${alerts.expired} món đã quá hạn. Hãy kiểm tra và dọn bỏ, không dùng để nấu.`}
                </p>
              )}
              {alerts.soon > 0 && (
                <p className="text-amber-700 dark:text-amber-300 font-medium">
                  {isEn
                    ? `${alerts.soon} item${alerts.soon > 1 ? 's' : ''} expiring within 2 days. Prioritize cooking them first.`
                    : `${alerts.soon} món sắp hết hạn trong 2 ngày tới. Hãy ưu tiên nấu trước!`}
                </p>
              )}
              {alerts.expired === 0 && alerts.soon === 0 && (
                <p className="text-stone-500 dark:text-stone-400">
                  {isEn
                    ? 'Add ingredients on hand to see recipe match percentages and cook with what you have.'
                    : 'Cập nhật đồ sẵn có để xem % khớp công thức và ưu tiên món dùng đồ sắp hết hạn.'}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onCookFromPantry}
                className="min-h-11 sm:min-h-9 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold inline-flex items-center shadow-xs transition-colors"
              >
                {isEn ? 'Find recipes from pantry' : 'Gợi ý món từ Tủ lạnh'}
              </button>
            )}

            {alerts.expired > 0 && (
              <button
                type="button"
                onClick={onClearExpired}
                className="min-h-11 sm:min-h-9 px-3.5 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold inline-flex items-center transition-colors"
              >
                {isEn ? `Clear expired (${alerts.expired})` : `Dọn đồ quá hạn (${alerts.expired})`}
              </button>
            )}
          </div>
        </div>

        {/* Assume Basic Staples Toggle */}
        <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3">
          <label
            id="pantry-basic-staples-label"
            htmlFor="pantry-basic-staples-toggle"
            className="text-xs text-stone-600 dark:text-stone-300 cursor-pointer select-none"
          >
            <span className="font-semibold text-stone-800 dark:text-stone-200">
              {isEn ? 'Assume basic staples are on hand' : 'Mặc định có sẵn gia vị cơ bản'}
            </span>
            <span className="block text-[11px] text-stone-500 dark:text-stone-400">
              {isEn
                ? 'Salt, sugar, fish sauce, cooking oil, pepper, garlic, shallots, vinegar.'
                : 'Muối, đường, nước mắm, nước tương, dầu ăn, tiêu, tỏi, hành tím, hạt nêm.'}
            </span>
          </label>
          <button
            id="pantry-basic-staples-toggle"
            type="button"
            role="switch"
            aria-labelledby="pantry-basic-staples-label"
            aria-checked={assumeBasicStaples}
            onClick={() => onToggleAssumeBasicStaples(!assumeBasicStaples)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
          >
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                assumeBasicStaples ? 'bg-stone-900 dark:bg-stone-100' : 'bg-stone-300 dark:bg-stone-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full shadow-xs transition-transform ${
                  assumeBasicStaples
                    ? 'translate-x-6 bg-white dark:bg-stone-900'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Manual Add Pantry Item Form */}
      <form
        onSubmit={handleAddManual}
        className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-xs space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-stretch">
          <div className="sm:col-span-2 lg:col-span-4 min-w-0">
            <input
              type="text"
              list="pantry-ingredient-suggestions"
              aria-label={isEn ? 'Ingredient name' : 'Tên nguyên liệu'}
              value={inputName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={
                isEn
                  ? 'Add ingredient in fridge (e.g. Pork belly, Tomatoes)...'
                  : 'Nhập đồ đang có (vd: Thịt ba chỉ, Cà chua, Trứng)...'
              }
              className="w-full min-w-0 px-3.5 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-400/40"
            />
            <datalist id="pantry-ingredient-suggestions">
              {datalistNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="lg:col-span-2 min-w-0">
            <input
              type="text"
              aria-label={isEn ? 'Quantity' : 'Số lượng'}
              aria-invalid={!addQuantityValid}
              value={inputQuantity}
              onChange={(e) => {
                setInputQuantity(e.target.value);
                if (addQuantityError) setAddQuantityError(null);
              }}
              placeholder={isEn ? 'Qty (500 g)' : 'Số lượng (500 g)'}
              className={`w-full min-w-0 px-3 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none ${
                !addQuantityValid
                  ? 'border-rose-500 dark:border-rose-500 focus:ring-2 focus:ring-rose-500/30'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            />
          </div>

          <div className="lg:col-span-2 min-w-0">
            <CustomSelect<AisleType>
              ariaLabel={isEn ? 'Grocery category' : 'Ngành hàng'}
              className="h-full"
              value={inputAisle}
              onChange={handleAisleChange}
              options={(Object.keys(aisleLabels) as AisleType[]).map((aisle) => ({
                value: aisle,
                label: isEn ? aisleLabels[aisle].en : aisleLabels[aisle].vi,
              }))}
              buttonClassName="h-full min-h-10 px-2.5 py-2 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
            />
          </div>

          <div className="lg:col-span-2 min-w-0">
            <CustomSelect<PantryZone>
              ariaLabel={isEn ? 'Storage zone' : 'Ngăn bảo quản'}
              className="h-full"
              value={inputZone}
              onChange={setInputZone}
              options={(['fridge', 'freezer', 'pantry'] as PantryZone[]).map((z) => ({
                value: z,
                label: isEn ? zoneLabels[z].en : zoneLabels[z].vi,
              }))}
              buttonClassName="h-full min-h-10 px-2.5 py-2 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-2 min-w-0">
            <button
              type="submit"
              disabled={!inputName.trim() || !addQuantityValid}
              className="w-full h-full min-h-11 sm:min-h-10 px-4 py-2.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>{isEn ? '+ Add' : '+ Thêm'}</span>
            </button>
          </div>
        </div>

        {(!addQuantityValid || addQuantityError) && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {addQuantityError ??
              (isEn
                ? 'Invalid quantity. Use a positive amount (e.g. 500 g, 1.5 kg, 2 bunches).'
                : 'Số lượng không hợp lệ. Hãy nhập số dương (vd: 500 g, 1.5 kg, 2 bó).')}
          </p>
        )}

        {/* Optional Expiry Row with Quick Preset Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Expiry (optional):' : 'Hạn sử dụng (tùy chọn):'}
          </span>
          <input
            type="date"
            aria-label={isEn ? 'Expiry date' : 'Ngày hết hạn'}
            value={inputExpiresAt}
            onChange={(e) => setInputExpiresAt(e.target.value)}
            className="px-2.5 py-1 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-800 dark:text-stone-200"
          />
          {[3, 7, 30].map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setInputExpiresAt(addDaysToIsoDate(days))}
              className="min-h-11 sm:min-h-8 px-3 py-1 rounded-lg text-[11px] font-semibold bg-stone-100 dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-950/50 text-stone-700 dark:text-stone-300 transition-colors"
            >
              +{days} {isEn ? 'days' : 'ngày'}
            </button>
          ))}
          {inputExpiresAt && (
            <button
              type="button"
              onClick={() => setInputExpiresAt('')}
              className="min-h-11 sm:min-h-8 px-2.5 py-1 text-[11px] text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            >
              {isEn ? 'Clear' : 'Bỏ HSD'}
            </button>
          )}
        </div>
      </form>

      {/* Quick-Add Presets Panel */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowQuickAdd((prev) => !prev)}
            className="text-xs font-bold text-stone-800 dark:text-stone-200"
          >
            {isEn ? 'Quick-add common ingredients' : 'Thêm nhanh nguyên liệu phổ biến'}
          </button>
          <button
            type="button"
            onClick={() => setShowQuickAdd((prev) => !prev)}
            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            {showQuickAdd ? (isEn ? 'Hide' : 'Thu gọn') : isEn ? 'Show' : 'Mở rộng'}
          </button>
        </div>

        {showQuickAdd && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setQuickAisle('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  quickAisle === 'all'
                    ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-900'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {isEn ? 'All' : 'Tất cả'}
              </button>
              {(['meat', 'seafood', 'vegetable', 'pantry'] as AisleType[]).map((aisle) => (
                <button
                  key={aisle}
                  type="button"
                  onClick={() => setQuickAisle(aisle)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    quickAisle === aisle
                      ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-900'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {isEn ? aisleLabels[aisle].en : aisleLabels[aisle].vi}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {quickPresets.map((preset) => {
                const alreadyIn = existingNames.has(normalizeIngredientName(preset.name));
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleQuickAddPreset(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      alreadyIn
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-400'
                    }`}
                  >
                    {alreadyIn ? '✓ ' : '+ '}
                    {isEn ? preset.nameEn : preset.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Zone Filter Bar */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: isEn ? `All (${items.length})` : `Tất cả (${items.length})` },
              {
                id: 'fridge',
                label: `${isEn ? 'Fridge' : 'Ngăn mát'} (${items.filter((i) => i.zone === 'fridge').length})`,
              },
              {
                id: 'freezer',
                label: `${isEn ? 'Freezer' : 'Ngăn đông'} (${items.filter((i) => i.zone === 'freezer').length})`,
              },
              {
                id: 'pantry',
                label: `${isEn ? 'Dry pantry' : 'Tủ khô'} (${items.filter((i) => i.zone === 'pantry').length})`,
              },
              ...(alerts.expired > 0
                ? [
                    {
                      id: 'expired' as const,
                      label: isEn ? `Expired (${alerts.expired})` : `Quá hạn (${alerts.expired})`,
                    },
                  ]
                : []),
              ...(alerts.soon > 0
                ? [
                    {
                      id: 'expiring' as const,
                      label: isEn ? `Expiring soon (${alerts.soon})` : `Sắp hết hạn (${alerts.soon})`,
                    },
                  ]
                : []),
            ] as Array<{ id: ZoneFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setZoneFilter(tab.id)}
              className={`min-h-11 sm:min-h-9 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                activeZoneFilter === tab.id
                  ? tab.id === 'expired'
                    ? 'bg-rose-600 text-white'
                    : tab.id === 'expiring'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-900 dark:bg-white text-white dark:text-stone-900'
                  : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-stone-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {qtyEditError && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400 px-1">
          {qtyEditError.message}
        </p>
      )}

      {/* Pantry Items List */}
      {items.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-8 text-center">
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">
            {isEn ? 'Your virtual fridge is empty' : 'Tủ lạnh ảo đang trống'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 max-w-md mx-auto leading-relaxed">
            {isEn
              ? 'Tap common ingredients above or move checked items from your Shopping List to unlock % recipe matching.'
              : 'Bấm chọn nhanh các nguyên liệu sẵn có ở trên hoặc chuyển món đã mua từ danh sách Đi chợ để xem % khớp công thức.'}
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center text-xs text-stone-500 dark:text-stone-400">
          {isEn ? 'No ingredients in this storage zone.' : 'Chưa có nguyên liệu nào trong ngăn này.'}
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800/70 shadow-xs overflow-hidden">
          {filteredItems.map((item) => {
            return (
              <div
                key={item.id}
                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 group"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                      {isEn && item.nameEn ? item.nameEn : item.name}
                    </span>
                    {item.isLeftover && (
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-[10px] font-semibold">
                        {isEn ? 'Cooked leftover' : 'Đồ ăn dư'}
                      </span>
                    )}
                    {renderExpiryBadge(item.expiresAt)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                    <button
                      type="button"
                      onClick={() => {
                        const nextZone: PantryZone =
                          item.zone === 'fridge' ? 'freezer' : item.zone === 'freezer' ? 'pantry' : 'fridge';
                        onUpdateItem(item.id, { zone: nextZone });
                      }}
                      title={isEn ? 'Click to switch storage zone' : 'Bấm để chuyển ngăn bảo quản (Mát / Đông / Khô)'}
                      className="font-medium text-stone-700 dark:text-stone-300 hover:underline transition-colors"
                    >
                      {isEn ? zoneLabels[item.zone].en : zoneLabels[item.zone].vi}
                    </button>
                    <span>·</span>
                    <span>
                      {isEn ? aisleLabels[item.aisle].en : aisleLabels[item.aisle].vi}
                    </span>
                    {item.expiresAt && (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">{isEn ? 'Exp:' : 'HSD:'} {item.expiresAt}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <input
                    type="text"
                    aria-label={isEn ? `Quantity of ${item.name}` : `Số lượng ${item.name}`}
                    aria-invalid={
                      item.id in qtyDrafts &&
                      (!qtyDrafts[item.id].trim() || !validShoppingQuantity(qtyDrafts[item.id].trim()))
                    }
                    value={qtyDrafts[item.id] ?? item.quantity}
                    onChange={(e) => handleInlineQuantityChange(item, e.target.value)}
                    onBlur={() => {
                      if (skipBlurCommitRef.current === item.id) {
                        skipBlurCommitRef.current = null;
                        return;
                      }
                      handleInlineQuantityCommit(item);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        skipBlurCommitRef.current = item.id;
                        handleInlineQuantityCommit(item);
                        e.currentTarget.blur();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        skipBlurCommitRef.current = item.id;
                        setQtyDrafts((prev) => {
                          if (!(item.id in prev)) return prev;
                          const next = { ...prev };
                          delete next[item.id];
                          return next;
                        });
                        if (qtyEditError?.id === item.id) setQtyEditError(null);
                        e.currentTarget.blur();
                      }
                    }}
                    className={`w-24 min-h-11 px-2 py-1 text-xs font-semibold text-stone-700 dark:text-stone-200 bg-stone-100 dark:bg-stone-800 border rounded-lg focus:outline-none text-center ${
                      item.id in qtyDrafts &&
                      (!qtyDrafts[item.id].trim() || !validShoppingQuantity(qtyDrafts[item.id].trim()))
                        ? 'border-rose-500 focus:border-rose-600'
                        : 'border-transparent focus:border-stone-500'
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => onUpdateItem(item.id, { expiresAt: extendExpiryDate(item.expiresAt, -3) })}
                    title={isEn ? 'Shorten expiry by 3 days' : 'Giảm hạn sử dụng đi 3 ngày'}
                    className="min-h-11 min-w-11 px-2.5 py-2 rounded-lg text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors tabular-nums inline-flex items-center justify-center"
                  >
                    -3d
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateItem(item.id, { expiresAt: extendExpiryDate(item.expiresAt, 3) })}
                    title={isEn ? 'Extend expiry by +3 days' : 'Gia hạn thêm 3 ngày từ hạn hiện tại'}
                    className="min-h-11 min-w-11 px-2.5 py-2 rounded-lg text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors tabular-nums inline-flex items-center justify-center"
                  >
                    +3d
                  </button>

                  {onRestockToShopping && (
                    <button
                      type="button"
                      onClick={() => onRestockToShopping(item)}
                      className="min-h-11 min-w-11 p-2.5 rounded-lg text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors inline-flex items-center justify-center"
                      title={isEn ? 'Add back to Shopping List' : 'Thêm lại vào Giỏ Đi Chợ'}
                      aria-label={isEn ? `Restock ${item.name}` : `Mua bổ sung ${item.name}`}
                    >
                      <ShoppingCart className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    className="min-h-11 min-w-11 p-2.5 rounded-lg text-stone-500 hover:text-rose-500 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors inline-flex items-center justify-center"
                    title={isEn ? 'Remove from pantry' : 'Xóa khỏi tủ lạnh'}
                    aria-label={isEn ? `Remove ${item.name}` : `Xóa ${item.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
