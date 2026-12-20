import { useCallback, useEffect, useState } from 'react';
import type { KitchenTimer } from '../types';
import { playSound } from '../services/sound';
import { notify } from '../services/notifications';

/**
 * Quản lý nhiều đồng hồ hẹn giờ chạy nền khi đang nấu ăn (tối đa 5 đồng hồ cùng lúc).
 * Tự đếm lùi mỗi giây, phát âm báo và gửi thông báo trong app khi hết giờ.
 */
export function useBackgroundTimers() {
  const [kitchenTimers, setKitchenTimers] = useState<KitchenTimer[]>([]);

  const hasRunning = kitchenTimers.some((t) => t.isRunning && !t.completed);
  useEffect(() => {
    for (const timer of kitchenTimers) {
      if (!timer.isRunning) continue;
      const reminder = timer.reminders?.find(r => r.atSeconds === timer.totalSeconds - timer.remainingSeconds);
      if (reminder) {
        playSound('warn');
        notify('cooking', { titleVi: timer.label, titleEn: timer.label,
          bodyVi: reminder.action, bodyEn: reminder.action, tone: 'warning' });
      }
    }
  }, [kitchenTimers]);

  useEffect(() => {
    if (!hasRunning) return;
    const interval = window.setInterval(() => {
      setKitchenTimers((prev) =>
        prev.map((timer) => {
          if (!timer.isRunning || timer.completed) return timer;
          if (timer.remainingSeconds <= 1) {
            playSound('warn');
            notify('cooking', {
              titleVi: `Hết giờ: ${timer.label}`,
              titleEn: `Timer done: ${timer.label}`,
              bodyVi: 'Kiểm tra nồi trên bếp ngay nhé.',
              bodyEn: 'Check your pot on the stove now.',
              tone: 'warning',
            });
            return { ...timer, remainingSeconds: 0, isRunning: false, completed: true };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        }),
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasRunning]);

  const pinTimer = useCallback((label: string, seconds: number, recipeTitle?: string, reminders?: KitchenTimer['reminders']) => {
    const safeSecs = Math.max(30, Math.round(seconds));
    setKitchenTimers((prev) => [
      ...prev.slice(-4),
      {
        id: `ktimer-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        recipeTitle,
        reminders,
        totalSeconds: safeSecs,
        remainingSeconds: safeSecs,
        isRunning: true,
        completed: false,
      },
    ]);
  }, []);

  const toggleTimer = useCallback((id: string) => {
    setKitchenTimers((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isRunning: !item.isRunning, completed: false } : item,
      ),
    );
  }, []);

  const adjustTimer = useCallback((id: string, delta: number) => {
    setKitchenTimers((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              remainingSeconds: Math.max(10, item.remainingSeconds + delta),
              totalSeconds: Math.max(item.totalSeconds, item.remainingSeconds + delta),
              completed: false,
            }
          : item,
      ),
    );
  }, []);

  const resetTimer = useCallback((id: string) => {
    setKitchenTimers((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, remainingSeconds: item.totalSeconds, isRunning: false, completed: false }
          : item,
      ),
    );
  }, []);

  const removeTimer = useCallback((id: string) => {
    setKitchenTimers((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return {
    kitchenTimers,
    pinTimer,
    toggleTimer,
    adjustTimer,
    resetTimer,
    removeTimer,
  };
}
