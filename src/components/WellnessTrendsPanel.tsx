import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Droplets,
  Flame,
  Minus,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { FoodLogByDate, Language } from '../types';
import {
  buildCalorieTrendSeries,
  buildWeightTrendSeries,
  type DailyWellnessData,
} from '../services/wellnessLog';
import {
  formatNextWaterReminder,
  getNextWaterReminderAt,
  WATER_SCHEDULE_EVENT,
} from '../services/waterReminder';

interface WellnessTrendsPanelProps {
  language: Language;
  day: string;
  today: string;
  waterTargetMl: number;
  targetCalories: number;
  tdee: number;
  currentWeightKg: number;
  foodLog: FoodLogByDate;
  wellness: DailyWellnessData;
  onAddWater: (deltaMl: number) => void;
  onLogWeight: (weightKg: number) => void;
}

export const WellnessTrendsPanel: React.FC<WellnessTrendsPanelProps> = ({
  language,
  day,
  today,
  waterTargetMl,
  targetCalories,
  tdee,
  currentWeightKg,
  foodLog,
  wellness,
  onAddWater,
  onLogWeight,
}) => {
  const isEn = language === 'en';
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [nextReminderAt, setNextReminderAt] = useState<number | null>(() => getNextWaterReminderAt());
  const [weightDraft, setWeightDraft] = useState<string>(() =>
    String(wellness.weightByDate[day] ?? currentWeightKg)
  );
  const [weightSavedFlash, setWeightSavedFlash] = useState(false);

  useEffect(() => {
    setWeightDraft(String(wellness.weightByDate[day] ?? currentWeightKg));
  }, [day, wellness.weightByDate, currentWeightKg]);

  useEffect(() => {
    const syncReminder = () => setNextReminderAt(getNextWaterReminderAt());
    window.addEventListener(WATER_SCHEDULE_EVENT, syncReminder);
    const interval = window.setInterval(syncReminder, 60_000);
    return () => {
      window.removeEventListener(WATER_SCHEDULE_EVENT, syncReminder);
      window.clearInterval(interval);
    };
  }, []);

  const waterLoggedMl = wellness.waterByDate[day] || 0;
  const waterPct = waterTargetMl > 0 ? Math.min(100, Math.round((waterLoggedMl / waterTargetMl) * 100)) : 0;
  const cupsLogged = Math.round((waterLoggedMl / 250) * 10) / 10;
  const cupsTarget = Math.max(1, Math.round(waterTargetMl / 250));
  const waterReached = waterLoggedMl >= waterTargetMl && waterTargetMl > 0;

  const calorieSeries = useMemo(
    () => buildCalorieTrendSeries(foodLog, wellness.waterByDate, targetCalories, tdee, today, rangeDays),
    [foodLog, wellness.waterByDate, targetCalories, tdee, today, rangeDays]
  );

  const weightSeries = useMemo(
    () => buildWeightTrendSeries(wellness.weightByDate, currentWeightKg, today, rangeDays),
    [wellness.weightByDate, currentWeightKg, today, rangeDays]
  );

  const loggedCalorieDays = calorieSeries.filter((p) => p.calories > 0);
  const avgCalories =
    loggedCalorieDays.length > 0
      ? Math.round(loggedCalorieDays.reduce((s, p) => s + p.calories, 0) / loggedCalorieDays.length)
      : 0;

  const maxCalChart = Math.max(
    targetCalories * 1.15,
    tdee * 1.05,
    ...calorieSeries.map((p) => p.calories),
    1000
  );
  const targetLineY = 100 - Math.min(96, (targetCalories / maxCalChart) * 92);

  const recordedWeights = weightSeries
    .map((point, index) => ({ ...point, index }))
    .filter((point): point is { date: string; label: string; weight: number; index: number } =>
      point.weight !== null
    );
  const minW = recordedWeights.length > 0 ? Math.min(...recordedWeights.map((p) => p.weight)) - 1.5 : currentWeightKg - 2;
  const maxW = recordedWeights.length > 0 ? Math.max(...recordedWeights.map((p) => p.weight)) + 1.5 : currentWeightKg + 2;
  const spanW = Math.max(1, maxW - minW);
  const latestWeight = recordedWeights[recordedWeights.length - 1]?.weight ?? currentWeightKg;
  const firstWeight = recordedWeights[0]?.weight ?? latestWeight;
  const weightDelta = Math.round((latestWeight - firstWeight) * 10) / 10;

  const weightPolyline = recordedWeights
    .map((point) => {
      const x =
        weightSeries.length > 1 ? (point.index / (weightSeries.length - 1)) * 280 + 10 : 150;
      const y = 92 - ((point.weight - minW) / spanW) * 76;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseFloat(weightDraft.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 250) return;
    onLogWeight(parsed);
    setWeightSavedFlash(true);
    window.setTimeout(() => setWeightSavedFlash(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* 1. Interactive Daily Water Logger */}
      <section className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-gradient-to-br from-sky-50/80 via-white to-white dark:from-sky-950/30 dark:via-stone-900 dark:to-stone-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                waterReached
                  ? 'bg-emerald-500 text-white'
                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
              }`}
            >
              {waterReached ? <Check className="w-5 h-5" /> : <Droplets className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                  {isEn ? 'Daily Water Intake' : 'Lượng Nước Uống Hôm Nay'}
                </h4>
                <span className="text-xs font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
                  {waterLoggedMl.toLocaleString('vi-VN')} / {waterTargetMl.toLocaleString('vi-VN')} ml
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  ({cupsLogged}/{cupsTarget} {isEn ? 'glasses' : 'ly'})
                </span>
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                {day === today && nextReminderAt ? (
                  <>
                    <Bell className="w-3 h-3 text-sky-500 shrink-0" />
                    <span>{formatNextWaterReminder(nextReminderAt, isEn)}</span>
                  </>
                ) : (
                  <span>
                    {isEn
                      ? `Target 35 ml/kg · ${waterPct}% completed`
                      : `Mục tiêu 35 ml/kg cân nặng · Đạt ${waterPct}%`}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAddWater(-250)}
              disabled={waterLoggedMl <= 0}
              aria-label={isEn ? 'Subtract 250 ml' : 'Giảm 250 ml'}
              className="h-9 px-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
              <span>250 ml</span>
            </button>
            <button
              type="button"
              onClick={() => onAddWater(250)}
              className="h-9 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? '+250 ml (1 glass)' : '+250 ml (1 ly)'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddWater(500)}
              className="h-9 px-3 rounded-xl bg-sky-100 dark:bg-sky-900/50 hover:bg-sky-200 dark:hover:bg-sky-900 text-sky-800 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>500 ml</span>
            </button>
          </div>
        </div>

        {/* Water Progress Bar */}
        <div className="mt-3">
          <div
            className="h-2.5 w-full rounded-full bg-sky-100 dark:bg-stone-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={waterLoggedMl}
            aria-valuemin={0}
            aria-valuemax={waterTargetMl}
            aria-label={isEn ? 'Daily water progress' : 'Tiến độ uống nước trong ngày'}
          >
            <div
              style={{ width: `${waterPct}%` }}
              className={`h-full rounded-full transition-[width] duration-300 ${
                waterReached ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
            />
          </div>
        </div>
      </section>

      {/* 2. 7-Day / 30-Day Trends (Calories vs TDEE + Weight Progress) */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
              {isEn ? 'Calorie & Weight Trends' : 'Biểu Đồ Xu Hướng Calo & Cân Nặng'}
            </h4>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {isEn
                ? 'Track intake against your target and monitor weight progression over time'
                : 'Theo dõi calo nạp vào so với mục tiêu và diễn biến cân nặng theo tuần / tháng'}
            </p>
          </div>

          <div
            role="group"
            aria-label={isEn ? 'Trend time range' : 'Khoảng thời gian biểu đồ'}
            className="inline-flex p-0.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
          >
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={rangeDays === days}
                onClick={() => setRangeDays(days)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  rangeDays === days
                    ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                {isEn ? `${days}d` : `${days} ngày`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Calorie Trend SVG Bar Chart */}
          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-500" />
                <span>{isEn ? 'Calories vs Target' : 'Calo nạp vào vs Mục tiêu'}</span>
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                {avgCalories > 0
                  ? isEn
                    ? `Avg ${avgCalories} kcal/d`
                    : `TB ${avgCalories.toLocaleString('vi-VN')} kcal/ngày`
                  : isEn
                    ? `Target ${targetCalories} kcal`
                    : `Mục tiêu ${targetCalories.toLocaleString('vi-VN')} kcal`}
              </span>
            </div>

            <div className="relative">
              <svg
                viewBox="0 0 300 112"
                className="w-full h-32 overflow-visible"
                role="img"
                aria-label={
                  isEn
                    ? `${rangeDays}-day calorie trend chart`
                    : `Biểu đồ calo nạp vào trong ${rangeDays} ngày`
                }
              >
                {/* Target dashed line */}
                <line
                  x1="4"
                  x2="296"
                  y1={targetLineY}
                  y2={targetLineY}
                  stroke="currentColor"
                  strokeDasharray="4 3"
                  className="text-amber-500/70"
                  strokeWidth="1.2"
                />
                {calorieSeries.map((pt, i) => {
                  const slotW = 292 / calorieSeries.length;
                  const barW = Math.max(3, Math.min(22, slotW * 0.62));
                  const x = 4 + i * slotW + (slotW - barW) / 2;
                  const barH = pt.calories > 0 ? Math.max(3, (pt.calories / maxCalChart) * 92) : 2;
                  const y = 100 - barH;
                  const isOverDay = pt.calories > targetCalories + 100;
                  const fillClass =
                    pt.calories === 0
                      ? 'fill-stone-200 dark:fill-stone-700'
                      : isOverDay
                        ? 'fill-rose-500'
                        : 'fill-emerald-500';

                  return (
                    <g key={pt.date}>
                      <rect x={x} y={y} width={barW} height={barH} rx={Math.min(4, barW / 2)} className={fillClass}>
                        <title>{`${pt.label}: ${pt.calories} kcal / ${pt.target} kcal`}</title>
                      </rect>
                      {(rangeDays === 7 || i === 0 || i === calorieSeries.length - 1 || i % 7 === 0) && (
                        <text
                          x={x + barW / 2}
                          y="111"
                          textAnchor="middle"
                          className="fill-stone-400 text-[8px] tabular-nums"
                        >
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-stone-500 dark:text-stone-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {isEn ? 'Within target' : 'Đạt mục tiêu'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                {isEn ? 'Over target' : 'Vượt mục tiêu'}
              </span>
              <span className="tabular-nums">
                {isEn ? `Dashed: ${targetCalories} kcal` : `Nét đứt: ${targetCalories.toLocaleString('vi-VN')} kcal`}
              </span>
            </div>
          </div>

          {/* Weight Trend SVG Line Chart + Quick Weight Logger */}
          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-indigo-500" />
                <span>{isEn ? 'Weight Progress (kg)' : 'Tiến độ cân nặng (kg)'}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums text-stone-700 dark:text-stone-200">
                <span>{latestWeight} kg</span>
                {weightDelta !== 0 && (
                  <span
                    className={`inline-flex items-center gap-0.5 ${
                      weightDelta < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {weightDelta < 0 ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                    {weightDelta > 0 ? `+${weightDelta}` : weightDelta}
                  </span>
                )}
              </span>
            </div>

            <svg
              viewBox="0 0 300 108"
              className="w-full h-24 overflow-visible"
              role="img"
              aria-label={
                isEn
                  ? `${rangeDays}-day weight trend chart`
                  : `Biểu đồ cân nặng trong ${rangeDays} ngày`
              }
            >
              <line x1="10" x2="290" y1="92" y2="92" stroke="currentColor" className="text-stone-200 dark:text-stone-700" strokeWidth="1" />
              {recordedWeights.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={weightPolyline}
                  className="text-indigo-500"
                />
              )}
              {recordedWeights.map((pt) => {
                const x =
                  weightSeries.length > 1 ? (pt.index / (weightSeries.length - 1)) * 280 + 10 : 150;
                const y = 92 - ((pt.weight - minW) / spanW) * 76;
                return (
                  <g key={pt.date}>
                    <circle cx={x} cy={y} r="3.5" className="fill-indigo-600 dark:fill-indigo-400 stroke-white dark:stroke-stone-900" strokeWidth="1.5">
                      <title>{`${pt.label}: ${pt.weight} kg`}</title>
                    </circle>
                    <text x={x} y="104" textAnchor="middle" className="fill-stone-400 text-[8px] tabular-nums">
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            <form onSubmit={handleSaveWeight} className="flex items-center gap-2 pt-1">
              <label htmlFor="quick-weight-input" className="text-[11px] font-medium text-stone-500 dark:text-stone-400 shrink-0">
                {isEn ? 'Log weight:' : 'Ghi cân nặng:'}
              </label>
              <input
                id="quick-weight-input"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="25"
                max="250"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className="w-20 px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <span className="text-[11px] text-stone-400">kg</span>
              <button
                type="submit"
                className="ml-auto px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors"
              >
                {weightSavedFlash
                  ? isEn
                    ? 'Saved'
                    : 'Đã lưu'
                  : isEn
                    ? 'Record'
                    : 'Lưu'}
              </button>
            </form>
          </div>
        </div>

        {/* Hydration Trend Chart + Weekly Digest Summary */}
        <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-sky-600" />
              <span>{isEn ? `Hydration trend (${rangeDays}d)` : `Xu hướng uống nước (${rangeDays} ngày)`}</span>
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {isEn
                ? `${calorieSeries.filter((p) => p.waterMl >= waterTargetMl).length}/${calorieSeries.length} days hit water goal`
                : `${calorieSeries.filter((p) => p.waterMl >= waterTargetMl).length}/${calorieSeries.length} ngày đạt mục tiêu nước`}
            </span>
          </div>
          <svg
            viewBox="0 0 300 72"
            className="w-full h-20 overflow-visible"
            role="img"
            aria-label={isEn ? 'Water intake trend chart' : 'Biểu đồ xu hướng lượng nước uống'}
          >
            {calorieSeries.map((pt, i) => {
              const slotW = 292 / calorieSeries.length;
              const barW = Math.max(3, Math.min(20, slotW * 0.6));
              const x = 4 + i * slotW + (slotW - barW) / 2;
              const maxWater = Math.max(waterTargetMl * 1.2, ...calorieSeries.map((c) => c.waterMl), 2000);
              const barH = pt.waterMl > 0 ? Math.max(3, (pt.waterMl / maxWater) * 54) : 2;
              const y = 58 - barH;
              const hit = pt.waterMl >= waterTargetMl;
              return (
                <g key={`water-${pt.date}`}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={Math.min(4, barW / 2)}
                    className={
                      pt.waterMl === 0
                        ? 'fill-stone-200 dark:fill-stone-700'
                        : hit
                          ? 'fill-sky-600 dark:fill-sky-400'
                          : 'fill-sky-300 dark:fill-sky-700'
                    }
                  >
                    <title>{`${pt.label}: ${pt.waterMl} ml / ${waterTargetMl} ml`}</title>
                  </rect>
                  {(rangeDays === 7 || i === 0 || i === calorieSeries.length - 1 || i % 7 === 0) && (
                    <text
                      x={x + barW / 2}
                      y="70"
                      textAnchor="middle"
                      className="fill-stone-400 text-[8px] tabular-nums"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>
    </div>
  );
};
