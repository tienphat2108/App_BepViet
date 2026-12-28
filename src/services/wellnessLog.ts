import type { FoodLogByDate, FoodLogEntry } from '../types';
import { dateKey, summarizeDay } from './foodApi';
import { scheduleNextWaterReminder } from './waterReminder';

export const WELLNESS_LOG_KEY = 'bepviet_wellness_log_v1';
const RETENTION_DAYS = 90;

export interface DailyWellnessData {
  waterByDate: Record<string, number>;
  weightByDate: Record<string, number>;
  habitsByDate: Record<string, string[]>;
  stepsByDate?: Record<string, number>;
  workoutsByDate?: Record<string, string[]>;
  xpAwardedKeys?: string[];
}

export const EMPTY_WELLNESS_DATA: DailyWellnessData = {
  waterByDate: {},
  weightByDate: {},
  habitsByDate: {},
  stepsByDate: {},
  workoutsByDate: {},
  xpAwardedKeys: [],
};

export function shiftDateKey(key: string, deltaDays: number): string {
  const [year, month, day] = key.split('-').map(Number);
  return dateKey(new Date(year, month - 1, day + deltaDays));
}

/** Quy đổi khóa tuần ISO ("YYYY-Www") sang ngày thứ Hai và Chủ nhật ("YYYY-MM-DD"). */
export function isoWeekDateRange(weekKey: string): { start: string; end: string } | null {
  const match = weekKey.match(/^(\d{4})-W(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7;
  const monday = new Date(jan4.getTime() + ((week - 1) * 7 - (jan4Dow - 1)) * 86400000);
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

function pruneMap<T>(record: Record<string, T> | undefined, cutoff: string): Record<string, T> {
  if (!record || typeof record !== 'object') return {};
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    const weekRange = isoWeekDateRange(key);
    if (weekRange) {
      if (weekRange.end >= cutoff) next[key] = value;
    } else if (key >= cutoff) {
      next[key] = value;
    }
  }
  return next;
}

export function loadWellnessLog(): DailyWellnessData {
  try {
    const raw = localStorage.getItem(WELLNESS_LOG_KEY);
    if (!raw) return { waterByDate: {}, weightByDate: {}, habitsByDate: {} };
    const parsed = JSON.parse(raw) as Partial<DailyWellnessData>;
    const cutoff = dateKey(new Date(Date.now() - RETENTION_DAYS * 86400000));
    return {
      waterByDate: pruneMap(parsed.waterByDate, cutoff),
      weightByDate: pruneMap(parsed.weightByDate, cutoff),
      habitsByDate: pruneMap(parsed.habitsByDate, cutoff),
      stepsByDate: pruneMap(parsed.stepsByDate, cutoff),
      workoutsByDate: pruneMap(parsed.workoutsByDate, cutoff),
      xpAwardedKeys: Array.isArray(parsed.xpAwardedKeys) ? parsed.xpAwardedKeys.slice(-200) : [],
    };
  } catch {
    return {
      waterByDate: {},
      weightByDate: {},
      habitsByDate: {},
      stepsByDate: {},
      workoutsByDate: {},
      xpAwardedKeys: [],
    };
  }
}

export function saveWellnessLog(data: DailyWellnessData): void {
  try {
    localStorage.setItem(WELLNESS_LOG_KEY, JSON.stringify(data));
  } catch (error) {
    console.warn('Không lưu được nhật ký sức khỏe', error);
  }
}

/**
 * Cộng hoặc trừ lượng nước uống (ml) trong ngày.
 * Khi người dùng vừa uống thêm nước hôm nay, tự dời lịch nhắc uống nước sang 2 giờ kế tiếp.
 */
export function addWaterIntake(
  data: DailyWellnessData,
  day: string,
  deltaMl: number,
  todayKey = dateKey()
): DailyWellnessData {
  const current = data.waterByDate[day] || 0;
  const nextValue = Math.max(0, Math.min(8000, Math.round(current + deltaMl)));
  if (deltaMl > 0 && day === todayKey) {
    scheduleNextWaterReminder();
  }
  return {
    ...data,
    waterByDate: {
      ...data.waterByDate,
      [day]: nextValue,
    },
  };
}

export function recordWeightEntry(
  data: DailyWellnessData,
  day: string,
  weightKg: number
): DailyWellnessData {
  if (!Number.isFinite(weightKg)) return data;
  const clamped = Math.max(25, Math.min(250, Math.round(weightKg * 10) / 10));
  return {
    ...data,
    weightByDate: {
      ...data.weightByDate,
      [day]: clamped,
    },
  };
}

export function toggleHabitCheckIn(
  data: DailyWellnessData,
  day: string,
  habitId: string
): { next: DailyWellnessData; checked: boolean } {
  const current = data.habitsByDate[day] || [];
  const exists = current.includes(habitId);
  const updated = exists ? current.filter((id) => id !== habitId) : [...current, habitId];
  return {
    checked: !exists,
    next: {
      ...data,
      habitsByDate: {
        ...data.habitsByDate,
        [day]: updated,
      },
    },
  };
}

export function addDailySteps(
  data: DailyWellnessData,
  day: string,
  deltaSteps: number
): DailyWellnessData {
  const prev = data.stepsByDate?.[day] ?? 0;
  const nextVal = Math.max(0, Math.min(50000, Math.round(prev + deltaSteps)));
  return {
    ...data,
    stepsByDate: {
      ...(data.stepsByDate ?? {}),
      [day]: nextVal,
    },
  };
}

export function toggleWorkoutDay(
  data: DailyWellnessData,
  weekKey: string,
  dayLabel: string
): { next: DailyWellnessData; completed: boolean; shouldAwardXp: boolean } {
  const current = data.workoutsByDate?.[weekKey] ?? [];
  const exists = current.includes(dayLabel);
  const updated = exists ? current.filter((d) => d !== dayLabel) : [...current, dayLabel];
  const xpKey = `workout:${weekKey}:${dayLabel}`;
  const awarded = new Set(data.xpAwardedKeys ?? []);
  const shouldAwardXp = !exists && !awarded.has(xpKey);
  if (shouldAwardXp) awarded.add(xpKey);

  return {
    completed: !exists,
    shouldAwardXp,
    next: {
      ...data,
      workoutsByDate: {
        ...(data.workoutsByDate ?? {}),
        [weekKey]: updated,
      },
      xpAwardedKeys: Array.from(awarded).slice(-200),
    },
  };
}

/** Tính chuỗi ngày liên tiếp đã điểm danh thói quen (tính đến hôm nay hoặc hôm qua). */
export function computeHabitStreak(
  habitsByDate: Record<string, string[]>,
  habitId: string,
  todayKey = dateKey()
): number {
  const hasDay = (key: string) => (habitsByDate[key] || []).includes(habitId);
  let cursor = hasDay(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  if (!hasDay(cursor)) return 0;

  let streak = 0;
  while (hasDay(cursor) && streak < RETENTION_DAYS) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

export interface CalorieTrendPoint {
  date: string;
  label: string;
  calories: number;
  waterMl: number;
  target: number;
  tdee: number;
}

export function buildCalorieTrendSeries(
  foodLog: FoodLogByDate,
  waterByDate: Record<string, number>,
  targetCalories: number,
  tdee: number,
  todayKey = dateKey(),
  days: 7 | 30 = 7
): CalorieTrendPoint[] {
  const series: CalorieTrendPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const key = shiftDateKey(todayKey, -offset);
    const [, month, day] = key.split('-');
    const summary = summarizeDay(foodLog[key] || []);
    series.push({
      date: key,
      label: `${day}/${month}`,
      calories: summary.calories,
      waterMl: waterByDate[key] || 0,
      target: targetCalories,
      tdee,
    });
  }
  return series;
}

export interface WeightTrendPoint {
  date: string;
  label: string;
  weight: number | null;
}

export function buildWeightTrendSeries(
  weightByDate: Record<string, number>,
  fallbackWeight: number,
  todayKey = dateKey(),
  days: 7 | 30 = 7
): WeightTrendPoint[] {
  const series: WeightTrendPoint[] = [];
  let hasAnyRecorded = false;
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const key = shiftDateKey(todayKey, -offset);
    const [, month, day] = key.split('-');
    const val = weightByDate[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      hasAnyRecorded = true;
      series.push({ date: key, label: `${day}/${month}`, weight: val });
    } else {
      series.push({ date: key, label: `${day}/${month}`, weight: null });
    }
  }
  if (!hasAnyRecorded && Number.isFinite(fallbackWeight) && fallbackWeight > 0 && series.length > 0) {
    series[series.length - 1] = {
      ...series[series.length - 1],
      weight: Math.round(fallbackWeight * 10) / 10,
    };
  }
  return series;
}

export interface FrequentFoodItem {
  foodId: string;
  name: string;
  nameEn?: string;
  amount: number;
  unit: FoodLogEntry['unit'];
  meal: FoodLogEntry['meal'];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  source: FoodLogEntry['source'];
  count: number;
  lastLoggedAt: string;
}

export function getFrequentFoods(foodLog: FoodLogByDate, limit = 5): FrequentFoodItem[] {
  const buckets = new Map<string, FrequentFoodItem>();
  for (const entries of Object.values(foodLog)) {
    for (const entry of entries) {
      const key = `${entry.foodId}::${entry.amount}::${entry.unit}`;
      const existing = buckets.get(key);
      if (!existing) {
        buckets.set(key, {
          foodId: entry.foodId,
          name: entry.name,
          nameEn: entry.nameEn,
          amount: entry.amount,
          unit: entry.unit,
          meal: entry.meal,
          calories: entry.calories,
          protein: entry.protein,
          carbs: entry.carbs,
          fat: entry.fat,
          fiber: entry.fiber,
          source: entry.source,
          count: 1,
          lastLoggedAt: entry.loggedAt,
        });
      } else {
        existing.count += 1;
        if (entry.loggedAt > existing.lastLoggedAt) {
          existing.lastLoggedAt = entry.loggedAt;
        }
      }
    }
  }
  return [...buckets.values()]
    .sort((a, b) => b.count - a.count || b.lastLoggedAt.localeCompare(a.lastLoggedAt))
    .slice(0, limit);
}

export function cloneMealEntriesForDay(
  sourceEntries: FoodLogEntry[],
  nowIso = new Date().toISOString()
): FoodLogEntry[] {
  return sourceEntries.map((entry, idx) => ({
    ...entry,
    id: `log-clone-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    loggedAt: nowIso,
  }));
}
