import type { InAppNotice, Language, NotificationCategory, NotificationPreferences, QuietHours } from '../types';
import { isQuietNow } from './preferences';

interface NoticeContent {
  titleVi: string;
  titleEn: string;
  bodyVi: string;
  bodyEn: string;
  tone?: InAppNotice['tone'];
  action?: { labelVi: string; labelEn: string; onClick: () => void };
}

let categories: NotificationPreferences = { cooking: true, community: true, news: true, water: false };
let quiet: QuietHours = { enabled: false, from: '22:00', to: '06:00' };
let language: Language = 'vi';
const listeners = new Set<(notice: InAppNotice) => void>();
const firedKeys = new Map<string, number>();

export function configureNotifications(
  next: NotificationPreferences,
  quietHours: QuietHours,
  lang: Language,
): void {
  categories = next;
  quiet = quietHours;
  language = lang;
}

export function subscribeNotices(listener: (notice: InAppNotice) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Nhóm đã tắt hoặc đang trong giờ yên lặng thì không phát; nút Gửi thử bỏ qua giờ yên lặng. */
export function notify(category: NotificationCategory, content: NoticeContent, force = false): boolean {
  if (!categories[category]) return false;
  if (!force && isQuietNow(quiet)) return false;

  const title = language === 'en' ? content.titleEn : content.titleVi;
  const body = language === 'en' ? content.bodyEn : content.bodyVi;
  const dedupeKey = `${category}|${title}|${body}|${new Date().toISOString().slice(0, 16)}`;
  const last = firedKeys.get(dedupeKey) ?? 0;
  if (!force && Date.now() - last < 55_000) return false;
  firedKeys.set(dedupeKey, Date.now());
  if (firedKeys.size > 60) firedKeys.clear();

  const notice: InAppNotice = {
    id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category,
    title,
    body,
    tone: content.tone ?? 'info',
    action: content.action
      ? { label: language === 'en' ? content.action.labelEn : content.action.labelVi, onClick: content.action.onClick }
      : undefined,
  };
  listeners.forEach((listener) => listener(notice));

  if (notificationPermission() === 'granted') {
    try {
      new Notification(title, { body, icon: '/favicon.ico', tag: notice.id });
    } catch {
      // Một số trình duyệt chặn Notification ngoài service worker: toast trong app vẫn hiện.
    }
  }
  return true;
}