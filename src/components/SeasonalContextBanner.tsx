import React, { useMemo } from 'react';
import type { Language } from '../types';
import { getSeasonalContext, type WeatherMood } from '../utils/vnCalendar';

interface SeasonalContextBannerProps {
  activeMood: WeatherMood;
  onSelectMood: (mood: WeatherMood) => void;
  onApplyVegetarianMenu?: () => void;
  language: Language;
}

export const SeasonalContextBanner: React.FC<SeasonalContextBannerProps> = ({
  activeMood,
  onSelectMood,
  onApplyVegetarianMenu,
  language,
}) => {
  const isEn = language === 'en';
  const ctx = useMemo(() => getSeasonalContext(new Date()), []);

  const moods: Array<{ id: WeatherMood; labelVi: string; labelEn: string }> = [
    { id: 'auto', labelVi: 'Tất cả', labelEn: 'All' },
    { id: 'rainy_cool', labelVi: 'Mưa lạnh ấm bụng', labelEn: 'Warm & cozy' },
    { id: 'hot_sunny', labelVi: 'Nắng nóng giải nhiệt', labelEn: 'Cooling & light' },
    { id: 'vegetarian_lunar', labelVi: 'Chay Mùng 1 / Rằm', labelEn: 'Lunar vegetarian' },
    { id: 'weekend_feast', labelVi: 'Mâm cuối tuần 4-6 người', labelEn: 'Weekend feast' },
  ];

  return (
    <section
      aria-label={isEn ? 'Seasonal Vietnamese context' : 'Gợi ý theo mùa và Lịch Âm Việt Nam'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
            <span className="font-medium text-stone-800 dark:text-stone-200">
              {isEn ? ctx.lunar.labelEn : ctx.lunar.labelVi}
            </span>
            <span aria-hidden="true">/</span>
            <span>{isEn ? ctx.seasonEn : ctx.seasonVi}</span>
          </div>
          <h2 className="text-base font-heading font-semibold text-stone-900 dark:text-stone-50">
            {isEn ? ctx.headlineEn : ctx.headlineVi}
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {isEn ? ctx.subtitleEn : ctx.subtitleVi}
          </p>
        </div>

        {ctx.lunar.isVegetarianDay && onApplyVegetarianMenu && (
          <button
            type="button"
            onClick={onApplyVegetarianMenu}
            className="shrink-0 h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
          >
            {isEn ? 'Switch today to Vegetarian' : 'Đổi thực đơn hôm nay sang Chay'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {moods.map((mood) => {
          const active = activeMood === mood.id;
          return (
            <button
              key={mood.id}
              type="button"
              onClick={() => onSelectMood(mood.id)}
              className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors ${
                active
                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                  : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
              }`}
            >
              {isEn ? mood.labelEn : mood.labelVi}
            </button>
          );
        })}
      </div>
    </section>
  );
};
