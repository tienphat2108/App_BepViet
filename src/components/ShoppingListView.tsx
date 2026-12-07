import React, { useEffect, useMemo, useState } from 'react';
import { 
  Check, 
  Trash2, 
  Plus, 
  ShoppingBag, 
  Share2,
  Tag,
  Refrigerator,
  ArrowRight
} from 'lucide-react';
import { ShoppingItem, AisleType, Language, PantryItem, Recipe, RecipePantryMatch } from '../types';
import { getTranslation } from '../utils/i18n';
import { countExpiringPantryItems, findExpiringItemsWithinDays } from '../utils/pantry';
import { classifyIngredientAisle, estimateIngredientPriceVnd, normalizeIngredientName } from '../utils/shopping';
import { PantrySection } from './PantrySection';
import { KitchenBudgetPanel } from './KitchenBudgetPanel';
import type { KitchenFinanceStore } from '../services/kitchenFinance';

interface ShoppingListViewProps {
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
  onUpdateMonthlyBudget?: (budgetVnd: number) => void;
  language: Language;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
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
  onUpdateMonthlyBudget,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [subTab, setSubTab] = useState<'shopping' | 'pantry'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [inputName, setInputName] = useState('');
  const [inputQuantity, setInputQuantity] = useState('1 phần');
  const [inputAisle, setInputAisle] = useState<AisleType>('vegetable');
  const [aisleManuallyPicked, setAisleManuallyPicked] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [movedNotice, setMovedNotice] = useState<number | null>(null);

  const pantryAlerts = useMemo(() => countExpiringPantryItems(pantryItems), [pantryItems]);
  const rescueCount3d = useMemo(() => findExpiringItemsWithinDays(pantryItems, 3).length, [pantryItems]);

  const previewPriceVnd = useMemo(() => {
    const trimmed = inputName.trim();
    if (!trimmed) return null;
    return estimateIngredientPriceVnd(trimmed, inputQuantity.trim() || '1 phần', inputAisle);
  }, [inputName, inputQuantity, inputAisle]);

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
    const cleanQty = inputQuantity.trim() || '1 phần';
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
    setInputQuantity('1 phần');
    setAisleManuallyPicked(false);
  };

  const handleCopyList = async () => {
    if (items.length === 0) return;
    const groupedLines: string[] = [
      `DANH SACH DI CHO - BEP VIET (${new Date().toLocaleDateString('vi-VN')}):`,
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
    groupedLines.push(`Tong du toan: ~${totalCost.toLocaleString('vi-VN')} d`);
    const payload = groupedLines.join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Danh sách đi chợ - Bếp Việt', text: payload });
      } else {
        await navigator.clipboard.writeText(payload);
        setCopiedNotification(true);
        setTimeout(() => setCopiedNotification(false), 3000);
      }
    } catch {
      // Bỏ qua nếu người dùng đóng hộp thoại chia sẻ
    }
  };

  const pantryNameIndex = useMemo(() => {
    const map = new Map<string, PantryItem>();
    for (const p of pantryItems) {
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

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              {subTab === 'pantry' ? <Refrigerator className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
            </div>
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
          </div>

          {/* Segmented Switcher: Shopping / Pantry */}
          <div
            role="tablist"
            aria-label={isEn ? 'Market and pantry tabs' : 'Chuyển giữa Đi chợ và Tủ lạnh'}
            className="inline-flex p-1 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'shopping'}
              onClick={() => setSubTab('shopping')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                subTab === 'shopping'
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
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
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                subTab === 'pantry'
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Refrigerator className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
                onClick={handleCopyList}
                disabled={items.length === 0}
                className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                title={t.copyList}
              >
                <Share2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>{isEn ? 'Share list' : 'Chia sẻ Zalo/SMS'}</span>
              </button>

              {checkedCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleMoveToPantry}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <Refrigerator className="w-4 h-4" />
                    <span>
                      {isEn
                        ? `Move ${checkedCount} bought to Fridge`
                        : `Chuyển ${checkedCount} món đã mua vào Tủ lạnh`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onClearChecked}
                    className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t.clearChecked} ({checkedCount})</span>
                  </button>
                </>
              )}
            </div>

            {items.length > 0 && (
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  <span>
                    {isEn
                      ? `Checked ${checkedCount} of ${items.length} items (${progressPercent}%)`
                      : `Đã mua ${checkedCount} / ${items.length} món (${progressPercent}%)`}
                  </span>
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    ~{totalCost.toLocaleString('vi-VN')} đ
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

      {movedNotice !== null && subTab === 'shopping' && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 rounded-2xl text-xs font-medium flex flex-wrap items-center justify-between gap-2 border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {isEn
                ? `Moved ${movedNotice} purchased item${movedNotice === 1 ? '' : 's'} into your Fridge with default storage & expiry.`
                : `Đã chuyển ${movedNotice} món đã mua vào Tủ lạnh kèm ngăn bảo quản và HSD gợi ý.`}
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
          onUpdateItem={onUpdatePantryItem}
          onDeleteItem={onDeletePantryItem}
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
          onClearExpired={onClearExpiredPantry}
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

      {/* Add Custom Item Form */}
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
            placeholder="Số lượng (vd: 500g)"
            className="w-full sm:w-32 px-3 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none"
          />

          <select
            aria-label={isEn ? 'Grocery category' : 'Ngành hàng'}
            value={inputAisle}
            onChange={(e) => handleAisleChange(e.target.value as AisleType)}
            className="w-full sm:w-44 px-3 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200 focus:outline-none"
          >
            {aisles.map((a) => (
              <option key={a} value={a}>
                {isEn ? aisleTitles[a].labelEn : aisleTitles[a].labelVi}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={!inputName.trim()}
            title={!inputName.trim() ? (isEn ? 'Type an ingredient name first' : 'Nhập tên nguyên liệu trước') : undefined}
            className="w-full sm:w-auto px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-amber-600"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addItemBtn}</span>
          </button>
        </div>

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
                ? `Est. ~${previewPriceVnd.toLocaleString('vi-VN')} VND`
                : `Ước tính ~${previewPriceVnd.toLocaleString('vi-VN')} đ`}
            </span>
          </div>
        )}
      </form>

      {/* Shopping Items List Grouped by Aisle */}
      {items.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-12 text-center">
          <ShoppingBag className="w-12 h-12 text-stone-300 dark:text-stone-700 mx-auto mb-3" />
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
        <div className="space-y-5">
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
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-amber-500" />
                    <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                      {isEn ? aisleTitles[aisle].labelEn : aisleTitles[aisle].labelVi}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs tabular-nums">
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      ~{aisleSubtotal.toLocaleString('vi-VN')} đ
                    </span>
                    <span className="text-stone-400">
                      {aisleItems.length} {isEn ? 'items' : 'món'}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-stone-100 dark:divide-stone-800/60">
                  {[...aisleItems].sort((a, b) => Number(a.checked) - Number(b.checked)).map((item) => {
                    const existingPantry = findInPantry(item.name);
                    return (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3 group"
                    >
                      <button
                        onClick={() => onToggleItem(item.id)}
                        className="flex items-center gap-3 text-left min-w-0 flex-1 focus:outline-none"
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                            item.checked
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'border-stone-300 dark:border-stone-600 hover:border-amber-500'
                          }`}
                        >
                          {item.checked && <Check className="w-3.5 h-3.5" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-sm font-medium truncate ${
                                item.checked
                                  ? 'line-through text-stone-400 dark:text-stone-500'
                                  : 'text-stone-800 dark:text-stone-200'
                              }`}
                            >
                              {item.name}
                            </span>
                            {existingPantry && !item.checked && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                {isEn ? `In fridge: ${existingPantry.quantity}` : `Tủ lạnh còn: ${existingPantry.quantity}`}
                              </span>
                            )}
                          </div>
                          {item.recipeOrigin && (
                            <span className="text-[11px] text-stone-400 block truncate">
                              {isEn ? 'For:' : 'Cho món:'} {item.recipeOrigin}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 px-2 py-0.5 bg-stone-100 dark:bg-stone-800 rounded-md tabular-nums">
                          {item.quantity}
                        </span>
                        {onUpdateItem ? (
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            aria-label={isEn ? `Price of ${item.name}` : `Giá thực trả ${item.name}`}
                            value={item.actualPriceVnd ?? getItemPrice(item)}
                            onChange={(e) =>
                              onUpdateItem(item.id, { actualPriceVnd: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-20 px-1.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-md text-right tabular-nums"
                          />
                        ) : (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums min-w-[68px] text-right">
                            ~{getItemPrice(item).toLocaleString('vi-VN')} đ
                          </span>
                        )}

                        <button
                          onClick={() => onDeleteItem(item.id)}
                          className="p-1.5 text-stone-400 hover:text-rose-500 opacity-60 group-hover:opacity-100 transition-opacity"
                          title={isEn ? 'Delete item' : 'Xóa mục này'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Bottom Total Estimation Strip (Spent vs Remaining) */}
          <div className="bg-stone-100 dark:bg-stone-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="text-stone-600 dark:text-stone-400 font-medium tabular-nums">
              {isEn ? 'In basket:' : 'Đã bỏ giỏ:'}{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">{checkedCount}/{items.length}</strong>{' '}
              ({spentCost.toLocaleString('vi-VN')} đ)
            </span>
            <span className="font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {isEn ? 'Remaining:' : 'Còn cần chi:'}{' '}
              <span className="text-base text-amber-600 dark:text-amber-400">
                ~{remainingCost.toLocaleString('vi-VN')} đ
              </span>
            </span>
          </div>
        </div>
      )}

      {kitchenFinance && onUpdateMonthlyBudget && (
        <KitchenBudgetPanel
          store={kitchenFinance}
          onUpdateBudget={onUpdateMonthlyBudget}
          language={language}
        />
      )}
        </>
      )}
    </div>
  );
};
