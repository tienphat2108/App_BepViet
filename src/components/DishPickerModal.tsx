import { resolveLocalImage } from '../assets/images';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, Flame, Search, X } from 'lucide-react';
import type { Language, MealCuisinePreference, MealSlotKey, Recipe } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { isVietnameseRecipe } from '../utils/mealRandomizer';
import { normalizeIngredientName } from '../utils/shopping';

interface DishPickerModalProps {
  language: Language;
  slot: MealSlotKey;
  slotLabel: string;
  currentRecipeId?: string;
  recipes: Recipe[];
  cuisine: MealCuisinePreference;
  baseCaloriesWithoutSlot: number;
  targetDailyCalories: number;
  onSelect: (recipe: Recipe) => void;
  onClose: () => void;
}

function matchesSlotCategory(recipe: Recipe, slot: MealSlotKey): boolean {
  if (slot === 'breakfast') {
    return recipe.category === 'sang' || recipe.mealTime === 'sang' || recipe.category === 'chay';
  }
  const sub = slot.split('.')[1];
  if (sub === 'man') return recipe.category === 'man' || recipe.category === 'chay';
  return recipe.category === sub;
}

export const DishPickerModal: React.FC<DishPickerModalProps> = ({
  language,
  slot,
  slotLabel,
  currentRecipeId,
  recipes,
  cuisine,
  baseCaloriesWithoutSlot,
  targetDailyCalories,
  onSelect,
  onClose,
}) => {
  const isEn = language === 'en';
  useModalA11y(true, onClose);
  const [query, setQuery] = useState('');
  const [matchCategoryOnly, setMatchCategoryOnly] = useState(true);

  const filtered = useMemo(() => {
    const q = normalizeIngredientName(query);
    return recipes
      .filter((r) => {
        if (matchCategoryOnly && !matchesSlotCategory(r, slot)) return false;
        if (cuisine === 'vietnam' && matchCategoryOnly && !isVietnameseRecipe(r)) return false;
        if (!q) return true;
        const hay = normalizeIngredientName(
          `${r.title} ${r.titleEn || ''} ${r.description} ${(r.tags || []).join(' ')}`
        );
        return hay.includes(q);
      })
      .sort((a, b) => {
        const diffA = Math.abs(baseCaloriesWithoutSlot + a.calories - targetDailyCalories);
        const diffB = Math.abs(baseCaloriesWithoutSlot + b.calories - targetDailyCalories);
        return diffA - diffB;
      });
  }, [recipes, query, matchCategoryOnly, slot, cuisine, baseCaloriesWithoutSlot, targetDailyCalories]);

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain bg-stone-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dish-picker-title"
        className="w-full max-w-xl my-auto max-h-[85dvh] flex flex-col rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 id="dish-picker-title" className="font-bold text-base text-stone-900 dark:text-stone-100">
              {isEn ? `Choose dish: ${slotLabel}` : `Chọn món cho: ${slotLabel}`}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? 'Sorted by closest match to your daily calorie target'
                : 'Sắp xếp ưu tiên các món giúp tổng calo ngày sát TDEE nhất'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-stone-100 dark:border-stone-800 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isEn ? 'Search dish name...' : 'Tìm tên món ăn (vd: thịt kho, canh chua, ức gà)...'}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={matchCategoryOnly}
              onClick={() => setMatchCategoryOnly(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                matchCategoryOnly
                  ? 'bg-amber-600 text-white'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
              }`}
            >
              {isEn ? 'Best fit for this slot' : 'Phù hợp ô này'}
            </button>
            <button
              type="button"
              aria-pressed={!matchCategoryOnly}
              onClick={() => setMatchCategoryOnly(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                !matchCategoryOnly
                  ? 'bg-amber-600 text-white'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
              }`}
            >
              {isEn ? `All dishes (${recipes.length})` : `Tất cả món (${recipes.length})`}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {filtered.length === 0 ? (
            <p className="text-center text-xs text-stone-500 py-8">
              {isEn ? 'No matching dishes found. Try switching to All dishes.' : 'Không tìm thấy món phù hợp. Thử chuyển sang "Tất cả món".'}
            </p>
          ) : (
            filtered.map((dish) => {
              const title = isEn && dish.titleEn ? dish.titleEn : dish.title;
              const isSelected = dish.id === currentRecipeId;
              const projectedTotal = baseCaloriesWithoutSlot + dish.calories;
              const diff = projectedTotal - targetDailyCalories;

              return (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => onSelect(dish)}
                  className={`w-full text-left p-3 rounded-2xl border flex items-center gap-3 transition-colors ${
                    isSelected
                      ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700'
                      : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200/80 dark:border-stone-700/80 hover:border-amber-400 dark:hover:border-amber-600'
                  }`}
                >
                  <img
                    loading="lazy"
                    decoding="async"
                    src={resolveLocalImage(dish.image)}
                    alt={title}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-stone-900 dark:text-stone-100 truncate">
                        {title}
                      </span>
                      {isSelected && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                          <Check className="w-3 h-3" />
                          <span>{isEn ? 'Current' : 'Đang chọn'}</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      <span className="font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-orange-500" />
                        {dish.calories} kcal
                      </span>
                      <span>{dish.protein}g {isEn ? 'protein' : 'đạm'}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {dish.prepTimeMinutes + dish.cookTimeMinutes}p
                      </span>
                      <span
                        className={`font-semibold ${
                          Math.abs(diff) <= 150
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : diff > 150
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isEn ? `Day total: ${projectedTotal}` : `Tổng ngày: ${projectedTotal}`} kcal
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
