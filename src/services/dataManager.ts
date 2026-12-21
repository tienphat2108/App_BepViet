import type { Language, Recipe } from '../types';
import { cacheOfflineRecipeImage, hasOfflineRecipeImage } from './offlineDownloads';
import { localDateKey } from '../utils/localDate';

const PREFIX = 'bepviet_';
export const BACKUP_VERSION = 1;

export interface StorageGroup {
  id: string;
  vi: string;
  en: string;
  keys: string[];
  bar: string;
  bytes: number;
}

const GROUP_DEFS: Omit<StorageGroup, 'bytes'>[] = [
  {
    id: 'recipes',
    vi: 'Món ăn & thực đơn',
    en: 'Recipes & menus',
    keys: [
      'bepviet_custom_recipes_v1',
      'bepviet_world_recipes_v1',
      'bepviet_dish_sync_v1',
      'bepviet_downloaded_recipes',
      'bepviet_meal_plan_v1',
      'bepviet_weekly_meal_plan_v1',
    ],
    bar: 'bg-amber-500',
  },
  {
    id: 'nutrition',
    vi: 'Dinh dưỡng & nhật ký calo',
    en: 'Nutrition & calorie log',
    keys: ['bepviet_food_catalog_v1', 'bepviet_food_log_v1', 'bepviet_wellness_log_v1'],
    bar: 'bg-emerald-500',
  },
  {
    id: 'profile',
    vi: 'Hồ sơ & cộng đồng',
    en: 'Profile & community',
    keys: [
      'bepviet_user_v1',
      'bepviet_system_users_v1',
      'bepviet_local_credentials_v1',
      'bepviet_password_changed_v1',
      'bepviet_verifications_v1',
      'bepviet_friends_v1',
      'bepviet_messages_v1',
      'bepviet_submissions_v1',
      'bepviet_post_comments_v1',
      'bepviet_post_reports_v1',
    ],
    bar: 'bg-sky-500',
  },
  {
    id: 'daily',
    vi: 'Đi chợ, tủ lạnh & nhắc giờ',
    en: 'Grocery, fridge & reminders',
    keys: [
      'bepviet_shopping_list_v1',
      'bepviet_pantry_v1',
      'bepviet_kitchen_timers_v1',
      'bepviet_reminders_v1',
      'bepviet_water_reminder_next_at_v1',
    ],
    bar: 'bg-indigo-500',
  },
  {
    id: 'settings',
    vi: 'Cài đặt',
    en: 'Settings',
    keys: [
      'bepviet_lang_v1',
      'bepviet_theme_v1',
      'bepviet_prefs_v1',
      'bepviet_chatbot_pos_v1',
      'bepviet_chatbot_custom_kb_v1',
    ],
    bar: 'bg-stone-400',
  },
];

/**
 * Danh sách trắng các khóa được phép xuất/nhập khi sao lưu.
 * Loại bỏ hoàn toàn thông tin xác thực, phiên đăng nhập, danh bạ hệ thống và hồ sơ xác minh nhạy cảm.
 */
export const BACKUP_ALLOWED_KEYS = new Set<string>([
  'bepviet_custom_recipes_v1',
  'bepviet_world_recipes_v1',
  'bepviet_dish_sync_v1',
  'bepviet_downloaded_recipes',
  'bepviet_meal_plan_v1',
  'bepviet_weekly_meal_plan_v1',
  'bepviet_food_catalog_v1',
  'bepviet_food_log_v1',
  'bepviet_wellness_log_v1',
  'bepviet_user_v1',
  'bepviet_friends_v1',
  'bepviet_messages_v1',
  'bepviet_submissions_v1',
  'bepviet_post_comments_v1',
  'bepviet_post_reports_v1',
  'bepviet_shopping_list_v1',
  'bepviet_pantry_v1',
  'bepviet_reminders_v1',
  'bepviet_water_reminder_next_at_v1',
  'bepviet_lang_v1',
  'bepviet_theme_v1',
  'bepviet_prefs_v1',
  'bepviet_chatbot_pos_v1',
  'bepviet_chatbot_custom_kb_v1',
]);

function sanitizeUserExport(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return rawJson;
    const { role: _role, status: _status, ...safe } = parsed;
    void _role;
    void _status;
    return JSON.stringify(safe);
  } catch {
    return rawJson;
  }
}

function sanitizeUserImport(incomingJson: string, currentJson: string | null): string {
  try {
    const incoming = JSON.parse(incomingJson) as Record<string, unknown>;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return currentJson ?? incomingJson;
    }
    const { role: _role, status: _status, id: _id, email: _email, provider: _provider, ...safeIncoming } = incoming;
    void _role;
    void _status;
    void _id;
    void _email;
    void _provider;
    let current: Record<string, unknown> = {};
    if (currentJson) {
      try {
        const parsedCurrent = JSON.parse(currentJson) as Record<string, unknown>;
        if (parsedCurrent && typeof parsedCurrent === 'object' && !Array.isArray(parsedCurrent)) {
          current = parsedCurrent;
        }
      } catch {
        current = {};
      }
    }
    return JSON.stringify({
      ...current,
      ...safeIncoming,
      // Không cho tệp sao lưu tự nâng quyền, đổi trạng thái khóa hay chiếm tài khoản khác.
      id: current.id ?? 'user_default',
      email: current.email ?? '',
      provider: current.provider ?? 'email',
      role: current.role ?? 'user',
      status: current.status ?? 'active',
    });
  } catch {
    return currentJson ?? incomingJson;
  }
}

export type ResetScope = 'log' | 'shopping' | 'custom' | 'all';

export const RESET_SCOPES: { id: ResetScope; vi: string; en: string; keys: string[] | null }[] = [
  { id: 'log', vi: 'Nhật ký calo', en: 'Calorie log', keys: ['bepviet_food_log_v1'] },
  { id: 'shopping', vi: 'Đi chợ & tủ lạnh', en: 'Grocery & fridge', keys: ['bepviet_shopping_list_v1', 'bepviet_pantry_v1'] },
  {
    id: 'custom',
    vi: 'Món tự tạo & tải offline',
    en: 'Custom recipes & offline',
    keys: ['bepviet_custom_recipes_v1', 'bepviet_world_recipes_v1', 'bepviet_dish_sync_v1', 'bepviet_downloaded_recipes'],
  },
  { id: 'all', vi: 'Toàn bộ dữ liệu', en: 'All data', keys: null },
];

function allKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(PREFIX)) keys.push(key);
  }
  return keys;
}

function bytesOf(key: string): number {
  const value = localStorage.getItem(key) ?? '';
  return (key.length + value.length) * 2;
}

export function getStorageUsage(): { totalBytes: number; keyCount: number; groups: StorageGroup[] } {
  const keys = allKeys();
  const grouped = new Set(GROUP_DEFS.flatMap((group) => group.keys));
  const groups: StorageGroup[] = GROUP_DEFS.map((group) => ({
    ...group,
    bytes: group.keys.reduce((sum, key) => sum + (keys.includes(key) ? bytesOf(key) : 0), 0),
  }));
  const other = keys.filter((key) => !grouped.has(key)).reduce((sum, key) => sum + bytesOf(key), 0);
  if (other > 0) {
    groups.push({ id: 'other', vi: 'Dữ liệu khác', en: 'Other data', keys: [], bar: 'bg-stone-300', bytes: other });
  }
  return { totalBytes: groups.reduce((sum, group) => sum + group.bytes, 0), keyCount: keys.length, groups };
}

export function formatBytes(bytes: number, language: Language): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface BackupBundle {
  app: 'bepviet';
  version: number;
  exportedAt: string;
  data: Record<string, string>;
}

export function buildBackup(): BackupBundle {
  const data: Record<string, string> = {};
  for (const key of allKeys()) {
    if (!BACKUP_ALLOWED_KEYS.has(key)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) {
      data[key] = key === 'bepviet_user_v1' ? sanitizeUserExport(value) : value;
    }
  }
  return { app: 'bepviet', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

export function downloadBackup(language: Language): { keys: number; bytes: number; filename: string } {
  const bundle = buildBackup();
  const json = JSON.stringify(bundle, null, 2);
  const filename = `bepviet-backup-${localDateKey()}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  void language;
  return { keys: Object.keys(bundle.data).length, bytes: json.length * 2, filename };
}

export async function readBackup(file: File): Promise<BackupBundle> {
  if (file.size > 12 * 1024 * 1024) throw new Error('file-too-large');
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('invalid-json');
  }
  const bundle = parsed as Partial<BackupBundle>;
  if (bundle?.app !== 'bepviet' || bundle.version !== BACKUP_VERSION || typeof bundle.data !== 'object' || !bundle.data) {
    throw new Error('not-a-bepviet-backup');
  }
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(bundle.data)) {
    if (!key.startsWith(PREFIX) || typeof value !== 'string') throw new Error('invalid-key');
    if (!BACKUP_ALLOWED_KEYS.has(key)) continue;
    data[key] = value;
  }
  if (!Object.keys(data).length) throw new Error('empty-backup');
  return { app: 'bepviet', version: BACKUP_VERSION, exportedAt: String(bundle.exportedAt ?? ''), data };
}

export type Snapshot = Record<string, string | null>;

export function snapshotKeys(keys: string[]): Snapshot {
  const snapshot: Snapshot = {};
  for (const key of keys) snapshot[key] = localStorage.getItem(key);
  return snapshot;
}

export function restoreSnapshot(snapshot: Snapshot): void {
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
}

/** Ghi bản sao lưu; hỏng giữa chừng (hết hạn mức) thì trả lại nguyên trạng. */
export function applyBackup(bundle: BackupBundle): { keys: number; snapshot: Snapshot } {
  const keys = Object.keys(bundle.data).filter((key) => BACKUP_ALLOWED_KEYS.has(key));
  const snapshot = snapshotKeys([...keys, ...allKeys()]);
  try {
    for (const key of keys) {
      const value =
        key === 'bepviet_user_v1'
          ? sanitizeUserImport(bundle.data[key], localStorage.getItem('bepviet_user_v1'))
          : bundle.data[key];
      localStorage.setItem(key, value);
    }
  } catch (error) {
    restoreSnapshot(snapshot);
    throw error;
  }
  return { keys: keys.length, snapshot };
}

export function resetScope(scope: ResetScope): { keys: string[]; snapshot: Snapshot } {
  const def = RESET_SCOPES.find((item) => item.id === scope)!;
  const keys = def.keys ?? allKeys();
  const present = keys.filter((key) => localStorage.getItem(key) !== null);
  const snapshot = snapshotKeys(present);
  for (const key of present) localStorage.removeItem(key);
  return { keys: present, snapshot };
}

export interface PrefetchProgress {
  done: number;
  total: number;
  ok: number;
  failed: number;
}

/** Tải ảnh món ăn vào cache trình duyệt để lần sau mở không cần mạng. */
export async function prefetchRecipeImages(
  recipes: Recipe[],
  onProgress: (progress: PrefetchProgress) => void,
  signal?: AbortSignal,
): Promise<{ ok: number; failed: number; ids: string[] }> {
  const targets = recipes.filter((recipe) => Boolean(recipe.image));
  const total = targets.length;
  let done = 0;
  let ok = 0;
  let failed = 0;
  const ids: string[] = [];
  const queue = [...targets];
  const worker = async () => {
    while (queue.length && !signal?.aborted) {
      const recipe = queue.shift()!;
      let success = false;
      if (!signal?.aborted) {
        await cacheOfflineRecipeImage(recipe.image, signal);
        success = !signal?.aborted && await hasOfflineRecipeImage(recipe.image);
      }
      done += 1;
      if (success) {
        ok += 1;
        ids.push(recipe.id);
      } else {
        failed += 1;
      }
      onProgress({ done, total, ok, failed });
    }
  };
  onProgress({ done, total, ok, failed });
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { ok, failed, ids };
}
