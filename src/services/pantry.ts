import type { PantryItem, User } from '../types';

export const PANTRY_STORAGE_KEY = 'bepviet_pantry_v1';

interface PantryAccountBucket {
  items: PantryItem[];
  assumeBasicStaples?: boolean;
}

type PantryStore = Record<string, PantryAccountBucket>;

function isGuestUser(user: User): boolean {
  return user.provider === 'guest' || !user.email;
}

function accountKey(user: User): string {
  return isGuestUser(user) ? '' : user.email.trim().toLowerCase();
}

function cleanItems(value: unknown): PantryItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is PantryItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as PantryItem).id === 'string' &&
      typeof (item as PantryItem).name === 'string',
  );
}

function readStore(): PantryStore {
  try {
    const raw = localStorage.getItem(PANTRY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const store: PantryStore = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        store[key] = { items: cleanItems(value), assumeBasicStaples: true };
      } else if (value && typeof value === 'object') {
        const rec = value as Partial<PantryAccountBucket>;
        store[key] = {
          items: cleanItems(rec.items),
          assumeBasicStaples: typeof rec.assumeBasicStaples === 'boolean' ? rec.assumeBasicStaples : true,
        };
      }
    });
    return store;
  } catch (error) {
    console.warn('Failed reading pantry', error);
    return {};
  }
}

function writeStore(store: PantryStore): void {
  try {
    localStorage.setItem(PANTRY_STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    console.warn('Failed saving pantry', error);
  }
}

/**
 * Khách chưa đăng nhập luôn bắt đầu với tủ lạnh trống (thao tác chỉ sống trong phiên);
 * mỗi tài khoản đăng nhập có tủ lạnh riêng theo email.
 */
export function loadPantryForUser(user: User): { items: PantryItem[]; assumeBasicStaples: boolean } {
  const key = accountKey(user);
  if (!key) return { items: [], assumeBasicStaples: true };
  const store = readStore();
  const bucket = store[key];
  if (!bucket) return { items: [], assumeBasicStaples: true };
  return {
    items: bucket.items,
    assumeBasicStaples: bucket.assumeBasicStaples ?? true,
  };
}

export function savePantryForUser(
  user: User,
  items: PantryItem[],
  assumeBasicStaples: boolean = true,
): void {
  const key = accountKey(user);
  // Khách: không ghi localStorage để lần mở sau luôn trống.
  if (!key) return;
  const store = readStore();
  store[key] = { items, assumeBasicStaples };
  writeStore(store);
}
