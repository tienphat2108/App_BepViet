import type { Language, Recipe } from '../types';
import { buildRecipeFromMeal, normalizeDishName } from './dishSync';

export const isRecipeCatalogConfigured = Boolean(
  import.meta.env?.VITE_SUPABASE_URL?.trim() && import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim(),
);

export type WorldDishStatus = 'pending' | 'approved' | 'rejected';

export interface WorldDishReview {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  nutritionReference: string;
}

export interface WorldDishRow {
  source_id: string;
  title_key: string;
  meal: Record<string, string | null | undefined> & { idMeal: string; strMeal: string };
  status: WorldDishStatus;
  review: WorldDishReview | null;
  imported_at: string;
  reviewed_at: string | null;
}

export interface WorldDishRun {
  run_date: string;
  started_at: string;
  finished_at: string | null;
  status: 'running' | 'success' | 'error';
  added_count: number;
  error_code: string | null;
}

export interface PublishedWorldCursor {
  importedAt: string;
  sourceId: string;
}

export interface PublishedWorldPage {
  recipes: Recipe[];
  nextCursor: PublishedWorldCursor | null;
  hasMore: boolean;
  latestReviewedAt: string | null;
}

export const PUBLISHED_PAGE_SIZE = 40;
const MAX_PUBLISHED_PAGE_SIZE = 100;
const DISH_COLUMNS = 'source_id,title_key,meal,status,review,imported_at,reviewed_at';
const ALLOWED_STATUSES = new Set<WorldDishStatus>(['pending', 'approved', 'rejected']);
const REVIEW_DECISIONS = new Set<'approved' | 'rejected'>(['approved', 'rejected']);
const SOURCE_ID_PATTERN = /^\d+$/;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const FULL_CATALOG_CACHE_TTL_MS = 30_000;

let cachedFullCatalog: { expiresAt: number; recipes: Recipe[] } | null = null;

export function sanitizeCatalogSearchTerm(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[%_*,()"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function isValidIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_TIMESTAMP_PATTERN.test(value) && !Number.isNaN(Date.parse(value));
}

export function mergePublishedRecipesById(existing: Recipe[], incoming: Recipe[]): Recipe[] {
  if (incoming.length === 0) return existing;
  const byId = new Map<string, Recipe>();
  for (const recipe of existing) byId.set(recipe.id, recipe);
  for (const recipe of incoming) byId.set(recipe.id, recipe);
  return Array.from(byId.values()).sort((a, b) =>
    (b.source?.addedAt ?? '').localeCompare(a.source?.addedAt ?? ''),
  );
}

async function client() {
  const { getCloudClient } = await import('./cloudSync');
  return getCloudClient();
}

export function validWorldDishReview(value: unknown): value is WorldDishReview {
  if (!value || typeof value !== 'object') return false;
  const review = value as WorldDishReview;
  const between = (n: unknown, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  return between(review.calories, 0, 5000) && review.calories > 0 &&
    [review.protein, review.carbs, review.fat].every(n => between(n, 0, 1000)) &&
    between(review.servings, 1, 50) && Number.isInteger(review.servings) &&
    [review.prepTimeMinutes, review.cookTimeMinutes].every(n => between(n, 0, 1440) && Number.isInteger(n)) &&
    review.prepTimeMinutes + review.cookTimeMinutes > 0 &&
    typeof review.nutritionReference === 'string' &&
    review.nutritionReference.trim().length > 0 && review.nutritionReference.length <= 1000;
}

export function recipeSourceUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function publishedWorldDish(row: WorldDishRow): Recipe | null {
  if (row.status !== 'approved' || !validWorldDishReview(row.review)) return null;
  if (!/^\d+$/.test(row.source_id) || row.meal?.idMeal !== row.source_id || !row.meal.strMeal?.trim()) return null;
  const recipe = buildRecipeFromMeal(row.meal, row.imported_at);
  if (!recipe) return null;
  return {
    ...recipe,
    calories: row.review.calories,
    protein: row.review.protein,
    carbs: row.review.carbs,
    fat: row.review.fat,
    servings: row.review.servings,
    prepTimeMinutes: row.review.prepTimeMinutes,
    cookTimeMinutes: row.review.cookTimeMinutes,
    likesCount: 0,
    author: { name: 'TheMealDB', avatar: recipe.image },
    source: { ...recipe.source!, catalog: 'shared', nutritionReference: row.review.nutritionReference },
  };
}

export function mergeWorldCatalog(builtIn: Recipe[], world: Recipe[], custom: Recipe[]): Recipe[] {
  const ids = new Set(builtIn.map(recipe => recipe.id));
  const names = new Set(builtIn.flatMap(recipe => [normalizeDishName(recipe.title), normalizeDishName(recipe.titleEn)]).filter(Boolean));
  const uniqueWorld = world.filter(recipe => {
    const name = normalizeDishName(recipe.title);
    if (ids.has(recipe.id) || names.has(name)) return false;
    ids.add(recipe.id);
    names.add(name);
    return true;
  });
  return [...builtIn, ...uniqueWorld, ...custom];
}

/**
 * Tải từng trang món đã duyệt bằng keyset cursor (imported_at DESC, source_id DESC)
 * để thời gian phản hồi giữ ổn định O(log N) kể cả khi bảng world_dishes đạt hàng nghìn món.
 */
export async function fetchPublishedWorldRecipesPage(options: {
  pageSize?: number;
  cursor?: PublishedWorldCursor | null;
  search?: string;
} = {}): Promise<PublishedWorldPage> {
  const rawSize = options.pageSize ?? PUBLISHED_PAGE_SIZE;
  if (!Number.isInteger(rawSize) || rawSize < 1 || rawSize > MAX_PUBLISHED_PAGE_SIZE) {
    throw new Error('INVALID_PAGE_SIZE');
  }
  const cursor = options.cursor ?? null;
  if (cursor !== null) {
    if (!isValidIsoTimestamp(cursor.importedAt) || !SOURCE_ID_PATTERN.test(cursor.sourceId)) {
      throw new Error('INVALID_PAGINATION_CURSOR');
    }
  }

  const supabase = await client();
  let query = supabase
    .from('world_dishes')
    .select(DISH_COLUMNS)
    .eq('status', 'approved')
    .order('imported_at', { ascending: false })
    .order('source_id', { ascending: false })
    .limit(rawSize + 1);

  if (cursor) {
    query = query.or(
      `imported_at.lt.${cursor.importedAt},and(imported_at.eq.${cursor.importedAt},source_id.lt.${cursor.sourceId})`,
    );
  }

  const safeSearch = sanitizeCatalogSearchTerm(options.search);
  if (safeSearch) {
    query = query.ilike('title_key', `%${safeSearch}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const rows = (data ?? []) as WorldDishRow[];
  const hasMore = rows.length > rawSize;
  const pageRows = hasMore ? rows.slice(0, rawSize) : rows;
  const recipes: Recipe[] = [];
  let latestReviewedAt: string | null = null;

  for (const row of pageRows) {
    if (row.reviewed_at && (!latestReviewedAt || row.reviewed_at > latestReviewedAt)) {
      latestReviewedAt = row.reviewed_at;
    }
    const recipe = publishedWorldDish(row);
    if (recipe) recipes.push(recipe);
  }

  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor: PublishedWorldCursor | null =
    hasMore && lastRow && isValidIsoTimestamp(lastRow.imported_at) && SOURCE_ID_PATTERN.test(lastRow.source_id)
      ? { importedAt: lastRow.imported_at, sourceId: lastRow.source_id }
      : null;

  return { recipes, nextCursor, hasMore: Boolean(nextCursor), latestReviewedAt };
}

/**
 * Đồng bộ tăng dần: chỉ tải các món mới được duyệt sau mốc `sinceIso`,
 * tránh tải lại toàn bộ kho món mỗi lần chuyển tab hoặc làm mới định kỳ.
 */
export async function fetchPublishedWorldRecipesSince(
  sinceIso: string,
  limit = MAX_PUBLISHED_PAGE_SIZE,
): Promise<{ recipes: Recipe[]; latestReviewedAt: string | null }> {
  if (!isValidIsoTimestamp(sinceIso)) {
    throw new Error('INVALID_SINCE_TIMESTAMP');
  }
  const safeLimit = Math.min(MAX_PUBLISHED_PAGE_SIZE, Math.max(1, Math.trunc(limit)));
  const supabase = await client();
  const { data, error } = await supabase
    .from('world_dishes')
    .select(DISH_COLUMNS)
    .eq('status', 'approved')
    .gt('reviewed_at', sinceIso)
    .order('reviewed_at', { ascending: false })
    .limit(safeLimit);
  if (error) throw error;

  const rows = (data ?? []) as WorldDishRow[];
  const recipes: Recipe[] = [];
  let latestReviewedAt: string | null = null;
  for (const row of rows) {
    if (row.reviewed_at && (!latestReviewedAt || row.reviewed_at > latestReviewedAt)) {
      latestReviewedAt = row.reviewed_at;
    }
    const recipe = publishedWorldDish(row);
    if (recipe) recipes.push(recipe);
  }
  return { recipes, latestReviewedAt };
}

export async function fetchPublishedWorldRecipes(options: {
  pageSize?: number;
  maxPages?: number;
  bypassCache?: boolean;
} = {}): Promise<Recipe[]> {
  if (options.maxPages === undefined && !options.bypassCache && cachedFullCatalog && Date.now() < cachedFullCatalog.expiresAt) {
    return cachedFullCatalog.recipes;
  }
  const pageSize = Math.min(MAX_PUBLISHED_PAGE_SIZE, Math.max(1, Math.trunc(options.pageSize ?? MAX_PUBLISHED_PAGE_SIZE)));
  if (options.maxPages !== undefined && (!Number.isInteger(options.maxPages) || options.maxPages < 1)) {
    throw new Error('INVALID_MAX_PAGES');
  }
  const maxPages = options.maxPages ?? Infinity;
  const collected: Recipe[] = [];
  let cursor: PublishedWorldCursor | null = null;

  for (let page = 0; page < maxPages; page += 1) {
    const res = await fetchPublishedWorldRecipesPage({ pageSize, cursor });
    collected.push(...res.recipes);
    if (!res.hasMore || !res.nextCursor) break;
    if (cursor && cursor.importedAt === res.nextCursor.importedAt && cursor.sourceId === res.nextCursor.sourceId) {
      throw new Error('REPEATED_CATALOG_CURSOR');
    }
    cursor = res.nextCursor;
  }

  const merged = mergePublishedRecipesById([], collected);
  if (options.maxPages === undefined) cachedFullCatalog = { expiresAt: Date.now() + FULL_CATALOG_CACHE_TTL_MS, recipes: merged };
  return merged;
}

export async function fetchWorldDishQueue(status: WorldDishStatus, offset = 0): Promise<{ rows: WorldDishRow[]; hasMore: boolean }> {
  if (!ALLOWED_STATUSES.has(status)) throw new Error('INVALID_STATUS');
  const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
  const supabase = await client();
  const { data, error } = await supabase.from('world_dishes').select(DISH_COLUMNS)
    .eq('status', status).order('imported_at', { ascending: false }).order('source_id')
    .range(safeOffset, safeOffset + 20);
  if (error) throw error;
  const rows = (data ?? []) as WorldDishRow[];
  return { rows: rows.slice(0, 20), hasMore: rows.length > 20 };
}

export async function fetchWorldDishRuns(): Promise<WorldDishRun[]> {
  const supabase = await client();
  const { data, error } = await supabase.from('world_dish_runs')
    .select('run_date,started_at,finished_at,status,added_count,error_code')
    .order('run_date', { ascending: false }).limit(10);
  if (error) throw error;
  return (data ?? []) as WorldDishRun[];
}

export async function reviewWorldDish(sourceId: string, status: 'approved' | 'rejected', review?: WorldDishReview): Promise<void> {
  if (typeof sourceId !== 'string' || !SOURCE_ID_PATTERN.test(sourceId)) throw new Error('INVALID_SOURCE_ID');
  if (!REVIEW_DECISIONS.has(status)) throw new Error('INVALID_STATUS');
  if (status === 'approved' && !validWorldDishReview(review)) throw new Error('INVALID_REVIEW');
  const supabase = await client();
  const { error } = await supabase.rpc('review_world_dish', {
    p_source_id: sourceId, p_status: status, p_review: status === 'approved' ? review! : null,
  });
  if (error) throw error;
}

export function catalogErrorMessage(error: unknown, language: Language): string {
  const isEn = language === 'en';
  const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string };
  if (message.includes('INVALID_REVIEW')) return isEn ? 'Enter valid nutrition, servings, times and a nutrition reference.' : 'Nhập đủ dinh dưỡng, khẩu phần, thời gian và nguồn tính dinh dưỡng hợp lệ.';
  if (message.includes('ALREADY_REVIEWED')) return isEn ? 'Another admin has already reviewed this dish. Refresh the list.' : 'Món đã được quản trị viên khác xử lý. Hãy tải lại danh sách.';
  if (code === '42501' || /FORBIDDEN|permission denied/i.test(message)) return isEn ? 'An administrator account is required.' : 'Cần đăng nhập tài khoản quản trị.';
  if (['42P01', 'PGRST205', 'PGRST202'].includes(code)) return isEn ? 'Recipe catalog is currently unavailable.' : 'Kho món ăn hiện chưa khả dụng.';
  if (code === 'not-configured') return isEn ? 'Cloud sync is not enabled yet.' : 'Tính năng đồng bộ trực tuyến chưa được bật.';
  return isEn ? 'Could not load recipe catalog. Please retry.' : 'Chưa tải được dữ liệu món ăn. Vui lòng thử lại.';
}
