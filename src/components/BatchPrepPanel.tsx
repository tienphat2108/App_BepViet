import React, { useMemo, useState } from 'react';
import { formatVnd } from '../utils/i18n';
import { localImageSrcSet, resolveLocalImage } from '../assets/images';
import type { Language, PantryItem, Recipe, ShoppingItem } from '../types';
import {
  buildBatchPrepPlan,
  buildBatchPrepShoppingItems,
} from '../utils/batchPrep';

interface BatchPrepPanelProps {
  boxCount: 3 | 4 | 5;
  setBoxCount: (value: 3 | 4 | 5) => void;
  recipes: Recipe[];
  pantryItems: PantryItem[];
  assumeBasicStaples: boolean;
  language: Language;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onOpenTimeline: (label: string, dishes: Recipe[]) => void;
  onExportShopping: (items: ShoppingItem[], boxCount: number) => void;
}

export const BatchPrepPanel: React.FC<BatchPrepPanelProps> = ({
  boxCount, setBoxCount, recipes,
  pantryItems,
  assumeBasicStaples,
  language,
  onSelectRecipe,
  onStartCooking,
  onOpenTimeline,
  onExportShopping,
}) => {
  const isEn = language === 'en';

  const [servingsPerBox, setServingsPerBox] = useState<1 | 2>(1);
  const [seed, setSeed] = useState(1);
  const [subtractPantry, setSubtractPantry] = useState(true);

  const plan = useMemo(
    () => buildBatchPrepPlan(recipes, { boxCount, servingsPerBox, seed }),
    [recipes, boxCount, servingsPerBox, seed],
  );

  const shoppingItems = useMemo(
    () =>
      buildBatchPrepShoppingItems(plan, {
        pantryItems: subtractPantry ? pantryItems : [],
        assumeBasicStaples: subtractPantry ? assumeBasicStaples : false,
      }),
    [plan, subtractPantry, pantryItems, assumeBasicStaples],
  );

  return (
    <div className="space-y-5">
      <section
        aria-label={isEn ? 'Sunday batch prep settings' : 'Thiết lập sơ chế cơm hộp cuối tuần'}
        className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                {isEn ? 'Workdays to prep' : 'Số ngày cơm hộp'}
              </span>
              <div className="flex gap-1.5">
                {([3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={boxCount === n}
                    onClick={() => setBoxCount(n)}
                    className={`min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                      boxCount === n
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {n} {isEn ? 'boxes' : 'ngày'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                {isEn ? 'Portions per box' : 'Số người / hộp'}
              </span>
              <div className="flex gap-1.5">
                {([1, 2] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={servingsPerBox === s}
                    onClick={() => setServingsPerBox(s)}
                    className={`min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                      servingsPerBox === s
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {s} {isEn ? 'person' : 'người'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSeed((v) => v + 1)}
              className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              {isEn ? 'Shuffle lunchboxes' : 'Đổi bộ hộp mới'}
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenTimeline(
                  isEn ? `Sunday Batch Prep (${boxCount} boxes)` : `Sơ chế Chủ Nhật (${boxCount} hộp cơm)`,
                  plan.boxes.map((b) => b.recipe),
                )
              }
              className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              {isEn ? 'Sunday prep schedule' : 'Lịch nấu gộp Chủ Nhật'}
            </button>
            <button
              type="button"
              onClick={() => onExportShopping(shoppingItems, boxCount)}
              className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90"
            >
              {isEn ? `Export ${shoppingItems.length} groceries` : `Gom ${shoppingItems.length} nguyên liệu`}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-stone-200 dark:border-stone-800 grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
          <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-4 py-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Sunday batch cook time' : 'Thời gian nấu gộp Chủ Nhật'}
            </p>
            <p className="mt-1 text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              {plan.sundayPrepMinutes} {isEn ? 'mins' : 'phút'}
              {plan.savedMinutes > 0 && (
                <span className="ml-2 text-xs font-normal text-emerald-700 dark:text-emerald-400">
                  ({isEn ? `saves ${plan.savedMinutes}m` : `tiết kiệm ${plan.savedMinutes}p`})
                </span>
              )}
            </p>
          </div>

          <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-4 py-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? `Estimated cost / box (${servingsPerBox} ${servingsPerBox > 1 ? 'servings' : 'serving'})`
                : `Chi phí / hộp (${servingsPerBox} khẩu phần)`}
            </p>
            <p className="mt-1 text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              ~{formatVnd(plan.costPerBoxVnd, language)}
              <span className="ml-1.5 text-xs font-normal text-stone-500 dark:text-stone-400">
                / {isEn ? 'box' : 'hộp'}
              </span>
            </p>
          </div>

          <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-4 py-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Average energy / serving' : 'Năng lượng TB / khẩu phần'}
            </p>
            <p className="mt-1 text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              ~{plan.avgCaloriesPerBox} kcal
              <span className="ml-1.5 text-xs font-normal text-stone-500 dark:text-stone-400">
                / {isEn ? 'serving' : 'khẩu phần'}
              </span>
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400 cursor-pointer">
          <input
            type="checkbox"
            checked={subtractPantry}
            onChange={(e) => setSubtractPantry(e.target.checked)}
            className="rounded border-stone-300 dark:border-stone-600"
          />
          {isEn
            ? `Subtract available fridge items (${shoppingItems.length} to buy)`
            : `Trừ nguyên liệu sẵn trong Tủ lạnh (${shoppingItems.length} món cần mua)`}
        </label>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {plan.boxes.map((box) => {
          const title = isEn && box.recipe.titleEn ? box.recipe.titleEn : box.recipe.title;
          return (
            <article
              key={`${box.dayIndex}-${box.recipe.id}`}
              className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? box.dayLabelEn : box.dayLabelVi}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                    box.storageZone === 'freezer'
                      ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  {box.storageZone === 'freezer'
                    ? (isEn ? 'Freezer' : 'Ngăn đông')
                    : (isEn ? 'Fridge' : 'Ngăn mát')}
                </span>
              </div>

              <div className="flex items-start gap-3">
                <img
                  src={resolveLocalImage(box.recipe.image)}
                  srcSet={localImageSrcSet(box.recipe.image)}
                  sizes="68px"
                  alt={title}
                  loading="lazy"
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-stone-100 dark:bg-stone-800"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100 line-clamp-2">
                    {title}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                    {box.recipe.calories} kcal / {isEn ? 'serving' : 'khẩu phần'} · {box.recipe.protein}g {isEn ? 'protein' : 'đạm'}
                  </p>
                </div>
              </div>

              <div className="space-y-1 text-[11px] text-stone-600 dark:text-stone-400 bg-stone-50 dark:bg-stone-950/50 rounded-xl p-2.5">
                <p>
                  <strong className="text-stone-800 dark:text-stone-200">{isEn ? 'Store: ' : 'Bảo quản: '}</strong>
                  {isEn ? box.storageEn : box.storageVi}
                </p>
                <p>
                  <strong className="text-stone-800 dark:text-stone-200">{isEn ? 'Reheat: ' : 'Hâm nóng: '}</strong>
                  {isEn ? box.reheatTipEn : box.reheatTipVi}
                </p>
              </div>

              <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => onSelectRecipe(box.recipe)}
                  className="text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 font-medium"
                >
                  {isEn ? 'View recipe' : 'Xem công thức'}
                </button>
                <button
                  type="button"
                  onClick={() => onStartCooking(box.recipe)}
                  className="text-stone-900 dark:text-stone-100 font-semibold hover:underline"
                >
                  {isEn ? 'Cook now' : 'Vào bếp'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
