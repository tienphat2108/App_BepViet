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

const DISH_COLUMNS = 'source_id,title_key,meal,status,review,imported_at,reviewed_at';
const ALLOWED_STATUSES = new Set<WorldDishStatus>(['pending', 'approved', 'rejected']);
const REVIEW_DECISIONS = new Set<'approved' | 'rejected'>(['approved', 'rejected']);
const SOURCE_ID_PATTERN = /^\d+$/;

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

export async function fetchPublishedWorldRecipes(): Promise<Recipe[]> {
  const supabase = await client();
  const recipes: Recipe[] = [];
  let after = '';
  while (true) {
    let query = supabase.from('world_dishes').select(DISH_COLUMNS).eq('status', 'approved').order('source_id').limit(200);
    if (after) query = query.gt('source_id', after);
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data ?? []) as WorldDishRow[];
    for (const row of rows) {
      const recipe = publishedWorldDish(row);
      if (recipe) recipes.push(recipe);
    }
    if (rows.length < 200) break;
    const nextCursor = rows[rows.length - 1]?.source_id;
    if (typeof nextCursor !== 'string' || !SOURCE_ID_PATTERN.test(nextCursor) || (after && nextCursor <= after)) {
      throw new Error('INVALID_PAGINATION_CURSOR');
    }
    after = nextCursor;
  }
  return recipes.sort((a, b) => (b.source?.addedAt ?? '').localeCompare(a.source?.addedAt ?? ''));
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
