import { useSyncExternalStore } from 'react';
import type { KitchenTimer } from '../types';
import { playSound } from '../services/sound';
import { notify } from '../services/notifications';

export const KITCHEN_TIMERS_STORAGE_KEY = 'bepviet_kitchen_timers_v1';

export interface TimerSideEffect {
  kind: 'reminder' | 'done';
  label: string;
  action?: string;
}

/** Tính lại thời gian còn lại từ mốc thời gian thực endsAt để không bị đứng giờ khi điện thoại khóa màn hình. */
export function computeTimerTick(
  prev: KitchenTimer[],
  nowMs: number = Date.now(),
): { next: KitchenTimer[]; changed: boolean; effects: TimerSideEffect[] } {
  let changed = false;
  const effects: TimerSideEffect[] = [];

  const next = prev.map((timer) => {
    if (!timer.isRunning || timer.completed) return timer;
    const endsAt = typeof timer.endsAt === 'number' ? timer.endsAt : nowMs + timer.remainingSeconds * 1000;
    const nextRemaining = Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
    const elapsed = timer.totalSeconds - nextRemaining;

    let firedMarks = timer.firedReminderMarks ?? [];
    if (timer.reminders?.length) {
      for (const r of timer.reminders) {
        if (elapsed >= r.atSeconds && nextRemaining > 0 && !firedMarks.includes(r.atSeconds)) {
          firedMarks = [...firedMarks, r.atSeconds];
          effects.push({ kind: 'reminder', label: timer.label, action: r.action });
          changed = true;
        }
      }
    }

    if (nextRemaining <= 0) {
      changed = true;
      effects.push({ kind: 'done', label: timer.label });
      return {
        ...timer,
        remainingSeconds: 0,
        endsAt: undefined,
        firedReminderMarks: firedMarks,
        isRunning: false,
        completed: true,
      };
    }

    if (nextRemaining !== timer.remainingSeconds || timer.endsAt !== endsAt || firedMarks !== (timer.firedReminderMarks ?? [])) {
      changed = true;
      return {
        ...timer,
        remainingSeconds: nextRemaining,
        endsAt,
        firedReminderMarks: firedMarks,
      };
    }
    return timer;
  });

  return { next: changed ? next : prev, changed, effects };
}

function loadPersistedTimers(): KitchenTimer[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KITCHEN_TIMERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (t): t is KitchenTimer =>
        Boolean(t && typeof t.id === 'string' && typeof t.label === 'string' && typeof t.totalSeconds === 'number'),
    );
    return computeTimerTick(valid, Date.now()).next;
  } catch {
    return [];
  }
}

function persistTimers(list: KitchenTimer[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (list.length === 0) localStorage.removeItem(KITCHEN_TIMERS_STORAGE_KEY);
    else localStorage.setItem(KITCHEN_TIMERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Bỏ qua khi trình duyệt khóa bộ nhớ.
  }
}

function runSideEffects(effects: TimerSideEffect[]): void {
  for (const eff of effects) {
    playSound('warn');
    if (eff.kind === 'reminder' && eff.action) {
      notify('cooking', {
        titleVi: eff.label,
        titleEn: eff.label,
        bodyVi: eff.action,
        bodyEn: eff.action,
        tone: 'warning',
      });
    } else if (eff.kind === 'done') {
      notify('cooking', {
        titleVi: `Hết giờ: ${eff.label}`,
        titleEn: `Timer done: ${eff.label}`,
        bodyVi: 'Kiểm tra nồi trên bếp ngay nhé.',
        bodyEn: 'Check your pot on the stove now.',
        tone: 'warning',
      });
    }
  }
}

let timersState: KitchenTimer[] = loadPersistedTimers();
const listeners = new Set<() => void>();
let intervalId: number | null = null;
let visibilityBound = false;

function emitTimers(): void {
  listeners.forEach((fn) => fn());
}

function syncIntervalLoop(): void {
  if (typeof window === 'undefined') return;
  const hasRunning = timersState.some((t) => t.isRunning && !t.completed);
  if (hasRunning && intervalId === null) {
    intervalId = window.setInterval(tickNow, 1000);
  } else if (!hasRunning && intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tickNow();
    });
  }
}

function setTimersState(updater: (prev: KitchenTimer[]) => KitchenTimer[]): void {
  const next = updater(timersState);
  if (next === timersState) return;
  timersState = next;
  persistTimers(timersState);
  syncIntervalLoop();
  emitTimers();
}

function tickNow(): void {
  const { next, changed, effects } = computeTimerTick(timersState, Date.now());
  if (!changed) return;
  timersState = next;
  persistTimers(timersState);
  syncIntervalLoop();
  emitTimers();
  runSideEffects(effects);
}

syncIntervalLoop();

function subscribeTimers(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function pinKitchenTimer(
  label: string,
  seconds: number,
  recipeTitle?: string,
  reminders?: KitchenTimer['reminders'],
): void {
  const safeSecs = Math.max(30, Math.round(seconds));
  const now = Date.now();
  setTimersState((prev) => [
    ...prev.slice(-4),
    {
      id: `ktimer-${now}-${Math.random().toString(36).slice(2, 5)}`,
      label,
      recipeTitle,
      reminders,
      firedReminderMarks: [],
      totalSeconds: safeSecs,
      remainingSeconds: safeSecs,
      endsAt: now + safeSecs * 1000,
      isRunning: true,
      completed: false,
    },
  ]);
}

export function toggleKitchenTimer(id: string): void {
  const now = Date.now();
  setTimersState((prev) =>
    prev.map((item) => {
      if (item.id !== id) return item;
      if (item.isRunning) {
        const rem = item.endsAt ? Math.max(1, Math.ceil((item.endsAt - now) / 1000)) : item.remainingSeconds;
        return { ...item, isRunning: false, remainingSeconds: rem, endsAt: undefined, completed: false };
      }
      const rem = item.remainingSeconds > 0 ? item.remainingSeconds : item.totalSeconds;
      return { ...item, isRunning: true, remainingSeconds: rem, endsAt: now + rem * 1000, completed: false };
    }),
  );
}

export function adjustKitchenTimer(id: string, delta: number): void {
  const now = Date.now();
  setTimersState((prev) =>
    prev.map((item) => {
      if (item.id !== id) return item;
      const baseRem = item.isRunning && item.endsAt ? Math.max(0, Math.ceil((item.endsAt - now) / 1000)) : item.remainingSeconds;
      const nextRem = Math.max(10, baseRem + delta);
      return {
        ...item,
        remainingSeconds: nextRem,
        totalSeconds: Math.max(item.totalSeconds, nextRem),
        endsAt: item.isRunning ? now + nextRem * 1000 : undefined,
        completed: false,
      };
    }),
  );
}

export function resetKitchenTimer(id: string): void {
  setTimersState((prev) =>
    prev.map((item) =>
      item.id === id
        ? {
            ...item,
            remainingSeconds: item.totalSeconds,
            endsAt: undefined,
            firedReminderMarks: [],
            isRunning: false,
            completed: false,
          }
        : item,
    ),
  );
}

export function removeKitchenTimer(id: string): void {
  setTimersState((prev) => prev.filter((item) => item.id !== id));
}

/** Chỉ đăng ký biến boolean có/không đồng hồ để App.tsx không re-render mỗi giây khi đồng hồ đếm lùi. */
export function useKitchenTimerPresence() {
  const hasTimers = useSyncExternalStore(
    subscribeTimers,
    () => timersState.length > 0,
    () => false,
  );
  return {
    hasTimers,
    pinTimer: pinKitchenTimer,
    toggleTimer: toggleKitchenTimer,
    adjustTimer: adjustKitchenTimer,
    resetTimer: resetKitchenTimer,
    removeTimer: removeKitchenTimer,
  };
}

export function useKitchenTimersList(): KitchenTimer[] {
  return useSyncExternalStore(
    subscribeTimers,
    () => timersState,
    () => [],
  );
}

export function useBackgroundTimers() {
  const kitchenTimers = useKitchenTimersList();
  return {
    kitchenTimers,
    pinTimer: pinKitchenTimer,
    toggleTimer: toggleKitchenTimer,
    adjustTimer: adjustKitchenTimer,
    resetTimer: resetKitchenTimer,
    removeTimer: removeKitchenTimer,
  };
}
