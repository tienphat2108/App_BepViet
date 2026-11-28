import React, { useState } from 'react';
import { 
  Check, 
  Trash2, 
  Copy, 
  Plus, 
  CheckSquare, 
  ShoppingBag, 
  Share2,
  Tag
} from 'lucide-react';
import { ShoppingItem, AisleType, Language } from '../types';
import { getTranslation } from '../utils/i18n';

interface ShoppingListViewProps {
  items: ShoppingItem[];
  onToggleItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onAddItem: (item: ShoppingItem) => void;
  onClearChecked: () => void;
  language: Language;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  items,
  onToggleItem,
  onDeleteItem,
  onAddItem,
  onClearChecked,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [inputName, setInputName] = useState('');
  const [inputQuantity, setInputQuantity] = useState('1 phần');
  const [inputAisle, setInputAisle] = useState<AisleType>('vegetable');
  const [copiedNotification, setCopiedNotification] = useState(false);

  const handleAddNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputName.trim()) return;

    const newItem: ShoppingItem = {
      id: `custom-shop-${Date.now()}`,
      name: inputName.trim(),
      quantity: inputQuantity.trim() || '1 phần',
      aisle: inputAisle,
      checked: false,
      recipeOrigin: isEn ? 'Custom Item' : 'Tự thêm',
      estimatedPriceVnd: 20000,
    };
    onAddItem(newItem);
    setInputName('');
    setInputQuantity('1 phần');
  };

  const handleCopyList = () => {
    if (items.length === 0) return;
    const textLines = [
      `DANH SACH DI CHO - BEP VIET (${new Date().toLocaleDateString('vi-VN')}):`,
      '--------------------------------',
      ...items.map((i) => `${i.checked ? '[X]' : '[ ]'} ${i.name} (${i.quantity}) [${i.recipeOrigin || 'Nguyên liệu'}]`),
      '--------------------------------',
      `Ước tính tổng chi phí: ~${totalCost.toLocaleString('vi-VN')} đ`,
    ];
    navigator.clipboard.writeText(textLines.join('\n'));
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 3000);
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
  const totalCost = items.reduce((sum, item) => sum + (item.estimatedPriceVnd || 15000), 0);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
              {t.shoppingTitle}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {t.shoppingSubtitle}
            </p>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyList}
            disabled={items.length === 0}
            className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            title={t.copyList}
          >
            <Share2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>{isEn ? 'Share list' : 'Chia sẻ Zalo/SMS'}</span>
          </button>

          {checkedCount > 0 && (
            <button
              onClick={onClearChecked}
              className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t.clearChecked} ({checkedCount})</span>
            </button>
          )}
        </div>
      </div>

      {copiedNotification && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-medium flex items-center gap-2 border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{t.copiedAlert}</span>
        </div>
      )}

      {/* Add Custom Item Form */}
      <form onSubmit={handleAddNew} className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <input
            type="text"
            aria-label={isEn ? 'Ingredient name' : 'Tên nguyên liệu'}
            value={inputName}
            onChange={(e) => setInputName(e.target.value)}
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
            onChange={(e) => setInputAisle(e.target.value as AisleType)}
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
      </form>

      {/* Shopping Items List Grouped by Aisle */}
      {items.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-12 text-center">
          <ShoppingBag className="w-12 h-12 text-stone-300 dark:text-stone-700 mx-auto mb-3" />
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">
            {t.emptyShopping}
          </h3>
          <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
            Vào tab "Thực Đơn Hôm Nay" và nhấn nút "Thêm vào danh sách đi chợ" để tự động gom toàn bộ nguyên liệu!
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {aisles.map((aisle) => {
            const aisleItems = items.filter((item) => item.aisle === aisle);
            if (aisleItems.length === 0) return null;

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
                  <span className="text-xs text-stone-400 tabular-nums">
                    {aisleItems.length} món
                  </span>
                </div>

                <div className="divide-y divide-stone-100 dark:divide-stone-800/60">
                  {aisleItems.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3 group"
                    >
                      <button
                        onClick={() => onToggleItem(item.id)}
                        className="flex items-center gap-3 text-left min-w-0 flex-1 focus:outline-none"
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                            item.checked
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'border-stone-300 dark:border-stone-600 hover:border-amber-500'
                          }`}
                        >
                          {item.checked && <Check className="w-3.5 h-3.5" />}
                        </div>

                        <div className="min-w-0">
                          <span
                            className={`text-sm font-medium block truncate ${
                              item.checked
                                ? 'line-through text-stone-400 dark:text-stone-500'
                                : 'text-stone-800 dark:text-stone-200'
                            }`}
                          >
                            {item.name}
                          </span>
                          {item.recipeOrigin && (
                            <span className="text-[11px] text-stone-400 block truncate">
                              Cho món: {item.recipeOrigin}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 px-2 py-0.5 bg-stone-100 dark:bg-stone-800 rounded-md">
                          {item.quantity}
                        </span>

                        <button
                          onClick={() => onDeleteItem(item.id)}
                          className="p-1.5 text-stone-400 hover:text-rose-500 opacity-60 group-hover:opacity-100 transition-opacity"
                          title="Xóa mục này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Bottom Total Estimation Strip */}
          <div className="bg-stone-100 dark:bg-stone-800/80 rounded-2xl p-4 flex items-center justify-between text-xs sm:text-sm">
            <span className="text-stone-600 dark:text-stone-400 font-medium">
              Đã mua: <strong className="text-amber-600 dark:text-amber-400 tabular-nums">{checkedCount}/{items.length}</strong> nguyên liệu
            </span>
            <span className="font-bold text-stone-900 dark:text-stone-100">
              {t.estimatedTotal}{' '}
              <span className="text-base text-amber-600 dark:text-amber-400 tabular-nums">
                ~{totalCost.toLocaleString('vi-VN')} đ
              </span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
