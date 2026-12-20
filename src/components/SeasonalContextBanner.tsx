import React, { useEffect, useState } from 'react';
import type { Language } from '../types';
import {
  extractHolidayId,
  getHolidayById,
  getSeasonalContext,
  VIETNAMESE_HOLIDAYS,
  type WeatherMood,
} from '../utils/vnCalendar';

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
  const [ctx, setContext] = useState(() => getSeasonalContext());
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      const now = new Date();
      setContext(getSeasonalContext(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime());
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const selectedHolidayId = extractHolidayId(activeMood);
  const selectedHoliday = selectedHolidayId ? getHolidayById(selectedHolidayId) : null;
  const [showHolidayPicker, setShowHolidayPicker] = useState(Boolean(ctx.activeHoliday));

  const defaultHolidayMood = ctx.upcomingHoliday?.holiday.mood ?? 'holiday:tet_nguyen_dan';

  const moods: Array<{ id: WeatherMood; labelVi: string; labelEn: string }> = [
    { id: 'auto', labelVi: 'Tất cả', labelEn: 'All' },
    { id: 'rainy_cool', labelVi: 'Mưa lạnh ấm bụng', labelEn: 'Warm & cozy' },
    { id: 'hot_sunny', labelVi: 'Nắng nóng giải nhiệt', labelEn: 'Cooling & light' },
    { id: 'vegetarian_lunar', labelVi: 'Chay Mùng 1 / Rằm', labelEn: 'Lunar vegetarian' },
    { id: 'weekend_feast', labelVi: 'Mâm cuối tuần 4-6 người', labelEn: 'Weekend feast' },
  ];

  const isHolidayActive = Boolean(selectedHoliday);
  const holidaySectionOpen = showHolidayPicker;

  return (
    <section
      aria-label={isEn ? 'Seasonal Vietnamese context' : 'Gợi ý theo mùa, Lịch Âm và ngày lễ'}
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
            {ctx.upcomingHoliday && (
              <>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowHolidayPicker(true);
                    onSelectMood(ctx.upcomingHoliday!.holiday.mood);
                  }}
                  className="font-semibold text-amber-700 dark:text-amber-400 hover:underline underline-offset-2"
                >
                  {ctx.upcomingHoliday.daysUntil === 0
                    ? isEn
                      ? `Holiday: ${ctx.upcomingHoliday.holiday.shortEn}`
                      : `Đang dịp ${ctx.upcomingHoliday.holiday.shortVi}`
                    : isEn
                      ? `${ctx.upcomingHoliday.holiday.shortEn} in ${ctx.upcomingHoliday.daysUntil}d`
                      : `Sắp tới ${ctx.upcomingHoliday.holiday.shortVi} (còn ${ctx.upcomingHoliday.daysUntil} ngày)`}
                </button>
              </>
            )}
          </div>
          <h2 className="text-base font-heading font-semibold text-stone-900 dark:text-stone-50">
            {selectedHoliday
              ? isEn
                ? selectedHoliday.headlineEn
                : selectedHoliday.headlineVi
              : isEn
                ? ctx.headlineEn
                : ctx.headlineVi}
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {selectedHoliday
              ? isEn
                ? `Suggested for ${selectedHoliday.nameEn} (${selectedHoliday.dateHintEn}): ${selectedHoliday.featuredDishesEn.join(', ')}.`
                : `Món tiêu biểu dịp ${selectedHoliday.nameVi} (${selectedHoliday.dateHintVi}): ${selectedHoliday.featuredDishesVi.join(', ')}.`
              : isEn
                ? ctx.subtitleEn
                : ctx.subtitleVi}
          </p>
        </div>

        {(ctx.lunar.isVegetarianDay || selectedHolidayId === 'vu_lan') && onApplyVegetarianMenu && (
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
              onClick={() => {
                setShowHolidayPicker(false);
                onSelectMood(mood.id);
              }}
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

        <button
          type="button"
          aria-expanded={holidaySectionOpen}
          onClick={() => {
            if (isHolidayActive) {
              setShowHolidayPicker((prev) => !prev);
            } else {
              setShowHolidayPicker(true);
              onSelectMood(defaultHolidayMood);
            }
          }}
          className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors ${
            isHolidayActive
              ? 'bg-amber-600 border-amber-600 text-white'
              : 'bg-white dark:bg-stone-900 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:border-amber-500'
          }`}
        >
          {selectedHoliday
            ? isEn
              ? `Holiday: ${selectedHoliday.shortEn}`
              : `Ngày lễ: ${selectedHoliday.shortVi}`
            : isEn
              ? 'Holiday dishes'
              : 'Món ngày lễ'}
        </button>
      </div>

      {holidaySectionOpen && (
        <div
          role="group"
          aria-label={isEn ? 'Select a holiday' : 'Chọn dịp lễ'}
          className="pt-2.5 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center gap-1.5"
        >
          {VIETNAMESE_HOLIDAYS.map((holiday) => {
            const active = activeMood === holiday.mood;
            return (
              <button
                key={holiday.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectMood(holiday.mood)}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                    : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
                }`}
              >
                {isEn ? holiday.shortEn : holiday.shortVi}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
