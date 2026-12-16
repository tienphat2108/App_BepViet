import { useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AppPreferences, InAppNotice, Language, ReminderSettings, User } from '../types';
import { applyPreferences, savePreferences } from '../services/preferences';
import { setSoundEnabled, playSound } from '../services/sound';
import { configureNotifications, notify, subscribeNotices } from '../services/notifications';
import { getPasswordChangedAt } from '../services/localCredentials';
import { isPasswordRotationDue } from '../utils/password';
import {
  clearWaterReminderSchedule,
  ensureWaterReminderSchedule,
  scheduleNextWaterReminder,
  WATER_SCHEDULE_EVENT,
} from '../services/waterReminder';
import { addWaterIntake, loadWellnessLog, saveWellnessLog } from '../services/wellnessLog';
import { dateKey } from '../services/foodApi';
import type { SettingsSectionId } from '../components/SettingsModal';

interface UseKitchenRemindersOptions {
  prefs: AppPreferences;
  language: Language;
  authed: boolean;
  user: User;
  reminders: ReminderSettings;
  setNotices: Dispatch<SetStateAction<InAppNotice[]>>;
  openSettings: (section?: SettingsSectionId) => void;
  onKitchenActivity: () => void;
}

/**
 * Đồng bộ cấu hình giao diện/âm thanh/thông báo, bộ nhắc giờ nấu ăn,
 * bộ nhắc uống nước 2 tiếng/lần và nhắc đổi mật khẩu định kỳ.
 */
export function useKitchenReminders({
  prefs,
  language,
  authed,
  user,
  reminders,
  setNotices,
  openSettings,
  onKitchenActivity,
}: UseKitchenRemindersOptions): void {
  // Preferences drive the root element, sound and notification routing at once.
  useEffect(() => {
    applyPreferences(prefs);
    savePreferences(prefs);
    setSoundEnabled(prefs.sound);
    configureNotifications(prefs.notifications, prefs.quietHours, language);
  }, [prefs, language]);

  // Subscribe to in-app notices with auto-dismiss
  useEffect(() => {
    const timers = new Set<number>();
    const unsubscribe = subscribeNotices((notice) => {
      setNotices((prev) => [...prev.slice(-2), notice]);
      playSound(notice.tone === 'warning' ? 'warn' : 'success');
      const timerId = window.setTimeout(() => {
        timers.delete(timerId);
        setNotices((prev) => prev.filter((item) => item.id !== notice.id));
      }, notice.action ? 10000 : 6500);
      timers.add(timerId);
    });
    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, [setNotices]);

  // Nhắc đổi mật khẩu định kỳ 1-2 tháng cho tài khoản đăng nhập bằng email/mật khẩu.
  const passwordReminderShownRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authed || user.provider !== 'email' || !user.email) return;
    if (passwordReminderShownRef.current === user.email) return;
    const status = isPasswordRotationDue(
      getPasswordChangedAt(user.email),
      prefs.passwordReminderMonths,
    );
    if (!status.due) return;
    passwordReminderShownRef.current = user.email;
    const id = `pw-rotate-${Date.now()}`;
    setNotices((prev) => [
      {
        id,
        category: 'news',
        title: language === 'en' ? 'Time to update your password' : 'Đã đến lúc đổi mật khẩu',
        body:
          language === 'en'
            ? `It has been ${status.daysSince} days since your last password change (every ${prefs.passwordReminderMonths} month${prefs.passwordReminderMonths === 2 ? 's' : ''}).`
            : `Đã ${status.daysSince} ngày từ lần đổi mật khẩu gần nhất (chu kỳ ${prefs.passwordReminderMonths} tháng).`,
        tone: 'warning',
        action: {
          label: language === 'en' ? 'Change password' : 'Đổi mật khẩu',
          onClick: () => openSettings('account'),
        },
      },
      ...prev.slice(0, 2),
    ]);
  }, [authed, user.provider, user.email, prefs.passwordReminderMonths, language, openSettings, setNotices]);

  // Periodic Meal Reminder Checker
  useEffect(() => {
    if (!reminders.enabled || !prefs.notifications.cooking) return;
    const interval = setInterval(() => {
      const now = new Date();
      const currentHoursMin = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      const slot =
        currentHoursMin === reminders.breakfastTime
          ? 'breakfast'
          : currentHoursMin === reminders.lunchTime
            ? 'lunch'
            : currentHoursMin === reminders.dinnerTime
              ? 'dinner'
              : null;
      if (!slot) return;
      const names = {
        breakfast: { vi: 'Bữa sáng', en: 'Breakfast' },
        lunch: { vi: 'Bữa trưa', en: 'Lunch' },
        dinner: { vi: 'Bữa tối', en: 'Dinner' },
      } as const;
      notify('cooking', {
        titleVi: `Đến giờ nấu ${names[slot].vi.toLowerCase()} rồi!`,
        titleEn: `Time to cook ${names[slot].en.toLowerCase()}!`,
        bodyVi: 'Mở thực đơn hôm nay và cùng chuẩn bị mâm cơm gia đình nhé!',
        bodyEn: "Open today's menu and get the family meal started.",
      });
    }, 60000);
    return () => clearInterval(interval);
  }, [reminders, prefs.notifications.cooking]);

  // Nhắc uống nước độc lập: khi bật sẽ tự động gửi thông báo cứ đúng mỗi 2 tiếng.
  useEffect(() => {
    if (!prefs.notifications.water) {
      clearWaterReminderSchedule();
      return;
    }

    let timer: number | undefined;
    const arm = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      const now = Date.now();
      const target = ensureWaterReminderSchedule(now);
      const delay = target - now;
      if (delay <= 0) {
        const sent = notify('water', {
          titleVi: 'Đến giờ uống nước rồi!',
          titleEn: 'Time to drink water!',
          bodyVi: 'Uống khoảng 250 ml nước để giữ cơ thể tỉnh táo và đủ nước nhé.',
          bodyEn: 'Have about 250 ml of water to stay hydrated and refreshed.',
          tone: 'info',
          action: {
            labelVi: '+250 ml ngay',
            labelEn: 'Log +250 ml',
            onClick: () => {
              const today = dateKey();
              const next = addWaterIntake(loadWellnessLog(), today, 250, today);
              saveWellnessLog(next);
              onKitchenActivity();
            },
          },
        });
        if (sent) playSound('tap');
        if (sent) {
          scheduleNextWaterReminder(Date.now());
        } else {
          timer = window.setTimeout(arm, 5 * 60 * 1000);
        }
        return;
      }
      timer = window.setTimeout(arm, Math.min(delay, 30 * 60 * 1000));
    };

    const handleWake = () => {
      if (document.visibilityState === 'visible') arm();
    };

    arm();
    window.addEventListener(WATER_SCHEDULE_EVENT, arm);
    window.addEventListener('focus', arm);
    document.addEventListener('visibilitychange', handleWake);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener(WATER_SCHEDULE_EVENT, arm);
      window.removeEventListener('focus', arm);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, [prefs.notifications.water, onKitchenActivity]);
}
