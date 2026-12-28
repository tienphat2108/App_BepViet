import { timeLabel, unverifiedDuration } from '../utils/mealDbReview';
import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { localImageSrcSet, resolveLocalImage } from '../assets/images';
import { useModalA11y } from '../hooks/useModalA11y';
import type { Language, Recipe, RecipePantryMatch } from '../types';
import { formatVnd } from '../utils/i18n';
import { buildRecipeComparison } from '../utils/recipeCompare';

interface RecipeCompareModalProps {
  open: boolean;
  recipes: Recipe[];
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  hasPantryItems: boolean;
  language: Language;
  onRemoveRecipe: (recipeId: string) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onClose: () => void;
}

export const RecipeCompareModal: React.FC<RecipeCompareModalProps> = ({
  open,
  recipes,
  pantryMatchMap,
  hasPantryItems,
  language,
  onRemoveRecipe,
  onSelectRecipe,
  onStartCooking,
  onClose,
}) => {
  const isEn = language === 'en';
  useModalA11y(open, onClose);

  const comparison = useMemo(
    () => buildRecipeComparison(recipes, pantryMatchMap),
    [recipes, pantryMatchMap],
  );

  if (!open || comparison.items.length === 0) return null;

  const difficultyLabel = (d: Recipe['difficulty']) => {
    if (d === 'easy') return isEn ? 'Easy' : 'Dễ';
    if (d === 'medium') return isEn ? 'Medium' : 'Vừa';
    return isEn ? 'Master' : 'Kỳ công';
  };

  const bestText = 'text-emerald-700 dark:text-emerald-400 font-semibold';
  const normalText = 'text-stone-800 dark:text-stone-200';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Compare dishes side by side' : 'So sánh món ăn cạnh nhau'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              {isEn ? 'Compare dishes side by side' : 'So sánh món ăn cạnh nhau'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? 'Values highlighted in green mark the strongest option in each row.'
                : 'Chỉ số in màu xanh đánh dấu món tối ưu nhất ở từng tiêu chí.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close comparison' : 'Đóng bảng so sánh'}
            className="min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-6">
          {/* Mobile stacked comparison cards (avoids horizontal table overflow on narrow phones) */}
          <div className="sm:hidden space-y-3">
            {comparison.items.map((row) => {
              const title = isEn && row.recipe.titleEn ? row.recipe.titleEn : row.recipe.title;
              return (
                <article
                  key={`mobile-${row.recipe.id}`}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-800/40 p-3.5 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={resolveLocalImage(row.recipe.image)}
                      srcSet={localImageSrcSet(row.recipe.image)}
                      sizes="96px"
                      alt={title}
                      className="w-20 h-16 rounded-xl object-cover shrink-0 bg-stone-200 dark:bg-stone-800"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-heading font-semibold text-sm text-stone-900 dark:text-stone-50 leading-snug line-clamp-2">
                        {title}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {(row.recipe.country || 'Việt Nam').replace(/\s*\([^)]*\)$/, '')} · {difficultyLabel(row.recipe.difficulty)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveRecipe(row.recipe.id)}
                      aria-label={isEn ? `Remove ${title}` : `Bỏ ${title}`}
                      className="min-h-11 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-600 dark:text-stone-300 shrink-0"
                    >
                      {isEn ? 'Remove' : 'Bỏ'}
                    </button>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div className="rounded-xl bg-white dark:bg-stone-900 p-2 border border-stone-200/70 dark:border-stone-800">
                      <dt className="text-[11px] text-stone-500">{isEn ? 'Time' : 'Thời gian'}</dt>
                      <dd className={comparison.fastestId === row.recipe.id ? bestText : normalText}>{timeLabel(row.recipe, isEn)}</dd>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 p-2 border border-stone-200/70 dark:border-stone-800">
                      <dt className="text-[11px] text-stone-500">{isEn ? 'Calories' : 'Calo / phần'}</dt>
                      <dd className={comparison.lowestCalId === row.recipe.id ? bestText : normalText}>{row.calories} kcal</dd>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 p-2 border border-stone-200/70 dark:border-stone-800">
                      <dt className="text-[11px] text-stone-500">{isEn ? 'Protein' : 'Đạm'}</dt>
                      <dd className={comparison.highestProteinId === row.recipe.id ? bestText : normalText}>{row.protein} g</dd>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 p-2 border border-stone-200/70 dark:border-stone-800">
                      <dt className="text-[11px] text-stone-500">GI</dt>
                      <dd className={comparison.lowestGiId === row.recipe.id ? bestText : normalText}>
                        {isEn ? row.gi.labelEn : row.gi.labelVi} ({row.gi.estimatedGi})
                      </dd>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 p-2 border border-stone-200/70 dark:border-stone-800">
                      <dt className="text-[11px] text-stone-500">{isEn ? 'Est. cost' : 'Chi phí'}</dt>
                      <dd className={comparison.cheapestId === row.recipe.id ? bestText : normalText}>
                        ~{formatVnd(row.costPerServingVnd, language)}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 p-2 border border-stone-200/70 dark:border-stone-800">
                      <dt className="text-[11px] text-stone-500">{isEn ? 'Fridge' : 'Tủ lạnh'}</dt>
                      <dd className={comparison.bestPantryId === row.recipe.id ? bestText : normalText}>
                        {hasPantryItems && row.pantryMatchPercent !== null
                          ? `${row.pantryMatchedCount}/${row.pantryTotalCount} (${row.pantryMatchPercent}%)`
                          : isEn ? 'Empty' : 'Chưa nhập'}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectRecipe(row.recipe);
                      }}
                      className="flex-1 min-h-11 px-3 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-200"
                    >
                      {isEn ? 'Details' : 'Chi tiết'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartCooking(row.recipe);
                      }}
                      className="flex-1 min-h-11 px-3 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
                    >
                      {isEn ? 'Cook' : 'Vào bếp'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <table className="hidden sm:table w-full min-w-[560px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 align-top">
                <th scope="col" className="w-40 pb-4 pr-3 text-xs font-medium text-stone-500 dark:text-stone-400">
                  {isEn ? 'Criteria' : 'Tiêu chí'}
                </th>
                {comparison.items.map(({ recipe }) => {
                  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
                  return (
                    <th key={recipe.id} scope="col" className="pb-4 px-3 font-normal">
                      <div className="space-y-2.5">
                        <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800">
                          <img
                            src={resolveLocalImage(recipe.image)}
                            srcSet={localImageSrcSet(recipe.image)}
                            sizes="220px"
                            alt={title}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => onRemoveRecipe(recipe.id)}
                            aria-label={isEn ? `Remove ${title}` : `Bỏ ${title}`}
                            className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-stone-950/75 text-white text-[11px] font-medium hover:bg-stone-950 transition-colors"
                          >
                            {isEn ? 'Remove' : 'Bỏ'}
                          </button>
                        </div>
                        <div>
                          <p className="font-heading font-semibold text-stone-900 dark:text-stone-50 line-clamp-2 leading-snug">
                            {title}
                          </p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                            {(recipe.country || 'Việt Nam').replace(/\s*\([^)]*\)$/, '')} · {difficultyLabel(recipe.difficulty)}
                          </p>
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80 tabular-nums">
              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Total time' : 'Tổng thời gian'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3">
                    <span className={comparison.fastestId === row.recipe.id ? bestText : normalText}>
                      {timeLabel(row.recipe, isEn)}
                    </span>
                    <span className="block text-[11px] text-stone-400">
                      {unverifiedDuration(row.recipe) ? null : isEn
                        ? `Prep ${row.recipe.prepTimeMinutes}m · Cook ${row.recipe.cookTimeMinutes}m`
                        : `Sơ chế ${row.recipe.prepTimeMinutes}p · Nấu ${row.recipe.cookTimeMinutes}p`}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Calories / serving' : 'Năng lượng / phần'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3">
                    <span className={comparison.lowestCalId === row.recipe.id ? bestText : normalText}>
                      {row.calories} kcal
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Protein' : 'Đạm (Protein)'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3">
                    <span className={comparison.highestProteinId === row.recipe.id ? bestText : normalText}>
                      {row.protein} g
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Carbs / Fat' : 'Tinh bột / Chất béo'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3 text-stone-700 dark:text-stone-300">
                    {row.carbs} g / {row.fat} g
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Glycemic Index (GI)' : 'Chỉ số đường huyết (GI)'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3">
                    <span className={comparison.lowestGiId === row.recipe.id ? bestText : normalText}>
                      {isEn ? row.gi.labelEn : row.gi.labelVi} ({row.gi.estimatedGi})
                    </span>
                    <span className="block text-[11px] text-stone-400">
                      GL {row.gi.glycemicLoad}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Est. cost / serving' : 'Chi phí dự tính / phần'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3">
                    <span className={comparison.cheapestId === row.recipe.id ? bestText : normalText}>
                      ~{formatVnd(row.costPerServingVnd, language)}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Fridge match' : 'Khớp tủ lạnh'}
                </th>
                {comparison.items.map((row) => (
                  <td key={row.recipe.id} className="py-3 px-3">
                    {hasPantryItems && row.pantryMatchPercent !== null ? (
                      <span className={comparison.bestPantryId === row.recipe.id ? bestText : normalText}>
                        {row.pantryMatchedCount}/{row.pantryTotalCount} ({row.pantryMatchPercent}%)
                      </span>
                    ) : (
                      <span className="text-stone-400">
                        {isEn ? 'Fridge empty' : 'Chưa nhập tủ lạnh'}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="pt-4 pr-3 font-medium text-stone-600 dark:text-stone-400">
                  {isEn ? 'Actions' : 'Thao tác'}
                </th>
                {comparison.items.map(({ recipe }) => (
                  <td key={recipe.id} className="pt-4 px-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectRecipe(recipe);
                        }}
                        className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                      >
                        {isEn ? 'Details' : 'Chi tiết'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onStartCooking(recipe);
                        }}
                        className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                      >
                        {isEn ? 'Cook' : 'Vào bếp'}
                      </button>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
