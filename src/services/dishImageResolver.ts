import { sanitizeExternalDishImageUrl } from '../assets/images';

export type DishImageSource = 'themealdb' | 'wikipedia' | 'wikimedia' | 'bbc' | 'wordpress';

export interface DishImageCandidate {
  url: string;
  source: DishImageSource;
  title: string;
  score: number;
}

export interface SearchDishImagesOptions {
  titleEn?: string;
  limit?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  excludeUrls?: ReadonlySet<string>;
}

export interface FindBestDishImageOptions {
  titleEn?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  excludeUrls?: ReadonlySet<string>;
  minScore?: number;
}

const REQUEST_TIMEOUT_MS = 6_000;
const MAX_CACHE_ENTRIES = 200;
const MIN_AUTO_IMAGE_SCORE = 0.55;

const STOP_WORDS = new Set([
  'mon', 'cach', 'lam', 'chuan', 'ngon', 'thom', 'don', 'gian', 'tai', 'nha',
  'voi', 'cua', 'cho', 'kieu', 'dac', 'biet', 'truyen', 'thong', 'tuoi',
  'recipe', 'recipes', 'easy', 'best', 'homemade', 'classic', 'quick', 'simple',
  'delicious', 'authentic', 'traditional', 'fresh', 'style', 'dish', 'food',
  'with', 'and', 'the', 'for', 'from', 'in', 'of', 'a', 'an', 'to', 'on',
]);

const NON_FOOD_MEDIA_RE =
  /(?:\b(?:flag|map|locator|coat[_ -]?of[_ -]?arms|emblem|seal|logo|icon|diagram|chart|graph|portrait|headshot|signature|stamp|coin|currency|building|museum|street|city|province|district|banner|poster|book[_ -]?cover|wiki|commons-logo|question_book|edit-clear)\b|\.(?:svg|gif|pdf|tif|tiff|ogv|webm)(?:$|\?))/i;

const VIETNAMESE_DIACRITICS_RE =
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

const resultCache = new Map<string, DishImageCandidate[]>();

export function clearDishImageCache(): void {
  resultCache.clear();
}

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractKeywords(value: string): string[] {
  const words = normalizeForMatch(value)
    .split(' ')
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

function scoreTitleMatch(query: string, candidateTitle: string): number {
  const qNorm = normalizeForMatch(query);
  const cNorm = normalizeForMatch(candidateTitle);
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 1;

  const qTokens = extractKeywords(query);
  const cTokens = extractKeywords(candidateTitle);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  let matched = 0;
  for (const qt of qTokens) {
    if (cTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.startsWith(qt)) || (ct.length >= 4 && qt.startsWith(ct)))) {
      matched += 1;
    }
  }
  if (matched === 0) return 0;

  const queryCoverage = matched / qTokens.length;
  const candidateCoverage = matched / cTokens.length;
  const phraseBonus = cNorm.includes(qNorm) || qNorm.includes(cNorm) ? 0.15 : 0;
  return Math.min(1, Number((queryCoverage * 0.7 + candidateCoverage * 0.25 + phraseBonus).toFixed(3)));
}

function cleanWikimediaUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'thumb.wikimedia.org' || parsed.hostname === 'upload.wikimedia.org') {
      parsed.search = '';
      return parsed.href;
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

function isUsableImageCandidate(url: unknown, label: string): string | null {
  if (typeof url !== 'string' || !url || NON_FOOD_MEDIA_RE.test(url) || NON_FOOD_MEDIA_RE.test(label)) return null;
  const cleaned = cleanWikimediaUrl(url);
  const safe = sanitizeExternalDishImageUrl(cleaned);
  return safe && /^https:\/\//i.test(safe) ? safe : null;
}

async function fetchJsonSafe<T>(
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal
): Promise<T | null> {
  signal?.throwIfAborted();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    signal?.throwIfAborted();
    return null;
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function searchTheMealDb(
  query: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal
): Promise<DishImageCandidate[]> {
  const clean = query.trim();
  if (!clean || clean.length < 2) return [];

  const fetchMeals = async (term: string) => {
    const data = await fetchJsonSafe<{
      meals?: Array<{ strMeal?: string | null; strMealThumb?: string | null }> | null;
    }>(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
      fetchImpl,
      signal
    );
    return Array.isArray(data?.meals) ? data!.meals : [];
  };

  let meals = await fetchMeals(clean);
  if (meals.length === 0) {
    // TheMealDB search dung substring nen "Spaghetti Carbonara" khong khop "Spaghetti alla Carbonara"; thu tu khoa dac trung nhat.
    const keywords = extractKeywords(clean).sort((a, b) => b.length - a.length);
    if (keywords.length >= 2 && keywords[0].length >= 5) {
      meals = await fetchMeals(keywords[0]);
    }
  }

  const results: DishImageCandidate[] = [];
  for (const meal of meals.slice(0, 6)) {
    if (typeof meal?.strMeal !== 'string') continue;
    const title = meal.strMeal.trim();
    const url = isUsableImageCandidate(meal.strMealThumb || '', title);
    if (!title || !url) continue;
    const score = scoreTitleMatch(clean, title);
    if (score >= 0.45) {
      results.push({ url, source: 'themealdb', title, score: Math.min(1, score + 0.08) });
    }
  }
  return results;
}

interface WikiQueryResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        index?: number;
        thumbnail?: { source?: string; width?: number; height?: number };
      }
    >;
  };
}

async function searchWikipediaImages(
  lang: 'vi' | 'en',
  query: string,
  matchQuery: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal
): Promise<DishImageCandidate[]> {
  const clean = query.trim();
  if (!clean || clean.length < 2) return [];

  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(clean)}&gsrlimit=4&prop=pageimages` +
    `&piprop=thumbnail&pithumbsize=960&format=json&origin=*`;

  const data = await fetchJsonSafe<WikiQueryResponse>(url, fetchImpl, signal);
  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const results: DishImageCandidate[] = [];

  for (const page of pages) {
    if (typeof page?.title !== 'string') continue;
    const title = page.title.trim();
    const thumb = page.thumbnail;
    if (!title || !thumb?.source) continue;
    if (typeof thumb.width === 'number' && thumb.width < 300) continue;
    if (typeof thumb.height === 'number' && thumb.height < 180) continue;

    const safeUrl = isUsableImageCandidate(thumb.source, title);
    if (!safeUrl) continue;

    const baseScore = Math.max(scoreTitleMatch(clean, title), scoreTitleMatch(matchQuery, title));
    if (baseScore >= 0.4) {
      const rankBonus = page.index === 1 ? 0.06 : page.index === 2 ? 0.03 : 0;
      results.push({ url: safeUrl, source: 'wikipedia', title, score: Math.min(1, Number((baseScore + rankBonus).toFixed(3))) });
    }
  }
  return results;
}

interface CommonsQueryResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          width?: number;
          height?: number;
          mime?: string;
        }>;
      }
    >;
  };
}

async function searchWikimediaCommons(
  query: string,
  matchQuery: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal
): Promise<DishImageCandidate[]> {
  const clean = query.trim();
  if (!clean || clean.length < 2) return [];

  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
    `&gsrsearch=${encodeURIComponent(`${clean} filetype:bitmap`)}&gsrlimit=5` +
    `&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=960&format=json&origin=*`;

  const data = await fetchJsonSafe<CommonsQueryResponse>(url, fetchImpl, signal);
  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const results: DishImageCandidate[] = [];

  for (const page of pages) {
    if (typeof page?.title !== 'string') continue;
    const rawTitle = page.title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').trim();
    const info = page.imageinfo?.[0];
    if (!rawTitle || !info) continue;
    if (info.mime && !/^image\/(?:jpeg|jpg|webp|png)$/i.test(info.mime)) continue;
    if (typeof info.width === 'number' && info.width < 400) continue;
    if (typeof info.height === 'number' && info.height < 260) continue;

    const rawUrl = info.thumburl || info.url || '';
    const safeUrl = isUsableImageCandidate(rawUrl, rawTitle);
    if (!safeUrl) continue;

    const score = Math.max(scoreTitleMatch(clean, rawTitle), scoreTitleMatch(matchQuery, rawTitle));
    if (score >= 0.45) {
      results.push({ url: safeUrl, source: 'wikimedia', title: rawTitle, score: Number((score * 0.92).toFixed(3)) });
    }
  }
  return results;
}

interface FoodPost {
  title?: string | { rendered?: string };
  image?: { url?: string };
  _embedded?: { 'wp:featuredmedia'?: {
    source_url?: string;
    media_details?: { sizes?: Record<string, { source_url?: string }> };
  }[] };
}

function decodeBasicHtmlEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;|&#038;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&#8217;|&rsquo;/gi, "'")
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchFoodSite(host: string, query: string, fetchImpl: typeof fetch, signal?: AbortSignal) {
  const bbc = host === 'www.bbcgoodfood.com';
  const q = encodeURIComponent(query);
  const path = bbc
    ? '/api/search-frontend/search?search=' + q + '&tab=recipe&page=1'
    : '/wp-json/wp/v2/posts?search=' + q + '&orderby=relevance&per_page=4&_fields=title,_links,_embedded&_embed=wp:featuredmedia';
  const data = await fetchJsonSafe<FoodPost[] | { searchResults?: { items?: FoodPost[] } }>('https://' + host + path, fetchImpl, signal);
  const posts = Array.isArray(data) ? data : data?.searchResults?.items;
  const hits: DishImageCandidate[] = [];
  if (!Array.isArray(posts)) return hits;
  for (const post of posts.slice(0, 4)) {
    const rawTitle = typeof post?.title === 'string' ? post.title : post?.title?.rendered;
    if (typeof rawTitle !== 'string') continue;
    const title = decodeBasicHtmlEntities(rawTitle);
    const score = scoreTitleMatch(query, title);
    if (score < 0.75) continue;
    const media = post._embedded?.['wp:featuredmedia']?.[0];
    const sizes = media?.media_details?.sizes;
    const raw = bbc ? post.image?.url : sizes?.large?.source_url || sizes?.medium_large?.source_url || media?.source_url;
    const url = typeof raw === 'string' && isUsableImageCandidate(raw, title);
    if (url) hits.push({ url, title, score, source: bbc ? 'bbc' : 'wordpress' });
  }
  return hits;
}

export async function resolveDishImage(raw: string | null | undefined, title: string, options: FindBestDishImageOptions) {
  const safe = typeof raw === 'string' && sanitizeExternalDishImageUrl(raw);
  if (safe) return safe;
  return typeof title === 'string' && title.trim() ? await findBestDishImage(title, options) || '' : '';
}

function setCache(key: string, value: DishImageCandidate[]): void {
  if (resultCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = resultCache.keys().next().value;
    if (firstKey !== undefined) resultCache.delete(firstKey);
  }
  resultCache.set(key, value);
}

/**
 * Tìm ảnh món ăn tự động từ nguồn mở miễn phí không cần API key
 * (TheMealDB -> Wikipedia PageImages -> Wikimedia Commons).
 */
export async function searchDishImages(
  query: string,
  options: SearchDishImagesOptions = {}
): Promise<DishImageCandidate[]> {
  const primary = query.trim();
  const titleEn = (options.titleEn || '').trim();
  const limit = Math.min(8, Math.max(1, options.limit ?? 4));
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const signal = options.signal;
  signal?.throwIfAborted();
  const excludeUrls = options.excludeUrls;

  if (!primary && !titleEn) return [];
  if (typeof fetchImpl !== 'function') return [];

  const filterExcluded = (items: DishImageCandidate[]) =>
    (excludeUrls ? items.filter((item) => !excludeUrls.has(item.url)) : items).slice(0, limit);

  const cacheKey = `${normalizeForMatch(primary)}|${normalizeForMatch(titleEn)}`;
  const useCache = !options.fetchImpl;
  if (useCache && resultCache.has(cacheKey)) {
    const cached = filterExcluded(resultCache.get(cacheKey)!);
    if (cached.length === limit) return cached;
  }

  const collected = new Map<string, DishImageCandidate>();
  const addCandidates = (items: DishImageCandidate[]) => {
    for (const item of items) {
      const prev = collected.get(item.url);
      if (!prev || item.score > prev.score) {
        collected.set(item.url, item);
      }
    }
  };

  const englishQuery = titleEn || (!VIETNAMESE_DIACRITICS_RE.test(primary) ? primary : '');
  const matchAnchor = primary || titleEn;

  // 1. TheMealDB (ảnh món ăn thật 100%, ưu tiên cho tên tiếng Anh hoặc tên quốc tế)
  if (englishQuery) {
    addCandidates(await searchTheMealDb(englishQuery, fetchImpl, signal));
    const topDirect = Array.from(collected.values()).sort((a, b) => b.score - a.score)[0];
    if (limit === 1 && topDirect && topDirect.score >= 0.72 && (!excludeUrls || !excludeUrls.has(topDirect.url))) {
      const list = Array.from(collected.values()).sort((a, b) => b.score - a.score);
      if (useCache) setCache(cacheKey, list);
      return filterExcluded(list);
    }
  }

  const sites: [string, string][] = [];
  if (primary && (!englishQuery || primary !== englishQuery)) {
    sites.push(['beptruong.edu.vn', primary], ['www.savourydays.com', primary]);
  }
  if (englishQuery) {
    // www.vickypham.com chuyển hướng trước khi trả tiêu đề CORS.
    for (const host of ['www.bbcgoodfood.com', 'www.delightfulplate.com', 'vickypham.com', 'www.recipetineats.com', 'thewoksoflife.com']) {
      sites.push([host, englishQuery]);
    }
  }
  for (let i = 0; i < sites.length && filterExcluded([...collected.values()].filter(hit => hit.score >= 0.72)).length < limit; i += 2) {
    const batch = sites.slice(i, i + 2);
    for (const hits of await Promise.all(batch.map(([host, q]) => searchFoodSite(host, q, fetchImpl, signal)))) addCandidates(hits);
  }
  const foodHits = [...collected.values()].sort((a, b) => b.score - a.score);
  const selected = filterExcluded(foodHits);
  if (selected.length === limit && selected.every(hit => hit.score >= (limit === 1 ? 0.75 : 1))) {
    if (useCache) setCache(cacheKey, foodHits);
    return selected;
  }

  // 2. Wikipedia PageImages (song song VI + EN khi cần)
  const wikiTasks: Promise<DishImageCandidate[]>[] = [];
  if (primary && (VIETNAMESE_DIACRITICS_RE.test(primary) || !englishQuery)) {
    wikiTasks.push(searchWikipediaImages('vi', primary, matchAnchor, fetchImpl, signal));
  }
  if (englishQuery) {
    wikiTasks.push(searchWikipediaImages('en', englishQuery, matchAnchor, fetchImpl, signal));
  } else if (primary) {
    wikiTasks.push(searchWikipediaImages('en', primary, matchAnchor, fetchImpl, signal));
  }

  const wikiResults = await Promise.all(wikiTasks);
  for (const batch of wikiResults) addCandidates(batch);

  // 3. Wikimedia Commons (chỉ gọi bổ sung khi chưa đủ số lượng ứng viên đạt chuẩn)
  const currentUsable = filterExcluded(Array.from(collected.values()).sort((a, b) => b.score - a.score));
  if (currentUsable.length < limit) {
    const commonsQuery = englishQuery || primary;
    addCandidates(await searchWikimediaCommons(commonsQuery, matchAnchor, fetchImpl, signal));
  }

  const ranked = Array.from(collected.values()).sort((a, b) => b.score - a.score);
  if (useCache) setCache(cacheKey, ranked);
  return filterExcluded(ranked);
}

/** Trả về 1 URL ảnh món ăn đáng tin cậy nhất cho luồng tự đồng bộ không có người chọn tay. */
export async function findBestDishImage(
  title: string,
  options: FindBestDishImageOptions = {}
): Promise<string | null> {
  const minScore = options.minScore ?? MIN_AUTO_IMAGE_SCORE;
  const candidates = await searchDishImages(title, {
    titleEn: options.titleEn,
    limit: 1,
    signal: options.signal,
    fetchImpl: options.fetchImpl,
    excludeUrls: options.excludeUrls,
  });
  const best = candidates.find((item) => item.score >= minScore);
  return best?.url ?? null;
}
