import { ACCOUNT_CONSENT_PREFIX } from './accountConsent';
import { isAdminRole } from '../utils/roles';
import { mergeCookingDays } from '../utils/gamificationSync';
import type { Language, Recipe } from '../types';
import { loadProgress, parseProgress } from './academyProgress';
import { journalOwner, parseJournal } from './cookJournal';
import { MEMORY_PREFIX, parseMemories } from './kitchenStories';
import { CHAT_GROUPS_STORAGE_KEY, CHAT_HISTORY_PREFIX } from './messages';
import { CHATBOT_CUSTOM_KB_KEY, CHATBOT_KB_PREFIX } from './chatbotCustomKnowledge';
import { hydrateWorldRecipes, saveWorldRecipes, mergeWorldRecipesRaw, worldRecipesRaw, USER_PROFILES_KEY } from './storage';
import { FAMILY_KITCHEN_KEY } from './familyKitchen';
import { KITCHEN_FINANCE_KEY } from './kitchenFinance';
import { cacheOfflineRecipeImage, listCachedOfflineImageUrls } from './offlineDownloads';
import { DISH_PLACEHOLDER_IMAGE, sanitizeExternalDishImageUrl } from '../assets/images';
import { localDateKey } from '../utils/localDate';

const PREFIX = 'bepviet_';
const WEEKLY_BUDGET_PREFIX = 'bepviet_weekly_budget_v1:';
const GUEST_PROFILE = 'bepviet_guest_kitchen_v1';
const GUEST_BUDGET_PREFIX = WEEKLY_BUDGET_PREFIX + 'guest:';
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
      'bepviet_repaired_dish_images_v1',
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

const accountStores = new Set([
  FAMILY_KITCHEN_KEY, KITCHEN_FINANCE_KEY, 'bepviet_friends_v1', 'bepviet_messages_v1',
  'bepviet_shopping_list_v1', 'bepviet_pantry_v1', 'bepviet_downloaded_recipes',
]);

const PROTECTED_SYSTEM_KEYS = new Set([
  CHATBOT_CUSTOM_KB_KEY, // Legacy entries have no verifiable owner.
  'bepviet_cloud_meta_v1',
  'bepviet_consent_v1',
  'bepviet_ai_vision_consent_v1',
  'bepviet_ai_chat_consent_v1',
  'bepviet_web_push_v1',
  'bepviet_local_credentials_v1',
  'bepviet_password_changed_v1',
  'bepviet_system_users_v1',
  'bepviet_system_users_version_v1',
  'bepviet_verifications_v1',
  'bepviet_auth_session_v1',
]);

/**
 * Danh sách trắng các khóa được phép xuất/nhập khi sao lưu.
 * Loại bỏ hoàn toàn thông tin xác thực, phiên đăng nhập, danh bạ hệ thống và hồ sơ xác minh nhạy cảm.
 */
export const BACKUP_ALLOWED_KEYS = new Set<string>([
  CHAT_GROUPS_STORAGE_KEY,
  'bepviet_custom_recipes_v1',
  'bepviet_world_recipes_v1',
  'bepviet_repaired_dish_images_v1',
  'bepviet_dish_sync_v1',
  'bepviet_meal_plan_v1',
  'bepviet_weekly_meal_plan_v1',
  'bepviet_food_catalog_v1',
  'bepviet_food_log_v1',
  'bepviet_wellness_log_v1',
  'bepviet_user_v1',
  ...accountStores,
  'bepviet_submissions_v1',
  'bepviet_post_comments_v1',
  'bepviet_post_reports_v1',
  'bepviet_reminders_v1',
  'bepviet_water_reminder_next_at_v1',
  'bepviet_lang_v1',
  'bepviet_theme_v1',
  'bepviet_prefs_v1',
  'bepviet_chatbot_pos_v1',
]);

function sanitizeUserExport(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return rawJson;
    const { role: _role, status: _status, ...safe } = parsed;
    delete safe.phone;
    delete safe.birthDate;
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
    const {
      role: _role,
      status: _status,
      id: _id,
      email: _email,
      provider: _provider,
      xpPoints: _xp,
      level: _level,
      dishesCookedCount: _cooked,
      unlockedBadgeIds: _badges,
      claimedChallengeIds: _claimed,
      ...safeIncoming
    } = incoming;
    void _role;
    void _status;
    void _id;
    void _email;
    void _provider;
    void _xp;
    void _level;
    void _cooked;
    void _badges;
    void _claimed;
    delete safeIncoming.phone;
    delete safeIncoming.birthDate;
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
      cookingDays: mergeCookingDays(incoming, current),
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
    keys: ['bepviet_custom_recipes_v1', 'bepviet_dish_sync_v1', 'bepviet_downloaded_recipes'],
  },
  { id: 'all', vi: 'Toàn bộ dữ liệu', en: 'All data', keys: null },
];


function allKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && (key.startsWith(PREFIX) || /^academy:(?:v2:)?[^:]+$/.test(key) || journalOwner(key))) keys.push(key);
  }
  return keys;
}

function bytesOf(key: string): number {
  const value = (key === 'bepviet_world_recipes_v1' ? worldRecipesRaw() : localStorage.getItem(key)) ?? '';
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

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validAccountData(key: string, value: unknown): boolean {
  const strings = (v: unknown) => Array.isArray(v) && v.every(s => typeof s === 'string');
  const fields = (v: unknown, ...names: string[]) => record(v) && names.every(n => typeof v[n] === 'string');
  if (key === CHAT_GROUPS_STORAGE_KEY) {
    return Array.isArray(value) && value.every(g => fields(g, 'id', 'name', 'createdAt') &&
      Array.isArray(g.members) && g.members.every((m: unknown) => fields(m, 'key', 'name')) &&
      Array.isArray(g.messages) && g.messages.every((m: unknown) =>
        fields(m, 'id', 'senderKey', 'senderName', 'text', 'createdAt') && record(m) &&
        (m.sharedRecipe === undefined || fields(m.sharedRecipe, 'recipeId', 'title'))));
  }
  if (key.startsWith(CHATBOT_KB_PREFIX)) {
    return Array.isArray(value) && value.length <= 100 && value.every(item =>
      fields(item, 'id', 'answerVi', 'answerEn') && item.id.startsWith('custom-kb-') &&
      strings(item.keywords) && item.keywords.length > 0 &&
      (item.action === undefined || fields(item.action, 'type', 'labelVi', 'labelEn')));
  }
  if (key.startsWith(CHAT_HISTORY_PREFIX)) {
    return Array.isArray(value) && value.length <= 40 && value.every(m =>
      fields(m, 'id', 'text', 'createdAt') && ['bot', 'user'].includes(m.sender) &&
      (m.action === undefined || fields(m.action, 'type', 'labelVi', 'labelEn')));
  }
  const amount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  const date = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  const aisle = (a: unknown) => typeof a === 'string' && ['vegetable','meat','seafood','spice','pantry'].includes(a);
  const ingredient = (i: unknown) => record(i) && fields(i, 'id', 'name', 'quantity') && aisle(i.aisle);
  if (key === 'bepviet_downloaded_recipes') {
    return strings(value);
  }
  if (key === 'bepviet_shopping_list_v1') {
    return Array.isArray(value) && value.every(i => ingredient(i) && typeof i.checked === 'boolean' &&
      (i.actualPriceVnd === undefined || amount(i.actualPriceVnd)) &&
      (i.recipeOrigin === undefined || typeof i.recipeOrigin === 'string'));
  }
  if (!record(value)) return false;
  switch (key) {
    case FAMILY_KITCHEN_KEY: {
      const poll = value.activePoll;
      return fields(value, 'householdName', 'inviteCode') && Array.isArray(value.members) &&
        value.members.length > 0 && value.members.every(m => fields(m, 'id', 'name', 'roleLabel') &&
          strings(m.allergens) && (m.dislikes === undefined || typeof m.dislikes === 'string')) &&
        (poll === null || (record(poll) && fields(poll, 'id', 'question') && date(poll.date) &&
          (poll.closed === undefined || typeof poll.closed === 'boolean') &&
          (poll.winnerRecipeId === undefined || typeof poll.winnerRecipeId === 'string') &&
          Array.isArray(poll.options) && poll.options.every(o => fields(o, 'recipeId', 'title', 'titleEn', 'image') &&
            Number.isFinite(o.calories) && o.calories >= 0 && strings(o.voterIds))));
    }
    case KITCHEN_FINANCE_KEY:
      return amount(value.monthlyBudgetVnd) && value.monthlyBudgetVnd >= 500000 &&
        Array.isArray(value.spendRecords) && value.spendRecords.every(r => fields(r, 'id') &&
          date(r.date) && amount(r.amountVnd) && amount(r.itemCount) && record(r.byAisle) &&
          Object.entries(r.byAisle).every(([k,v]) => aisle(k) && amount(v)) &&
          (r.voided === undefined || typeof r.voided === 'boolean') &&
          (r.updatedAt === undefined || (typeof r.updatedAt === 'string' && Number.isFinite(Date.parse(r.updatedAt)))) &&
          (r.note === undefined || typeof r.note === 'string')) &&
        Array.isArray(value.rescuedRecords) && value.rescuedRecords.every(r => fields(r, 'id', 'itemName') &&
          date(r.date) && amount(r.estimatedValueVnd) && (r.recipeTitle === undefined || typeof r.recipeTitle === 'string')) &&
        record(value.homeMealsCookedByMonth) && Object.entries(value.homeMealsCookedByMonth)
          .every(([month,n]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && amount(n));
    case 'bepviet_pantry_v1':
      return Array.isArray(value.items) && value.items.every(i => ingredient(i) &&
        ['fridge','freezer','pantry'].includes(i.zone) && typeof i.addedAt === 'string' &&
        (!i.expiresAt || date(i.expiresAt))) &&
        (value.assumeBasicStaples === undefined || typeof value.assumeBasicStaples === 'boolean');
    case 'bepviet_friends_v1':
      return ['friends','incoming','outgoing'].every(k => Array.isArray(value[k]) &&
        value[k].every(f => fields(f, 'key', 'name', 'avatar', k === 'friends' ? 'since' : 'sentAt')));
    case 'bepviet_messages_v1':
      return Object.values(value).every(list => Array.isArray(list) &&
        list.every(m => fields(m, 'id', 'senderKey', 'receiverKey', 'text', 'createdAt')));
    default: return false;
  }
}

function accountMap(raw: string) {
  const map: unknown = JSON.parse(raw, (name, value) => {
    if (['__proto__', 'prototype', 'constructor'].includes(name)) throw new Error('invalid-key');
    return value;
  });
  if (!record(map)) throw new Error('invalid-account-store');
  return map;
}

function activeOwnerEmail(userId: string): string | null {
  if (userId === 'guest') return null;
  try {
    const current = JSON.parse(localStorage.getItem('bepviet_user_v1') ?? 'null');
    if (current?.id !== userId || current.provider === 'guest' || !current.email?.trim()) return null;
    return String(current.email).trim().toLowerCase();
  } catch {
    return null;
  }
}

function isCustomRecipeOwnedBy(entry: unknown, userId: string, ownerEmail: string | null): boolean {
  if (!record(entry)) return false;
  if (typeof entry.authorId === 'string' && entry.authorId !== userId) return false;
  if (record(entry.author) && entry.author.id && entry.author.id !== userId) return false;
  if (entry.authorId === userId && !record(entry.author)) return true;
  if (ownerEmail && record(entry.author) && typeof entry.author.email === 'string') {
    return entry.author.email.trim().toLowerCase() === ownerEmail;
  }
  return false;
}

function ownsSubmission(entry: unknown, userId: string, email: string | null) {
  if (!record(entry) || userId === 'guest') return false;
  if (entry.userId) return entry.userId === userId;
  return !!email && typeof entry.userEmail === 'string' && entry.userEmail.trim().toLowerCase() === email;
}

// Older backups contain every account. Never trust an owner supplied by the file.
function scopedItem(key: string, raw: string, userId: string): string | null {
  if (key.startsWith(MEMORY_PREFIX)) {
    if (!userId || userId === 'guest' || key !== MEMORY_PREFIX + userId) return null;
    if (!parseMemories(raw)) throw new Error('invalid-memories');
    return raw;
  }
  if (key === CHAT_GROUPS_STORAGE_KEY || key.startsWith(CHAT_HISTORY_PREFIX) || key.startsWith(CHATBOT_KB_PREFIX)) {
    const owner = userId === 'guest' ? 'guest' : activeOwnerEmail(userId);
    if (!owner) return null;
    if (key !== CHAT_GROUPS_STORAGE_KEY) {
      if (key !== CHAT_HISTORY_PREFIX + owner && key !== CHATBOT_KB_PREFIX + owner) return null;
      if (!validAccountData(key, JSON.parse(raw))) throw new Error('invalid-chat-history');
      return raw;
    }
    const { byOwner } = accountMap(raw);
    if (!record(byOwner)) throw new Error('invalid-groups');
    if (!Object.hasOwn(byOwner, owner)) return null;
    if (!validAccountData(key, byOwner[owner])) throw new Error('invalid-groups');
    return JSON.stringify({ byOwner: { [owner]: byOwner[owner] } });
  }
  if (key === 'bepviet_custom_recipes_v1') {
    const owner = activeOwnerEmail(userId);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('invalid-custom-recipes');
    }
    if (!Array.isArray(parsed)) throw new Error('invalid-custom-recipes');
    if (userId === 'guest') return null;
    const filtered = parsed.filter(
      (r) => isCustomRecipeOwnedBy(r, userId, owner),
    );
    return filtered.length > 0 ? JSON.stringify(filtered) : null;
  }
  if (key === 'bepviet_submissions_v1') {
    if (userId === 'guest') return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('invalid-submissions');
    }
    if (!Array.isArray(parsed)) throw new Error('invalid-submissions');
    const owner = activeOwnerEmail(userId);
    // Không cho bản sao lưu tự chèn bài duyệt giả (`approved`) cho tài khoản khác.
    const ownOnly = parsed.filter(s => ownsSubmission(s, userId, owner));
    return ownOnly.length > 0 ? JSON.stringify(ownOnly) : null;
  }
  if (key === 'bepviet_repaired_dish_images_v1') {
    const map = accountMap(raw);
    const cleaned: Record<string, string> = {};
    for (const [id, url] of Object.entries(map)) {
      if (typeof url !== 'string') continue;
      const safe = sanitizeExternalDishImageUrl(url);
      if (safe && safe !== DISH_PLACEHOLDER_IMAGE) cleaned[id] = safe;
    }
    return Object.keys(cleaned).length > 0 ? JSON.stringify(cleaned) : null;
  }
  if (!accountStores.has(key)) return allowedItem(key, raw, userId) ? raw : null;
  const owner = activeOwnerEmail(userId);
  if (!owner) return null;
  const map = accountMap(raw);
  if (!Object.prototype.hasOwnProperty.call(map, owner)) return null;
  if (key === 'bepviet_pantry_v1' && Array.isArray(map[owner])) {
    map[owner] = { items: map[owner], assumeBasicStaples: true };
  }
  if (!validAccountData(key, map[owner])) throw new Error('invalid-account-data');
  return JSON.stringify({ [owner]: map[owner] });
}

function allowedItem(key: string, value: string, userId: string) {
  if (key === 'bepviet_user_v1') {
    // Signing out leaves the last profile on this device.
    const current = localStorage.getItem(key);
    if (!current || JSON.parse(current)?.id !== userId) return false;
    const profile = JSON.parse(value);
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('invalid-profile');
    return true;
  }
  if (key.startsWith(PREFIX)) return BACKUP_ALLOWED_KEYS.has(key);
  const journal = journalOwner(key);
  if (journal && journal[0] === userId && parseJournal(value, journal[1])) return true;
  if (key === 'academy:v2:' + userId && parseProgress(value)) return true;
  throw new Error('invalid-key-or-profile');
}

export function buildBackup(userId = 'guest'): BackupBundle {
  const data: Record<string, string> = {};
  for (const key of allKeys()) {
    if (!BACKUP_ALLOWED_KEYS.has(key) && !key.startsWith(CHAT_HISTORY_PREFIX) && !key.startsWith(CHATBOT_KB_PREFIX)
        && journalOwner(key)?.[0] !== userId && key !== MEMORY_PREFIX + userId) continue;
    const raw = key === 'bepviet_world_recipes_v1' ? worldRecipesRaw() : localStorage.getItem(key);
    const value = raw == null ? null : scopedItem(key, raw, userId);
    if (value !== null) {
      data[key] = key === 'bepviet_user_v1' ? sanitizeUserExport(value) : value;
    }
  }
  const academy = 'academy:v2:' + userId;
  if (localStorage.getItem(academy) !== null || localStorage.getItem('academy:' + userId) !== null) {
    const progress = loadProgress(userId);
    if (!progress) throw new Error('invalid-progress');
    data[academy] = JSON.stringify(progress);
  }
  return { app: 'bepviet', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

export function downloadBackup(language: Language, userId = 'guest'): { keys: number; bytes: number; filename: string } {
  const bundle = buildBackup(userId);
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

export async function readBackup(file: File, userId = 'guest'): Promise<BackupBundle> {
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
    if (typeof value !== 'string') throw new Error('invalid-key');
    const scoped = scopedItem(key, value, userId);
    if (scoped !== null) data[key] = scoped;
  }
  if (!Object.keys(data).length) throw new Error('empty-backup');
  return { app: 'bepviet', version: BACKUP_VERSION, exportedAt: String(bundle.exportedAt ?? ''), data };
}

export type Snapshot = Record<string, string | null>;

function writeValue(storage: Storage, key: string, value: string | null) {
  if (value === null) storage.removeItem(key);
  else storage.setItem(key, value);
}

// Chỉ hoàn tác những khóa đã ghi thành công, theo thứ tự ngược để trả lại dung lượng.
export function restoreSnapshot(changes: Snapshot): Snapshot {
  const previous: Snapshot = {};
  const written: [Storage, string][] = [];
  try {
    for (const [key, value] of Object.entries(changes)) {
      const storage = key === GUEST_PROFILE || key.startsWith(GUEST_BUDGET_PREFIX) ? sessionStorage : localStorage;
      previous[key] = storage.getItem(key);
      writeValue(storage, key, value);
      written.push([storage, key]);
    }
  } catch (error) {
    let incomplete = false;
    for (const [storage, key] of written.reverse()) {
      try { writeValue(storage, key, previous[key]); }
      catch { incomplete = true; }
    }
    if (incomplete) throw new Error('rollback-incomplete');
    throw error;
  }
  return previous;
}

/** Ghi bản sao lưu; hỏng giữa chừng (hết hạn mức) thì trả lại nguyên trạng. */
export async function applyBackup(bundle: BackupBundle, userId = 'guest') {
  const worldKey = 'bepviet_world_recipes_v1';
  if (Object.hasOwn(bundle.data, worldKey)) await hydrateWorldRecipes();
  let world: string | undefined;
  const updates: Record<string, string> = {};
  for (const [key, raw] of Object.entries(bundle.data)) {
    const value = scopedItem(key, raw, userId);
    if (value === null) continue;
    const current = localStorage.getItem(key);
    if (key.startsWith(MEMORY_PREFIX)) {
      const existing = parseMemories(current ?? '[]');
      if (!existing) throw new Error('invalid-memories');
      const ids = new Set(existing.map(m => m.id));
      updates[key] = JSON.stringify([...existing, ...parseMemories(value)!.filter(m => !ids.has(m.id))]);
    } else if (key === 'bepviet_world_recipes_v1') {
      const local = worldRecipesRaw();
      if (local === undefined) throw new Error('world-archive-not-ready');
      world = mergeWorldRecipesRaw(local || '[]', value);
    } else if (key === 'bepviet_repaired_dish_images_v1') {
      const existing = current ? accountMap(current) : {};
      updates[key] = JSON.stringify({ ...accountMap(value), ...existing });
    } else if (key === CHAT_GROUPS_STORAGE_KEY) {
      const existing = accountMap(current ?? '{"byOwner":{}}');
      if (!record(existing.byOwner)) throw new Error('invalid-groups');
      updates[key] = JSON.stringify({ byOwner: { ...existing.byOwner, ...JSON.parse(value).byOwner } });
    } else if (accountStores.has(key)) {
      updates[key] = JSON.stringify({ ...accountMap(current ?? '{}'), ...accountMap(value) });
    } else if (key === 'bepviet_custom_recipes_v1') {
      const owner = activeOwnerEmail(userId);
      const existing: unknown = JSON.parse(current ?? '[]');
      if (!Array.isArray(existing)) throw new Error('invalid-custom-recipes');
      const preserved = existing.filter(r => !isCustomRecipeOwnedBy(r, userId, owner));
      const protectedIds = new Set(preserved.map(r => r?.id));
      const currentUser = JSON.parse(localStorage.getItem('bepviet_user_v1') ?? 'null');
      const admin = owner && isAdminRole(currentUser?.role);
      const incoming = (JSON.parse(value) as Record<string, unknown>[])
        .filter(r => !protectedIds.has(r.id))
        .map(r => admin || r.isPrivate === true ? r : {
          ...r, moderationStatus: 'pending', isApproved: false,
        });
      const restoredIds = new Set(incoming.map(r => r.id));
      updates[key] = JSON.stringify([...incoming, ...existing.filter(r => !restoredIds.has(r?.id))]);
    } else if (key === 'bepviet_submissions_v1') {
      const existing: unknown = JSON.parse(current ?? '[]');
      if (!Array.isArray(existing)) throw new Error('invalid-submissions');
      // A backup cannot replace local review decisions or reuse another member's submission.
      const ids = new Set(existing.map(s => s?.id));
      const incoming = (JSON.parse(value) as Record<string, unknown>[])
        .filter(s => !ids.has(s.id))
        .map(s => s.status === 'approved' ? { ...s, status: 'pending' } : s);
      updates[key] = JSON.stringify([...incoming, ...existing]);
    } else {
      updates[key] = key === 'bepviet_user_v1' ? sanitizeUserImport(value, current) : value;
    }
  }
  const snapshot = restoreSnapshot(updates);
  if (world !== undefined) {
    const previous = worldRecipesRaw();
    try {
      await saveWorldRecipes(JSON.parse(world));
      if (worldRecipesRaw() !== world) throw new Error('world-archive-changed');
      snapshot[worldKey] = previous ?? null;
    } catch (error) {
      try {
        const unchanged = Object.entries(snapshot).filter(([key]) => localStorage.getItem(key) === updates[key]);
        restoreSnapshot(Object.fromEntries(unchanged));
      } catch { throw new Error('rollback-incomplete'); }
      throw error;
    }
  }
  return { keys: Object.keys(snapshot).length, snapshot };
}

export function resetScope(scope: ResetScope, userId = 'guest'): { keys: string[]; snapshot: Snapshot } {
  const def = RESET_SCOPES.find((item) => item.id === scope)!;
  const owner = activeOwnerEmail(userId);
  const bucketKey = userId === 'guest' ? 'guest' : owner;
  const rawKeys = def.keys ?? allKeys();
  const targetKeys = rawKeys.filter((key) => {
    if (key.startsWith(ACCOUNT_CONSENT_PREFIX)) return false;
    if (PROTECTED_SYSTEM_KEYS.has(key)) return false;
    if (key === USER_PROFILES_KEY) return !!owner;
    if (key.startsWith(MEMORY_PREFIX)) return userId !== 'guest' && key === MEMORY_PREFIX + userId;
    if (key.startsWith(WEEKLY_BUDGET_PREFIX)) return !!owner && key.startsWith(WEEKLY_BUDGET_PREFIX + owner + ':');
    if (key.startsWith(CHAT_HISTORY_PREFIX)) return !!bucketKey && key === CHAT_HISTORY_PREFIX + bucketKey;
    if (key.startsWith(CHATBOT_KB_PREFIX)) return !!bucketKey && key === CHATBOT_KB_PREFIX + bucketKey;
    const journal = journalOwner(key);
    if (journal) return journal[0] === userId;
    if (key.startsWith('academy:')) return key === 'academy:' + userId || key === 'academy:v2:' + userId;
    // Không để khách chưa đăng nhập xóa hồ sơ của tài khoản đã đăng nhập lưu gần nhất.
    if (userId === 'guest') return accountStores.has(key) || key === CHAT_GROUPS_STORAGE_KEY;
    if (key === GUEST_PROFILE) return false;
    return true;
  });

  const changes: Snapshot = {};
  if (scope === 'all' && userId === 'guest' && typeof sessionStorage !== 'undefined') {
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key === GUEST_PROFILE || key?.startsWith(GUEST_BUDGET_PREFIX)) changes[key] = null;
    }
  }

  for (const key of targetKeys) {
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    if (key === USER_PROFILES_KEY || accountStores.has(key) || key === CHAT_GROUPS_STORAGE_KEY) {
      if (!bucketKey) continue;
      const store = accountMap(raw);
      const parsed = key === CHAT_GROUPS_STORAGE_KEY ? store.byOwner : store;
      if (!record(parsed)) throw new Error('invalid-account-store');
      if (!Object.hasOwn(parsed, bucketKey)) continue;
      delete parsed[bucketKey];
      changes[key] = Object.keys(parsed).length ? JSON.stringify(store) : null;
    } else if (key === 'bepviet_custom_recipes_v1' || key === 'bepviet_submissions_v1') {
      if (userId === 'guest') continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('invalid-recipe-store');
      const owns = key === 'bepviet_submissions_v1' ? ownsSubmission : isCustomRecipeOwnedBy;
      const remaining = parsed.filter(r => !owns(r, userId, owner));
      if (remaining.length === parsed.length) continue;
      changes[key] = remaining.length ? JSON.stringify(remaining) : null;
    } else {
      changes[key] = null;
    }
  }
  return { keys: Object.keys(changes), snapshot: restoreSnapshot(changes) };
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
  const urls = new Set(recipes.map(recipe => recipe.image).filter(Boolean));
  const total = urls.size;
  if (signal?.aborted) return { ok: 0, failed: 0, ids: [] };
  onProgress({ done: 0, total, ok: 0, failed: 0 });
  const cached = await listCachedOfflineImageUrls();
  const pending = [...urls].filter(url => !cached.has(url));
  const queue = pending.values();
  let done = total - pending.length;
  let ok = done;
  const report = () => onProgress({ done, total, ok, failed: done - ok });
  const worker = async () => {
    for (const url of queue) {
      if (signal?.aborted) return;
      const success = await cacheOfflineRecipeImage(url, signal);
      if (signal?.aborted) return;
      if (success) ok++;
      done++;
      report();
    }
  };
  if (done && !signal?.aborted) report();
  await Promise.all([worker(), worker(), worker(), worker()]);
  // Workbox có thể loại ảnh đầu lô khi danh mục lớn hơn giới hạn bộ nhớ đệm.
  const saved = pending.length && !signal?.aborted ? await listCachedOfflineImageUrls() : cached;
  if (signal?.aborted) return { ok: 0, failed: 0, ids: [] };
  ok = [...urls].filter(url => saved.has(url)).length;
  const ids = recipes.filter(recipe => saved.has(recipe.image)).map(recipe => recipe.id);
  return { ok, failed: total - ok, ids };
}
