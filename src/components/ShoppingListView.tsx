import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatVnd } from '../utils/i18n';
import { createPortal } from 'react-dom';
import {
  Check,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { ShoppingItem, AisleType, Language, PantryItem, Recipe, RecipePantryMatch } from '../types';
import { getTranslation } from '../utils/i18n';
import { countExpiringPantryItems, findExpiringItemsWithinDays, getExpiryStatus } from '../utils/pantry';
import {
  classifyIngredientAisle,
  estimateIngredientPriceVnd,
  groupShoppingItemsByRecipe,
  normalizeIngredientName,
  removeOriginFromString,
  splitRecipeOrigins,
  validShoppingQuantity,
} from '../utils/shopping';
import { getFreshProduceTip } from '../utils/freshProduceTips';
import { PantrySection } from './PantrySection';
import { KitchenBudgetPanel } from './KitchenBudgetPanel';
import { CustomSelect } from './ui/CustomSelect';
import type { KitchenFinanceStore } from '../services/kitchenFinance';

interface ShoppingListViewProps {
  guest: boolean;
  items: ShoppingItem[];
  onToggleItem: (id: string) => void;
  onUpdateItem?: (id: string, patch: Partial<ShoppingItem>) => void;
  onDeleteItem: (id: string) => void;
  onAddItem: (item: ShoppingItem) => void;
  onClearChecked: () => void;
  pantryItems: PantryItem[];
  assumeBasicStaples: boolean;
  onToggleAssumeBasicStaples: (next: boolean) => void;
  onAddPantryItems: (items: PantryItem[]) => void;
  onUpdatePantryItem: (id: string, patch: Partial<PantryItem>) => void;
  onDeletePantryItem: (id: string) => void;
  onClearExpiredPantry: () => void;
  onMoveCheckedToPantry: () => void;
  onCookFromPantry: () => void;
  recipes?: Recipe[];
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  onSelectRecipe?: (recipe: Recipe) => void;
  onStartCooking?: (recipe: Recipe) => void;
  suggestedIngredientNames?: string[];
  initialSubTab?: 'shopping' | 'pantry';
  kitchenFinance?: KitchenFinanceStore;
  onToggleSpend: (id: string) => void;
  onUpdateMonthlyBudget?: (budgetVnd: number) => void;
  onRecordReceiptSpend?: (items: ShoppingItem[]) => void;
  language: Language;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  guest,
  items,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onAddItem,
  onClearChecked,
  pantryItems,
  assumeBasicStaples,
  onToggleAssumeBasicStaples,
  onAddPantryItems,
  onUpdatePantryItem,
  onDeletePantryItem,
  onClearExpiredPantry,
  onMoveCheckedToPantry,
  onCookFromPantry,
  recipes = [],
  pantryMatchMap,
  onSelectRecipe,
  onStartCooking,
  suggestedIngredientNames = [],
  initialSubTab = 'shopping',
  kitchenFinance,
  onToggleSpend,
  onUpdateMonthlyBudget,
  onRecordReceiptSpend,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [subTab, setSubTab] = useState<'shopping' | 'pantry'>(initialSubTab);
  const [groupBy, setGroupBy] = useState<'aisle' | 'recipe'>('aisle');
  const [marketMode, setMarketMode] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [inputName, setInputName] = useState('');
  const [inputQuantity, setInputQuantity] = useState('');
  const cleanQty = inputQuantity.trim() || (isEn ? '1 portion' : '1 phần');
  const quantityValid = validShoppingQuantity(cleanQty);
  const [inputAisle, setInputAisle] = useState<AisleType>('vegetable');
  const [aisleManuallyPicked, setAisleManuallyPicked] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [shareFallbackText, setShareFallbackText] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const shareRunIdRef = useRef(0);
  const [movedNotice, setMovedNotice] = useState<number | null>(null);
  const [skippedPantryNotice, setSkippedPantryNotice] = useState<{ count: number; savedVnd: number } | null>(null);
  const [undoEntry, setUndoEntry] = useState<
    | { kind: 'shopping'; label: string; items: ShoppingItem[] }
    | { kind: 'pantry'; label: string; items: PantryItem[] }
    | null
  >(null);

  useEffect(() => {
    if (!undoEntry) return;
    const id = window.setTimeout(() => setUndoEntry(null), 5000);
    return () => window.clearTimeout(id);
  }, [undoEntry]);

  useEffect(() => {
    if (!skippedPantryNotice) return;
    const id = window.setTimeout(() => setSkippedPantryNotice(null), 4500);
    return () => window.clearTimeout(id);
  }, [skippedPantryNotice]);

  const handleDeleteShoppingWithUndo = (item: ShoppingItem) => {
    setUndoEntry({
      kind: 'shopping',
      label: isEn ? `Removed "${item.name}"` : `Đã xóa "${item.name}"`,
      items: [item],
    });
    onDeleteItem(item.id);
  };

  const handleClearCheckedWithUndo = () => {
    const checkedItems = items.filter((item) => item.checked);
    if (checkedItems.length === 0) return;
    setUndoEntry({
      kind: 'shopping',
      label: isEn
        ? `Cleared ${checkedItems.length} checked items`
        : `Đã xóa ${checkedItems.length} mục đã mua`,
      items: checkedItems,
    });
    onClearChecked();
  };

  const handleDeletePantryWithUndo = (id: string) => {
    const target = pantryItems.find((item) => item.id === id);
    if (target) {
      setUndoEntry({
        kind: 'pantry',
        label: isEn ? `Removed "${target.name}" from fridge` : `Đã xóa "${target.name}" khỏi tủ lạnh`,
        items: [target],
      });
    }
    onDeletePantryItem(id);
  };

  const handleClearExpiredPantryWithUndo = () => {
    const now = new Date();
    const expired = pantryItems.filter((item) => getExpiryStatus(item.expiresAt, now).state === 'expired');
    if (expired.length > 0) {
      setUndoEntry({
        kind: 'pantry',
        label: isEn
          ? `Cleared ${expired.length} expired fridge items`
          : `Đã dọn ${expired.length} món hết hạn trong tủ lạnh`,
        items: expired,
      });
    }
    onClearExpiredPantry();
  };

  const handleUndoDelete = () => {
    if (!undoEntry) return;
    if (undoEntry.kind === 'shopping') {
      for (const item of undoEntry.items) {
        onAddItem(item);
      }
    } else {
      onAddPantryItems(undoEntry.items);
    }
    setUndoEntry(null);
  };

  const pantryAlerts = useMemo(() => countExpiringPantryItems(pantryItems), [pantryItems]);
  const rescueCount3d = useMemo(() => findExpiringItemsWithinDays(pantryItems, 3).length, [pantryItems]);

  const previewPriceVnd = useMemo(() => {
    const trimmed = inputName.trim();
    if (!trimmed || !quantityValid) return null;
    return estimateIngredientPriceVnd(trimmed, cleanQty, inputAisle);
  }, [inputName, cleanQty, inputAisle, quantityValid]);

  const handleNameChange = (nextName: string) => {
    setInputName(nextName);
    if (!nextName.trim()) {
      setAisleManuallyPicked(false);
      return;
    }
    if (!aisleManuallyPicked) {
      setInputAisle(classifyIngredientAisle(nextName, 'vegetable'));
    }
  };

  const handleAisleChange = (nextAisle: AisleType) => {
    setInputAisle(nextAisle);
    setAisleManuallyPicked(true);
  };

  const handleMoveToPantry = () => {
    if (checkedCount === 0) return;
    const count = checkedCount;
    onMoveCheckedToPantry();
    setMovedNotice(count);
    setTimeout(() => setMovedNotice(null), 5000);
  };

  const handleAddNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputName.trim()) return;

    const cleanName = inputName.trim();
    if (!quantityValid) return;
    const resolvedAisle = aisleManuallyPicked
      ? inputAisle
      : classifyIngredientAisle(cleanName, inputAisle);

    const newItem: ShoppingItem = {
      id: `custom-shop-${Date.now()}`,
      name: cleanName,
      quantity: cleanQty,
      aisle: resolvedAisle,
      checked: false,
      recipeOrigin: isEn ? 'Custom Item' : 'Tự thêm',
      estimatedPriceVnd: estimateIngredientPriceVnd(cleanName, cleanQty, resolvedAisle),
    };
    onAddItem(newItem);
    setInputName('');
    setInputQuantity('');
    setAisleManuallyPicked(false);
  };

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    shareRunIdRef.current += 1;
    setShareFallbackText(null);
  }, [items, language]);

  const handleCopyList = async () => {
    if (items.length === 0) return;
    const runId = ++shareRunIdRef.current;
    const groupedLines: string[] = [
      `${isEn ? 'SHOPPING LIST' : 'DANH SÁCH ĐI CHỢ'} - BẾP VIỆT (${new Date().toLocaleDateString(isEn ? 'en-US' : 'vi-VN')}):`,
      '--------------------------------',
    ];
    for (const aisle of aisles) {
      const group = items.filter((i) => i.aisle === aisle);
      if (group.length === 0) continue;
      groupedLines.push(`[${isEn ? aisleTitles[aisle].labelEn : aisleTitles[aisle].labelVi}]`);
      for (const i of group) {
        groupedLines.push(`${i.checked ? '[x]' : '[ ]'} ${i.name} (${i.quantity})`);
      }
    }
    groupedLines.push('--------------------------------');
    groupedLines.push(`${isEn ? 'Estimated total' : 'Tổng dự toán'}: ~${formatVnd(totalCost, language)}`);
    const payload = groupedLines.join('\n');
    if (navigator.share) {
      try {
        await navigator.share({
          title: isEn ? 'Shopping list - Bep Viet' : 'Danh sách đi chợ - Bếp Việt',
          text: payload,
        });
        if (shareRunIdRef.current === runId) setShareFallbackText(null);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(payload);
      if (shareRunIdRef.current !== runId) return;
      setShareFallbackText(null);
      setCopiedNotification(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopiedNotification(false), 3000);
    } catch {
      if (shareRunIdRef.current !== runId) return;
      setCopiedNotification(false);
      setShareFallbackText(payload);
    }
  };

  const pantryNameIndex = useMemo(() => {
    const map = new Map<string, PantryItem>();
    const now = new Date();
    for (const p of pantryItems) {
      if (getExpiryStatus(p.expiresAt, now).state === 'expired') continue;
      map.set(normalizeIngredientName(p.name), p);
    }
    return map;
  }, [pantryItems]);

  const findInPantry = (name: string): PantryItem | undefined => {
    const norm = normalizeIngredientName(name);
    if (!norm) return undefined;
    const exact = pantryNameIndex.get(norm);
    if (exact) return exact;
    for (const [key, item] of pantryNameIndex.entries()) {
      if (key.length >= 3 && (norm.includes(key) || key.includes(norm))) return item;
    }
    return undefined;
  };

  const aisleTitles: Record<AisleType, { labelVi: string; labelEn: string }> = {
    meat: { labelVi: 'Thịt & Trứng', labelEn: 'Meat & Poultry' },
    seafood: { labelVi: 'Cá & Thủy Hải Sản', labelEn: 'Fresh Seafood' },
    vegetable: { labelVi: 'Rau Củ Tươi Sống', labelEn: 'Greens & Veggies' },
    spice: { labelVi: 'Gia Vị & Nước Mắm', labelEn: 'Spices & Sauces' },
    pantry: { labelVi: 'Đồ Khô & Lương Thực', labelEn: 'Pantry & Grains' },
  };

  const aisles: AisleType[] = ['meat', 'seafood', 'vegetable', 'spice', 'pantry'];

  const checkedCount = items.filter((i) => i.checked).length;
  const progressPercent = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0;
  const getItemPrice = (item: ShoppingItem): number =>
    typeof item.actualPriceVnd === 'number' && item.actualPriceVnd >= 0
      ? item.actualPriceVnd
      : item.estimatedPriceVnd && item.estimatedPriceVnd > 0
        ? item.estimatedPriceVnd
        : estimateIngredientPriceVnd(item.name, item.quantity, item.aisle);
  const totalCost = items.reduce((sum, item) => sum + getItemPrice(item), 0);
  const spentCost = items.filter((i) => i.checked).reduce((sum, item) => sum + getItemPrice(item), 0);
  const remainingCost = Math.max(0, totalCost - spentCost);

  const recipeGroups = useMemo(
    () => groupShoppingItemsByRecipe(items, isEn ? 'Custom Item' : 'Tự thêm'),
    [items, isEn]
  );

  const inFridgeUncheckedItems = useMemo(
    () => items.filter((item) => !item.checked && Boolean(findInPantry(item.name))),
    [items, pantryNameIndex]
  );

  const handleSkipInFridgeItems = () => {
    if (inFridgeUncheckedItems.length === 0) return;
    const snapshot = [...inFridgeUncheckedItems];
    const savedVnd = snapshot.reduce((sum, item) => sum + getItemPrice(item), 0);
    for (const item of snapshot) {
      onDeleteItem(item.id);
    }
    setUndoEntry({
      kind: 'shopping',
      label: isEn
        ? `Skipped ${snapshot.length} item(s) already in Fridge`
        : `Đã bỏ qua ${snapshot.length} món tủ lạnh đã có`,
      items: snapshot,
    });
    setSkippedPantryNotice({ count: snapshot.length, savedVnd });
  };

  const handleRemoveRecipeGroup = (origin: string, groupItems: ShoppingItem[]) => {
    for (const item of groupItems) {
      const origins = splitRecipeOrigins(item.recipeOrigin);
      if (origins.length <= 1) {
        onDeleteItem(item.id);
      } else if (onUpdateItem) {
        onUpdateItem(item.id, {
          recipeOrigin: removeOriginFromString(item.recipeOrigin, origin),
        });
      }
    }
  };

  const renderShoppingRow = (item: ShoppingItem, currentOrigin?: string) => {
    const existingPantry = findInPantry(item.name);
    const allOrigins = splitRecipeOrigins(item.recipeOrigin);
    const sharedOtherOrigins = currentOrigin
      ? allOrigins.filter((o) => normalizeIngredientName(o) !== normalizeIngredientName(currentOrigin))
      : [];

    const currentPrice = item.actualPriceVnd ?? getItemPrice(item);
    const freshTip = !item.checked ? getFreshProduceTip(item.name, item.aisle) : null;
    return (
      <div
        key={`${currentOrigin ?? 'aisle'}-${item.id}`}
        className={`${marketMode ? 'py-3.5 space-y-2.5' : freshTip ? 'py-2.5 space-y-1.5' : 'py-2.5'} group`}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onToggleItem(item.id)}
            className={`flex items-center gap-3 text-left min-w-0 flex-1 focus:outline-none ${marketMode ? 'min-h-11' : ''}`}
          >
            <div
              className={`${marketMode ? 'w-7 h-7 rounded-lg' : 'w-5 h-5 rounded-md'} border flex items-center justify-center transition-colors shrink-0 ${
                item.checked
                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                  : 'border-stone-300 dark:border-stone-600 hover:border-stone-900 dark:hover:border-stone-300'
              }`}
            >
              {item.checked && <Check className={marketMode ? 'w-4 h-4' : 'w-3.5 h-3.5'} />}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`${marketMode ? 'text-base font-semibold' : 'text-sm font-medium'} truncate ${
                    item.checked
                      ? 'line-through text-stone-400 dark:text-stone-500'
                      : 'text-stone-800 dark:text-stone-200'
                  }`}
                >
                  {isEn && item.nameEn ? item.nameEn : item.name}
                </span>
                {existingPantry && !item.checked && (
                  <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[10px] font-medium text-stone-700 dark:text-stone-300">
                    {isEn ? `In fridge: ${existingPantry.quantity}` : `Tủ lạnh còn: ${existingPantry.quantity}`}
                  </span>
                )}
              </div>
              {!marketMode && (currentOrigin ? (
                sharedOtherOrigins.length > 0 && (
                  <span className="text-[11px] text-stone-400 block truncate">
                    {isEn ? 'Also used in:' : 'Dùng chung với:'} {sharedOtherOrigins.join(', ')}
                  </span>
                )
              ) : (
                item.recipeOrigin && (
                  <span className="text-[11px] text-stone-400 block truncate">
                    {isEn ? 'For:' : 'Cho món:'} {item.recipeOrigin}
                  </span>
                )
              ))}
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className={`${marketMode ? 'text-sm px-2.5 py-1' : 'text-xs px-2 py-0.5'} font-semibold text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 rounded-md tabular-nums`}>
              {item.quantity}
            </span>
            {onUpdateItem ? (
              <input
                type="number"
                min={0}
                step={1000}
                aria-label={isEn ? `Price of ${item.name}` : `Giá thực trả ${item.name}`}
                value={currentPrice}
                onChange={(e) =>
                  onUpdateItem(item.id, { actualPriceVnd: Math.max(0, Number(e.target.value) || 0) })
                }
                className={`${marketMode ? 'w-24 py-1.5 text-sm' : 'w-20 py-0.5 text-xs'} px-1.5 font-semibold text-stone-800 dark:text-stone-200 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-md text-right tabular-nums`}
              />
            ) : (
              <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 tabular-nums min-w-[68px] text-right">
                ~{formatVnd(getItemPrice(item), language)}
              </span>
            )}

            {!marketMode && (
              <button
                type="button"
                onClick={() => handleDeleteShoppingWithUndo(item)}
                className="min-w-11 min-h-11 sm:min-w-8 sm:min-h-8 inline-flex items-center justify-center text-stone-400 hover:text-rose-500 opacity-75 group-hover:opacity-100 transition-opacity"
                title={isEn ? 'Delete item' : 'Xóa mục này'}
                aria-label={isEn ? `Delete ${item.name}` : `Xóa ${item.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {freshTip && (
          <p
            data-fresh-tip="true"
            className="pl-9 text-[11px] leading-snug text-stone-500 dark:text-stone-400"
          >
            <span className="font-semibold text-amber-800 dark:text-amber-300">
              {isEn ? 'Selection tip: ' : 'Mẹo chọn: '}
            </span>
            {isEn ? freshTip.en : freshTip.vi}
          </p>
        )}

        {marketMode && onUpdateItem && (
          <div className="pl-9 flex flex-wrap items-center gap-1.5">
            {[5000, 10000, 20000, 50000].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => onUpdateItem(item.id, { actualPriceVnd: currentPrice + delta })}
                aria-label={isEn ? `Add ${delta / 1000}k to ${item.name}` : `Cộng ${delta / 1000} nghìn cho ${item.name}`}
                className="min-h-11 sm:h-9 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-200 tabular-nums"
              >
                +{delta / 1000}k
              </button>
            ))}
            {item.actualPriceVnd !== undefined && item.actualPriceVnd !== getItemPrice({ ...item, actualPriceVnd: undefined }) && (
              <button
                type="button"
                onClick={() => onUpdateItem(item.id, { actualPriceVnd: undefined })}
                className="min-h-11 sm:h-9 px-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-500 dark:text-stone-400"
              >
                {isEn ? 'Reset est.' : 'Về dự toán'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-heading font-semibold text-stone-900 dark:text-stone-100">
              {subTab === 'pantry'
                ? isEn
                  ? 'My Virtual Fridge'
                  : 'Tủ Lạnh Của Tôi'
                : t.shoppingTitle}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {subTab === 'pantry'
                ? isEn
                  ? 'Track ingredients on hand, expiry dates, and cook smarter with zero waste'
                  : 'Quản lý nguyên liệu sẵn có, theo dõi hạn sử dụng và gợi ý món nấu ngay'
                : t.shoppingSubtitle}
            </p>
          </div>

          {/* Segmented Switcher: Shopping / Pantry */}
          <div
            role="tablist"
            aria-label={isEn ? 'Market and pantry tabs' : 'Chuyển giữa Đi chợ và Tủ lạnh'}
            className="relative grid grid-cols-2 p-1 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 self-start sm:self-auto shrink-0"
          >
            <span
              aria-hidden="true"
              className="duet-segmented-thumb pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-white dark:bg-stone-900 shadow-xs"
              style={{ transform: subTab === 'pantry' ? 'translateX(100%)' : 'translateX(0%)' }}
            />
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'shopping'}
              onClick={() => setSubTab('shopping')}
              className={`relative z-10 min-h-11 sm:min-h-9 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                subTab === 'shopping'
                  ? 'text-stone-900 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <span>{isEn ? 'To Buy' : 'Cần mua'}</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-stone-200/80 dark:bg-stone-700 tabular-nums">
                {items.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'pantry'}
              onClick={() => setSubTab('pantry')}
              className={`relative z-10 min-h-11 sm:min-h-9 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                subTab === 'pantry'
                  ? 'text-stone-900 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <span>{isEn ? 'My Fridge' : 'Tủ lạnh'}</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-stone-200/80 dark:bg-stone-700 tabular-nums">
                {pantryItems.length}
              </span>
              {pantryAlerts.totalAlert > 0 && (
                <span
                  title={isEn ? 'Expiring or expired items' : 'Nguyên liệu sắp hoặc đã hết hạn'}
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white tabular-nums"
                >
                  {pantryAlerts.totalAlert}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Shopping-specific actions & progress */}
        {subTab === 'shopping' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMarketMode((prev) => {
                    const next = !prev;
                    if (next) setGroupBy('aisle');
                    return next;
                  });
                }}
                aria-pressed={marketMode}
                data-market-mode={marketMode ? 'on' : 'off'}
                className={`min-h-11 sm:min-h-9 px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  marketMode
                    ? 'bg-amber-700 border-amber-700 text-white'
                    : 'bg-white dark:bg-stone-900 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                }`}
              >
                {marketMode
                  ? isEn ? 'Exit Market Mode' : 'Thoát chế độ chợ'
                  : isEn ? 'At the Market (1-hand)' : 'Đang ở chợ (1 tay)'}
              </button>

              {!marketMode && (
                <button
                  type="button"
                  onClick={handleCopyList}
                  disabled={items.length === 0}
                  className="min-h-11 sm:min-h-9 px-3.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40"
                  title={t.copyList}
                >
                  {isEn ? 'Share list' : 'Chia sẻ Zalo/SMS'}
                </button>
              )}

              {inFridgeUncheckedItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleSkipInFridgeItems}
                  className="min-h-11 sm:min-h-9 px-3.5 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 rounded-xl text-xs font-semibold transition-colors"
                >
                  {isEn
                    ? `Skip ${inFridgeUncheckedItems.length} already in Fridge`
                    : `Bỏ qua ${inFridgeUncheckedItems.length} món tủ lạnh đã có`}
                </button>
              )}

              {checkedCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleMoveToPantry}
                    className="min-h-11 sm:min-h-9 px-3.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-semibold transition-colors"
                  >
                    {isEn
                      ? `Move ${checkedCount} bought to Fridge`
                      : `Chuyển ${checkedCount} món đã mua vào Tủ lạnh`}
                  </button>

                  <button
                    type="button"
                    onClick={handleClearCheckedWithUndo}
                    className="h-9 px-3.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-semibold transition-colors"
                  >
                    {t.clearChecked} ({checkedCount})
                  </button>
                </>
              )}
            </div>

            {items.length > 0 && (
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  <span>
                    {isEn
                      ? `Checked ${checkedCount} of ${items.length} ${items.length === 1 ? 'item' : 'items'} (${progressPercent}%)`
                      : `Đã mua ${checkedCount} / ${items.length} món (${progressPercent}%)`}
                  </span>
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    ~{formatVnd(totalCost, language)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                  <div
                    style={{ width: `${progressPercent}%` }}
                    className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-[width] duration-300"
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {skippedPantryNotice && subTab === 'shopping' && (
        <div className="p-3.5 bg-stone-100 dark:bg-stone-800/80 text-stone-800 dark:text-stone-200 rounded-2xl text-xs font-medium flex flex-wrap items-center justify-between gap-2 border border-stone-200 dark:border-stone-700 animate-in fade-in">
          <span>
            {isEn
              ? `Removed ${skippedPantryNotice.count} ingredient(s) already in your Fridge (est. ~${formatVnd(skippedPantryNotice.savedVnd, language)} saved).`
              : `Đã bỏ qua ${skippedPantryNotice.count} nguyên liệu có sẵn trong Tủ lạnh (ước tính tiết kiệm ~${formatVnd(skippedPantryNotice.savedVnd, language)}).`}
          </span>
          <button
            type="button"
            onClick={() => setSkippedPantryNotice(null)}
            className="text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 font-semibold"
          >
            {isEn ? 'Dismiss' : 'Đóng'}
          </button>
        </div>
      )}

      {movedNotice !== null && subTab === 'shopping' && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 rounded-2xl text-xs font-medium flex flex-wrap items-center justify-between gap-2 border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {isEn
                ? `Moved ${movedNotice} items to your fridge. Check storage and expiry against the label. Dates are suggestions only.`
                : `Đã chuyển ${movedNotice} món vào Tủ lạnh. Hãy kiểm tra ngăn bảo quản và hạn dùng theo nhãn. Ngày có sẵn chỉ là gợi ý.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('pantry')}
            className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
          >
            <span>{isEn ? 'Open Fridge' : 'Xem Tủ lạnh'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'pantry' ? (
        <PantrySection
          items={pantryItems}
          assumeBasicStaples={assumeBasicStaples}
          onToggleAssumeBasicStaples={onToggleAssumeBasicStaples}
          onAddItems={onAddPantryItems}
          onRecordReceiptSpend={onRecordReceiptSpend}
          onUpdateItem={onUpdatePantryItem}
          onDeleteItem={handleDeletePantryWithUndo}
          onRestockToShopping={(item) => {
            onAddItem({
              id: `restock-${Date.now()}-${item.id}`,
              name: item.name,
              nameEn: item.nameEn,
              quantity: item.quantity || '1 phần',
              aisle: item.aisle,
              checked: false,
              recipeOrigin: isEn ? 'Restock from Fridge' : 'Mua bù từ Tủ lạnh',
              estimatedPriceVnd: estimateIngredientPriceVnd(item.name, item.quantity || '1 phần', item.aisle),
            });
            setSubTab('shopping');
          }}
          onClearExpired={handleClearExpiredPantryWithUndo}
          onCookFromPantry={onCookFromPantry}
          recipes={recipes}
          pantryMatchMap={pantryMatchMap}
          onSelectRecipe={onSelectRecipe}
          onStartCooking={onStartCooking}
          language={language}
          suggestedNames={suggestedIngredientNames}
        />
      ) : (
        <>

      {rescueCount3d > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-amber-900 dark:text-amber-200">
            {isEn
              ? `Your fridge has ${rescueCount3d} ingredient${rescueCount3d > 1 ? 's' : ''} expiring within 3 days. Check before buying more!`
              : `Tủ lạnh đang có ${rescueCount3d} nguyên liệu sắp hết hạn (≤ 3 ngày). Xem gợi ý giải cứu trước khi mua thêm nhé!`}
          </span>
          <button
            type="button"
            onClick={() => setSubTab('pantry')}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 transition-colors shrink-0"
          >
            <span>{isEn ? 'Open Fridge Rescue' : 'Mở Tủ Lạnh giải cứu'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {copiedNotification && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-medium flex items-center gap-2 border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{t.copiedAlert}</span>
        </div>
      )}

      {shareFallbackText && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-amber-900 dark:text-amber-100">
              {isEn
                ? 'Clipboard access is blocked. Select and copy the shopping list below:'
                : 'Trình duyệt chặn sao chép tự động. Chọn nội dung bên dưới để sao chép thủ công:'}
            </p>
            <button
              type="button"
              onClick={() => setShareFallbackText(null)}
              className="min-h-11 px-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-xs font-semibold text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors shrink-0"
            >
              {isEn ? 'Close' : 'Đóng'}
            </button>
          </div>
          <textarea
            readOnly
            rows={4}
            value={shareFallbackText}
            aria-label={isEn ? 'Shopping list to copy' : 'Danh sách đi chợ để sao chép'}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-xs text-stone-800 dark:text-stone-100 font-mono leading-relaxed resize-none"
          />
        </div>
      )}

      {/* Add Custom Item Form (ẩn gọn khi đang bật Chế độ ngoài chợ 1 tay) */}
      {!marketMode && (
      <form onSubmit={handleAddNew} className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-xs space-y-2.5">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <input
            type="text"
            aria-label={isEn ? 'Ingredient name' : 'Tên nguyên liệu'}
            value={inputName}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder={t.addItemPlaceholder}
            className="flex-1 w-full px-3.5 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />

          <input
            type="text"
            aria-label={isEn ? 'Quantity' : 'Số lượng'}
            value={inputQuantity}
            onChange={(e) => setInputQuantity(e.target.value)}
            aria-invalid={!quantityValid}
            aria-describedby={!quantityValid ? 'shopping-quantity-error' : undefined}
            placeholder={isEn ? 'Quantity (e.g. 500g)' : 'Số lượng (vd: 500g)'}
            className="w-full sm:w-32 px-3 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none"
          />

          <CustomSelect<AisleType>
            ariaLabel={isEn ? 'Grocery category' : 'Ngành hàng'}
            className="w-full sm:w-44"
            value={inputAisle}
            onChange={handleAisleChange}
            options={aisles.map((a) => ({
              value: a,
              label: isEn ? aisleTitles[a].labelEn : aisleTitles[a].labelVi,
            }))}
            buttonClassName="h-10 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
          />

          <button
            type="submit"
            disabled={!inputName.trim() || !quantityValid}
            title={!inputName.trim() ? (isEn ? 'Type an ingredient name first' : 'Nhập tên nguyên liệu trước') : undefined}
            className="w-full sm:w-auto h-10 px-5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-semibold transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t.addItemBtn}
          </button>
        </div>

        {!quantityValid && <p id="shopping-quantity-error" role="alert" className="text-sm text-rose-700 dark:text-rose-300">
          {isEn ? 'Enter a positive quantity, e.g. 1/2 kg.' : 'Nhập số lượng lớn hơn 0, ví dụ 1/2 kg.'}
        </p>}
        {guest && <p className="text-xs text-stone-600 dark:text-stone-300">
          {isEn ? 'Guest lists are cleared on reload.' : 'Danh sách của khách sẽ mất khi tải lại trang.'}
        </p>}
        {previewPriceVnd !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400 px-1">
            <span>
              {isEn ? 'Auto category:' : 'Tự phân loại quầy:'}{' '}
              <strong className="text-stone-700 dark:text-stone-200">
                {isEn ? aisleTitles[inputAisle].labelEn : aisleTitles[inputAisle].labelVi}
              </strong>
            </span>
            <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              {isEn
                ? `Est. ~${formatVnd(previewPriceVnd, language)}`
                : `Ước tính ~${formatVnd(previewPriceVnd, language)}`}
            </span>
          </div>
        )}
      </form>
      )}

      {/* Shopping Items List: Toggle By Aisle vs By Recipe */}
      {items.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-10 text-center">
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">
            {t.emptyShopping}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 max-w-md mx-auto leading-relaxed">
            {isEn
              ? 'Open "Daily Menu" and click "Add menu to shopping list" to gather all ingredients automatically.'
              : 'Vào mục "Thực Đơn Hôm Nay" và nhấn "Thêm thực đơn vào đi chợ" để tự động gom toàn bộ nguyên liệu.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* View Mode Bar: By Aisle | By Recipe */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums">
              {groupBy === 'aisle'
                ? isEn
                  ? 'Grouped by market aisle for faster shopping'
                  : 'Xếp theo quầy hàng để đi chợ nhanh gọn'
                : isEn
                  ? `${recipeGroups.length} dish group(s) - remove any dish in 1 click`
                  : `${recipeGroups.length} nhóm món - có thể gỡ riêng nguyên liệu từng món trong 1 chạm`}
            </span>
            <div
              role="tablist"
              aria-label={isEn ? 'Group shopping list' : 'Kiểu nhóm danh sách đi chợ'}
              className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={groupBy === 'aisle'}
                onClick={() => setGroupBy('aisle')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  groupBy === 'aisle'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {isEn ? 'By aisle' : 'Theo quầy'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={groupBy === 'recipe'}
                onClick={() => setGroupBy('recipe')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  groupBy === 'recipe'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {isEn ? 'By dish' : 'Theo món ăn'}
              </button>
            </div>
          </div>

            {groupBy === 'aisle' ? (
              <div
                key="view-aisle"
                className="space-y-4 animate-in fade-in duration-150"
              >
                {aisles.map((aisle) => {
                  const aisleItems = items.filter((item) => item.aisle === aisle);
                  if (aisleItems.length === 0) return null;
                  const aisleSubtotal = aisleItems.reduce((sum, item) => sum + getItemPrice(item), 0);

                  return (
                    <div
                      key={aisle}
                      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-stone-100 dark:border-stone-800">
                        <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
                          {isEn ? aisleTitles[aisle].labelEn : aisleTitles[aisle].labelVi}
                        </h3>
                        <div className="flex items-center gap-2.5 text-xs tabular-nums">
                          <span className="font-semibold text-stone-800 dark:text-stone-200">
                            ~{formatVnd(aisleSubtotal, language)}
                          </span>
                          <span className="text-stone-400">
                            {aisleItems.length} {isEn ? (aisleItems.length === 1 ? 'item' : 'items') : 'món'}
                          </span>
                        </div>
                      </div>

                      <div className="divide-y divide-stone-100 dark:divide-stone-800/60">
                        {[...aisleItems]
                          .sort((a, b) => Number(a.checked) - Number(b.checked))
                          .map((item) => renderShoppingRow(item))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                key="view-recipe"
                className="space-y-4 animate-in fade-in duration-150"
              >
                {recipeGroups.map((group) => {
                  const groupSubtotal = group.items.reduce((sum, item) => sum + getItemPrice(item), 0);
                  const checkedInGroup = group.items.filter((i) => i.checked).length;

                  return (
                    <div
                      key={group.origin}
                      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-stone-100 dark:border-stone-800">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm truncate">
                            {group.origin}
                          </h3>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                            {checkedInGroup}/{group.items.length} {isEn ? 'bought' : 'đã mua'} · ~
                            {formatVnd(groupSubtotal, language)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecipeGroup(group.origin, group.items)}
                          className="h-7 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200 transition-[color,background-color,transform] active:scale-[0.97] shrink-0"
                        >
                          {isEn ? 'Remove dish' : 'Gỡ món này'}
                        </button>
                      </div>

                      <div className="divide-y divide-stone-100 dark:divide-stone-800/60">
                        {[...group.items]
                          .sort((a, b) => Number(a.checked) - Number(b.checked))
                          .map((item) => renderShoppingRow(item, group.origin))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          {/* Bottom Total Estimation Strip (Spent vs Remaining) */}
          <div className="bg-stone-100 dark:bg-stone-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="text-stone-600 dark:text-stone-400 font-medium tabular-nums">
              {isEn ? 'In basket:' : 'Đã bỏ giỏ:'}{' '}
              <strong className="text-stone-900 dark:text-stone-100">{checkedCount}/{items.length}</strong>{' '}
              ({formatVnd(spentCost, language)})
            </span>
            <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
              {isEn ? 'Remaining:' : 'Còn cần chi:'}{' '}
              <span className="text-base text-stone-900 dark:text-stone-50">
                ~{formatVnd(remainingCost, language)}
              </span>
            </span>
          </div>
        </div>
      )}

      {!marketMode && kitchenFinance && onUpdateMonthlyBudget && (
        <KitchenBudgetPanel
          store={kitchenFinance}
          onToggleSpend={onToggleSpend}
          onUpdateBudget={onUpdateMonthlyBudget}
          language={language}
        />
      )}
        </>
      )}

      {undoEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[75] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 py-3 shadow-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-150"
          >
            <span className="text-xs font-semibold truncate">{undoEntry.label}</span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 transition-colors"
            >
              {isEn ? 'Undo' : 'Hoàn tác'}
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
};
