import type { FoodLogByDate, Language, Recipe, User } from '../types';
import { summarizeMonthlyFinance, type KitchenFinanceStore } from '../services/kitchenFinance';
import { buildCalorieTrendSeries, isoWeekDateRange, type DailyWellnessData } from '../services/wellnessLog';
import { buildWorldFoodAtlas } from './worldAtlas';
import { localDateKey, localMonthKey } from './localDate';

export interface TopCookedDish {
  recipeId: string;
  title: string;
  count: number;
}

export interface MonthlyKitchenInsights {
  monthKey: string;
  mealsCookedThisMonth: number;
  totalMealsAllTime: number;
  totalSpentVnd: number;
  monthlyBudgetVnd: number;
  eatingOutSavingsVnd: number;
  rescuedCount: number;
  rescuedSavingsVnd: number;
  unlockedCountries: number;
  totalCountries: number;
  topDishes: TopCookedDish[];
  loggedCalorieDays: number;
  daysOnCalorieTarget: number;
  avgDailyCalories: number;
  avgDailyWaterMl: number;
  workoutDaysThisMonth: number;
  streakDays: number;
}

export function buildMonthlyKitchenInsights(params: {
  user: User;
  recipes: Recipe[];
  finance?: KitchenFinanceStore;
  foodLog?: FoodLogByDate;
  wellness?: DailyWellnessData;
  now?: Date;
}): MonthlyKitchenInsights {
  const now = params.now ?? new Date();
  const monthKey = localMonthKey(now);
  const history = params.user.cookingHistory ?? [];

  const monthHistory = history.filter((entry) => entry.cookedAt.startsWith(monthKey));
  const counts = new Map<string, TopCookedDish>();
  const rankingSource = monthHistory.length > 0 ? monthHistory : history;
  for (const entry of rankingSource) {
    const existing = counts.get(entry.recipeId);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(entry.recipeId, {
        recipeId: entry.recipeId,
        title: entry.recipeTitle,
        count: 1,
      });
    }
  }
  const topDishes = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 5);

  const financeSummary = params.finance
    ? summarizeMonthlyFinance(params.finance, now)
    : {
        monthKey,
        monthlyBudgetVnd: params.user.dietaryProfile?.monthlyBudgetVnd ?? 4_500_000,
        totalSpentVnd: 0,
        remainingBudgetVnd: 0,
        spentPercent: 0,
        byAisle: { meat: 0, seafood: 0, vegetable: 0, spice: 0, pantry: 0 },
        rescuedCount: 0,
        rescuedSavingsVnd: 0,
        homeMealsCount: 0,
        estimatedEatingOutSavingsVnd: 0,
      };

  const mealsCookedThisMonth = Math.max(monthHistory.length, financeSummary.homeMealsCount);
  const eatingOutSavingsVnd =
    financeSummary.estimatedEatingOutSavingsVnd > 0
      ? financeSummary.estimatedEatingOutSavingsVnd
      : mealsCookedThisMonth * 45_000;

  const cookedIds = Array.from(new Set(history.map((h) => h.recipeId)));
  const atlas = buildWorldFoodAtlas(params.recipes, cookedIds);

  const targetCal = params.user.healthProfile.targetDailyCalories || 2000;
  const tdee = params.user.healthProfile.tdee || targetCal;
  const todayKey = localDateKey(now);
  const calSeries = params.foodLog
    ? buildCalorieTrendSeries(params.foodLog, params.wellness?.waterByDate ?? {}, targetCal, tdee, todayKey, 30)
    : [];
  const loggedCalDays = calSeries.filter((p) => p.calories > 0);
  const avgDailyCalories =
    loggedCalDays.length > 0
      ? Math.round(loggedCalDays.reduce((sum, p) => sum + p.calories, 0) / loggedCalDays.length)
      : 0;
  const daysOnCalorieTarget = loggedCalDays.filter(
    (p) => Math.abs(p.calories - targetCal) <= Math.max(180, targetCal * 0.12),
  ).length;

  const waterEntries = Object.entries(params.wellness?.waterByDate ?? {}).filter(
    ([date, ml]) => date.startsWith(monthKey) && ml > 0,
  );
  const avgDailyWaterMl =
    waterEntries.length > 0
      ? Math.round(waterEntries.reduce((sum, [, ml]) => sum + ml, 0) / waterEntries.length)
      : 0;

  const days = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  const codes = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const workoutDates = new Set<string>();
  for (const [key, list] of Object.entries(params.wellness?.workoutsByDate ?? {})) {
    if (!Array.isArray(list) || !list.length) continue;
    if (key.startsWith(monthKey + '-')) workoutDates.add(key);
    const week = isoWeekDateRange(key);
    if (!week) continue;
    for (const day of list) {
      const offset = Math.max(days.indexOf(day), codes.indexOf(day));
      if (offset < 0) continue;
      const date = new Date(Date.parse(week.start) + offset * 86400000).toISOString().slice(0, 10);
      if (date.startsWith(monthKey)) workoutDates.add(date);
    }
  }
  const workoutDaysThisMonth = workoutDates.size;

  return {
    monthKey,
    mealsCookedThisMonth,
    totalMealsAllTime: Math.max(params.user.dishesCookedCount || 0, history.length),
    totalSpentVnd: financeSummary.totalSpentVnd,
    monthlyBudgetVnd: financeSummary.monthlyBudgetVnd,
    eatingOutSavingsVnd,
    rescuedCount: financeSummary.rescuedCount,
    rescuedSavingsVnd: financeSummary.rescuedSavingsVnd,
    unlockedCountries: atlas.unlockedCountries,
    totalCountries: atlas.totalCountries,
    topDishes,
    loggedCalorieDays: loggedCalDays.length,
    daysOnCalorieTarget,
    avgDailyCalories,
    avgDailyWaterMl,
    workoutDaysThisMonth,
    streakDays: params.user.streakDays || 0,
  };
}

export function exportMonthlyInsightsCardPng(
  insights: MonthlyKitchenInsights,
  options: { userName: string; language?: Language },
): boolean {
  if (typeof document === 'undefined') return false;
  const isEn = options.language === 'en';

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, 1080, 1350);

  // Header band
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, 1080, 230);
  ctx.fillStyle = '#f59e0b';
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`BẾP VIỆT  ·  ${insights.monthKey}`, 64, 78);
  ctx.fillStyle = '#fafaf9';
  ctx.font = '700 46px Georgia, "Times New Roman", serif';
  ctx.fillText(isEn ? 'Monthly Kitchen Wrapped' : 'Tổng Kết Căn Bếp Tháng', 64, 146);
  ctx.fillStyle = '#d6d3d1';
  ctx.font = '400 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText(options.userName || 'Bếp Việt', 64, 194);

  const metrics = [
    {
      label: isEn ? 'Home meals cooked' : 'Bữa cơm nấu tại nhà',
      value: `${insights.mealsCookedThisMonth}`,
    },
    {
      label: isEn ? 'Est. savings vs dining out' : 'Tiết kiệm ước tính',
      value: `${insights.eatingOutSavingsVnd.toLocaleString('vi-VN')} đ`,
    },
    {
      label: isEn ? 'World food passport' : 'Hộ chiếu ẩm thực',
      value: `${insights.unlockedCountries}/${insights.totalCountries}`,
    },
    {
      label: isEn ? 'Fridge items rescued' : 'Thực phẩm đã giải cứu',
      value: `${insights.rescuedCount} (${insights.rescuedSavingsVnd.toLocaleString('vi-VN')} đ)`,
    },
  ];

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 64 + col * 492;
    const y = 278 + row * 196;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 460, 168);
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 460, 168);

    ctx.fillStyle = '#78716c';
    ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
    ctx.fillText(m.label, x + 28, y + 54);
    ctx.fillStyle = '#1c1917';
    ctx.font = '700 38px Georgia, "Times New Roman", serif';
    ctx.fillText(m.value, x + 28, y + 122);
  });

  // Top dishes block
  let y = 714;
  ctx.fillStyle = '#78716c';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(isEn ? 'MOST COOKED DISHES' : 'MÓN NẤU NHIỀU NHẤT', 64, y);
  y += 42;

  if (insights.topDishes.length > 0) {
    insights.topDishes.forEach((dish, i) => {
      ctx.fillStyle = '#1c1917';
      ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`${i + 1}. ${dish.title}`, 64, y);
      ctx.fillStyle = '#b45309';
      const countText = `${dish.count}x`;
      ctx.fillText(countText, 1016 - ctx.measureText(countText).width, y);
      y += 48;
    });
  } else {
    ctx.fillStyle = '#78716c';
    ctx.font = '400 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(
      isEn ? 'Finish cooking a dish to start your monthly top chart.' : 'Hoàn thành món đầu tiên để ghi danh bảng xếp hạng tháng.',
      64,
      y,
    );
  }

  // Wellness strip
  ctx.fillStyle = '#f5f5f4';
  ctx.fillRect(64, 1070, 952, 130);
  ctx.strokeStyle = '#e7e5e4';
  ctx.strokeRect(64, 1070, 952, 130);
  ctx.fillStyle = '#1c1917';
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    isEn
      ? `Streak: ${insights.streakDays}d   |   Avg kcal: ${insights.avgDailyCalories || '-'}   |   Water: ${insights.avgDailyWaterMl || '-'} ml/day   |   Workouts: ${insights.workoutDaysThisMonth}d`
      : `Chuỗi bếp: ${insights.streakDays} ngày   |   Calo TB: ${insights.avgDailyCalories || '-'}   |   Nước: ${insights.avgDailyWaterMl || '-'} ml   |   Tập: ${insights.workoutDaysThisMonth} buổi`,
    96,
    1144,
  );

  ctx.fillStyle = '#78716c';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Bếp Việt Studio · Tổng kết dinh dưỡng & tiết kiệm chi tiêu bếp nhà', 64, 1288);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `tong-ket-bep-${insights.monthKey}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}
