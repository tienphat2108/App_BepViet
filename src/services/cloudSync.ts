import { ACCOUNT_CONSENT_PREFIX } from './accountConsent';
import { MEMORY_PREFIX } from './kitchenStories';
import { journalOwner } from './cookJournal';
import { isApproved } from '../utils/communityPosts';
import { mergeCookingDays } from '../utils/gamificationSync';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Recipe, User, UserRole } from '../types';
import { normalizeUserRole } from '../utils/roles';
import { INITIAL_USER, SYSTEM_USERS_STORAGE_KEY, hydrateWorldRecipes, worldRecipesRaw, mergeWorldRecipesRaw, saveWorldRecipes, loadUser, removeUserProfile } from './storage';
import { removeOwnerChats } from './messages';
import { PRIVACY_VERSION, clearConsent, hasCurrentConsent, readConsent, saveConsent } from '../data/privacy';

const env = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {});
const SUPABASE_URL = (env.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isCloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const SYNC_KEYS = {
  profile: 'bepviet_user_v1',
  worldRecipes: 'bepviet_world_recipes_v1',
  customRecipes: 'bepviet_custom_recipes_v1',
  downloadedRecipes: 'bepviet_downloaded_recipes',
  mealPlan: 'bepviet_meal_plan_v1',
  weeklyMealPlan: 'bepviet_weekly_meal_plan_v1',
  shoppingList: 'bepviet_shopping_list_v1',
  pantry: 'bepviet_pantry_v1',
  reminders: 'bepviet_reminders_v1',
  foodLog: 'bepviet_food_log_v1',
  wellnessLog: 'bepviet_wellness_log_v1',
  prefs: 'bepviet_prefs_v1',
  kitchenFinance: 'bepviet_kitchen_finance_v1',
  familyKitchen: 'bepviet_family_kitchen_v1',
  quickMeals: 'bepviet_quick_meals_v1',
} as const;

export type SyncKey = (typeof SYNC_KEYS)[keyof typeof SYNC_KEYS];
const SYNC_KEY_LIST = Object.values(SYNC_KEYS) as SyncKey[];
const PROFILE_KEY = SYNC_KEYS.profile;
const EMAIL_STORES = new Set<SyncKey>([
  SYNC_KEYS.shoppingList, SYNC_KEYS.pantry, SYNC_KEYS.downloadedRecipes,
  SYNC_KEYS.kitchenFinance, SYNC_KEYS.familyKitchen,
]);
const HEALTH_SENSITIVE_KEYS = new Set<SyncKey>([
  SYNC_KEYS.foodLog,
  SYNC_KEYS.wellnessLog,
]);

export function hasSensitiveHealthConsent(): boolean {
  return readConsent()?.purposes?.sensitiveHealthData === true;
}

export function isKeyAllowedForCloudSync(key: SyncKey, healthConsent = hasSensitiveHealthConsent()): boolean {
  return !HEALTH_SENSITIVE_KEYS.has(key) || healthConsent;
}

// Copy only the signed-in account between the shared device and its cloud row.
export function syncEmailBucket(email: string | null, source: string, destination = ''): string {
  const owner = email?.trim().toLowerCase();
  if (!owner) throw new Error('Missing sync account');
  const incoming: unknown = JSON.parse(source || '{}');
  const current: unknown = JSON.parse(destination || '{}');
  // Legacy lists have no verified owner. Keep them on this device.
  const map = Array.isArray(current) ? { __legacy__: current } : current;
  if (!isPlainObject(map)) throw new Error('Invalid local account map');
  if (Array.isArray(incoming)) return destination;
  if (!isPlainObject(incoming)) throw new Error('Invalid remote account map');
  if (Object.prototype.hasOwnProperty.call(incoming, owner)) map[owner] = incoming[owner];
  else if (!Object.keys(incoming).length) delete map[owner];
  return Object.keys(map).length ? JSON.stringify(map) : '';
}

const META_KEY = 'bepviet_cloud_meta_v1';

interface CloudMeta {
  ownerId: string | null;
  serverAt: Record<string, string>;
  dirtyAt: Record<string, number>;
  lastSyncAt: string | null;
}

export type CloudErrorCode =
  | 'invalid-credentials'
  | 'email-not-confirmed'
  | 'already-registered'
  | 'weak-password'
  | 'rate-limited'
  | 'consent-required'
  | 'not-configured'
  | 'unauthenticated'
  | 'network'
  | 'sync-failed'
  | 'server';

export class CloudError extends Error {
  code: CloudErrorCode;
  constructor(code: CloudErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'CloudError';
  }
}

const ERROR_TEXT: Record<CloudErrorCode, { vi: string; en: string }> = {
  'invalid-credentials': { vi: 'Email hoặc mật khẩu không đúng.', en: 'Incorrect email or password.' },
  'email-not-confirmed': { vi: 'Email chưa được xác nhận. Kiểm tra hộp thư của bạn.', en: 'Email not confirmed. Check your inbox.' },
  'already-registered': { vi: 'Email này đã có tài khoản.', en: 'This email already has an account.' },
  'weak-password': { vi: 'Mật khẩu quá yếu (tối thiểu 6 ký tự).', en: 'Password is too weak (minimum 6 characters).' },
  'rate-limited': { vi: 'Bạn thao tác quá nhanh. Thử lại sau ít phút.', en: 'Too many attempts. Try again in a few minutes.' },
  'consent-required': {
    vi: 'Chính sách riêng tư đã cập nhật. Đăng nhập lại và tích ô đồng ý để tiếp tục đồng bộ.',
    en: 'The privacy policy has changed. Sign in again and tick the consent box to resume syncing.',
  },
  'not-configured': { vi: 'Máy chủ đồng bộ chưa được cấu hình.', en: 'Sync server is not configured.' },
  unauthenticated: { vi: 'Bạn chưa đăng nhập.', en: 'You are not signed in.' },
  network: { vi: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', en: 'Cannot reach the server. Check your connection.' },
  'sync-failed': {
    vi: 'Đồng bộ chưa hoàn tất. Dữ liệu vẫn an toàn trên thiết bị.',
    en: 'Sync did not finish. Your data is safe on this device.',
  },
  server: { vi: 'Máy chủ trả về lỗi. Thử lại sau.', en: 'The server returned an error. Try again later.' },
};

export function cloudErrorMessage(code: CloudErrorCode, language: 'vi' | 'en'): string {
  return ERROR_TEXT[code][language === 'en' ? 'en' : 'vi'];
}

export interface CloudStatus {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
  role: UserRole;
  syncing: boolean;
  lastSyncAt: string | null;
  error: CloudErrorCode | null;
}

export interface SyncResult {
  applied: SyncKey[];
  pushed: number;
}

export interface CloudSignOutOptions {
  force?: boolean;
  expectedOwnerId?: string;
}

export interface CloudSignOutResult {
  signedOut: boolean;
  pendingKeys: SyncKey[];
}

export function getPendingSyncKeys(): SyncKey[] {
  return Object.keys(readMeta().dirtyAt).filter(isSyncKey);
}

export async function executeSafeCloudSignOut(
  deps: {
    signedIn: boolean;
    cancelTimers: () => void;
    flushDirty: () => Promise<number>;
    getMeta: () => Pick<CloudMeta, 'ownerId' | 'dirtyAt'>;
    remoteSignOut: () => Promise<void>;
    clearLocal: () => void;
    onBlocked?: (pendingKeys: SyncKey[]) => void;
  },
  options?: CloudSignOutOptions,
): Promise<CloudSignOutResult> {
  const force = options?.force === true;
  const owner = deps.getMeta().ownerId;
  if (owner && options?.expectedOwnerId && owner !== options.expectedOwnerId) {
    throw new CloudError('unauthenticated', 'Tài khoản đã thay đổi.');
  }
  const checkOwner = () => {
    const meta = deps.getMeta();
    if (meta.ownerId !== owner) throw new CloudError('unauthenticated', 'Tài khoản đã thay đổi.');
    return meta.dirtyAt;
  };
  deps.cancelTimers();
  if (deps.signedIn && !force) {
    try {
      await deps.flushDirty();
    } catch {
      // Mất mạng giữa chừng: giữ nguyên phiên để kiểm tra lại khóa còn bẩn.
    }
  }
  const before = checkOwner();
  const remaining = Object.keys(before).filter(isSyncKey);
  if (!force && remaining.length > 0) {
    deps.onBlocked?.(remaining);
    return { signedOut: false, pendingKeys: remaining };
  }
  await deps.remoteSignOut();
  // Trong lúc chờ máy chủ, tab khác có thể đổi tài khoản hoặc ghi thêm dữ liệu.
  const after = checkOwner();
  const pending = Object.keys(after).filter(isSyncKey);
  if (pending.some(key => !force || after[key] !== before[key])) {
    deps.onBlocked?.(pending);
    return { signedOut: false, pendingKeys: pending };
  }
  deps.clearLocal();
  return { signedOut: true, pendingKeys: [] };
}

function emptyMeta(): CloudMeta {
  return { ownerId: null, serverAt: {}, dirtyAt: {}, lastSyncAt: null };
}

function readMeta(): CloudMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return emptyMeta();
    const parsed = JSON.parse(raw) as Partial<CloudMeta>;
    return {
      ownerId: typeof parsed.ownerId === 'string' ? parsed.ownerId : null,
      serverAt: parsed.serverAt && typeof parsed.serverAt === 'object' ? parsed.serverAt : {},
      dirtyAt: parsed.dirtyAt && typeof parsed.dirtyAt === 'object' ? parsed.dirtyAt : {},
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
    };
  } catch {
    return emptyMeta();
  }
}

function writeMeta(meta: CloudMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Hết hạn mức bộ nhớ: đồng bộ vẫn chạy trong phiên hiện tại.
  }
}

const initialMeta = readMeta();
let status: CloudStatus = {
  configured: isCloudConfigured,
  signedIn: false,
  email: null,
  role: 'user',
  syncing: false,
  lastSyncAt: initialMeta.lastSyncAt,
  error: null,
};

const subscribers = new Set<(next: CloudStatus) => void>();

export function getCloudStatus(): CloudStatus {
  return { ...status };
}

export function subscribeCloudStatus(listener: (next: CloudStatus) => void): () => void {
  subscribers.add(listener);
  listener(getCloudStatus());
  return () => subscribers.delete(listener);
}

function emit(): void {
  const snapshot = getCloudStatus();
  subscribers.forEach((listener) => listener(snapshot));
}

function dispatch(name: string, detail?: unknown): void {
  try {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  } catch {
    // Môi trường không hỗ trợ CustomEvent (test cũ) - bỏ qua.
  }
}

let clientPromise: Promise<SupabaseClient> | null = null;

export async function getCloudClient(): Promise<SupabaseClient> {
  if (!isCloudConfigured) {
    throw new CloudError('not-configured', 'Máy chủ đồng bộ chưa được cấu hình.');
  }
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
    }).catch((error) => {
      clientPromise = null;
      throw error;
    });
  }
  return clientPromise;
}

function isSyncKey(key: string): key is SyncKey {
  return (SYNC_KEY_LIST as string[]).includes(key);
}

function mapErrorCode(message: string | undefined): CloudErrorCode {
  const text = (message ?? '').toLowerCase();
  if (text.includes('invalid login credentials')) return 'invalid-credentials';
  if (text.includes('email not confirmed')) return 'email-not-confirmed';
  if (text.includes('already registered') || text.includes('already exists')) return 'already-registered';
  if (text.includes('password should be at least') || text.includes('weak password')) return 'weak-password';
  if (text.includes('rate limit') || text.includes('only request this after') || text.includes('too many')) return 'rate-limited';
  if (text.includes('failed to fetch') || text.includes('network') || text.includes('fetch failed')) return 'network';
  if (text.includes('consent_required')) return 'consent-required';
  return 'server';
}

function toCloudError(message: string | undefined): CloudError {
  const code = mapErrorCode(message);
  return new CloudError(code, message ?? code);
}

// Chỉ theo dõi SYNC_KEYS để sổ tài khoản cục bộ không bị tải lên.
const lastKnown: Record<string, string> = {};
let initialized = false;
let applyingRemote = false;
let hookInstalled = false;
let originalSetItem: Storage['setItem'] | null = null;
let originalRemoveItem: Storage['removeItem'] | null = null;
const pushTimers = new Map<SyncKey, number>();
let authFlowActive = false;

function readSyncValue(key: SyncKey) {
  return (key === SYNC_KEYS.worldRecipes ? worldRecipesRaw() : localStorage.getItem(key)) ?? '';
}

function captureBaselines(): void {
  for (const key of SYNC_KEY_LIST) {
    lastKnown[key] = readSyncValue(key);
  }
}

function onLocalMutation(key: string, value: string): void {
  if (!initialized || applyingRemote || !isSyncKey(key)) return;
  if (!isKeyAllowedForCloudSync(key)) return;
  if (lastKnown[key] === value) return;
  lastKnown[key] = value;
  const meta = readMeta();
  if (!meta.ownerId) return;
  // Vẫn ghi nhận khi đã đăng xuất để lần đăng nhập sau không mất sửa đổi cục bộ.
  meta.dirtyAt[key] = Date.now();
  writeMeta(meta);
  if (status.signedIn) schedulePush(key);
}

function installStorageHook(): void {
  if (hookInstalled) return;
  hookInstalled = true;
  const proto = Storage.prototype;
  originalSetItem = proto.setItem;
  originalRemoveItem = proto.removeItem;
  proto.setItem = function patchedSetItem(key: string, value: string) {
    originalSetItem!.call(this, key, value);
    if (this === window.localStorage) onLocalMutation(key, key === SYNC_KEYS.worldRecipes ? readSyncValue(key) : value);
  };
  proto.removeItem = function patchedRemoveItem(key: string) {
    originalRemoveItem!.call(this, key);
    if (this === window.localStorage) onLocalMutation(key, '');
  };
}

function schedulePush(key: SyncKey): void {
  const pending = pushTimers.get(key);
  if (pending) window.clearTimeout(pending);
  pushTimers.set(
    key,
    window.setTimeout(() => {
      pushTimers.delete(key);
      void pushKey(key);
    }, 1800),
  );
}

function writeLocal(key: SyncKey, value: string): void {
  applyingRemote = true;
  try {
    if (value) {
      originalSetItem!.call(window.localStorage, key, value);
    } else {
      originalRemoveItem!.call(window.localStorage, key);
    }
    lastKnown[key] = value;
  } finally {
    applyingRemote = false;
  }
}

/** Vai trò do máy chủ ký; không đẩy trường này và không đẩy hồ sơ sức khỏe khi chưa có đồng ý nhạy cảm. */
export function syncRecipeList(email: string | null, source: string, destination = ''): string {
  const owner = email?.trim().toLowerCase();
  if (!owner) throw new Error('Missing sync account');
  const incoming = JSON.parse(source || '[]');
  const current = JSON.parse(destination || '[]');
  if (![incoming, current].every(list => Array.isArray(list) && list.every(isPlainObject))) {
    throw new Error('Invalid custom recipes');
  }
  const allowed = (r: Recipe) => (!r.isPrivate && isApproved(r)) || r.author?.email?.trim().toLowerCase() === owner;
  const preserved: Recipe[] = current.filter((r: Recipe) => !allowed(r));
  const protectedIds = new Set(preserved.map(r => r.id));
  return JSON.stringify([...preserved, ...incoming.filter((r: Recipe) => allowed(r) && !protectedIds.has(r.id))]);
}

export function serializeForCloud(
  key: SyncKey,
  raw: string,
  healthConsent = hasSensitiveHealthConsent(),
): string {
  if (key === SYNC_KEYS.worldRecipes && raw) return mergeWorldRecipesRaw('', raw);
  if (key === SYNC_KEYS.customRecipes) return syncRecipeList(status.email, raw);
  if (EMAIL_STORES.has(key)) return syncEmailBucket(status.email, raw);
  if (key !== PROFILE_KEY || !raw) return raw;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    delete parsed.role;
    delete parsed.status;
    delete parsed.joinedDate;
    delete parsed.phone;
    delete parsed.birthDate;
    if (!healthConsent) delete parsed.healthProfile;
    return JSON.stringify(parsed);
  } catch {
    throw new Error('Invalid local profile');
  }
}

export function pinCloudProfile(local: User, incoming: User, healthConsent: boolean): User {
  if (!isPlainObject(incoming)) throw new Error('Invalid remote profile');
  return {
    ...incoming,
    id: local.id, email: local.email, provider: local.provider,
    role: local.role, status: local.status, joinedDate: local.joinedDate,
    phone: local.phone, birthDate: local.birthDate,
    healthProfile: healthConsent && incoming.healthProfile ? incoming.healthProfile : local.healthProfile,
  };
}

export function remainingRecipesAfterSignOut(raw: string, email: string | null) {
  const owner = email?.trim().toLowerCase();
  if (!owner) return raw;
  const list = JSON.parse(raw || '[]');
  if (!Array.isArray(list) || !list.every(isPlainObject)) throw new Error('Invalid custom recipes');
  return JSON.stringify(list.filter(r => !isPlainObject(r.author) || typeof r.author.email !== 'string' || r.author.email.trim().toLowerCase() !== owner));
}

function applyRemote(key: SyncKey, value: string): void {
  if (key === SYNC_KEYS.customRecipes) {
    writeLocal(key, syncRecipeList(status.email, value, localStorage.getItem(key) ?? ''));
    return;
  }
  if (EMAIL_STORES.has(key)) {
    writeLocal(key, syncEmailBucket(status.email, value, localStorage.getItem(key) ?? ''));
    return;
  }
  if (key === PROFILE_KEY) {
    if (value) writeLocal(key, JSON.stringify(pinCloudProfile(loadUser(), JSON.parse(value), hasSensitiveHealthConsent())));
    return;
  }
  writeLocal(key, value);
}

// user_sync limits each value to 2 MiB. Commit all parts and their count in one upsert.
export function syncRows(uid: string, key: SyncKey, value: string) {
  const first = { user_id: uid, data_key: String(key), value };
  if (key !== SYNC_KEYS.worldRecipes || new Blob([value]).size <= 2_097_152) return [first];
  const rows = [first];
  for (let start = 0; start < value.length;) {
    let end = Math.min(start + 690_000, value.length); // At most three UTF-8 bytes per UTF-16 unit.
    if (end < value.length && /[\uD800-\uDBFF]/.test(value[end - 1])) end--;
    rows.push({ user_id: uid, data_key: key + '_' + rows.length, value: value.slice(start, end) });
    start = end;
  }
  first.value = 'parts:' + (rows.length - 1);
  return rows;
}

export function readWorldParts(value: string, rows: { data_key: string; value: string }[]) {
  if (!value.startsWith('parts:')) return value;
  const count = Number(value.slice(6));
  if (!Number.isInteger(count) || count < 1 || count >= rows.length) throw new Error('Invalid recipe part count');
  const parts = new Map(rows.map(row => [row.data_key, row.value]));
  let raw = '';
  for (let i = 1; i <= count; i++) {
    const part = parts.get(SYNC_KEYS.worldRecipes + '_' + i);
    if (!part) throw new Error('Missing recipe part');
    raw += part;
  }
  return raw;
}

// Ending a session also clears local consent, but must never erase cloud logs.
let lastHealthWithdrawal: { owner: string } | undefined;

async function pushKey(key: SyncKey): Promise<boolean> {
  if (!status.signedIn || !hasCurrentConsent()) return false;
  if (!isKeyAllowedForCloudSync(key)) {
    const skippedMeta = readMeta();
    if (skippedMeta.dirtyAt[key] !== undefined) {
      delete skippedMeta.dirtyAt[key];
      writeMeta(skippedMeta);
    }
    return false;
  }
  const meta = readMeta();
  const uid = meta.ownerId;
  if (!uid || !initialized) return false;
  const sentDirtyAt = meta.dirtyAt[key];
  const withdrawalAtStart = lastHealthWithdrawal;
  try {
    const value = readSyncValue(key);
    const supabase = await getCloudClient();
    requireSyncOwner(uid);
    if (!isKeyAllowedForCloudSync(key)) return false;
    const { data, error } = await supabase
      .from('user_sync')
      .upsert(
        syncRows(uid, key, serializeForCloud(key, value)),
        { onConflict: 'user_id,data_key' },
      )
      .select('data_key,updated_at');
    if (error) throw error;
    if (HEALTH_SENSITIVE_KEYS.has(key) && lastHealthWithdrawal !== withdrawalAtStart &&
        lastHealthWithdrawal?.owner === uid && !hasSensitiveHealthConsent()) {
      await deleteHealthLogs(supabase, uid);
      return false;
    }
    const stamped = data?.find(row => row.data_key === key)?.updated_at;
    if (!stamped || !Number.isFinite(Date.parse(stamped))) throw new Error('Missing server timestamp');
    const fresh = readMeta();
    if (fresh.ownerId !== uid || !status.signedIn || !hasCurrentConsent()) return false;
    fresh.serverAt[key] = stamped;
    if (fresh.dirtyAt[key] === sentDirtyAt && readSyncValue(key) === value) {
      delete fresh.dirtyAt[key];
    }
    fresh.lastSyncAt = stamped;
    writeMeta(fresh);
    status.error = null;
    status.lastSyncAt = stamped;
    emit();
    return true;
  } catch {
    status.error = 'sync-failed';
    emit();
    return false;
  }
}

async function flushDirty(): Promise<number> {
  const meta = readMeta();
  const keys = Object.keys(meta.dirtyAt).filter(isSyncKey);
  let pushed = 0;
  for (const key of keys) {
    if (await pushKey(key)) pushed += 1;
  }
  return pushed;
}

function requireSyncOwner(uid: string): CloudMeta {
  requireCurrentConsent();
  const meta = readMeta();
  if (!status.signedIn || meta.ownerId !== uid) throw new CloudError('unauthenticated', 'Phiên đồng bộ đã thay đổi.');
  return meta;
}

function mergeIdArray(localList: unknown[], remoteList: unknown[]): unknown[] {
  const remoteById = new Map<string, Record<string, unknown>>();
  for (const item of remoteList) {
    if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
      remoteById.set((item as { id: string }).id, item as Record<string, unknown>);
    }
  }
  const seen = new Set<string>();
  const merged: unknown[] = [];
  for (const item of localList) {
    if (!item || typeof item !== 'object' || typeof (item as { id?: unknown }).id !== 'string') {
      merged.push(item);
      continue;
    }
    const id = (item as { id: string }).id;
    seen.add(id);
    const rem = remoteById.get(id);
    const localTs = Date.parse(String((item as { updatedAt?: unknown }).updatedAt ?? '')) || 0;
    const remTs = rem ? Date.parse(String(rem.updatedAt ?? '')) || 0 : 0;
    merged.push(rem && remTs > localTs ? rem : item);
  }
  for (const item of remoteList) {
    if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
      const id = (item as { id: string }).id;
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(item);
      }
    }
  }
  return merged;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function mergeFinanceBucket(l: Record<string, unknown>, r: Record<string, unknown>): Record<string, unknown> {
  const lMeals = (isPlainObject(l.homeMealsCookedByMonth) ? l.homeMealsCookedByMonth : {}) as Record<string, number>;
  const rMeals = (isPlainObject(r.homeMealsCookedByMonth) ? r.homeMealsCookedByMonth : {}) as Record<string, number>;
  const meals: Record<string, number> = { ...rMeals };
  for (const [ym, cnt] of Object.entries(lMeals)) meals[ym] = Math.max(cnt, meals[ym] ?? 0);
  return {
    ...r,
    ...l,
    spendRecords: Array.isArray(l.spendRecords) && Array.isArray(r.spendRecords)
      ? mergeIdArray(l.spendRecords, r.spendRecords)
      : l.spendRecords ?? r.spendRecords ?? [],
    rescuedRecords: Array.isArray(l.rescuedRecords) && Array.isArray(r.rescuedRecords)
      ? mergeIdArray(l.rescuedRecords, r.rescuedRecords)
      : l.rescuedRecords ?? r.rescuedRecords ?? [],
    homeMealsCookedByMonth: meals,
  };
}

function mergePantryBucket(l: unknown, r: unknown): unknown {
  const toObj = (val: unknown) =>
    Array.isArray(val)
      ? { items: val, assumeBasicStaples: true }
      : isPlainObject(val)
        ? { items: Array.isArray(val.items) ? val.items : [], assumeBasicStaples: val.assumeBasicStaples ?? true }
        : { items: [], assumeBasicStaples: true };
  const lo = toObj(l);
  const ro = toObj(r);
  return { ...ro, ...lo, items: mergeIdArray(lo.items, ro.items) };
}

function mergeEmailBuckets(
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
  mergeBucket: (l: unknown, r: unknown) => unknown,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...remote };
  for (const [email, lVal] of Object.entries(local)) {
    out[email] = Object.prototype.hasOwnProperty.call(remote, email)
      ? mergeBucket(lVal, remote[email])
      : lVal;
  }
  return out;
}

/** Gộp dữ liệu khi hai thiết bị cùng sửa một khóa trước khi kịp đồng bộ (chống ghi đè mất mục mới thêm ở thiết bị kia). */
export function mergeCloudValue(key: SyncKey, localRaw: string, remoteRaw: string): string {
  if (key === SYNC_KEYS.worldRecipes && remoteRaw) return mergeWorldRecipesRaw(localRaw, remoteRaw);
  if (!remoteRaw || !localRaw || localRaw === remoteRaw) return localRaw;
  try {
    const local = JSON.parse(localRaw);
    const remote = JSON.parse(remoteRaw);

    if (key === PROFILE_KEY && isPlainObject(local) && isPlainObject(remote)) {
      const cookingDays = mergeCookingDays(local, remote);
      if (!cookingDays.length || JSON.stringify(cookingDays) === JSON.stringify(local.cookingDays)) return localRaw;
      return JSON.stringify({ ...local, cookingDays });
    }

    if (key === SYNC_KEYS.downloadedRecipes) {
      if (Array.isArray(local) && Array.isArray(remote)) {
        return JSON.stringify(Array.from(new Set([...local, ...remote].filter((v) => typeof v === 'string'))));
      }
      if (isPlainObject(local) && isPlainObject(remote)) {
        return JSON.stringify(
          mergeEmailBuckets(local, remote, (l, r) =>
            Array.from(new Set([...(Array.isArray(l) ? l : []), ...(Array.isArray(r) ? r : [])].filter((v) => typeof v === 'string'))),
          ),
        );
      }
    }

    if (key === SYNC_KEYS.shoppingList && isPlainObject(local) && isPlainObject(remote)) {
      return JSON.stringify(
        mergeEmailBuckets(local, remote, (l, r) =>
          Array.isArray(l) && Array.isArray(r) ? mergeIdArray(l, r) : l,
        ),
      );
    }

    if (key === SYNC_KEYS.pantry && isPlainObject(local) && isPlainObject(remote)) {
      return JSON.stringify(mergeEmailBuckets(local, remote, mergePantryBucket));
    }

    if (
      (key === SYNC_KEYS.customRecipes ||
        key === SYNC_KEYS.shoppingList ||
        key === SYNC_KEYS.pantry ||
        key === SYNC_KEYS.quickMeals) &&
      Array.isArray(local) &&
      Array.isArray(remote)
    ) {
      return JSON.stringify(mergeIdArray(local, remote));
    }

    if (
      key === SYNC_KEYS.foodLog &&
      local && typeof local === 'object' && !Array.isArray(local) &&
      remote && typeof remote === 'object' && !Array.isArray(remote)
    ) {
      const out: Record<string, unknown> = { ...(remote as Record<string, unknown>) };
      for (const [day, entries] of Object.entries(local as Record<string, unknown>)) {
        const remEntries = (remote as Record<string, unknown>)[day];
        out[day] = Array.isArray(entries) && Array.isArray(remEntries)
          ? mergeIdArray(entries, remEntries)
          : entries;
      }
      return JSON.stringify(out);
    }

    if (
      key === SYNC_KEYS.wellnessLog &&
      local && typeof local === 'object' && !Array.isArray(local) &&
      remote && typeof remote === 'object' && !Array.isArray(remote)
    ) {
      const l = local as Record<string, Record<string, unknown>>;
      const r = remote as Record<string, Record<string, unknown>>;
      const maxNumMap = (a?: Record<string, unknown>, b?: Record<string, unknown>) => {
        const m: Record<string, number> = {};
        for (const [k, v] of Object.entries(b ?? {})) if (typeof v === 'number') m[k] = v;
        for (const [k, v] of Object.entries(a ?? {})) if (typeof v === 'number') m[k] = Math.max(v, m[k] ?? 0);
        return m;
      };
      const unionArrMap = (a?: Record<string, unknown>, b?: Record<string, unknown>) => {
        const m: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(b ?? {})) if (Array.isArray(v)) m[k] = v.filter((x) => typeof x === 'string');
        for (const [k, v] of Object.entries(a ?? {})) {
          if (Array.isArray(v)) m[k] = Array.from(new Set([...(m[k] ?? []), ...v.filter((x) => typeof x === 'string')]));
        }
        return m;
      };
      return JSON.stringify({
        ...r,
        ...l,
        waterByDate: maxNumMap(l.waterByDate, r.waterByDate),
        stepsByDate: maxNumMap(l.stepsByDate, r.stepsByDate),
        weightByDate: { ...(r.weightByDate ?? {}), ...(l.weightByDate ?? {}) },
        habitsByDate: unionArrMap(l.habitsByDate, r.habitsByDate),
        workoutsByDate: unionArrMap(l.workoutsByDate, r.workoutsByDate),
        xpAwardedKeys: Array.from(
          new Set([
            ...(Array.isArray(r.xpAwardedKeys) ? r.xpAwardedKeys : []),
            ...(Array.isArray(l.xpAwardedKeys) ? l.xpAwardedKeys : []),
          ]),
        ),
      });
    }

    if (key === SYNC_KEYS.kitchenFinance && isPlainObject(local) && isPlainObject(remote)) {
      const isFlat = 'spendRecords' in local || 'spendRecords' in remote || 'homeMealsCookedByMonth' in local || 'homeMealsCookedByMonth' in remote;
      if (isFlat) {
        return JSON.stringify(mergeFinanceBucket(local, remote));
      }
      return JSON.stringify(
        mergeEmailBuckets(local, remote, (l, r) =>
          isPlainObject(l) && isPlainObject(r) ? mergeFinanceBucket(l, r) : l,
        ),
      );
    }
  } catch {
    return localRaw;
  }
  return localRaw;
}

export function shouldApplyRemote(
  meta: Pick<CloudMeta, 'dirtyAt' | 'serverAt'>,
  key: SyncKey,
  updatedAt: string,
  valueChanged: boolean,
): boolean {
  // Đồng hồ thiết bị có thể lệch. Chỉ so sánh hai mốc do máy chủ cấp.
  if (meta.dirtyAt[key] !== undefined) return false;
  const known = Date.parse(meta.serverAt[key] ?? '') || 0;
  const incoming = Date.parse(updatedAt);
  return incoming > known || (incoming === known && valueChanged);
}

async function pullAndApply(uid: string): Promise<{ applied: SyncKey[]; serverKeys: Set<string> }> {
  const supabase = await getCloudClient();
  requireSyncOwner(uid);
  const query = supabase.from('user_sync').select('data_key,value,updated_at').eq('user_id', uid);
  if (!hasSensitiveHealthConsent()) for (const key of HEALTH_SENSITIVE_KEYS) query.neq('data_key', key);
  const { data, error } = await query;
  if (error) throw toCloudError(error.message);
  const serverKeys = new Set<string>();
  const applied: SyncKey[] = [];
  const meta = requireSyncOwner(uid);
  for (const row of (data ?? []) as { data_key: string; value: string; updated_at: string }[]) {
    if (!isSyncKey(row.data_key) || !isKeyAllowedForCloudSync(row.data_key)) continue;
    serverKeys.add(row.data_key);
    const known = Date.parse(meta.serverAt[row.data_key] ?? '') || 0;
    const incoming = Date.parse(row.updated_at);
    if (row.data_key === SYNC_KEYS.worldRecipes) {
      if (!row.value || incoming < known || !Number.isFinite(incoming)) continue;
      const remote = readWorldParts(row.value, data ?? []);
      const current = readSyncValue(row.data_key);
      const merged = mergeCloudValue(row.data_key, current, remote);
      if (merged !== current) {
        lastKnown[row.data_key] = merged;
        await saveWorldRecipes(JSON.parse(merged));
        requireSyncOwner(uid);
        applied.push(row.data_key);
      }
      meta.serverAt[row.data_key] = row.updated_at;
      if (merged !== remote) {
        meta.dirtyAt[row.data_key] = Date.now();
      }
      continue;
    }
    if (meta.dirtyAt[row.data_key] !== undefined) {
      if (incoming > known && row.value) {
        const localCurrent = localStorage.getItem(row.data_key) ?? '';
        const merged = mergeCloudValue(row.data_key, localCurrent, row.value);
        if (merged !== localCurrent) {
          applyRemote(row.data_key, merged);
          applied.push(row.data_key);
        }
      }
      continue;
    }
    if (!shouldApplyRemote(meta, row.data_key, row.updated_at, row.value !== lastKnown[row.data_key])) continue;
    const value = row.data_key === PROFILE_KEY
      ? mergeCloudValue(PROFILE_KEY, row.value, readSyncValue(PROFILE_KEY))
      : row.value;
    applyRemote(row.data_key, value);
    if (value !== row.value) meta.dirtyAt[row.data_key] = Date.now();
    meta.serverAt[row.data_key] = row.updated_at;
    applied.push(row.data_key);
  }
  writeMeta(meta);
  return { applied, serverKeys };
}

async function seedMissing(serverKeys: Set<string>): Promise<number> {
  let pushed = 0;
  for (const key of SYNC_KEY_LIST) {
    if (serverKeys.has(key)) continue;
    if (!isKeyAllowedForCloudSync(key)) continue;
    if (!(lastKnown[key] ?? '')) continue;
    if (await pushKey(key)) pushed += 1;
  }
  return pushed;
}

function clearLocalSyncKeys(email = status.email): void {
  if (email) {
    removeOwnerChats(email);
    removeUserProfile(email);
    const budgetPrefix = `bepviet_weekly_budget_v1:${email.trim().toLowerCase()}:`;
    const budgetKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(budgetPrefix)) budgetKeys.push(k);
    }
    for (const k of budgetKeys) localStorage.removeItem(k);
  }
  for (const key of SYNC_KEY_LIST) {
    if (key === SYNC_KEYS.worldRecipes) continue;
    let remaining = '';
    if (EMAIL_STORES.has(key) || key === SYNC_KEYS.customRecipes) {
      try {
        const raw = localStorage.getItem(key) ?? '';
        remaining = key === SYNC_KEYS.customRecipes
          ? remainingRecipesAfterSignOut(raw, email)
          : syncEmailBucket(email, '', raw);
      } catch {
        // Keep unreadable buckets intact rather than deleting other accounts.
        continue;
      }
    }
    writeLocal(key, remaining);
  }
}

function buildUserFromSession(session: Session): User {
  const local = loadUser();
  const email = (session.user.email ?? local.email).toLowerCase();
  const metadata = (session.user.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    (typeof metadata.display_name === 'string' && metadata.display_name.trim()) ||
    (typeof metadata.full_name === 'string' && metadata.full_name.trim()) ||
    email.split('@')[0];
  const avatar =
    typeof metadata.avatar_url === 'string' && metadata.avatar_url
      ? metadata.avatar_url
      : local.email.toLowerCase() === email ? local.avatar : '';
  const samePerson = local.email.toLowerCase() === email;
  if (!samePerson) {
    return {
      ...INITIAL_USER,
      id: session.user.id,
      email,
      name: displayName,
      avatar,
      role: normalizeUserRole(session.user.app_metadata?.role),
      provider: 'email',
      streakDays: 0,
      xpPoints: 0,
      level: 1,
      dishesCookedCount: 0,
      cookingHistory: [],
      pantryCookingDays: [],
      cookingDays: [],
      dietaryProfile: undefined,
      favoriteRecipeIds: [],
      createdRecipeIds: [],
      unlockedBadgeIds: [],
    };
  }
  return {
    ...local,
    id: session.user.id,
    email,
    name: displayName,
    avatar,
    role: normalizeUserRole(session.user.app_metadata?.role),
    provider: 'email',
  };
}

async function adoptSession(session: Session): Promise<User> {
  let meta = readMeta();
  const uid = session.user.id;
  if (meta.ownerId && meta.ownerId !== uid) {
    // Thiết bị đang giữ dữ liệu của tài khoản khác: xóa trước khi nhận tài khoản mới.
    const previous = loadUser();
    clearLocalSyncKeys(status.email ?? (previous.id === meta.ownerId ? previous.email : null));
    pushTimers.forEach((timer) => window.clearTimeout(timer));
    pushTimers.clear();
    meta = { ...emptyMeta(), lastSyncAt: meta.lastSyncAt };
    writeMeta(meta);
  }
  const next = buildUserFromSession(session);
  writeLocal(PROFILE_KEY, JSON.stringify(next));
  const fresh = readMeta();
  fresh.ownerId = uid;
  writeMeta(fresh);
  status.signedIn = true;
  status.email = next.email;
  status.role = next.role ?? 'user';
  emit();
  return next;
}

function requireCurrentConsent(): void {
  if (!hasCurrentConsent()) {
    throw new CloudError(
      'consent-required',
      'Chính sách riêng tư đã cập nhật, cần đồng ý lại trước khi đồng bộ.',
    );
  }
}

export async function deleteHealthLogs(client: SupabaseClient, uid: string) {
  const { error } = await client.from('user_sync').delete().eq('user_id', uid).in('data_key', [...HEALTH_SENSITIVE_KEYS]);
  if (error) throw toCloudError(error.message);
}

async function recordConsentOnServer(supabase: SupabaseClient, session: Session): Promise<void> {
  requireCurrentConsent();
  const current = (session.user.user_metadata ?? {}) as Record<string, unknown>;
  const record = readConsent()!;
  const desiredHealth = record.purposes?.sensitiveHealthData === true;
  if (current.consent_version === PRIVACY_VERSION && current.consent_health_data === desiredHealth) return;
  const { error } = await supabase.auth.updateUser({
    data: {
      consent_version: record.version,
      consent_at: record.at,
      consent_health_data: desiredHealth,
    },
  });
  if (error) throw toCloudError(error.message);
}

/** Đồng bộ lại lựa chọn mục đích đồng ý (nhất là dữ liệu sức khỏe nhạy cảm) lên Supabase. */
export async function cloudSyncConsentPreferences(): Promise<void> {
  if (!isCloudConfigured || !status.signedIn || !hasCurrentConsent()) return;
  const record = readConsent();
  if (!record) return;
  const uid = readMeta().ownerId;
  if (!uid) return;
  const healthConsent = record.purposes?.sensitiveHealthData === true;
  if (!healthConsent) {
    lastHealthWithdrawal = { owner: uid };
    const meta = readMeta();
    let changed = false;
    for (const key of HEALTH_SENSITIVE_KEYS) {
      const timer = pushTimers.get(key);
      if (timer) {
        window.clearTimeout(timer);
        pushTimers.delete(key);
      }
      if (meta.dirtyAt[key] !== undefined) {
        delete meta.dirtyAt[key];
        changed = true;
      }
    }
    if (changed) writeMeta(meta);
  }
  try {
    const supabase = await getCloudClient();
    requireSyncOwner(uid);
    if (!healthConsent) await deleteHealthLogs(supabase, uid);
    requireSyncOwner(uid);
    if (healthConsent !== hasSensitiveHealthConsent()) return;
    const { error } = await supabase.auth.updateUser({
      data: {
        consent_version: record.version,
        consent_at: record.at,
        consent_health_data: healthConsent,
      },
    });
    if (error) throw error;
    requireSyncOwner(uid);
    if (initialized) {
      schedulePush(PROFILE_KEY);
      if (healthConsent) {
        for (const key of HEALTH_SENSITIVE_KEYS) {
          if (readSyncValue(key)) schedulePush(key);
        }
      }
    }
  } catch {
    status.error = 'sync-failed';
    emit();
  }
}

async function finishSession(supabase: SupabaseClient, session: Session): Promise<SyncResult> {
  // Không đọc/ghi dữ liệu người dùng trước khi có bản ghi đồng ý đúng phiên bản.
  await recordConsentOnServer(supabase, session);
  await adoptSession(session);
  return syncData(session.user.id);
}

async function syncData(uid: string): Promise<SyncResult> {
  requireSyncOwner(uid);
  await hydrateWorldRecipes();
  requireSyncOwner(uid);
  // Kéo bản server trước để gộp xung đột nếu thiết bị khác đã cập nhật cùng khóa khi máy này đang dirty.
  const { applied, serverKeys } = await pullAndApply(uid);
  requireSyncOwner(uid);
  const pushedDirty = await flushDirty();
  const pushed = pushedDirty + (await seedMissing(serverKeys));
  const meta = requireSyncOwner(uid);
  if (Object.keys(meta.dirtyAt).some(isSyncKey)) {
    status.error = 'sync-failed';
    emit();
    return { applied, pushed };
  }
  status.error = null;
  meta.lastSyncAt = new Date().toISOString();
  writeMeta(meta);
  status.lastSyncAt = meta.lastSyncAt;
  emit();
  return { applied, pushed };
}

/** Kết nối nền sau lần vẽ đầu; không tải SDK nếu chưa cấu hình máy chủ. */
export function initCloudSync(): Promise<void> {
  if (!isCloudConfigured) return Promise.resolve();
  bootstrapPromise ??= bootstrap();
  return bootstrapPromise;
}

let bootstrapPromise: Promise<void> | null = null;

async function bootstrap(): Promise<void> {
  let supabase: SupabaseClient;
  try {
    await hydrateWorldRecipes();
    supabase = await getCloudClient();
  } catch (error) {
    status.error = error instanceof CloudError ? error.code : 'network';
    emit();
    return;
  }

  captureBaselines();
  installStorageHook();
  window.addEventListener('bepviet:withdraw-all', () => {
    const uid = readMeta().ownerId;
    if (!uid || !status.signedIn) return;
    lastHealthWithdrawal = { owner: uid };
    void getCloudClient().then(client => deleteHealthLogs(client, uid)).catch(() => {
      status.error = 'sync-failed';
      emit();
    });
  });
  initialized = true;

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      if (session) {
        void adoptSession(session).then(() => emit());
      }
      dispatch('bepviet:cloud-recovery');
      return;
    }
    if (event === 'SIGNED_OUT') {
      status.signedIn = false;
      status.email = null;
      status.role = 'user';
      emit();
      return;
    }
    if (authFlowActive) return;
    if (event === 'SIGNED_IN' && session && !status.signedIn) {
      void (async () => {
        try {
          const result = await finishSession(supabase, session);
          if (result.applied.some((key) => key !== PROFILE_KEY)) {
            dispatch('bepviet:cloud-applied', { keys: result.applied, initial: true });
          }
        } catch (error) {
          status.error = error instanceof CloudError ? error.code : 'sync-failed';
          emit();
        }
      })();
    }
  });

  window.addEventListener('online', () => {
    if (status.signedIn) void flushDirty();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && status.signedIn) void flushDirty();
  });

  // Lấy phiên đầu tiên có thể thất bại (ngoại tuyến); đồng bộ vẫn bật để
  // lần đăng nhập hoặc lần online sau hoạt động bình thường.
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      const result = await finishSession(supabase, data.session);
      if (result.applied.some((key) => key !== PROFILE_KEY)) {
        dispatch('bepviet:cloud-applied', { keys: result.applied, initial: true });
      }
    }
  } catch (error) {
    status.error = error instanceof CloudError ? error.code : 'network';
  }
  emit();
}

export interface SignInResult {
  user: User;
  applied: SyncKey[];
}

export async function cloudSignIn(email: string, password: string): Promise<SignInResult> {
  const supabase = await getCloudClient();
  authFlowActive = true;
  status.syncing = true;
  status.error = null;
  emit();
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) throw toCloudError(error?.message);
    const result = await finishSession(supabase, data.session);
    return { user: loadUser(), applied: result.applied };
  } catch (error) {
    if (error instanceof CloudError) throw error;
    throw new CloudError('network', 'Không kết nối được máy chủ.');
  } finally {
    authFlowActive = false;
    status.syncing = false;
    emit();
  }
}

export interface SignUpResult {
  needsConfirm: boolean;
  user: User | null;
  applied: SyncKey[];
}

export async function cloudSignUp(
  name: string,
  email: string,
  password: string,
  options?: { ageConfirmed16Plus?: boolean; sensitiveHealthData?: boolean },
): Promise<SignUpResult> {
  const supabase = await getCloudClient();
  const ageConfirmed16Plus = options?.ageConfirmed16Plus === true;
  const sensitiveHealthData = options?.sensitiveHealthData === true;
  const consent = saveConsent({
    ageConfirmed16Plus,
    purposes: { accountAndUsage: true, sensitiveHealthData },
  });
  authFlowActive = true;
  status.syncing = true;
  status.error = null;
  emit();
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: name,
          consent_version: consent.version,
          consent_at: consent.at,
          age_confirmed_16_plus: ageConfirmed16Plus,
          consent_health_data: sensitiveHealthData,
        },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) throw toCloudError(error.message);
    if (!data.session) {
      return { needsConfirm: true, user: null, applied: [] };
    }
    const result = await finishSession(supabase, data.session);
    return { needsConfirm: false, user: loadUser(), applied: result.applied };
  } catch (error) {
    if (error instanceof CloudError) throw error;
    throw new CloudError('network', 'Không kết nối được máy chủ.');
  } finally {
    authFlowActive = false;
    status.syncing = false;
    emit();
  }
}

export async function cloudSendPasswordReset(email: string): Promise<void> {
  const supabase = await getCloudClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw toCloudError(error.message);
}

export async function cloudUpdatePassword(password: string): Promise<void> {
  const supabase = await getCloudClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toCloudError(error.message);
}

export async function cloudUpdateDisplayName(name: string): Promise<void> {
  const supabase = await getCloudClient();
  const { error } = await supabase.auth.updateUser({ data: { display_name: name } });
  if (error) throw toCloudError(error.message);
}

async function disconnectPush() {
  try {
    const { unsubscribeWebPush } = await import('./webPush');
    await unsubscribeWebPush();
  } catch {
    // A broken service worker must not trap a member in a signed-in session.
    localStorage.removeItem('bepviet_web_push_v1');
  }
}

export function clearDeletedAccount(uid: string, email: string) {
  if (!uid || uid === 'guest' || !email.trim()) return;
  const owner = email.trim().toLowerCase();
  for (const key of [ACCOUNT_CONSENT_PREFIX + uid, MEMORY_PREFIX + uid, 'academy:' + uid, 'academy:v2:' + uid]) {
    localStorage.removeItem(key);
  }
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key && journalOwner(key)?.[0] === uid) localStorage.removeItem(key);
  }
  for (const key of ['bepviet_verifications_v1', 'bepviet_password_changed_v1', 'bepviet_local_credentials_v1']) {
    try {
      const records = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (!isPlainObject(records) || !Object.hasOwn(records, owner)) continue;
      delete records[owner];
      localStorage.setItem(key, JSON.stringify(records));
    } catch { /* Never replace another member's unreadable records. */ }
  }
  for (const key of [SYSTEM_USERS_STORAGE_KEY, 'bepviet_submissions_v1']) {
    try {
      const entries = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!Array.isArray(entries)) continue;
      const remaining = entries.filter(item => (key === SYSTEM_USERS_STORAGE_KEY ? item?.id : item?.userId) !== uid);
      if (remaining.length !== entries.length) localStorage.setItem(key, JSON.stringify(remaining));
    } catch { /* Keep unreadable shared stores. */ }
  }
}

export async function cloudSignOut(options?: CloudSignOutOptions): Promise<CloudSignOutResult> {
  if (!isCloudConfigured) return { signedOut: true, pendingKeys: [] };
  const email = status.email ?? loadUser().email;
  const runRemoteSignOut = async () => {
    const supabase = await getCloudClient();
    await disconnectPush();
    if (options?.expectedOwnerId && readMeta().ownerId !== options.expectedOwnerId) throw new CloudError('unauthenticated', 'Phiên đã thay đổi.');
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      // Supabase có thể đã xóa phiên trên máy dù yêu cầu thu hồi token gặp lỗi mạng.
      const session = await supabase.auth.getSession();
      if (session.error || session.data.session) throw toCloudError(error.message);
    }
  };
  return executeSafeCloudSignOut(
    {
      signedIn: status.signedIn,
      cancelTimers: () => {
        pushTimers.forEach((timer) => window.clearTimeout(timer));
        pushTimers.clear();
      },
      flushDirty,
      getMeta: readMeta,
      remoteSignOut: runRemoteSignOut,
      onBlocked: () => {
        status.error = 'sync-failed';
        emit();
      },
      clearLocal: () => {
        // Đăng xuất là rút đồng ý và dọn dữ liệu đồng bộ trên thiết bị dùng chung.
        clearLocalSyncKeys(email);
        try {
          localStorage.removeItem(META_KEY);
        } catch {
          // bỏ qua
        }
        clearConsent();
        status.signedIn = false;
        status.email = null;
        status.role = 'user';
        status.lastSyncAt = null;
        status.error = null;
        emit();
      },
    },
    options,
  );
}

export async function cloudSyncNow(): Promise<SyncResult> {
  const supabase = await getCloudClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new CloudError('unauthenticated', 'Chưa đăng nhập.');
  status.syncing = true;
  status.error = null;
  emit();
  try {
    const result = await syncData(data.session.user.id);
    if (status.error) throw new CloudError(status.error, 'Đồng bộ chưa hoàn tất.');
    return result;
  } catch (error) {
    status.error = error instanceof CloudError ? error.code : 'sync-failed';
    throw error instanceof CloudError ? error : new CloudError('sync-failed', 'Đồng bộ thất bại.');
  } finally {
    status.syncing = false;
    emit();
  }
}

/** Xóa tài khoản đăng nhập + toàn bộ dữ liệu đồng bộ trên mây (RLS không cho xóa hộ người khác). */
export async function cloudDeleteAccount(): Promise<void> {
  const supabase = await getCloudClient();
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  const email = data.user?.email;
  if (!uid || !email || readMeta().ownerId !== uid) throw new CloudError('unauthenticated', 'Phiên đã thay đổi.');
  await disconnectPush();
  if (readMeta().ownerId !== uid) throw new CloudError('unauthenticated', 'Phiên đã thay đổi.');
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw toCloudError(error.message);
  if (readMeta().ownerId !== uid) return;
  clearDeletedAccount(uid, email);
  clearLocalSyncKeys(email);
  try {
    localStorage.removeItem(META_KEY);
  } catch {
    // bỏ qua
  }
  clearConsent();
  try {
    await supabase.auth.signOut();
  } catch {
    // bỏ qua
  }
  status.signedIn = false;
  status.email = null;
  status.role = 'user';
  status.lastSyncAt = null;
  status.error = null;
  emit();
}
