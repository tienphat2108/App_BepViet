import React, { useMemo, useState } from 'react';
import type { Language, Recipe, User } from '../types';
import { loadFoodLog } from '../services/foodApi';
import { loadWellnessLog } from '../services/wellnessLog';
import type { KitchenFinanceStore } from '../services/kitchenFinance';
import {
  buildMonthlyKitchenInsights,
  exportMonthlyInsightsCardPng,
} from '../utils/monthlyInsights';

interface MonthlyInsightsPanelProps {
  user: User;
  recipes: Recipe[];
  kitchenFinance?: KitchenFinanceStore;
  language: Language;
  onSelectRecipe?: (recipe: Recipe) => void;
}

export const MonthlyInsightsPanel: React.FC<MonthlyInsightsPanelProps> = ({
  user,
  recipes,
  kitchenFinance,
  language,
  onSelectRecipe,
}) => {
  const isEn = language === 'en';
  const [downloaded, setDownloaded] = useState(false);

  const insights = useMemo(() => {
    const foodLog = loadFoodLog();
    const wellness = loadWellnessLog();
    return buildMonthlyKitchenInsights({
      user,
      recipes,
      finance: kitchenFinance,
      foodLog,
      wellness,
    });
  }, [user, recipes, kitchenFinance]);

  const recipeById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  return (
    <section
      aria-label={isEn ? 'Monthly kitchen insights' : 'Tổng kết căn bếp hàng tháng'}
      className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-400 tabular-nums">
            {isEn ? `Monthly Wrapped · ${insights.monthKey}` : `Tổng kết tháng · ${insights.monthKey}`}
          </p>
          <h3 className="mt-1 text-lg sm:text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {isEn ? 'Your Kitchen & Nutrition Report' : 'Báo Cáo Bếp Nhà & Dinh Dưỡng 30 Ngày'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {isEn
              ? 'Aggregated automatically from your cooking history, fridge rescues, spending and wellness logs.'
              : 'Tổng hợp tự động từ lịch sử nấu ăn, chi tiêu đi chợ, giải cứu tủ lạnh và nhật ký dinh dưỡng.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exportMonthlyInsightsCardPng(insights, { userName: user.name, language });
            setDownloaded(true);
            window.setTimeout(() => setDownloaded(false), 2500);
          }}
          className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity shrink-0"
        >
          {downloaded
            ? (isEn ? 'PNG card downloaded' : 'Đã tải thẻ tổng kết PNG')
            : (isEn ? 'Download PNG report' : 'Tải thẻ tổng kết (PNG)')}
        </button>
      </div>

      {/* 4 core KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Home meals this month' : 'Bữa cơm nấu tại nhà'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {insights.mealsCookedThisMonth}
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn ? `All-time: ${insights.totalMealsAllTime}` : `Tích lũy: ${insights.totalMealsAllTime} món`}
          </span>
        </div>

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Est. dining-out savings' : 'Tiết kiệm so với ăn ngoài'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-emerald-700 dark:text-emerald-400">
            {insights.eatingOutSavingsVnd.toLocaleString('vi-VN')} đ
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn
              ? `Market spend: ${insights.totalSpentVnd.toLocaleString('en-US')} đ`
              : `Đã chi chợ: ${insights.totalSpentVnd.toLocaleString('vi-VN')} đ`}
          </span>
        </div>

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'World food passport' : 'Hộ chiếu 51 quốc gia'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {insights.unlockedCountries}/{insights.totalCountries}
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn ? 'Countries unlocked' : 'Quốc gia đã nấu thử'}
          </span>
        </div>

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Fridge items rescued' : 'Thực phẩm giải cứu'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {insights.rescuedCount}
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            ~{insights.rescuedSavingsVnd.toLocaleString('vi-VN')} đ
          </span>
        </div>
      </div>

      {/* Top cooked dishes + Wellness 30-day block */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {isEn ? 'Top cooked dishes' : 'Top món nấu nhiều nhất'}
          </h4>
          {insights.topDishes.length > 0 ? (
            <ol className="divide-y divide-stone-100 dark:divide-stone-800">
              {insights.topDishes.map((item, idx) => {
                const matched = recipeById.get(item.recipeId);
                return (
                  <li key={item.recipeId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={!matched || !onSelectRecipe}
                      onClick={() => matched && onSelectRecipe?.(matched)}
                      className="text-left font-medium text-stone-800 dark:text-stone-200 hover:underline truncate disabled:no-underline"
                    >
                      <span className="text-stone-400 mr-2 tabular-nums">{idx + 1}.</span>
                      {item.title}
                    </button>
                    <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                      {item.count} {isEn ? 'times' : 'lần'}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? 'Complete a recipe in Cooking Mode to build your monthly top dishes.'
                : 'Hoàn thành món đầu tiên trong Chế độ Nấu ăn để ghi nhận bảng xếp hạng tháng.'}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3 tabular-nums">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {isEn ? '30-Day Nutrition & Habits' : 'Dinh dưỡng & Thói quen 30 ngày'}
          </h4>
          <dl className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Average daily calories' : 'Calo trung bình / ngày'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.avgDailyCalories > 0 ? `${insights.avgDailyCalories.toLocaleString('vi-VN')} kcal` : '-'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Days on calorie target' : 'Ngày đạt mục tiêu calo'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.daysOnCalorieTarget}/{insights.loggedCalorieDays}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Average water intake' : 'Lượng nước trung bình'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.avgDailyWaterMl > 0 ? `${insights.avgDailyWaterMl.toLocaleString('vi-VN')} ml/ngày` : '-'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Workouts completed' : 'Buổi tập thể dục trong tháng'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.workoutDaysThisMonth} {isEn ? 'sessions' : 'buổi'}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
};
