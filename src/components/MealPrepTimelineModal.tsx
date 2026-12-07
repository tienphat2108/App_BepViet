import React, { useMemo, useState } from 'react';
import { Clock, Check, Flame, ChefHat, Timer, UtensilsCrossed, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import type { Language, Recipe } from '../types';
import { buildMultiDishTimeline } from '../utils/mealTimeline';
import { AnimatedDialog } from './ui/MotionPrimitives';

interface MealPrepTimelineModalProps {
  open: boolean;
  mealLabel: string;
  dishes: Recipe[];
  language: Language;
  onStartTimer: (label: string, seconds: number, recipeTitle?: string) => void;
  onClose: () => void;
}

export const MealPrepTimelineModal: React.FC<MealPrepTimelineModalProps> = ({
  open,
  mealLabel,
  dishes,
  language,
  onStartTimer,
  onClose,
}) => {
  const isEn = language === 'en';
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  useModalA11y(open, onClose);

  const timeline = useMemo(() => buildMultiDishTimeline(dishes), [dishes]);

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <AnimatedDialog
      open={open}
      onClose={onClose}
      ariaLabel={isEn ? 'Multi-dish cooking timeline' : 'Lộ trình nấu song song cả mâm cơm'}
      maxWidthClass="max-w-2xl"
    >
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50">
                {isEn ? `Parallel cooking plan: ${mealLabel}` : `Nấu song song cả mâm: ${mealLabel}`}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                {isEn
                  ? `Estimated ${timeline.totalParallelMinutes} mins total (saves ~${timeline.savedMinutes} mins vs cooking one by one)`
                  : `Ước tính ${timeline.totalParallelMinutes} phút xong cả mâm (tiết kiệm ~${timeline.savedMinutes} phút so với nấu từng món)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="w-9 h-9 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dishes summary strip */}
        <div className="flex flex-wrap gap-2">
          {timeline.dishes.map((dish) => (
            <span
              key={dish.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-100 dark:bg-stone-800 text-xs font-medium text-stone-700 dark:text-stone-200"
            >
              <Flame className="w-3.5 h-3.5 text-amber-600" />
              <span>{isEn ? dish.titleEn || dish.title : dish.title}</span>
            </span>
          ))}
        </div>

        {/* Shared Prep Callout */}
        {timeline.sharedPrepItems.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex items-start gap-2.5">
            <ChefHat className="w-4 h-4 text-emerald-700 dark:text-emerald-300 mt-0.5 shrink-0" />
            <div className="text-xs text-emerald-900 dark:text-emerald-200">
              <span className="font-semibold">
                {isEn ? 'Prep once for all dishes: ' : 'Sơ chế chung 1 lần cho cả mâm: '}
              </span>
              <span>{timeline.sharedPrepItems.join(', ')}</span>
            </div>
          </div>
        )}

        {/* Parallel Phases Timeline */}
        <ol className="space-y-2.5">
          {timeline.phases.map((item) => {
            const done = checkedIds.includes(item.id);
            const phaseLabel =
              item.phase === 'prep'
                ? isEn ? 'Prep' : 'Sơ chế'
                : item.phase === 'finish'
                  ? isEn ? 'Finish hot' : 'Chốt nóng'
                  : isEn ? 'Cook' : 'Bắt bếp';
            return (
              <li
                key={item.id}
                className={`p-3.5 rounded-2xl border transition-colors ${
                  done
                    ? 'bg-stone-50 dark:bg-stone-900/50 border-stone-200 dark:border-stone-800 opacity-65'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleChecked(item.id)}
                    aria-label={isEn ? 'Mark step done' : 'Đánh dấu hoàn thành bước'}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-stone-300 dark:border-stone-600 hover:border-amber-500'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        <Clock className="w-3 h-3" />
                        +{item.minuteMark}p
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-medium">
                        {phaseLabel}
                      </span>
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        {isEn ? item.recipeTitleEn : item.recipeTitle}
                      </span>
                    </div>
                    <p className={`mt-1 text-xs leading-relaxed ${done ? 'line-through text-stone-400' : 'text-stone-700 dark:text-stone-300'}`}>
                      {isEn ? item.instructionEn : item.instructionVi}
                    </p>
                  </div>

                  {item.timerSeconds && item.timerSeconds >= 60 && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartTimer(
                          `${isEn ? item.recipeTitleEn : item.recipeTitle} (${Math.round(item.timerSeconds! / 60)}p)`,
                          item.timerSeconds!,
                          item.recipeTitle
                        )
                      }
                      className="shrink-0 h-8 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors tabular-nums"
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>{Math.round(item.timerSeconds / 60)}p</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </AnimatedDialog>
  );
};
