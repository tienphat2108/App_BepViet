import { getCloudClient } from './cloudSync';
import type { CookingStep, CuisineZone, Difficulty, Ingredient, MealTime, Recipe, RecipeCategory, Region } from '../types';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { normalizeIngredientName } from '../utils/shopping';
import { isValidIsoTimestamp, recipeSourceUrl, sanitizeCatalogSearchTerm } from './worldCatalog';

export const CATALOG_API_DEFAULT_LIMIT = 24;
export const CATALOG_API_MAX_LIMIT = 48;

const QUERY_CACHE_TTL_MS = 120_000;
const QUERY_CACHE_MAX_ENTRIES = 40;
const DETAIL_CACHE_MAX_ENTRIES = 120;

const CATALOG_ID_RE = /^[a-z0-9][a-z0-9:_-]{2,95}$/;
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;
const ALLOWED_CATEGORIES = new Set<RecipeCategory>(['man', 'canh', 'xao', 'chay', 'sang', 'trang_mieng']);
const ALLOWED_ZONES = new Set<CuisineZone>(['all', 'vietnam', 'western', 'asia_east', 'asia_southeast', 'americas', 'south_asia']);
const ALLOWED_MEAL_TIMES = new Set<MealTime>(['sang', 'trua', 'toi', 'all']);
const ALLOWED_DIFFICULTIES = new Set<Difficulty>(['easy', 'medium', 'hard']);
const ALLOWED_REGIONS = new Set<Region>(['bac', 'trung', 'nam', 'all']);

export type CatalogSourceProvider =
  | 'bepviet'
  | 'themealdb'
  | 'github-bbc'
  | 'github-dummyjson'
  | 'github-kodeco'
  | 'wikibooks'
  | 'open-json'
  | 'community';

export interface CatalogSearchCursor {
  publishedAt: string;
  id: string;
}

export interface CatalogSearchParams {
  query?: string;
  category?: RecipeCategory | 'all';
  countryCode?: string;
  cuisineZone?: CuisineZone | 'all';
  maxCalories?: number;
  maxMinutes?: number;
  ingredients?: string[];
  cursor?: CatalogSearchCursor | null;
  limit?: number;
  bypassCache?: boolean;
}

export interface CatalogRecipeSummaryRow {
  id: string;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  category: RecipeCategory;
  meal_time: MealTime;
  difficulty: Difficulty;
  region: Region;
  cuisine_zone: CuisineZone;
  country: string;
  country_code: string;
  prep_time_minutes: number;
  cook_time_minutes: number;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  image: string;
  tags: string[];
  ingredient_keys: string[];
  source_provider: CatalogSourceProvider;
  source_id: string;
  source_url: string | null;
  nutrition_reference: string | null;
  published_at: string;
}

export interface CatalogRecipeDetailRow extends CatalogRecipeSummaryRow {
  ingredients: Ingredient[];
  steps: CookingStep[];
  author: Recipe['author'] | null;
}

export interface CatalogRecipeRecord {
  id: string;
  title_key: string;
  source_provider: CatalogSourceProvider;
  source_id: string;
  source_url: string | null;
  status: 'published';
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  category: RecipeCategory;
  meal_time: MealTime;
  difficulty: Difficulty;
  region: Region;
  cuisine_zone: CuisineZone;
  country: string;
  country_code: string;
  prep_time_minutes: number;
  cook_time_minutes: number;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  image: string;
  tags: string[];
  ingredient_keys: string[];
  search_text: string;
  ingredients: Ingredient[];
  steps: CookingStep[];
  author: { name: string; avatar: string };
  nutrition_reference: string | null;
  published_at: string;
}

export interface CatalogSearchResult {
  recipes: Recipe[];
  nextCursor: CatalogSearchCursor | null;
  hasMore: boolean;
}

interface QueryCacheEntry {
  expiresAt: number;
  result: CatalogSearchResult;
}

const queryCache = new Map<string, QueryCacheEntry>();
const detailCache = new Map<string, Recipe>();
const detailInFlight = new Map<string, Promise<Recipe | null>>();

export function clearCatalogApiCaches(): void {
  queryCache.clear();
  detailCache.clear();
  detailInFlight.clear();
}

export function normalizeCatalogText(raw: string): string {
  return normalizeIngredientName(raw).replace(/[^a-z0-9]+/g, ' ').trim();
}

export function isValidCatalogId(id: unknown): id is string {
  return typeof id === 'string' && CATALOG_ID_RE.test(id);
}

function safeCatalogImage(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (trimmed.startsWith('/images/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function resolveSourceProvider(recipe: Recipe): CatalogSourceProvider {
  const raw = recipe.source?.provider;
  if (
    raw === 'themealdb' ||
    raw === 'github-bbc' ||
    raw === 'github-dummyjson' ||
    raw === 'github-kodeco' ||
    raw === 'wikibooks' ||
    raw === 'open-json' ||
    raw === 'community' ||
    raw === 'bepviet'
  ) {
    return raw;
  }
  return 'bepviet';
}

function normalizeIdSlug(raw: string): string {
  const slug = normalizeCatalogText(raw).replace(/\s+/g, '-').slice(0, 90);
  if (CATALOG_ID_RE.test(slug)) return slug;
  return `cat-${slug.replace(/^[^a-z0-9]+/, '') || 'dish'}`.slice(0, 95);
}

export function extractIngredientKeys(ingredients: Ingredient[], maxItems = 24): string[] {
  const keys = new Set<string>();
  for (const ing of ingredients) {
    const vi = normalizeCatalogText(ing.name || '');
    if (vi && vi.length >= 2) keys.add(vi.slice(0, 64));
    if (ing.nameEn) {
      const en = normalizeCatalogText(ing.nameEn);
      if (en && en.length >= 2) keys.add(en.slice(0, 64));
    }
    if (keys.size >= maxItems) break;
  }
  return Array.from(keys);
}

/**
 * Chuan hoa mot Recipe thanh ban ghi sach de nap vao bang public.catalog_recipes.
 * Tra ve null neu thieu tieu de, anh hop le, nguyen lieu hoac buoc nau.
 */
export function buildCatalogRecord(recipe: Recipe, fallbackPublishedAt = '2026-01-01T00:00:00.000Z'): CatalogRecipeRecord | null {
  const title = (recipe.title || '').trim().slice(0, 200);
  if (!title) return null;
  const image = safeCatalogImage(recipe.image);
  if (!image) return null;

  const ingredients = (recipe.ingredients ?? [])
    .filter((i) => i && typeof i.name === 'string' && i.name.trim().length > 0)
    .map((i) => ({
      name: i.name.trim().slice(0, 140),
      ...(i.nameEn?.trim() ? { nameEn: i.nameEn.trim().slice(0, 140) } : {}),
      amount: String(i.amount ?? '').trim().slice(0, 60),
      unit: String(i.unit ?? '').trim().slice(0, 40),
      aisle: i.aisle || 'pantry',
    }));
  const steps = (recipe.steps ?? [])
    .filter((s) => s && typeof s.instruction === 'string' && s.instruction.trim().length > 0)
    .map((s, idx) => ({
      stepNumber: idx + 1,
      instruction: s.instruction.trim().slice(0, 1200),
      instructionEn: (s.instructionEn || s.instruction).trim().slice(0, 1200),
      ...(typeof s.timerSeconds === 'number' && s.timerSeconds > 0 ? { timerSeconds: Math.round(s.timerSeconds) } : {}),
      ...(s.tip?.trim() ? { tip: s.tip.trim().slice(0, 400) } : {}),
    }));

  if (ingredients.length === 0 || steps.length === 0) return null;

  const titleEn = (recipe.titleEn || '').trim().slice(0, 200);
  const titleKey = normalizeCatalogText(titleEn || title).slice(0, 240);
  if (titleKey.length < 2) return null;

  const provider = resolveSourceProvider(recipe);
  const rawId = (recipe.id || `${provider}-${titleKey}`).toLowerCase().replace(/[^a-z0-9:_-]+/g, '-');
  const id = isValidCatalogId(rawId) ? rawId : normalizeIdSlug(`${provider}-${titleKey}`);
  const sourceId = (recipe.source?.id || id).trim().slice(0, 120);
  const countryCode = (recipe.countryCode || '').trim().toUpperCase();
  const safeCountryCode = COUNTRY_CODE_RE.test(countryCode) ? countryCode : '';
  const tags = Array.from(
    new Set((recipe.tags ?? []).map((t) => t.trim().slice(0, 48)).filter(Boolean)),
  ).slice(0, 12);
  const ingredientKeys = extractIngredientKeys(ingredients, 24);
  const searchText = normalizeCatalogText(
    `${title} ${titleEn} ${recipe.country || ''} ${tags.join(' ')} ${ingredientKeys.join(' ')}`,
  ).slice(0, 1500);

  const publishedAtCandidate = recipe.source?.addedAt || recipe.createdAt || fallbackPublishedAt;
  const publishedAt = isValidIsoTimestamp(publishedAtCandidate) ? publishedAtCandidate : fallbackPublishedAt;

  return {
    id,
    title_key: titleKey,
    source_provider: provider,
    source_id: sourceId,
    source_url: recipeSourceUrl(recipe.source?.url) ?? null,
    status: 'published',
    title,
    title_en: titleEn,
    description: (recipe.description || '').trim().slice(0, 1000),
    description_en: (recipe.descriptionEn || '').trim().slice(0, 1000),
    category: ALLOWED_CATEGORIES.has(recipe.category) ? recipe.category : 'man',
    meal_time: ALLOWED_MEAL_TIMES.has(recipe.mealTime) ? recipe.mealTime : 'trua',
    difficulty: ALLOWED_DIFFICULTIES.has(recipe.difficulty) ? recipe.difficulty : 'medium',
    region: ALLOWED_REGIONS.has(recipe.region) ? recipe.region : 'all',
    cuisine_zone: recipe.cuisineZone && ALLOWED_ZONES.has(recipe.cuisineZone) ? recipe.cuisineZone : 'all',
    country: (recipe.country || '').trim().slice(0, 80),
    country_code: safeCountryCode,
    prep_time_minutes: clampInt(recipe.prepTimeMinutes, 0, 1440, 10),
    cook_time_minutes: clampInt(recipe.cookTimeMinutes, 0, 1440, 20),
    servings: clampInt(recipe.servings, 1, 50, 4),
    calories: clampInt(recipe.calories, 1, 5000, 350),
    protein: clampInt(recipe.protein, 0, 1000, 15),
    carbs: clampInt(recipe.carbs, 0, 1000, 30),
    fat: clampInt(recipe.fat, 0, 1000, 12),
    image,
    tags,
    ingredient_keys: ingredientKeys,
    search_text: searchText,
    ingredients,
    steps,
    author: {
      name: (recipe.author?.name || 'Bếp Việt').trim().slice(0, 80),
      avatar: safeCatalogImage(recipe.author?.avatar) ?? '',
    },
    nutrition_reference: recipe.source?.nutritionReference?.trim().slice(0, 1000) ?? null,
    published_at: publishedAt,
  };
}

export function summaryRowToRecipe(row: CatalogRecipeSummaryRow): Recipe {
  const safeUrl = recipeSourceUrl(row.source_url ?? undefined) ?? '';
  return {
    id: row.id,
    title: row.title,
    titleEn: row.title_en || row.title,
    description: row.description,
    descriptionEn: row.description_en || row.description,
    category: ALLOWED_CATEGORIES.has(row.category) ? row.category : 'man',
    mealTime: ALLOWED_MEAL_TIMES.has(row.meal_time) ? row.meal_time : 'trua',
    prepTimeMinutes: row.prep_time_minutes,
    cookTimeMinutes: row.cook_time_minutes,
    servings: row.servings,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
    difficulty: ALLOWED_DIFFICULTIES.has(row.difficulty) ? row.difficulty : 'medium',
    region: ALLOWED_REGIONS.has(row.region) ? row.region : 'all',
    country: row.country || undefined,
    countryCode: row.country_code || undefined,
    cuisineZone: row.cuisine_zone || 'all',
    image: row.image,
    ingredients: [],
    steps: [],
    detailLoaded: false,
    ingredientKeys: Array.isArray(row.ingredient_keys) ? row.ingredient_keys : [],
    author: {
      name: 'Bếp Việt',
      avatar: SYSTEM_LOGO_AVATAR,
    },
    likesCount: 0,
    createdAt: row.published_at,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: Array.isArray(row.tags) ? row.tags : [],
    source: {
      provider: row.source_provider,
      id: row.source_id,
      url: safeUrl,
      addedAt: row.published_at,
      catalog: 'catalog_api',
      ...(row.nutrition_reference ? { nutritionReference: row.nutrition_reference } : {}),
    },
  };
}

export function detailRowToRecipe(row: CatalogRecipeDetailRow): Recipe {
  const base = summaryRowToRecipe(row);
  const authorName = row.author?.name?.trim() || base.author.name;
  const authorAvatar = row.author?.avatar?.trim() || base.author.avatar;
  return {
    ...base,
    ingredients: Array.isArray(row.ingredients) ? row.ingredients : [],
    steps: Array.isArray(row.steps) ? row.steps : [],
    detailLoaded: true,
    author: {
      name: authorName,
      avatar: authorAvatar,
    },
  };
}

function setDetailLru(id: string, recipe: Recipe): void {
  if (detailCache.has(id)) detailCache.delete(id);
  detailCache.set(id, recipe);
  if (detailCache.size > DETAIL_CACHE_MAX_ENTRIES) {
    const oldest = detailCache.keys().next().value;
    if (oldest) detailCache.delete(oldest);
  }
}

export function getCachedCatalogRecipeDetail(id: string): Recipe | null {
  const cached = detailCache.get(id);
  if (!cached) return null;
  detailCache.delete(id);
  detailCache.set(id, cached);
  return cached;
}

function setQueryCache(key: string, result: CatalogSearchResult): void {
  if (queryCache.has(key)) queryCache.delete(key);
  queryCache.set(key, { expiresAt: Date.now() + QUERY_CACHE_TTL_MS, result });
  if (queryCache.size > QUERY_CACHE_MAX_ENTRIES) {
    const oldest = queryCache.keys().next().value;
    if (oldest) queryCache.delete(oldest);
  }
}

export function buildNormalizedSearchRpcArgs(params: CatalogSearchParams = {}) {
  const limit = params.limit ?? CATALOG_API_DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > CATALOG_API_MAX_LIMIT) {
    throw new Error('INVALID_CATALOG_LIMIT');
  }
  const cursor = params.cursor ?? null;
  if (cursor !== null) {
    if (!isValidIsoTimestamp(cursor.publishedAt) || !isValidCatalogId(cursor.id)) {
      throw new Error('INVALID_CATALOG_CURSOR');
    }
  }
  const category = params.category && params.category !== 'all' ? params.category : null;
  if (category !== null && !ALLOWED_CATEGORIES.has(category)) {
    throw new Error('INVALID_CATALOG_CATEGORY');
  }
  const cuisineZone = params.cuisineZone && params.cuisineZone !== 'all' ? params.cuisineZone : null;
  if (cuisineZone !== null && !ALLOWED_ZONES.has(cuisineZone)) {
    throw new Error('INVALID_CATALOG_ZONE');
  }
  const rawCountry = params.countryCode && params.countryCode !== 'all' ? params.countryCode.trim().toUpperCase() : null;
  if (rawCountry !== null && !COUNTRY_CODE_RE.test(rawCountry)) {
    throw new Error('INVALID_CATALOG_COUNTRY');
  }
  const maxCalories =
    params.maxCalories !== undefined
      ? clampInt(params.maxCalories, 1, 5000, 5000)
      : null;
  const maxMinutes =
    params.maxMinutes !== undefined
      ? clampInt(params.maxMinutes, 1, 1440, 1440)
      : null;
  const query = sanitizeCatalogSearchTerm(params.query) || null;
  const ingredients =
    params.ingredients && params.ingredients.length > 0
      ? Array.from(new Set(params.ingredients.map(normalizeCatalogText).filter(Boolean))).slice(0, 10)
      : null;

  return {
    limit,
    rpcArgs: {
      p_query: query,
      p_category: category,
      p_country_code: rawCountry,
      p_cuisine_zone: cuisineZone,
      p_max_calories: maxCalories,
      p_max_minutes: maxMinutes,
      p_ingredients: ingredients && ingredients.length > 0 ? ingredients : null,
      p_cursor_published_at: cursor?.publishedAt ?? null,
      p_cursor_id: cursor?.id ?? null,
      p_limit: limit,
    },
  };
}

/**
 * Tim kiem va phan trang phia server Postgres, chi tra cot tom tat (~7 KB / 24 mon)
 * de giu UI muot 60fps ngay ca khi kho dat hang chuc nghin mon.
 */
export async function searchCatalogRecipes(
  params: CatalogSearchParams = {},
  signal?: AbortSignal,
): Promise<CatalogSearchResult> {
  signal?.throwIfAborted();
  const { limit, rpcArgs } = buildNormalizedSearchRpcArgs(params);
  const cacheKey = JSON.stringify(rpcArgs);

  if (!params.bypassCache) {
    const hit = queryCache.get(cacheKey);
    if (hit && Date.now() < hit.expiresAt) {
      return hit.result;
    }
    if (hit) queryCache.delete(cacheKey);
  }

  const supabase = await getCloudClient();
  signal?.throwIfAborted();

  let rpcCall = supabase.rpc('search_catalog_recipes', rpcArgs);
  if (signal && typeof (rpcCall as { abortSignal?: (s: AbortSignal) => typeof rpcCall }).abortSignal === 'function') {
    rpcCall = (rpcCall as { abortSignal: (s: AbortSignal) => typeof rpcCall }).abortSignal(signal);
  }
  const { data, error } = await rpcCall;
  signal?.throwIfAborted();
  if (error) throw error;

  const rows = (Array.isArray(data) ? data : []) as CatalogRecipeSummaryRow[];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const recipes = pageRows.map((row) => getCachedCatalogRecipeDetail(row.id) ?? summaryRowToRecipe(row));
  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor: CatalogSearchCursor | null =
    hasMore && lastRow && isValidIsoTimestamp(lastRow.published_at) && isValidCatalogId(lastRow.id)
      ? { publishedAt: lastRow.published_at, id: lastRow.id }
      : null;

  const result: CatalogSearchResult = {
    recipes,
    nextCursor,
    hasMore: Boolean(nextCursor),
  };
  setQueryCache(cacheKey, result);
  return result;
}

function awaitWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

/**
 * Tai chi tiet day du (nguyen lieu + buoc nau) cho dung 1 mon khi nguoi dung mo,
 * co cache LRU va chong goi trung request dang chay.
 */
export async function fetchCatalogRecipeDetail(
  id: string,
  signal?: AbortSignal,
): Promise<Recipe | null> {
  if (!isValidCatalogId(id)) {
    throw new Error('INVALID_CATALOG_ID');
  }
  signal?.throwIfAborted();

  const cached = getCachedCatalogRecipeDetail(id);
  if (cached) return cached;

  const existing = detailInFlight.get(id);
  if (existing) return awaitWithAbort(existing, signal);

  const task = (async (): Promise<Recipe | null> => {
    const supabase = await getCloudClient();
    const { data, error } = await supabase.rpc('get_catalog_recipe', { p_id: id });
    if (error) throw error;
    const rows = (Array.isArray(data) ? data : []) as CatalogRecipeDetailRow[];
    const first = rows[0];
    if (!first) return null;
    const full = detailRowToRecipe(first);
    setDetailLru(id, full);
    return full;
  })();

  detailInFlight.set(id, task);
  try {
    return await awaitWithAbort(task, signal);
  } finally {
    if (detailInFlight.get(id) === task) detailInFlight.delete(id);
  }
}
