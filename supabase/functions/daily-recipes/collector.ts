export type Meal = Record<string, string>;
export type Candidate = { source_id: string; title_key: string; meal: Meal };
export type ExistingDish = { source_id: string; title_key: string };
export type SafeErrorCode =
  | 'UPSTREAM_ERROR' | 'UPSTREAM_TIMEOUT' | 'INVALID_UPSTREAM'
  | 'NO_VALID_CANDIDATES' | 'TIME_BUDGET_EXCEEDED' | 'DATABASE_ERROR' | 'INTERNAL_ERROR';
export type Collection = { candidates: Candidate[]; error_code: SafeErrorCode | null; attempts: number };
export type ExistingKeys = { ids: Set<string>; titles: Set<string> };

export const MAX_ATTEMPTS = 12;
export const REQUEST_TIMEOUT_MS = 5_000;

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const trimmed = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const limited = (value: unknown, limit: number): string => Array.from(trimmed(value)).slice(0, limit).join('');
const length = (value: string): number => Array.from(value).length;
const optionalHttpUrl = (value: unknown): string => {
  const text = trimmed(value);
  if (text.length > 2_048 || !/^https?:\/\//i.test(text)) return '';
  try {
    const url = new URL(text);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password ? text : '';
  } catch {
    return '';
  }
};

export function titleKey(title: string): string {
  return title.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
}

export function validateMeal(raw: unknown): Candidate | null {
  if (!record(raw)) return null;
  const id = trimmed(raw.idMeal);
  const title = trimmed(raw.strMeal);
  const instructions = trimmed(raw.strInstructions);
  const image = trimmed(raw.strMealThumb);
  if (!/^[0-9]+$/.test(id) || id.length > 100 || !title || length(title) > 200
    || length(instructions) < 20 || length(instructions) > 30_000 || !image || image.length > 2_048) return null;
  try {
    const url = new URL(image);
    if (url.protocol !== 'https:' || !['www.themealdb.com', 'themealdb.com'].includes(url.hostname)
      || url.username || url.password || url.port) return null;
  } catch {
    return null;
  }
  const meal: Meal = {
    idMeal: id,
    strMeal: title,
    strInstructions: instructions,
    strMealThumb: image,
    strCategory: limited(raw.strCategory, 100),
    strArea: limited(raw.strArea, 100),
    strTags: limited(raw.strTags, 200),
  };
  for (const field of ['strSource', 'strImageSource'] as const) {
    const url = optionalHttpUrl(raw[field]);
    if (url) meal[field] = url;
  }
  const license = limited(raw.strCreativeCommonsConfirmed, 100);
  if (license) meal.strCreativeCommonsConfirmed = license;
  let hasIngredient = false;
  for (let index = 1; index <= 20; index++) {
    const ingredient = limited(raw[`strIngredient${index}`], 200);
    meal[`strIngredient${index}`] = ingredient;
    meal[`strMeasure${index}`] = limited(raw[`strMeasure${index}`], 100);
    hasIngredient ||= ingredient.length > 0;
  }
  const key = titleKey(title);
  return hasIngredient && key ? { source_id: id, title_key: key, meal } : null;
}

export async function loadExistingKeys(
  page: (after: string | null, limit: number) => Promise<ExistingDish[]>,
  deadline: number,
  now: () => number = Date.now,
): Promise<ExistingKeys> {
  const keys: ExistingKeys = { ids: new Set(), titles: new Set() };
  let after: string | null = null;
  while (true) {
    if (now() >= deadline) throw new Error('TIME_BUDGET_EXCEEDED');
    const rows = await page(after, 250);
    if (rows.length === 0) return keys;
    for (const row of rows) {
      if (!row || typeof row.source_id !== 'string' || !/^[0-9]+$/.test(row.source_id)
        || typeof row.title_key !== 'string' || (after !== null && row.source_id <= after)) {
        throw new Error('DATABASE_ERROR');
      }
      keys.ids.add(row.source_id);
      keys.titles.add(row.title_key);
      after = row.source_id;
    }
  }
}

export async function collectRecipes(options: {
  apiKey: string;
  existing: ExistingKeys;
  remaining: number;
  deadline: number;
  fetch: typeof fetch;
  now?: () => number;
  requestTimeoutMs?: number;
}): Promise<Collection> {
  const now = options.now ?? Date.now;
  const candidates: Candidate[] = [];
  const ids = new Set(options.existing.ids);
  const titles = new Set(options.existing.titles);
  const target = Math.min(3, Math.max(0, Math.floor(options.remaining)));
  let attempts = 0;
  let error: SafeErrorCode | null = null;
  if (!Number.isFinite(target) || !options.apiKey.trim()) {
    return { candidates, attempts, error_code: 'INTERNAL_ERROR' };
  }
  while (attempts < MAX_ATTEMPTS && candidates.length < target) {
    const remainingMs = options.deadline - now();
    if (remainingMs <= 0) {
      error = 'TIME_BUDGET_EXCEEDED';
      break;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.min(
      REQUEST_TIMEOUT_MS, Math.max(1, options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS), remainingMs,
    ));
    attempts++;
    try {
      const response = await options.fetch(
        `https://www.themealdb.com/api/json/v1/${encodeURIComponent(options.apiKey)}/random.php`,
        { method: 'GET', signal: controller.signal, redirect: 'error', headers: { Accept: 'application/json' } },
      );
      if (!response.ok) {
        error = 'UPSTREAM_ERROR';
        break;
      }
      const text = await response.text();
      if (text.length > 256_000) {
        error = 'INVALID_UPSTREAM';
        break;
      }
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        error = 'INVALID_UPSTREAM';
        break;
      }
      const meal = record(payload) && Array.isArray(payload.meals) && payload.meals.length === 1
        ? validateMeal(payload.meals[0]) : null;
      if (!meal || ids.has(meal.source_id) || titles.has(meal.title_key)) continue;
      candidates.push(meal);
      ids.add(meal.source_id);
      titles.add(meal.title_key);
    } catch {
      error = controller.signal.aborted ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR';
      break;
    } finally {
      clearTimeout(timeout);
    }
  }
  if (candidates.length === 0 && target > 0 && error === null) error = 'NO_VALID_CANDIDATES';
  return { candidates, attempts, error_code: error };
}
