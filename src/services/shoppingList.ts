import type { ShoppingItem, User } from '../types';
import { normalizeShoppingItem } from '../utils/shopping';

// Giữ nguyên khóa cũ để phần đồng bộ mây vẫn nhận ra danh sách đi chợ.
const STORAGE_KEY = 'bepviet_shopping_list_v1';
const LEGACY_BUCKET = '__legacy__';

type ShoppingStore = Record<string, ShoppingItem[]>;

function isGuestUser(user: User): boolean {
  return user.provider === 'guest' || !user.email;
}

function accountKey(user: User): string {
  return isGuestUser(user) ? '' : user.email.trim().toLowerCase();
}

function cleanItems(value: unknown): ShoppingItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is ShoppingItem =>
        Boolean(item) && typeof item === 'object' && typeof (item as ShoppingItem).id === 'string',
    );
}

function readStore(): ShoppingStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    // Bản cũ lưu một danh sách chung chưa gắn tài khoản.
    if (Array.isArray(parsed)) return { [LEGACY_BUCKET]: cleanItems(parsed) };
    if (parsed && typeof parsed === 'object') {
      const store: ShoppingStore = {};
      Object.entries(parsed as Record<string, unknown>).forEach(([key, value]) => {
        if (Array.isArray(value)) store[key] = cleanItems(value);
      });
      return store;
    }
  } catch (error) {
    console.warn('Failed reading shopping list', error);
  }
  return {};
}

function writeStore(store: ShoppingStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    console.warn('Failed saving shopping list', error);
  }
}

/** Khách luôn bắt đầu trống (thao tác chỉ sống trong phiên); mỗi tài khoản có danh sách riêng. */
export function loadShoppingForUser(user: User): ShoppingItem[] {
  const key = accountKey(user);
  if (!key) return [];
  const store = readStore();
  const existing = store[key];
  if (existing) return existing.map(normalizeShoppingItem);

  // Danh sách chung của bản cũ thuộc về tài khoản đăng nhập đầu tiên.
  const legacy = (store[LEGACY_BUCKET] ?? []).map(normalizeShoppingItem);
  delete store[LEGACY_BUCKET];
  store[key] = legacy;
  writeStore(store);
  return legacy;
}

export function saveShoppingForUser(user: User, items: ShoppingItem[]): void {
  const key = accountKey(user);
  // Khách: không ghi, để lần mở sau danh sách luôn trống.
  if (!key) return;
  const store = readStore();
  delete store[LEGACY_BUCKET];
  store[key] = items;
  writeStore(store);
}
