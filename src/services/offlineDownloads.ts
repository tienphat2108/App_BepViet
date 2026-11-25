import type { User } from '../types';

// Giữ nguyên khóa cũ để phần đồng bộ mây vẫn nhận ra danh sách tải ngoại tuyến.
const STORAGE_KEY = 'bepviet_downloaded_recipes';
const LEGACY_BUCKET = '__legacy__';
const DEFAULT_OFFLINE_IDS = ['thit-kho-tau', 'canh-chua-ca-loc', 'spaghetti-bolognese-italy'];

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
