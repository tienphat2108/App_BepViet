import type { User } from '../types';

// Giữ nguyên khóa cũ để phần đồng bộ mây vẫn nhận ra danh sách tải ngoại tuyến.
const STORAGE_KEY = 'bepviet_downloaded_recipes';
const LEGACY_BUCKET = '__legacy__';
const DEFAULT_OFFLINE_IDS: string[] = [];
// Phải trùng cacheName của runtimeCaching trong vite.config.ts để service worker
// tìm lại được ảnh khi mất mạng.
export const IMAGE_CACHE_NAME = 'bepviet-recipe-images';
let persistenceRequested = false;

type DownloadStore = Record<string, string[]>;

function isGuestUser(user: User): boolean {
  return user.provider === 'guest' || !user.email;
}

function accountKey(user: User): string {
  return isGuestUser(user) ? '' : user.email.trim().toLowerCase();
}

function cleanIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

function readStore(): DownloadStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    // Bản cũ lưu một danh sách chung chưa gắn tài khoản.
    if (Array.isArray(parsed)) return { [LEGACY_BUCKET]: cleanIds(parsed) };
    if (parsed && typeof parsed === 'object') {
      const store: DownloadStore = {};
      Object.entries(parsed as Record<string, unknown>).forEach(([key, value]) => {
        if (Array.isArray(value)) store[key] = cleanIds(value);
      });
      return store;
    }
  } catch (error) {
    console.warn('Failed reading offline downloads', error);
  }
  return {};
}

function writeStore(store: DownloadStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    console.warn('Failed saving offline downloads', error);
  }
}

/** Danh sách tải ngoại tuyến đi theo tài khoản; khách chưa đăng nhập thì không có. */
export function loadOfflineDownloads(user: User): string[] {
  const key = accountKey(user);
  if (!key) return [];
  const store = readStore();
  const existing = store[key];
  if (existing) return existing;

  // Danh sách chung của bản cũ thuộc về tài khoản đăng nhập đầu tiên; tài khoản mới nhận bộ mẫu.
  const seeded = store[LEGACY_BUCKET] ?? [...DEFAULT_OFFLINE_IDS];
  delete store[LEGACY_BUCKET];
  store[key] = seeded;
  writeStore(store);
  return seeded;
}

export function saveOfflineDownloads(user: User, ids: string[]): void {
  const key = accountKey(user);
  if (!key) return;
  const store = readStore();
  delete store[LEGACY_BUCKET];
  store[key] = Array.from(new Set(ids));
  writeStore(store);
}

export function preloadImage(url: string, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const image = new Image();
    const finish = (ok: boolean) => {
      image.onload = null;
      image.onerror = null;
      if (!ok) image.removeAttribute('src');
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve(ok);
    };
    const onAbort = () => finish(false);
    const timer = window.setTimeout(() => finish(false), 15000);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    signal?.addEventListener('abort', onAbort, { once: true });
    image.src = url;
  });
}

/**
 * Warm the service-worker image cache used by downloaded recipes. The normal
 * image load gives the active worker a chance to cache it; the direct Cache API
 * write covers the first visit before the worker takes control.
 */
export async function cacheOfflineRecipeImage(url: string | undefined, signal?: AbortSignal): Promise<boolean> {
  if (!url || typeof window === 'undefined' || typeof caches === 'undefined') return false;
  try {
    if (signal?.aborted) return false;
    const cache = await caches.open(IMAGE_CACHE_NAME);
    if (await cache.match(url, { ignoreVary: true })) return true;
    // Phản hồi opaque có thể là trang lỗi. Chỉ lưu sau khi trình duyệt đọc được ảnh.
    if (!(await preloadImage(url, signal)) || signal?.aborted) return false;
    if (!(await cache.match(url, { ignoreVary: true }))) {
      const response = await fetch(url, {
        mode: 'no-cors',
        credentials: 'omit',
        signal,
      });
      if (signal?.aborted) return false;
      if (response.type === 'opaque' || (response.ok && response.headers.get('content-type')?.startsWith('image/'))) {
        await cache.put(url, response);
      }
    }
    return Boolean(await cache.match(url, { ignoreVary: true }));
  } catch {
    return false;
  }
}

export async function removeOfflineRecipeImage(url: string | undefined, recipeId: string): Promise<boolean> {
  if (!url || typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(IMAGE_CACHE_NAME);
    if (Object.values(readStore()).some(ids => ids.includes(recipeId))) return false;
    return await cache.delete(url, { ignoreVary: true });
  } catch {
    return false;
  }
}

export async function measureOfflineRecipeImages(): Promise<{ entries: number; bytes: number; unknown: number }> {
  const empty = { entries: 0, bytes: 0, unknown: 0 };
  if (typeof caches === 'undefined') return empty;
  try {
    if (!(await caches.keys()).includes(IMAGE_CACHE_NAME)) return empty;
    const cache = await caches.open(IMAGE_CACHE_NAME);
    const requests = await cache.keys();
    let bytes = 0;
    let entries = 0;
    let unknown = 0;
    for (const request of requests) {
      try {
        const response = await cache.match(request, { ignoreVary: true });
        if (!response) continue;
        entries += 1;
        const headerLen = Number(response.headers.get('content-length'));
        // Opaque responses hide their size. Never load entire photos just to display usage.
        if (Number.isFinite(headerLen) && headerLen > 0) bytes += headerLen;
        else unknown++;
      } catch {
        // Bỏ qua response không thể đọc hoặc đã bị xóa trong lúc đo.
      }
    }
    return { entries, bytes, unknown };
  } catch {
    return empty;
  }
}

export async function clearOfflineRecipeImages(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    if (!(await caches.keys()).includes(IMAGE_CACHE_NAME)) return true;
    return await caches.delete(IMAGE_CACHE_NAME);
  } catch {
    return false;
  }
}

export function requestOfflineStoragePersistence(): void {
  if (persistenceRequested || typeof navigator === 'undefined') return;
  persistenceRequested = true;
  try {
    void navigator.storage?.persist?.().catch(() => false);
  } catch {
    // Persistence is optional and must never block an offline download.
  }
}

/** Mở cache đúng 1 lần và trả về tập URL ảnh đã lưu offline (tránh gọi cache.match hàng trăm lần song song). */
export async function listCachedOfflineImageUrls(): Promise<Set<string>> {
  const urls = new Set<string>();
  if (typeof caches === 'undefined') return urls;
  try {
    if (!(await caches.keys()).includes(IMAGE_CACHE_NAME)) return urls;
    const cache = await caches.open(IMAGE_CACHE_NAME);
    const requests = await cache.keys();
    for (const req of requests) {
      urls.add(req.url);
      try {
        const parsed = new URL(req.url);
        if (parsed.origin === window.location.origin) {
          urls.add(parsed.pathname + parsed.search);
        }
      } catch {
        // Giữ nguyên URL gốc nếu không tách được pathname.
      }
    }
  } catch {
    return urls;
  }
  return urls;
}
