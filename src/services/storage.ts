import type { KitchenFilters } from '../utils/cookingHelpers';
import { collectCookingDays, mergeCookingDays } from '../utils/gamificationSync';
import { journalActivity } from './cookJournal';
import {
  User,
  Recipe,
  DailyMealPlan,
  WeeklyMealPlan,
  WeekdayKey,
  ReminderSettings,
  Language,
  ThemeMode,
  DishVerificationSubmission,
  SystemUserAccount,
} from '../types';
import { getFallbackDishImage, resolveLocalImage, sanitizeExternalDishImageUrl } from '../assets/images';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { localizeRecipe } from '../utils/recipeLocalization';
import { isAdminRole, normalizeUserRole } from '../utils/roles';
import { EMPTY_DISH_SYNC_STATE, DishSyncState } from './dishSync';
import { DEFAULT_HEALTH_PROFILE, normalizeHealthProfile } from '../utils/nutrition';
import { localDateKey } from '../utils/localDate';
import { handleStorageWriteError } from '../utils/storageQuota';
import {
  filterSavedPlan,
  generateDailyMealPlan,
  generateWeeklyMealPlan,
  getMondayDateStr,
  MEAL_PLANNER_VERSION,
  WEEKDAY_ORDER,
} from '../utils/mealRandomizer';

const STORAGE_KEYS = {
  USER: 'bepviet_user_v1',
  USER_PROFILES: 'bepviet_user_profiles_v1',
  SYSTEM_USERS: 'bepviet_system_users_v1',
  SYSTEM_USERS_VERSION: 'bepviet_system_users_version_v1',
  CUSTOM_RECIPES: 'bepviet_custom_recipes_v1',
  MEAL_PLAN: 'bepviet_meal_plan_v1',
  WEEKLY_MEAL_PLAN: 'bepviet_weekly_meal_plan_v1',
  REMINDERS: 'bepviet_reminders_v1',
  LANGUAGE: 'bepviet_lang_v1',
  THEME: 'bepviet_theme_v1',
  SUBMISSIONS: 'bepviet_submissions_v1',
  WORLD_RECIPES: 'bepviet_world_recipes_v1',
  DISH_SYNC: 'bepviet_dish_sync_v1',
  POST_COMMENTS: 'bepviet_post_comments_v1',
  POST_REPORTS: 'bepviet_post_reports_v1',
  AUTH_SESSION: 'bepviet_auth_session_v1',
  SEEN_SUBMISSION_VERDICTS: 'bepviet_seen_submission_verdicts_v1',
};

export const SUBMISSIONS_STORAGE_KEY = STORAGE_KEYS.SUBMISSIONS;
export const USER_PROFILES_KEY = STORAGE_KEYS.USER_PROFILES;
export const SYSTEM_USERS_STORAGE_KEY = STORAGE_KEYS.SYSTEM_USERS;

export const INITIAL_USER: User = {
  id: 'user_default',
  name: 'Người Dùng',
  email: '',
  avatar: '',
  provider: 'email',
  streakDays: 0,
  xpPoints: 0,
  level: 1,
  dishesCookedCount: 0,
  favoriteRecipeIds: [],
  likedRecipeIds: [],
  sharedPosts: [],
  hiddenPostIds: [],
  createdRecipeIds: [],
  unlockedBadgeIds: [],
  claimedChallengeIds: [],
  recipeCollections: [],
  healthProfile: DEFAULT_HEALTH_PROFILE,
  lastActiveDate: localDateKey(),
  role: 'user',
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: true,
  breakfastTime: '07:00',
  lunchTime: '11:30',
  dinnerTime: '18:00',
};

/** Khách chưa đăng nhập: xem được danh sách nhưng mọi hành động cần tài khoản đều bị chặn. */
export const GUEST_USER: User = {
  ...INITIAL_USER,
  id: 'guest',
  name: 'Khách Ghé Thăm',
  email: 'guest@bepviet.vn',
  avatar: '',
  provider: 'guest',
  streakDays: 0,
  xpPoints: 0,
  level: 1,
  dishesCookedCount: 0,
  favoriteRecipeIds: [],
  likedRecipeIds: [],
  sharedPosts: [],
  hiddenPostIds: [],
  createdRecipeIds: [],
  unlockedBadgeIds: [],
  role: 'user',
};

function normalizeStoredUser(parsed: User): User {
  if (parsed.name === LEGACY_ROOT_ADMIN_NAME && parsed.email.toLowerCase() === ROOT_ADMIN_EMAIL) {
    parsed.name = ROOT_ADMIN_NAME;
  }
  const normalizedRole = normalizeUserRole(parsed.role);
  return {
    ...parsed,
    cookingDays: parsed.provider === 'guest' ? [] :
      [...collectCookingDays(parsed, journalActivity(parsed.id).days, loadSubmissions())].sort(),
    role: normalizedRole,
    avatar: isAdminRole(normalizedRole) ? SYSTEM_LOGO_AVATAR : parsed.avatar,
    likedRecipeIds: parsed.likedRecipeIds ?? [],
    postReactions: parsed.postReactions && typeof parsed.postReactions === 'object' ? parsed.postReactions : {},
    sharedPosts: parsed.sharedPosts ?? [],
    hiddenPostIds: parsed.hiddenPostIds ?? [],
    claimedChallengeIds: parsed.claimedChallengeIds ?? [],
    recipeCollections: Array.isArray(parsed.recipeCollections) ? parsed.recipeCollections : [],
    healthProfile: normalizeHealthProfile(parsed.healthProfile),
  };
}

export function loadUser(): User {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    if (raw) {
      return normalizeStoredUser(JSON.parse(raw) as User);
    }
  } catch (e) {
    console.warn('Failed reading user from storage', e);
  }
  return INITIAL_USER;
}

export function loadUserProfileByEmail(email: string): User | null {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  try {
    const current = loadUser();
    if (current.email && current.email.trim().toLowerCase() === key && current.provider !== 'guest') {
      return current;
    }
    const raw = localStorage.getItem(STORAGE_KEYS.USER_PROFILES);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, User>;
    if (map && typeof map === 'object' && Object.hasOwn(map, key) && map[key]?.email?.trim().toLowerCase() === key) {
      return normalizeStoredUser(map[key]);
    }
  } catch {
    return null;
  }
  return null;
}

export function removeUserProfile(email: string): boolean {
  const key = email.trim().toLowerCase();
  if (!key) return false;
  try {
    const profiles = JSON.parse(localStorage.getItem(USER_PROFILES_KEY) ?? '{}');
    if (!profiles || typeof profiles !== 'object' || Array.isArray(profiles) || !Object.hasOwn(profiles, key)) return false;
    delete profiles[key];
    if (Object.keys(profiles).length) localStorage.setItem(USER_PROFILES_KEY, JSON.stringify(profiles));
    else localStorage.removeItem(USER_PROFILES_KEY);
    return true;
  } catch { return false; }
}

export function saveUser(user: User): void {
  try {
    const emailKey = user.email?.trim().toLowerCase();
    if (emailKey && user.provider !== 'guest' && user.id !== 'guest') {
      let profiles: Record<string, User> = {};
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.USER_PROFILES);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) profiles = parsed;
        }
      } catch {
        profiles = {};
      }
      user = { ...user, cookingDays: mergeCookingDays(user, profiles[emailKey]) };
      profiles[emailKey] = user;
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEYS.USER_PROFILES, JSON.stringify(profiles));
    } else {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    }
  } catch (e) {
    handleStorageWriteError(e);
    console.warn('Failed saving user', e);
  }
}

/** Phiên đăng nhập: chưa có = mở trang đăng nhập trước khi vào hệ thống. */
export function loadAuthSession(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.AUTH_SESSION) === '1';
  } catch {
    return false;
  }
}

export function saveAuthSession(active: boolean): void {
  try {
    if (active) localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, '1');
    else localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
  } catch (e) {
    console.warn('Failed saving auth session', e);
  }
}

const LEGACY_SEEDED_CUSTOM_IDS = new Set([
  'custom-private-suon-nuong',
  'custom-public-che-khuc-bach',
]);

export const INITIAL_CUSTOM_RECIPES: Recipe[] = [];

export function loadCustomRecipes(): Recipe[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_RECIPES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((r) => r && typeof r.id === 'string' && !LEGACY_SEEDED_CUSTOM_IDS.has(r.id))
          .map((r) => ({
            ...r,
            image: resolveLocalImage(r.image),
          }));
      }
    }
  } catch (e) {
    console.warn('Failed reading custom recipes', e);
  }
  return INITIAL_CUSTOM_RECIPES;
}

export function saveCustomRecipes(recipes: Recipe[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_RECIPES, JSON.stringify(recipes));
    return true;
  } catch (e) {
    handleStorageWriteError(e);
    console.warn('Failed saving custom recipes', e);
    return false;
  }
}

export function loadDailyMealPlan(recipes: Recipe[], targetDailyCalories?: number, profile?: KitchenFilters): DailyMealPlan {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MEAL_PLAN);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed.date === localDateKey() &&
        parsed.plannerVersion === MEAL_PLANNER_VERSION
      ) {
        const byId = new Map(recipes.map((r) => [r.id, r]));
        const refresh = (dish: Recipe | null | undefined): Recipe | null =>
          dish ? byId.get(dish.id) ?? localizeRecipe({ ...dish, image: resolveLocalImage(dish.image) }) : null;
        const refreshed: DailyMealPlan = {
          ...parsed,
          cuisine: parsed.cuisine === 'all' ? 'all' : 'vietnam',
          plannerVersion: MEAL_PLANNER_VERSION,
          breakfast: refresh(parsed.breakfast),
          lunch: {
            man: refresh(parsed.lunch?.man),
            canh: refresh(parsed.lunch?.canh),
            xao: refresh(parsed.lunch?.xao),
          },
          dinner: {
            man: refresh(parsed.dinner?.man),
            canh: refresh(parsed.dinner?.canh),
            xao: refresh(parsed.dinner?.xao),
          },
        };
        return filterSavedPlan(refreshed, [], recipes, profile);
      }
    }
  } catch (e) {
    console.warn('Failed reading meal plan', e);
  }
  const newPlan = generateDailyMealPlan(recipes, {
    targetCalories: targetDailyCalories,
    cuisine: 'all',
    profile,
  });
  if (profile?.householdSize) newPlan.householdSize = profile.householdSize;
  saveDailyMealPlan(newPlan);
  return newPlan;
}

export function saveDailyMealPlan(plan: DailyMealPlan): void {
  try {
    localStorage.setItem(STORAGE_KEYS.MEAL_PLAN, JSON.stringify(plan));
  } catch (e) {
    console.warn('Failed saving meal plan', e);
  }
}

export function loadWeeklyMealPlan(
  recipes: Recipe[],
  targetDailyCalories?: number,
  todayPlanOverride?: DailyMealPlan | null,
  profile?: KitchenFilters
): WeeklyMealPlan {
  const currentWeekStart = getMondayDateStr();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.WEEKLY_MEAL_PLAN);
    if (raw) {
      const parsed = JSON.parse(raw) as WeeklyMealPlan;
      if (
        parsed &&
        parsed.weekStartDate === currentWeekStart &&
        parsed.plannerVersion === MEAL_PLANNER_VERSION &&
        parsed.days
      ) {
        const byId = new Map(recipes.map((r) => [r.id, r]));
        const refresh = (dish: Recipe | null | undefined): Recipe | null =>
          dish ? byId.get(dish.id) ?? localizeRecipe({ ...dish, image: resolveLocalImage(dish.image) }) : null;
        const refreshedDays = {} as Record<WeekdayKey, DailyMealPlan>;
        for (const dayInfo of WEEKDAY_ORDER) {
          const d = parsed.days[dayInfo.key];
          if (!d) throw new Error('incomplete week');
          refreshedDays[dayInfo.key] = filterSavedPlan({
            ...d,
            breakfast: refresh(d.breakfast),
            lunch: {
              man: refresh(d.lunch?.man),
              canh: refresh(d.lunch?.canh),
              xao: refresh(d.lunch?.xao),
            },
            dinner: {
              man: refresh(d.dinner?.man),
              canh: refresh(d.dinner?.canh),
              xao: refresh(d.dinner?.xao),
            },
          }, [], recipes, profile);
        }
        return {
          ...parsed,
          days: refreshedDays,
        };
      }
    }
  } catch (e) {
    console.warn('Failed reading weekly meal plan', e);
  }
  const freshWeek = generateWeeklyMealPlan(recipes, {
    weekStartDate: currentWeekStart,
    targetCalories: targetDailyCalories,
    profile,
    cuisine: todayPlanOverride?.cuisine ?? 'all',
    diet: todayPlanOverride?.diet ?? profile?.dietGoal ?? 'balanced',
    todayPlanOverride,
  });
  saveWeeklyMealPlan(freshWeek);
  return freshWeek;
}

export function saveWeeklyMealPlan(plan: WeeklyMealPlan): void {
  try {
    localStorage.setItem(STORAGE_KEYS.WEEKLY_MEAL_PLAN, JSON.stringify(plan));
  } catch (e) {
    console.warn('Failed saving weekly meal plan', e);
  }
}

export function loadReminders(): ReminderSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REMINDERS);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Failed reading reminders', e);
  }
  return DEFAULT_REMINDERS;
}

export function saveReminders(settings: ReminderSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.REMINDERS, JSON.stringify(settings));
  } catch (e) {
    console.warn('Failed saving reminders', e);
  }
}

export function loadLanguage(): Language {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (raw === 'vi' || raw === 'en') return raw;
  } catch (e) {
    console.warn('Failed reading language', e);
  }
  return 'vi';
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LANGUAGE, lang);
  } catch (e) {
    console.warn('Failed saving language', e);
  }
}

export function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.THEME);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch (e) {
    console.warn('Failed reading theme', e);
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch (e) {
    console.warn('Failed saving theme', e);
  }
}

const LEGACY_SEEDED_SUBMISSION_IDS = new Set(['sub-1', 'sub-2', 'sub-3']);

export const INITIAL_SUBMISSIONS: DishVerificationSubmission[] = [];

export function loadSubmissions(): DishVerificationSubmission[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((s) => s && typeof s.id === 'string' && !LEGACY_SEEDED_SUBMISSION_IDS.has(s.id))
          .map((s) => ({ ...s, photoUrl: resolveLocalImage(s.photoUrl) }));
      }
    }
  } catch (e) {
    console.warn('Failed reading submissions from storage', e);
  }
  return INITIAL_SUBMISSIONS;
}

// ============================================================
// WORLD DISHES AUTO-IMPORTED FROM THEMEALDB
// ============================================================

const WORLD_KEY = STORAGE_KEYS.WORLD_RECIPES;
const ARCHIVED = '"indexedDB"';
let archive: string | undefined;
let worldSaveSeq = 0;
let worldArchiveChain: Promise<void> | undefined;

function worldArchive(value?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(WORLD_KEY, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('catalog');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('catalog', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('catalog');
      const request = value === undefined ? store.get(WORLD_KEY) : store.put(value, WORLD_KEY);
      tx.oncomplete = () => resolve(value ?? request.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

export function worldRecipesRaw() {
  try {
    const raw = localStorage.getItem(WORLD_KEY);
    return raw === ARCHIVED ? archive : raw;
  } catch {
    return null;
  }
}

export async function hydrateWorldRecipes() {
  if (worldRecipesRaw() === undefined) {
    const loaded = await worldArchive();
    if (typeof loaded !== 'string') throw new Error('Missing recipe archive');
    archive ??= loaded;
  }
}

export function mergeWorldRecipesRaw(current: string, incoming: string) {
  const added = parseWorldRecipes(incoming);
  const existing = parseWorldRecipes(current || '[]');
  const byId = new Map(existing.map(recipe => [recipe.id, recipe]));
  for (const recipe of added) {
    const local = byId.get(recipe.id);
    if (!local) byId.set(recipe.id, recipe);
    else if (!local.image && recipe.image) local.image = recipe.image;
  }
  return JSON.stringify([...byId.values()]);
}

function parseWorldRecipes(raw: string): Recipe[] {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Invalid world recipes');
  return parsed.reduce<Recipe[]>((acc, recipe: Recipe) => {
    if (!recipe || typeof recipe.id !== 'string' || !recipe.id || typeof recipe.title !== 'string' ||
        recipe.isPrivate || !Array.isArray(recipe.steps) || !Array.isArray(recipe.ingredients)) return acc;
    const image = typeof recipe.image === 'string' ? sanitizeExternalDishImageUrl(recipe.image) : '';
    const safeImage = image.startsWith('https://') ? image : '';
    const hasLegacyFakeRssIngredients =
      recipe?.source?.provider === 'world-rss' &&
      recipe.ingredients.some(
        (ing) =>
          ing?.name === 'Hành tỏi & rau thơm tươi' ||
          ing?.name === 'Dầu ăn, muối, tiêu và gia vị nêm' ||
          ing?.name === 'Nguyên liệu chính theo công thức gốc'
      );
    if (hasLegacyFakeRssIngredients) return acc;
    try {
      acc.push(localizeRecipe(safeImage !== recipe.image ? { ...recipe, image: safeImage } : recipe));
    } catch {
      console.warn('Invalid world recipe', recipe.id);
    }
    return acc;
  }, []);
}

export function loadWorldRecipes(): Recipe[] {
  try {
    return parseWorldRecipes(worldRecipesRaw() || '[]');
  } catch (e) {
    console.warn('Failed reading world recipes', e);
  }
  return [];
}

export async function saveWorldRecipes(recipes: Recipe[]) {
  const seq = ++worldSaveSeq;
  const raw = JSON.stringify(recipes);
  const previous = localStorage.getItem(WORLD_KEY);
  if (!worldArchiveChain && raw === worldRecipesRaw() && (previous === ARCHIVED || raw.length < 2_000_000)) return;
  if (raw.length < 2_000_000 || typeof indexedDB === 'undefined') {
    try {
      localStorage.setItem(WORLD_KEY, raw);
      return;
    } catch (error) {
      if (typeof indexedDB === 'undefined') throw error;
    }
  }
  const write = (worldArchiveChain ?? Promise.resolve()).then(() => {
    if (seq !== worldSaveSeq) return;
    return worldArchive(raw).then(() => undefined);
  });
  const pending = write.catch(() => {});
  worldArchiveChain = pending;
  try {
    await write;
  } catch {
    if (seq !== worldSaveSeq) return;
    localStorage.setItem(WORLD_KEY, raw);
    return;
  } finally {
    if (worldArchiveChain === pending) worldArchiveChain = undefined;
  }
  if (seq !== worldSaveSeq) return;
  // Only replace the legacy copy after the IndexedDB transaction commits.
  if (localStorage.getItem(WORLD_KEY) !== previous && localStorage.getItem(WORLD_KEY) !== ARCHIVED) return;
  archive = raw;
  localStorage.setItem(WORLD_KEY, ARCHIVED);
}

export function loadDishSyncState(): DishSyncState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DISH_SYNC);
    if (raw) return { ...EMPTY_DISH_SYNC_STATE, ...JSON.parse(raw) };
  } catch (e) {
    console.warn('Failed reading dish sync state', e);
  }
  return EMPTY_DISH_SYNC_STATE;
}

export function saveDishSyncState(state: DishSyncState): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DISH_SYNC, JSON.stringify(state));
  } catch (e) {
    console.warn('Failed saving dish sync state', e);
  }
}

export function saveSubmissions(submissions: DishVerificationSubmission[]): void {
  try {
    const serialized = JSON.stringify(submissions);
    if (localStorage.getItem(STORAGE_KEYS.SUBMISSIONS) === serialized) return;
    localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, serialized);
  } catch (e) {
    console.warn('Failed saving submissions', e);
  }
}

export function loadSeenSubmissionVerdicts(ownerKey: string): string[] {
  if (!ownerKey) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SEEN_SUBMISSION_VERDICTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const list = parsed?.[ownerKey];
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSeenSubmissionVerdicts(ownerKey: string, keys: string[]): void {
  if (!ownerKey) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SEEN_SUBMISSION_VERDICTS);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    const nextMap = parsed && typeof parsed === 'object' ? { ...parsed } : {};
    nextMap[ownerKey] = Array.from(new Set(keys)).slice(-200);
    localStorage.setItem(STORAGE_KEYS.SEEN_SUBMISSION_VERDICTS, JSON.stringify(nextMap));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy; trạng thái duyệt vẫn hiển thị trực tiếp trên giao diện.
  }
}

// ============================================================
// SYSTEM USERS & ROLE-BASED ACCESS CONTROL (RBAC) STORAGE
// ============================================================

export const ROOT_ADMIN_ID = 'user-admin';
export const ROOT_ADMIN_EMAIL = 'admin@bepviet.vn';
export const ROOT_ADMIN_NAME = 'Bếp Việt';
const LEGACY_ROOT_ADMIN_NAME = 'Quản Trị Viên';

export const INITIAL_SYSTEM_USERS: SystemUserAccount[] = [
  {
    id: ROOT_ADMIN_ID,
    name: ROOT_ADMIN_NAME,
    email: ROOT_ADMIN_EMAIL,
    role: 'admin',
    avatar: SYSTEM_LOGO_AVATAR,
    joinedDate: '01/01/2026',
    status: 'active',
    dishesCooked: 0,
    xpPoints: 0,
    phone: '',
    assignedBy: 'System Root',
  },
  {
    id: 'user-member',
    name: 'Người Dùng',
    email: 'user@bepviet.vn',
    role: 'user',
    avatar: '',
    joinedDate: '01/01/2026',
    status: 'active',
    dishesCooked: 0,
    xpPoints: 0,
    phone: '',
    assignedBy: 'admin@bepviet.vn',
  },
];

const SYSTEM_USERS_SEED_VERSION = '4';

export function loadSystemUsers(): SystemUserAccount[] {
  try {
    // Bản seed mới thay toàn bộ danh sách tài khoản mẫu cũ trên máy đã dùng trước đó.
    if (localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS_VERSION) !== SYSTEM_USERS_SEED_VERSION) {
      localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(INITIAL_SYSTEM_USERS));
      localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS_VERSION, SYSTEM_USERS_SEED_VERSION);
      return INITIAL_SYSTEM_USERS;
    }
    const raw = localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((account: SystemUserAccount) => {
          const normalizedRole = normalizeUserRole(account.role);
          const nextName =
            account.id === ROOT_ADMIN_ID && account.name === LEGACY_ROOT_ADMIN_NAME
              ? ROOT_ADMIN_NAME
              : account.name;
          return {
            ...account,
            name: nextName,
            role: normalizedRole,
            avatar: isAdminRole(normalizedRole) ? SYSTEM_LOGO_AVATAR : account.avatar,
          };
        });
      }
    }
  } catch (e) {
    console.warn('Failed reading system users from storage', e);
  }
  return INITIAL_SYSTEM_USERS;
}

export function saveSystemUsers(users: SystemUserAccount[]): void {
  try {
    const serialized = JSON.stringify(users);
    if (
      localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS) === serialized &&
      localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS_VERSION) === SYSTEM_USERS_SEED_VERSION
    ) {
      return;
    }
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, serialized);
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS_VERSION, SYSTEM_USERS_SEED_VERSION);
  } catch (e) {
    console.warn('Failed saving system users', e);
  }
}

// ============================================================
// BÌNH LUẬN CỘNG ĐỒNG (cho cả món dựng sẵn lẫn món tự tạo)
// ============================================================

export const INITIAL_POST_COMMENTS: Record<string, import('../types').RecipeComment[]> = {};

export function loadPostComments(): Record<string, import('../types').RecipeComment[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.POST_COMMENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const cleaned: Record<string, import('../types').RecipeComment[]> = {};
        for (const [recipeId, list] of Object.entries(parsed)) {
          if (!Array.isArray(list)) continue;
          const realComments = list.filter(
            (c) => c && typeof c.id === 'string' && !c.id.startsWith('cmt-seed-')
          );
          if (realComments.length > 0) cleaned[recipeId] = realComments;
        }
        return cleaned;
      }
    }
  } catch (e) {
    console.warn('Failed reading post comments', e);
  }
  return INITIAL_POST_COMMENTS;
}

export function savePostComments(comments: Record<string, import('../types').RecipeComment[]>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.POST_COMMENTS, JSON.stringify(comments));
  } catch (e) {
    console.warn('Failed saving post comments', e);
  }
}

export function loadPostReports(): import('../types').PostReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.POST_REPORTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed reading post reports', e);
  }
  return [];
}

export function savePostReports(reports: import('../types').PostReport[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.POST_REPORTS, JSON.stringify(reports));
  } catch (e) {
    console.warn('Failed saving post reports', e);
  }
}

