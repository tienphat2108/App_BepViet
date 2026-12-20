import type {
  DailyMealPlan,
  FoodCategory,
  FoodItem,
  FoodLogByDate,
  FoodLogEntry,
  FoodSource,
  MealSlot,
  Recipe,
  SavedQuickMeal,
} from '../types';
import { LOCAL_FOODS, POPULAR_FOOD_IDS } from '../data/foods';

export type CatalogRow = [
  code: string,
  name: string,
  brand: string,
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number,
  servingGrams: number,
  category: FoodCategory,
  image: string,
];

export interface CatalogPayload {
  provider: string;
  host: string;
  fetchedAt: string;
  license?: string;
  rows: CatalogRow[];
}

export interface FoodSearchOutcome {
  items: FoodItem[];
  liveCount: number;
  catalogCount: number;
  fetchedAt: string | null;
  notice: { vi: string; en: string; tone: 'info' | 'warning' } | null;
}

const CATALOG_KEY = 'bepviet_food_catalog_v1';
const LOG_KEY = 'bepviet_food_log_v1';
const LIVE_HOSTS = ['https://vn.openfoodfacts.org', 'https://world.openfoodfacts.org'];
const LIVE_FIELDS =
  'code,product_name,product_name_vi,brands,nutriments,serving_size,image_front_small_url,categories_tags';
const PAGE_SIZE = 100;
const MAX_SYNC_PAGES = 20;
const LOG_RETENTION_DAYS = 60;

let catalogPromise: Promise<FoodItem[]> | null = null;
let cachedCatalogItems: FoodItem[] | null = null;
let catalogFetchedAt: string | null = null;
let liveFailures = 0;
let liveMutedUntil = 0;

/** Bỏ dấu tiếng Việt để "com ga" vẫn khớp "Cơm gà". */
export function foldVi(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function num(value: unknown): number {
  const parsed = typeof value === 'string' ? Number.parseFloat(value) : (value as number);
  return Number.isFinite(parsed) ? Math.round(parsed * 10) / 10 : 0;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export function parseServingGrams(servingSize: unknown): number {
  if (!servingSize) return 100;
  const match = String(servingSize).match(/(\d+(?:[.,]\d+)?)\s*(g|ml|gr|grams?)\b/i);
  if (!match) return 100;
  const grams = Number.parseFloat(match[1].replace(',', '.'));
  return grams > 0 && grams <= 2000 ? Math.round(grams) : 100;
}

const CATEGORY_TAGS: [FoodCategory, string[]][] = [
  ['gia-vi', ['fats', 'oils', 'vegetable-oils', 'olive-oils', 'condiments', 'sauces', 'hot-sauces', 'soy-sauces', 'fish-sauces', 'spices', 'sugars', 'honeys', 'vinegars', 'salts', 'mayonnaises', 'ketchup', 'plant-based-spreads']],
  ['sua-trung', ['dairies', 'milks', 'milks-liquid-and-powder', 'uht-milks', 'homogenized-milks', 'flavoured-milks', 'chocolate-milks', 'dairy-drinks', 'yogurts', 'fermented-milk-products', 'cheeses', 'eggs', 'milk-powders']],
  ['dam', ['meats', 'poultry', 'chicken', 'pork', 'beef', 'fish', 'fishes', 'seafood', 'sausages', 'hams', 'tofu', 'tempeh', 'plant-based-proteins', 'meat-alternatives']],
  ['trai-cay', ['fruits', 'fresh-fruits', 'dried-fruits', 'citrus', 'berries', 'tropical-fruits']],
  ['rau-cu', ['vegetables', 'potatoes', 'sweet-potatoes', 'salads', 'legumes', 'mushrooms', 'fresh-vegetables', 'frozen-vegetables']],
  ['tinh-bot', ['cereals', 'breakfast-cereals', 'breads', 'baguettes', 'pastas', 'noodles', 'instant-noodles', 'rices', 'flours', 'pizzas', 'sandwiches', 'cereals-and-their-products']],
  ['do-uong', ['beverages', 'waters', 'spring-waters', 'mineral-waters', 'juices', 'fruit-juices', 'sodas', 'soft-drinks', 'carbonated-drinks', 'colas', 'coffees', 'teas', 'beers', 'wines', 'alcoholic-beverages', 'energy-drinks', 'hot-beverages', 'non-alcoholic-beverages', 'sweetened-beverages', 'plant-based-beverages', 'plant-based-milk-alternatives', 'milk-substitutes', 'beverage-preparations', 'instant-beverages', 'fruit-based-beverages']],
  ['an-vat', ['snacks', 'sweet-snacks', 'salty-snacks', 'biscuits', 'biscuits-and-cakes', 'biscuits-and-crackers', 'chips-and-fries', 'crisps', 'chocolates', 'candies', 'confectioneries', 'desserts', 'ice-creams', 'nuts', 'nuts-and-their-products', 'cakes', 'pastries', 'spreads']],
];

const CATEGORY_WORDS: [FoodCategory, RegExp][] = [
  ['gia-vi', /\b(dau an|dầu|nuoc mam|nước mắm|tuong|tương|sot|sốt|duong|đường|mat ong|mật ong|oil|sauce|sugar|honey|butter|bo lat)\b/i],
  ['sua-trung', /\b(sua|sữa|milk|yogurt|yaourt|cheese|pho mai|phô mai|trung|trứng|egg|whey)\b/i],
  ['do-uong', /\b(nuoc|nước|tra|trà|tea|coffee|ca phe|cà phê|bia|beer|ruou|rượu|wine|juice|sinh to|sinh tố|smoothie|soda|drink|water|coca|pepsi|sting|red bull)\b/i],
  ['tinh-bot', /\b(com|cơm|rice|bun|bún|pho|phở|mi|mì|noodle|ramen|banh mi|bánh mì|bread|pasta|spaghetti|yen mach|yến mạch|oat|chao|cháo|xoi|xôi|khoai|potato|flour|bot|bột)\b/i],
  ['dam', /\b(ga|gà|chicken|heo|heo|pork|bo|bò|beef|ca|cá|fish|tom|tôm|shrimp|muc|mực|squid|ngheu|nghêu|clam|thit|thịt|meat|dau hu|đậu hũ|tofu|trung|egg|sausage|gio|giò|cha|chả|nem|spring roll)\b/i],
  ['rau-cu', /\b(rau|spinach|cai|cải|bap cai|bắp cải|bi dao|bí đao|bi do|bí đỏ|ca chua|cà chua|tomato|dua leo|dưa leo|cucumber|carrot|ca rot|cà rốt|salad|canh|soup|nam|nấm|mushroom|dau|đậu|bean)\b/i],
  ['trai-cay', /\b(chuoi|chuối|banana|tao|táo|apple|xoai|xoài|mango|du du|đu đủ|papaya|cam|orange|nho|grape|thanh long|dragon fruit|dua hau|dưa hấu|watermelon|bo|bơ|avocado|fruit|trai cay|trái cây)\b/i],
];

export function inferCategory(tags: string[] = [], name = ''): FoodCategory {
  const localTags = tags.map((tag) => tag.split(':').pop() || tag);
  for (const [category, needles] of CATEGORY_TAGS) {
    if (localTags.some((tag) => needles.includes(tag))) return category;
  }
  for (const [category, pattern] of CATEGORY_WORDS) {
    if (pattern.test(name)) return category;
  }
  return 'an-vat';
}

export function rowToFood(row: CatalogRow): FoodItem {
  const grams = row[8] > 0 ? row[8] : 100;
  return {
    id: `off-${row[0]}`,
    name: row[1],
    brand: row[2] || undefined,
    category: row[9],
    basis: '100g',
    calories: row[3],
    protein: row[4],
    carbs: row[5],
    fat: row[6],
    fiber: row[7],
    servingGrams: grams,
    servingLabelVi: '1 khẩu phần',
    servingLabelEn: '1 serving',
    image: row[10] || undefined,
    source: 'openfoodfacts',
    barcode: row[0],
  };
}

export function foodToRow(food: FoodItem): CatalogRow {
  return [
    food.barcode || food.id.replace(/^off-/, ''),
    food.name,
    food.brand || '',
    food.calories,
    food.protein,
    food.carbs,
    food.fat,
    food.fiber,
    food.servingGrams,
    food.category,
    food.image || '',
  ];
}

function energyPer100g(nutriments: Record<string, unknown>): number {
  const kcal = num(nutriments['energy-kcal_100g']);
  if (kcal > 0) return kcal;
  const kj = num(nutriments['energy_100g']);
  return kj > 0 ? round(kj / 4.184) : 0;
}

export interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_vi?: string;
  brands?: string;
  serving_size?: string;
  image_front_small_url?: string;
  categories_tags?: string[];
  nutriments?: Record<string, unknown>;
}

export function productToFood(product: OffProduct): FoodItem | null {
  const name = (product.product_name_vi || product.product_name || '').trim();
  const nutriments = product.nutriments || {};
  const calories = energyPer100g(nutriments);
  if (!name || !product.code || calories <= 0 || calories > 950) return null;
  const grams = parseServingGrams(product.serving_size);
  return {
    id: `off-${product.code}`,
    name: name.slice(0, 90),
    brand: (product.brands || '').split(',')[0].trim() || undefined,
    category: inferCategory(product.categories_tags, name),
    basis: '100g',
    calories,
    protein: num(nutriments.proteins_100g),
    carbs: num(nutriments.carbohydrates_100g),
    fat: num(nutriments.fat_100g),
    fiber: num(nutriments.fiber_100g),
    servingGrams: grams,
    servingLabelVi: '1 khẩu phần',
    servingLabelEn: '1 serving',
    image: product.image_front_small_url || undefined,
    source: 'openfoodfacts',
    barcode: String(product.code),
  };
}

function readStoredCatalog(): CatalogPayload | null {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatalogPayload;
    return Array.isArray(parsed?.rows) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredCatalog(payload: CatalogPayload): boolean {
  try {
    localStorage.setItem(CATALOG_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // Hết hạn mức localStorage: bỏ ảnh sản phẩm (phần nặng nhất) rồi thử lại.
    try {
      const slim: CatalogPayload = { ...payload, rows: payload.rows.map((row) => [row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8], row[9], ''] as CatalogRow) };
      localStorage.setItem(CATALOG_KEY, JSON.stringify(slim));
      return true;
    } catch {
      return false;
    }
  }
}

async function loadBundledCatalog(): Promise<CatalogPayload | null> {
  try {
    const module = await import('../data/foodCatalog.json');
    return module.default as unknown as CatalogPayload;
  } catch {
    return null;
  }
}

/** Nạp catalogue: bản người dùng vừa đồng bộ đè lên bản đóng gói sẵn trong app. */
export function loadFoodCatalog(): Promise<FoodItem[]> {
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const [bundled, stored] = await Promise.all([loadBundledCatalog(), Promise.resolve(readStoredCatalog())]);
      const merged = new Map<string, FoodItem>();
      for (const row of bundled?.rows || []) merged.set(row[0], rowToFood(row));
      for (const row of stored?.rows || []) merged.set(row[0], rowToFood(row));
      catalogFetchedAt = stored?.fetchedAt || bundled?.fetchedAt || null;
      cachedCatalogItems = [...merged.values()];
      return cachedCatalogItems;
    })();
  }
  return catalogPromise;
}

/** Trả ngay mảng catalogue đã nạp sẵn trong RAM (hoặc null nếu chưa tải xong). */
export function getCachedFoodCatalog(): FoodItem[] | null {
  return cachedCatalogItems;
}

export function getCatalogFetchedAt(): string | null {
  return catalogFetchedAt;
}

export function invalidateCatalogCache(): void {
  catalogPromise = null;
  cachedCatalogItems = null;
}

/** Tra cứu đồng bộ ngay trên bộ nhớ RAM khi catalogue đã sẵn sàng (tránh delay chuyển tab/nhóm). */
export function searchFoodsSync(
  query: string,
  options: {
    limit?: number;
    category?: FoodCategory | 'all';
    source?: FoodSource | 'all';
    extraFoods?: FoodItem[];
  } = {},
): FoodSearchOutcome | null {
  const { limit = 24, category, source = 'all', extraFoods = [] } = options;
  const needsCatalog = source === 'all' || source === 'openfoodfacts';
  if (needsCatalog && !cachedCatalogItems) return null;
  const catalog = cachedCatalogItems ?? [];
  const everything =
    source === 'local'
      ? LOCAL_FOODS
      : source === 'recipe'
        ? extraFoods
        : source === 'openfoodfacts'
          ? catalog
          : [...LOCAL_FOODS, ...catalog, ...extraFoods];
  return {
    items: rankFoods(everything, query, limit, category),
    liveCount: 0,
    catalogCount: catalog.length,
    fetchedAt: catalogFetchedAt,
    notice: null,
  };
}

/**
 * Tra cứu thực phẩm đóng gói theo mã vạch (EAN-13 / EAN-8 / UPC).
 * Ưu tiên tìm tức thì trong kho 591 sản phẩm đóng gói trên máy, sau đó mới hỏi Open Food Facts nếu online.
 */
export async function lookupFoodByBarcode(
  rawCode: string,
  signal?: AbortSignal
): Promise<FoodItem | null> {
  const code = rawCode.replace(/\D/g, '').trim();
  if (code.length < 6) return null;

  const catalog = await loadFoodCatalog();
  const localMatch = catalog.find(
    (item) =>
      item.barcode === code ||
      item.id === `off-${code}` ||
      (item.barcode && item.barcode.replace(/^0+/, '') === code.replace(/^0+/, ''))
  );
  if (localMatch) return localMatch;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const { signal: timedSignal, cancel } = withTimeout(signal, 6000);
  try {
    for (const host of LIVE_HOSTS) {
      const response = await fetch(
        `${host}/api/v2/product/${encodeURIComponent(code)}.json?fields=${encodeURIComponent(LIVE_FIELDS)}`,
        { signal: timedSignal }
      );
      if (!response.ok) continue;
      const payload = (await response.json()) as { status?: number; product?: OffProduct };
      if (payload.status === 1 && payload.product) {
        const parsed = productToFood({ ...payload.product, code: payload.product.code || code });
        if (parsed) return parsed;
      }
    }
  } catch {
    return null;
  } finally {
    cancel();
  }
  return null;
}

function scoreFood(food: FoodItem, foldedQuery: string, tokens: string[]): number {
  const name = foldVi(food.name);
  const nameEn = foldVi(food.nameEn || '');
  const brand = foldVi(food.brand || '');
  let score = 0;
  if (name === foldedQuery) score += 140;
  else if (name.startsWith(foldedQuery)) score += 110;
  else if (name.includes(foldedQuery)) score += 90;
  if (nameEn.includes(foldedQuery)) score += 45;
  if (brand && brand.includes(foldedQuery)) score += 35;
  const haystack = `${name} ${nameEn} ${brand}`;
  const matched = tokens.filter((token) => haystack.includes(token)).length;
  if (tokens.length > 1) {
    if (matched === tokens.length) score += 60;
    else if (matched > 0) score += 20 * matched;
    else return 0;
  } else if (matched === 0) {
    return 0;
  }
  if (food.source === 'local') score += 12;
  if (food.source === 'openfoodfacts') score += 4;
  score -= Math.min(20, Math.max(0, name.length - foldedQuery.length) / 4);
  return score;
}

export function rankFoods(pool: FoodItem[], query: string, limit: number, category?: FoodCategory | 'all'): FoodItem[] {
  const trimmed = query.trim();
  const candidates = category && category !== 'all' ? pool.filter((food) => food.category === category) : pool;
  if (!trimmed) {
    const byId = new Map<string, FoodItem>();
    for (let i = 0; i < candidates.length; i++) byId.set(candidates[i].id, candidates[i]);
    const popular: FoodItem[] = [];
    const popularIds = new Set<string>();
    for (const id of POPULAR_FOOD_IDS) {
      const hit = byId.get(id);
      if (hit) {
        popular.push(hit);
        popularIds.add(id);
      }
    }
    return [...popular, ...candidates.filter((food) => !popularIds.has(food.id))].slice(0, limit);
  }
  const foldedQuery = foldVi(trimmed);
  const tokens = foldedQuery.split(' ').filter(Boolean);
  return candidates
    .map((food) => ({ food, score: scoreFood(food, foldedQuery, tokens) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length)
    .slice(0, limit)
    .map((entry) => entry.food);
}

function withTimeout(signal: AbortSignal | undefined, ms: number): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  if (signal?.aborted) controller.abort();
  return {
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
  };
}

async function fetchJson(url: URL, signal?: AbortSignal, timeoutMs = 9000): Promise<unknown> {
  const guard = withTimeout(signal, timeoutMs);
  try {
    const response = await fetch(url, { signal: guard.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    guard.cancel();
  }
}

function buildSearchUrl(host: string, query: string, pageSize: number): URL {
  const url = new URL('/api/v2/search', host);
  url.searchParams.set('search_terms', query);
  url.searchParams.set('fields', LIVE_FIELDS);
  url.searchParams.set('page_size', String(pageSize));
  return url;
}

/**
 * Tra cứu món ăn: dữ liệu lokal + catalogue Open Food Facts trả về ngay,
 * sau đó gọi API trực tiếp và chỉ nhận kết quả thật sự khớp từ khóa.
 */
export async function searchFoods(
  query: string,
  options: {
    signal?: AbortSignal;
    limit?: number;
    category?: FoodCategory | 'all';
    skipLive?: boolean;
    source?: FoodSource | 'all';
    extraFoods?: FoodItem[];
    onBase?: (outcome: FoodSearchOutcome) => void;
  } = {},
): Promise<FoodSearchOutcome> {
  const { signal, limit = 24, category, skipLive = false, source = 'all', extraFoods = [], onBase } = options;
  const catalog = await loadFoodCatalog();
  const everything = [...LOCAL_FOODS, ...catalog, ...extraFoods];
  const pool = source === 'all' ? everything : everything.filter((food) => food.source === source);
  const base = rankFoods(pool, query, limit, category);
  const outcome: FoodSearchOutcome = {
    items: base,
    liveCount: 0,
    catalogCount: catalog.length,
    fetchedAt: catalogFetchedAt,
    notice: null,
  };

  const trimmed = query.trim();
  const liveAllowed = !skipLive && (source === 'all' || source === 'openfoodfacts');
  if (!liveAllowed || trimmed.length < 2 || Date.now() < liveMutedUntil || signal?.aborted) return outcome;

  // Hiện kết quả đã đồng bộ ngay, không bắt người dùng chờ API sống.
  onBase?.({ ...outcome });

  for (const host of LIVE_HOSTS) {
    try {
      const payload = (await fetchJson(buildSearchUrl(host, trimmed, 24), signal, 6000)) as { products?: OffProduct[] };
      const products = Array.isArray(payload?.products) ? payload.products : [];
      const live = products
        .map(productToFood)
        .filter((food): food is FoodItem => Boolean(food))
        .filter((food) => scoreFood(food, foldVi(trimmed), foldVi(trimmed).split(' ').filter(Boolean)) > 0);

      if (!live.length) {
        // Máy chủ OFF đôi lúc trả danh sách không lọc theo từ khóa -> coi như tạm hỏng.
        liveFailures += 1;
        if (liveFailures >= 2) liveMutedUntil = Date.now() + 10 * 60 * 1000;
        outcome.notice = {
          vi: 'Máy chủ Open Food Facts đang không lọc theo từ khóa. App dùng dữ liệu món Việt đã đồng bộ để tra cứu.',
          en: 'Open Food Facts is not filtering by keyword right now, so the synced catalog is used instead.',
          tone: 'info',
        };
        return outcome;
      }

      liveFailures = 0;
      const seen = new Set(base.map((food) => food.id));
      const merged = [...base];
      for (const food of live) {
        if (!seen.has(food.id)) {
          seen.add(food.id);
          merged.push(food);
        }
      }
      outcome.items = rankFoods(merged, trimmed, limit, category);
      outcome.liveCount = live.length;
      return outcome;
    } catch (error) {
      if (signal?.aborted) return outcome;
      const isLastHost = host === LIVE_HOSTS[LIVE_HOSTS.length - 1];
      if (isLastHost) {
        liveFailures += 1;
        if (liveFailures >= 2) liveMutedUntil = Date.now() + 10 * 60 * 1000;
        outcome.notice = {
          vi: 'Không tải thêm được danh sách thực phẩm (mất mạng hoặc kết nối chậm). Vẫn tra cứu được dữ liệu đã lưu.',
          en: 'Could not load more foods right now (offline or busy). Saved items still work.',
          tone: 'warning',
        };
      }
      void error;
    }
  }
  return outcome;
}

export interface SyncProgress {
  page: number;
  pages: number;
  count: number;
  done: boolean;
  error?: string;
}

/** Đồng bộ trực tiếp từ Open Food Facts VN, lưu vào máy để lần sau tra cứu offline. */
export async function syncFoodCatalog(
  onProgress?: (progress: SyncProgress) => void,
  signal?: AbortSignal,
): Promise<{ count: number; fetchedAt: string }> {
  let host = LIVE_HOSTS[0];
  let first: { count?: number; products?: OffProduct[] } | null = null;

  for (const candidate of LIVE_HOSTS) {
    try {
      const url = new URL('/api/v2/search', candidate);
      url.searchParams.set('fields', LIVE_FIELDS);
      url.searchParams.set('page_size', String(PAGE_SIZE));
      url.searchParams.set('page', '1');
      url.searchParams.set('countries_tags_en', 'en:vietnam');
      const payload = (await fetchJson(url, signal, 20000)) as { count?: number; products?: OffProduct[] };
      if (!Array.isArray(payload?.products)) throw new Error('payload');
      first = payload;
      host = candidate;
      break;
    } catch {
      if (signal?.aborted) throw new Error('aborted');
    }
  }
  if (!first) throw new Error('Không kết nối được Open Food Facts.');

  const rows = new Map<string, CatalogRow>();
  const collect = (products: OffProduct[]) => {
    for (const product of products) {
      const food = productToFood(product);
      if (food) rows.set(food.barcode!, foodToRow(food));
    }
  };
  collect(first.products || []);

  const total = Number(first.count) || rows.size;
  const pages = Math.max(1, Math.min(MAX_SYNC_PAGES, Math.ceil(total / PAGE_SIZE)));
  onProgress?.({ page: 1, pages, count: rows.size, done: pages === 1 });

  for (let page = 2; page <= pages; page += 1) {
    if (signal?.aborted) break;
    const url = new URL('/api/v2/search', host);
    url.searchParams.set('fields', LIVE_FIELDS);
    url.searchParams.set('page_size', String(PAGE_SIZE));
    url.searchParams.set('page', String(page));
    url.searchParams.set('countries_tags_en', 'en:vietnam');
    try {
      const payload = (await fetchJson(url, signal, 20000)) as { products?: OffProduct[] };
      collect(payload.products || []);
    } catch {
      // Trang lỗi thì bỏ qua, phần đã tải vẫn dùng được.
    }
    onProgress?.({ page, pages, count: rows.size, done: page === pages });
  }

  if (!rows.size) throw new Error('API không trả sản phẩm hợp lệ nào.');

  const fetchedAt = new Date().toISOString();
  writeStoredCatalog({ provider: 'openfoodfacts', host, fetchedAt, license: 'ODbL 1.0', rows: [...rows.values()] });
  catalogFetchedAt = fetchedAt;
  invalidateCatalogCache();
  await loadFoodCatalog();
  liveFailures = 0;
  liveMutedUntil = 0;
  return { count: rows.size, fetchedAt };
}

export function resetLiveSearchMute(): void {
  liveFailures = 0;
  liveMutedUntil = 0;
}

export function isLiveSearchMuted(): boolean {
  return Date.now() < liveMutedUntil;
}

export function scaleNutrients(food: FoodItem, amount: number) {
  const factor = food.basis === '100g' ? amount / 100 : amount;
  return {
    calories: Math.round(food.calories * factor),
    protein: round(food.protein * factor),
    carbs: round(food.carbs * factor),
    fat: round(food.fat * factor),
    fiber: round(food.fiber * factor),
  };
}

export function defaultAmount(food: FoodItem): number {
  return food.basis === '100g' ? food.servingGrams || 100 : 1;
}

export function guessMealSlotByHour(now: Date = new Date()): MealSlot {
  const hour = now.getHours();
  if (hour < 11) return 'sang';
  if (hour < 15) return 'trua';
  if (hour < 21) return 'toi';
  return 'phu';
}

/**
 * Xác định đúng bữa ăn (sáng/trưa/tối/phụ) cho một công thức khi ghi nhật ký calo:
 * ưu tiên vị trí món trong Thực đơn hôm nay, sau đó tới loại bữa của món, cuối cùng mới theo giờ hiện tại.
 */
export function resolveMealSlotForRecipe(
  recipe: Pick<Recipe, 'id' | 'category' | 'mealTime'>,
  mealPlan?: DailyMealPlan,
  now: Date = new Date(),
): MealSlot {
  if (mealPlan) {
    const inBreakfast = mealPlan.breakfast?.id === recipe.id;
    const inLunch =
      mealPlan.lunch.man?.id === recipe.id ||
      mealPlan.lunch.canh?.id === recipe.id ||
      mealPlan.lunch.xao?.id === recipe.id;
    const inDinner =
      mealPlan.dinner.man?.id === recipe.id ||
      mealPlan.dinner.canh?.id === recipe.id ||
      mealPlan.dinner.xao?.id === recipe.id;

    if (inBreakfast && !inLunch && !inDinner) return 'sang';
    if (inLunch && !inBreakfast && !inDinner) return 'trua';
    if (inDinner && !inBreakfast && !inLunch) return 'toi';
    if (inBreakfast || inLunch || inDinner) {
      const hour = now.getHours();
      if (inBreakfast && hour < 11) return 'sang';
      if (inLunch && hour < 15) return 'trua';
      if (inDinner) return 'toi';
      if (inLunch) return 'trua';
      return 'sang';
    }
  }

  if (recipe.category === 'sang' || recipe.mealTime === 'sang') return 'sang';
  if (recipe.category === 'trang_mieng') return 'phu';
  if (recipe.mealTime === 'trua') return 'trua';
  if (recipe.mealTime === 'toi') return 'toi';

  return guessMealSlotByHour(now);
}

export function createLogEntry(food: FoodItem, amount: number, meal: MealSlot): FoodLogEntry {
  const nutrients = scaleNutrients(food, amount);
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    foodId: food.id,
    name: food.name,
    nameEn: food.nameEn,
    meal,
    amount: round(amount),
    unit: food.basis === '100g' ? 'g' : 'serving',
    ...nutrients,
    loggedAt: new Date().toISOString(),
    source: food.source,
    image: food.image,
  };
}

export function estimateRecipeFiberGrams(recipe: Recipe): number {
  const vegCount = (recipe.ingredients || []).filter((i) => i.aisle === 'vegetable').length;
  const base =
    recipe.category === 'xao' || recipe.category === 'chay'
      ? 4.5
      : recipe.category === 'canh'
        ? 3.2
        : recipe.category === 'trang_mieng'
          ? 2.5
          : 1.5;
  return Math.round((base + Math.min(5, vegCount * 0.8)) * 10) / 10;
}

export function recipeToFoodItem(recipe: Recipe): FoodItem {
  return {
    id: `recipe-${recipe.id}`,
    name: recipe.title,
    nameEn: recipe.titleEn,
    category: recipe.category === 'sang' ? 'tinh-bot' : recipe.category === 'canh' || recipe.category === 'xao' ? 'rau-cu' : 'dam',
    basis: 'serving',
    calories: recipe.calories || 0,
    protein: recipe.protein || 0,
    carbs: recipe.carbs || 0,
    fat: recipe.fat || 0,
    fiber: estimateRecipeFiberGrams(recipe),
    servingGrams: 0,
    servingLabelVi: '1 phần ăn',
    servingLabelEn: '1 serving',
    image: recipe.image,
    source: 'recipe',
  };
}

export const QUICK_MEALS_KEY = 'bepviet_quick_meals_v1';

export function loadQuickMeals(): SavedQuickMeal[] {
  try {
    const raw = localStorage.getItem(QUICK_MEALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuickMeals(meals: SavedQuickMeal[]): void {
  try {
    localStorage.setItem(QUICK_MEALS_KEY, JSON.stringify(meals.slice(0, 24)));
  } catch {
    // Bo qua neu bo nho day
  }
}

export function updateLogEntryAmount(
  entry: FoodLogEntry,
  nextAmount: number,
  nextMeal: MealSlot
): FoodLogEntry {
  const safeAmount = Math.max(0.25, Math.round(nextAmount * 10) / 10);
  const ratio = entry.amount > 0 ? safeAmount / entry.amount : 1;
  return {
    ...entry,
    meal: nextMeal,
    amount: safeAmount,
    calories: Math.round(entry.calories * ratio),
    protein: Math.round(entry.protein * ratio * 10) / 10,
    carbs: Math.round(entry.carbs * ratio * 10) / 10,
    fat: Math.round(entry.fat * ratio * 10) / 10,
    fiber: Math.round(entry.fiber * ratio * 10) / 10,
  };
}

export function dateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function loadFoodLog(): FoodLogByDate {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as FoodLogByDate;
    if (!parsed || typeof parsed !== 'object') return {};
    const cutoff = dateKey(new Date(Date.now() - LOG_RETENTION_DAYS * 86400000));
    const pruned: FoodLogByDate = {};
    for (const [key, entries] of Object.entries(parsed)) {
      if (key >= cutoff && Array.isArray(entries)) pruned[key] = entries;
    }
    return pruned;
  } catch {
    return {};
  }
}

export const FOOD_LOG_UPDATED_EVENT = 'bepviet:food-log-updated';

export function saveFoodLog(log: FoodLogByDate): void {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(FOOD_LOG_UPDATED_EVENT));
    }
  } catch (error) {
    console.warn('Không lưu được nhật ký ăn uống', error);
  }
}

/** Trả về tổng năng lượng và số món người dùng đã thực sự ghi nhật ký hôm nay. */
export function getTodayLoggedIntake(now: Date = new Date()): { calories: number; count: number } {
  const entries = loadFoodLog()[dateKey(now)] || [];
  if (entries.length === 0) return { calories: 0, count: 0 };
  return { calories: summarizeDay(entries).calories, count: entries.length };
}

export interface DaySummary {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  byMeal: Record<MealSlot, { calories: number; count: number }>;
}

export function summarizeDay(entries: FoodLogEntry[]): DaySummary {
  const summary: DaySummary = {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    byMeal: {
      sang: { calories: 0, count: 0 },
      trua: { calories: 0, count: 0 },
      toi: { calories: 0, count: 0 },
      phu: { calories: 0, count: 0 },
    },
  };
  for (const entry of entries) {
    summary.calories += entry.calories;
    summary.protein += entry.protein;
    summary.carbs += entry.carbs;
    summary.fat += entry.fat;
    summary.fiber += entry.fiber;
    const meal = summary.byMeal[entry.meal] || summary.byMeal.phu;
    meal.calories += entry.calories;
    meal.count += 1;
  }
  summary.protein = round(summary.protein);
  summary.carbs = round(summary.carbs);
  summary.fat = round(summary.fat);
  summary.fiber = round(summary.fiber);
  return summary;
}