import type { Language, NotificationPreferences, QuietHours, ReminderSettings } from '../types';
import { getCloudClient, getCloudStatus, isCloudConfigured } from './cloudSync';
import { notify, notificationPermission, requestNotificationPermission } from './notifications';

export const WEB_PUSH_STORAGE_KEY = 'bepviet_web_push_v1';

export interface SerializedPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface StoredWebPushRecord {
  endpoint: string;
  subscribedAt: string;
  syncedToCloud: boolean;
  lastSyncedAt: string | null;
}

export interface WebPushStatus {
  supported: boolean;
  vapidConfigured: boolean;
  cloudConfigured: boolean;
  cloudSignedIn: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpoint: string | null;
  syncedToCloud: boolean;
  lastSyncedAt: string | null;
}

export interface WebPushPreferencePayload {
  topics: NotificationPreferences;
  quietHours: QuietHours;
  reminders: ReminderSettings;
  language: Language;
}

/** Chuyển khóa VAPID công khai dạng base64url sang Uint8Array cho PushManager.subscribe. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64String.trim();
  if (!cleaned || !/^[A-Za-z0-9\-_=]+$/.test(cleaned)) {
    throw new Error('INVALID_VAPID_KEY');
  }
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

/** Chuẩn hóa & kiểm tra tính hợp lệ của PushSubscription trước khi gửi lên Supabase. */
export function serializePushSubscription(
  sub: { endpoint?: string; toJSON?: () => { endpoint?: string; keys?: { p256dh?: string; auth?: string } } } | null | undefined,
): SerializedPushSubscription | null {
  if (!sub) return null;
  const json = typeof sub.toJSON === 'function' ? sub.toJSON() : { endpoint: sub.endpoint, keys: undefined };
  const endpoint = String(json?.endpoint ?? sub.endpoint ?? '').trim();
  const p256dh = String(json?.keys?.p256dh ?? '').trim();
  const auth = String(json?.keys?.auth ?? '').trim();

  if (!endpoint.startsWith('https://') || endpoint.length < 16 || endpoint.length > 2048) {
    return null;
  }
  if (p256dh.length < 16 || p256dh.length > 256) return null;
  if (auth.length < 8 || auth.length > 128) return null;

  return { endpoint, p256dh, auth };
}

/** Chặn chuyển hướng ra tên miền ngoài khi người dùng bấm thông báo đẩy. */
export function sanitizePushTargetUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  if (/[\r\n\0]/.test(trimmed)) return '/';
  return trimmed;
}

export function getVapidPublicKey(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_WEB_PUSH_PUBLIC_KEY ?? '').trim();
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

function readStoredRecord(): StoredWebPushRecord | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WEB_PUSH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWebPushRecord>;
    if (typeof parsed.endpoint !== 'string' || !parsed.endpoint.startsWith('https://')) return null;
    return {
      endpoint: parsed.endpoint,
      subscribedAt: typeof parsed.subscribedAt === 'string' ? parsed.subscribedAt : new Date().toISOString(),
      syncedToCloud: Boolean(parsed.syncedToCloud),
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return null;
  }
}

function writeStoredRecord(record: StoredWebPushRecord | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!record) {
      localStorage.removeItem(WEB_PUSH_STORAGE_KEY);
      return;
    }
    localStorage.setItem(WEB_PUSH_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Bỏ qua nếu hết hạn mức localStorage.
  }
}

function resolveTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  } catch {
    return 'Asia/Ho_Chi_Minh';
  }
}

export function buildPushSubscriptionRow(
  userId: string,
  sub: SerializedPushSubscription,
  prefs: WebPushPreferencePayload,
  timezone = resolveTimezone(),
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
) {
  return {
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: sub.p256dh,
    auth: sub.auth,
    topics: {
      cooking: Boolean(prefs.topics.cooking),
      community: Boolean(prefs.topics.community),
      news: Boolean(prefs.topics.news),
      water: Boolean(prefs.topics.water),
    },
    quiet_hours: {
      enabled: Boolean(prefs.quietHours.enabled),
      from: prefs.quietHours.from,
      to: prefs.quietHours.to,
    },
    reminder_times: {
      breakfastTime: prefs.reminders.breakfastTime,
      lunchTime: prefs.reminders.lunchTime,
      dinnerTime: prefs.reminders.dinnerTime,
    },
    timezone: timezone.slice(0, 64),
    language: prefs.language === 'en' ? 'en' : 'vi',
    user_agent: userAgent.slice(0, 256),
  };
}

export async function getWebPushStatus(): Promise<WebPushStatus> {
  const supported = isWebPushSupported();
  const vapidConfigured = Boolean(getVapidPublicKey());
  const cloud = getCloudStatus();
  const permission = notificationPermission();
  const stored = readStoredRecord();

  if (!supported) {
    return {
      supported: false,
      vapidConfigured,
      cloudConfigured: isCloudConfigured,
      cloudSignedIn: cloud.signedIn,
      permission,
      subscribed: false,
      endpoint: null,
      syncedToCloud: false,
      lastSyncedAt: null,
    };
  }

  let activeEndpoint: string | null = stored?.endpoint ?? null;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const existing = registration ? await registration.pushManager.getSubscription() : null;
    if (existing?.endpoint) {
      activeEndpoint = existing.endpoint;
    } else if (registration) {
      activeEndpoint = null;
      if (stored) writeStoredRecord(null);
    }
  } catch {
    // Trong chế độ dev không có service worker, dựa theo trạng thái đã lưu.
  }

  return {
    supported,
    vapidConfigured,
    cloudConfigured: isCloudConfigured,
    cloudSignedIn: cloud.signedIn,
    permission,
    subscribed: Boolean(activeEndpoint),
    endpoint: activeEndpoint,
    syncedToCloud: Boolean(activeEndpoint && stored?.syncedToCloud),
    lastSyncedAt: activeEndpoint ? (stored?.lastSyncedAt ?? null) : null,
  };
}

async function upsertSubscriptionToSupabase(
  sub: SerializedPushSubscription,
  prefs: WebPushPreferencePayload,
): Promise<boolean> {
  if (!isCloudConfigured || !getCloudStatus().signedIn) return false;
  try {
    const client = await getCloudClient();
    const { data } = await client.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return false;

    const row = buildPushSubscriptionRow(userId, sub, prefs);
    const { error } = await client
      .from('push_subscriptions')
      .upsert(row, { onConflict: 'user_id,endpoint' });
    return !error;
  } catch {
    return false;
  }
}

export async function subscribeWebPush(
  prefs: WebPushPreferencePayload,
): Promise<{ ok: boolean; reason?: 'unsupported' | 'denied' | 'missing-vapid' | 'no-sw' | 'failed'; status: WebPushStatus }> {
  if (!isWebPushSupported()) {
    return { ok: false, reason: 'unsupported', status: await getWebPushStatus() };
  }

  const perm = await requestNotificationPermission();
  if (perm !== 'granted') {
    return { ok: false, reason: 'denied', status: await getWebPushStatus() };
  }

  const vapidKey = getVapidPublicKey();
  if (!vapidKey) {
    return { ok: false, reason: 'missing-vapid', status: await getWebPushStatus() };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      return { ok: false, reason: 'no-sw', status: await getWebPushStatus() };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const serialized = serializePushSubscription(subscription);
    if (!serialized) {
      return { ok: false, reason: 'failed', status: await getWebPushStatus() };
    }

    const syncedToCloud = await upsertSubscriptionToSupabase(serialized, prefs);
    const nowIso = new Date().toISOString();
    writeStoredRecord({
      endpoint: serialized.endpoint,
      subscribedAt: nowIso,
      syncedToCloud,
      lastSyncedAt: syncedToCloud ? nowIso : null,
    });

    return { ok: true, status: await getWebPushStatus() };
  } catch {
    return { ok: false, reason: 'failed', status: await getWebPushStatus() };
  }
}

export async function unsubscribeWebPush(): Promise<WebPushStatus> {
  const stored = readStoredRecord();
  const endpoints = new Set<string>();
  if (stored?.endpoint) endpoints.add(stored.endpoint);

  if (isWebPushSupported()) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const existing = registration ? await registration.pushManager.getSubscription() : null;
      if (existing) {
        endpoints.add(existing.endpoint);
        await existing.unsubscribe();
      }
    } catch {
      // Vẫn tiếp tục dọn bản ghi cục bộ và Supabase.
    }
  }

  writeStoredRecord(null);

  if (endpoints.size && isCloudConfigured && getCloudStatus().signedIn) {
    try {
      const client = await getCloudClient();
      const { data } = await client.auth.getUser();
      if (data.user?.id) {
        await client
          .from('push_subscriptions')
          .delete()
          .eq('user_id', data.user.id)
          .in('endpoint', [...endpoints]);
      }
    } catch {
      // Không chặn thao tác tắt thông báo phía trình duyệt.
    }
  }

  return getWebPushStatus();
}

/** Đồng bộ lại lịch nhắc & khung giờ yên lặng lên bảng push_subscriptions nếu thiết bị đang đăng ký. */
export async function syncWebPushPreferences(prefs: WebPushPreferencePayload): Promise<boolean> {
  if (!isWebPushSupported() || !isCloudConfigured || !getCloudStatus().signedIn) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const existing = registration ? await registration.pushManager.getSubscription() : null;
    const serialized = serializePushSubscription(existing);
    if (!serialized) return false;

    const ok = await upsertSubscriptionToSupabase(serialized, prefs);
    if (ok) {
      const prev = readStoredRecord();
      writeStoredRecord({
        endpoint: serialized.endpoint,
        subscribedAt: prev?.subscribedAt ?? new Date().toISOString(),
        syncedToCloud: true,
        lastSyncedAt: new Date().toISOString(),
      });
    }
    return ok;
  } catch {
    return false;
  }
}

/** Gửi một thông báo đẩy kiểm thử ngay qua Service Worker (hoặc rơi về thông báo trong app). */
export async function sendTestPushNotification(language: Language): Promise<boolean> {
  const isEn = language === 'en';
  const title = isEn ? 'Bep Viet - Push Test' : 'Bếp Việt - Kiểm thử thông báo đẩy';
  const body = isEn
    ? 'Background push notifications are ready for meal reminders and fridge alerts.'
    : 'Thông báo đẩy đã sẵn sàng cho nhắc giờ nấu ăn, uống nước và đồ tủ lạnh sắp hết hạn.';

  if (isWebPushSupported() && notificationPermission() === 'granted') {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.showNotification) {
        await registration.showNotification(title, {
          body,
          icon: '/icons/pwa-192x192.png',
          badge: '/icons/pwa-64x64.png',
          tag: 'bepviet-push-test',
          data: { url: '/' },
        });
        return true;
      }
    } catch {
      // Rơi về notify() trong app.
    }
  }

  return notify(
    'cooking',
    {
      titleVi: title,
      titleEn: title,
      bodyVi: body,
      bodyEn: body,
      tone: 'success',
    },
    true,
  );
}
