import { CookingStep, CuisineZone, Ingredient, Recipe, RecipeCategory } from '../types';
import { COUNTRIES } from '../data/countries';

/**
 * Daily world-dish sync.
 *
 * Source: TheMealDB (https://www.themealdb.com/api.php) - free public recipe API,
 * no signup required for the test key "1". The API sends CORS headers, so the
 * browser can call it directly (this project has no backend).
 *
 * Endpoints used (all free / official):
 *  - /v1/1/list.php?a=list     → every cuisine area ("Japanese", "Canadian", ...)
 *  - /v1/1/filter.php?a=Area   → light list of dishes for one area
 *  - /v1/1/lookup.php?i=ID     → full recipe for one dish
 *  - /v1/1/random.php          → fallback: one full random dish
 *  - /v2/1/latest.php          → newest additions (undocumented on the free key;
 *                                returns a single item, so it is used best-effort)
 */

const API_V1 = 'https://www.themealdb.com/api/json/v1';
const API_V2 = 'https://www.themealdb.com/api/json/v2';
const TEST_KEY = '1';

export const DAILY_DISH_LIMIT = 3;

export interface DishSyncState {
  lastRunDate: string | null;
  lastRunAt: string | null;
  lastStatus: 'idle' | 'success' | 'up-to-date' | 'error';
  lastAddedCount: number;
  lastError?: string;
}

export const EMPTY_DISH_SYNC_STATE: DishSyncState = {
  lastRunDate: null,
  lastRunAt: null,
  lastStatus: 'idle',
  lastAddedCount: 0,
};

export interface DishSyncResult {
  added: Recipe[];
  skippedDuplicates: number;
  attempted: number;
  error?: string;
}

export function todayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface MealDbMeal {
  idMeal: string;
  strMeal: string;
  strCategory?: string | null;
  strArea?: string | null;
  strCountry?: string | null;
  strInstructions?: string | null;
  strMealThumb?: string | null;
  strTags?: string | null;
  [key: string]: string | null | undefined;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

/** Lowercase, accent-free form used to detect dishes already in the catalog. */
export function normalizeDishName(name: string | undefined | null): string {
  if (!name) return '';
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function simpleHash(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 100000;
  }
  return hash;
}

function pickRandom<T>(items: T[]): T | null {
  if (!items.length) return null;
  return items[Math.floor(Math.random() * items.length)];
}

interface AreaInfo {
  code: string;
  vi: string;
  zone: CuisineZone;
}

/** TheMealDB `strArea` → ISO country code, Vietnamese label and cuisine zone. */
const AREA_INFO: Record<string, AreaInfo> = {
  american: { code: 'US', vi: 'Mỹ (USA)', zone: 'americas' },
  argentinian: { code: 'AR', vi: 'Argentina', zone: 'americas' },
  australian: { code: 'AU', vi: 'Úc', zone: 'western' },
  austrian: { code: 'AT', vi: 'Áo', zone: 'western' },
  belgian: { code: 'BE', vi: 'Bỉ', zone: 'western' },
  brazilian: { code: 'BR', vi: 'Brazil', zone: 'americas' },
  british: { code: 'GB', vi: 'Anh (UK)', zone: 'western' },
  canadian: { code: 'CA', vi: 'Canada', zone: 'americas' },
  caribbean: { code: 'JM', vi: 'Caribe', zone: 'americas' },
  chinese: { code: 'CN', vi: 'Trung Quốc', zone: 'asia_east' },
  colombian: { code: 'CO', vi: 'Colombia', zone: 'americas' },
  croatian: { code: 'HR', vi: 'Croatia', zone: 'western' },
  cuban: { code: 'CU', vi: 'Cuba', zone: 'americas' },
  czech: { code: 'CZ', vi: 'Séc', zone: 'western' },
  danish: { code: 'DK', vi: 'Đan Mạch', zone: 'western' },
  dutch: { code: 'NL', vi: 'Hà Lan', zone: 'western' },
  egyptian: { code: 'EG', vi: 'Ai Cập', zone: 'all' },
  filipino: { code: 'PH', vi: 'Philippines', zone: 'asia_southeast' },
  finnish: { code: 'FI', vi: 'Phần Lan', zone: 'western' },
  french: { code: 'FR', vi: 'Pháp (France)', zone: 'western' },
  german: { code: 'DE', vi: 'Đức', zone: 'western' },
  greek: { code: 'GR', vi: 'Hy Lạp', zone: 'western' },
  hungarian: { code: 'HU', vi: 'Hungary', zone: 'western' },
  indian: { code: 'IN', vi: 'Ấn Độ', zone: 'south_asia' },
  indonesian: { code: 'ID', vi: 'Indonesia', zone: 'asia_southeast' },
  irish: { code: 'IE', vi: 'Ireland', zone: 'western' },
  israeli: { code: 'IL', vi: 'Israel', zone: 'all' },
  italian: { code: 'IT', vi: 'Ý (Italy)', zone: 'western' },
  jamaican: { code: 'JM', vi: 'Jamaica', zone: 'americas' },
  japanese: { code: 'JP', vi: 'Nhật Bản', zone: 'asia_east' },
  kenyan: { code: 'KE', vi: 'Kenya', zone: 'all' },
  korean: { code: 'KR', vi: 'Hàn Quốc', zone: 'asia_east' },
  malaysian: { code: 'MY', vi: 'Malaysia', zone: 'asia_southeast' },
  mexican: { code: 'MX', vi: 'Mexico', zone: 'americas' },
  moroccan: { code: 'MA', vi: 'Maroc', zone: 'all' },
  norwegian: { code: 'NO', vi: 'Na Uy', zone: 'western' },
  pakistani: { code: 'PK', vi: 'Pakistan', zone: 'south_asia' },
  peruvian: { code: 'PE', vi: 'Peru', zone: 'americas' },
  polish: { code: 'PL', vi: 'Ba Lan', zone: 'western' },
  portuguese: { code: 'PT', vi: 'Bồ Đào Nha', zone: 'western' },
  romanian: { code: 'RO', vi: 'Romania', zone: 'western' },
  russian: { code: 'RU', vi: 'Nga', zone: 'western' },
  serbian: { code: 'RS', vi: 'Serbia', zone: 'western' },
  slovakian: { code: 'SK', vi: 'Slovakia', zone: 'western' },
  spanish: { code: 'ES', vi: 'Tây Ban Nha', zone: 'western' },
  swedish: { code: 'SE', vi: 'Thụy Điển', zone: 'western' },
  swiss: { code: 'CH', vi: 'Thụy Sĩ', zone: 'western' },
  thai: { code: 'TH', vi: 'Thái Lan', zone: 'asia_southeast' },
  tunisian: { code: 'TN', vi: 'Tunisia', zone: 'all' },
  turkish: { code: 'TR', vi: 'Thổ Nhĩ Kỳ', zone: 'all' },
  ukrainian: { code: 'UA', vi: 'Ukraine', zone: 'western' },
  uruguayan: { code: 'UY', vi: 'Uruguay', zone: 'americas' },
  venezuelan: { code: 'VE', vi: 'Venezuela', zone: 'americas' },
  vietnamese: { code: 'VN', vi: 'Việt Nam', zone: 'vietnam' },
};

/** `strCountry` is a country name while `strArea` is an adjective: map the common ones back. */
const COUNTRY_ALIASES: Record<string, string> = {
  argentina: 'argentinian',
  australia: 'australian',
  austria: 'austrian',
  belgium: 'belgian',
  brazil: 'brazilian',
  canada: 'canadian',
  china: 'chinese',
  colombia: 'colombian',
  croatia: 'croatian',
  cuba: 'cuban',
  'czech republic': 'czech',
  denmark: 'danish',
  egypt: 'egyptian',
  finland: 'finnish',
  france: 'french',
  germany: 'german',
  greece: 'greek',
  hungary: 'hungarian',
  india: 'indian',
  indonesia: 'indonesian',
  ireland: 'irish',
  israel: 'israeli',
  italy: 'italian',
  jamaica: 'jamaican',
  japan: 'japanese',
  kenya: 'kenyan',
  malaysia: 'malaysian',
  mexico: 'mexican',
  morocco: 'moroccan',
  netherlands: 'dutch',
  norway: 'norwegian',
  pakistan: 'pakistani',
  peru: 'peruvian',
  philippines: 'filipino',
  poland: 'polish',
  portugal: 'portuguese',
  romania: 'romanian',
  russia: 'russian',
  serbia: 'serbian',
  slovakia: 'slovakian',
  spain: 'spanish',
  sweden: 'swedish',
  switzerland: 'swiss',
  thailand: 'thai',
  tunisia: 'tunisian',
  turkey: 'turkish',
  ukraine: 'ukrainian',
  'united kingdom': 'british',
  'united states': 'american',
  uruguay: 'uruguayan',
  venezuela: 'venezuelan',
  vietnam: 'vietnamese',
};

function resolveCountry(meal: MealDbMeal): { label: string; code: string; zone: CuisineZone } {
  const areaKey = normalizeDishName(meal.strArea || '');
  const countryKey = normalizeDishName(meal.strCountry || '');
  const info = AREA_INFO[areaKey] || AREA_INFO[COUNTRY_ALIASES[countryKey] || ''];
  const known = info ? COUNTRIES.find((c) => c.code === info.code) : undefined;
  const label = known?.name || info?.vi || meal.strCountry || meal.strArea || 'Quốc tế';
  return {
    label,
    code: known?.code || info?.code || '',
    zone: known?.cuisineZone || info?.zone || 'all',
  };
}

const CATEGORY_MAP: Record<string, { category: RecipeCategory; labelVi: string; labelEn: string }> = {
  dessert: { category: 'trang_mieng', labelVi: 'món tráng miệng', labelEn: 'dessert' },
  breakfast: { category: 'sang', labelVi: 'món ăn sáng', labelEn: 'breakfast' },
  starter: { category: 'chay', labelVi: 'món khai vị', labelEn: 'starter' },
  side: { category: 'chay', labelVi: 'món ăn kèm', labelEn: 'side dish' },
  vegetarian: { category: 'chay', labelVi: 'món chay', labelEn: 'vegetarian dish' },
  vegan: { category: 'chay', labelVi: 'món thuần chay', labelEn: 'vegan dish' },
  beef: { category: 'man', labelVi: 'món bò', labelEn: 'beef dish' },
  chicken: { category: 'man', labelVi: 'món gà', labelEn: 'chicken dish' },
  pork: { category: 'man', labelVi: 'món heo', labelEn: 'pork dish' },
  lamb: { category: 'man', labelVi: 'món cừu', labelEn: 'lamb dish' },
  goat: { category: 'man', labelVi: 'món dê', labelEn: 'goat dish' },
  seafood: { category: 'man', labelVi: 'món hải sản', labelEn: 'seafood dish' },
  pasta: { category: 'man', labelVi: 'món mì', labelEn: 'pasta dish' },
  misc: { category: 'man', labelVi: 'món tổng hợp', labelEn: 'dish' },
};

function resolveCategory(meal: MealDbMeal) {
  const key = normalizeDishName(meal.strCategory || '');
  return CATEGORY_MAP[key] || { category: 'man' as RecipeCategory, labelVi: 'món ăn', labelEn: 'dish' };
}

/** Rough nutrition profile per category (the API has no nutrition data). */
function estimateNutrition(category: RecipeCategory, seed: number) {
  const base: Record<RecipeCategory, { calories: number; protein: number; carbs: number; fat: number }> = {
    man: { calories: 470, protein: 31, carbs: 18, fat: 27 },
    canh: { calories: 210, protein: 14, carbs: 16, fat: 9 },
    xao: { calories: 360, protein: 19, carbs: 22, fat: 20 },
    chay: { calories: 300, protein: 12, carbs: 34, fat: 12 },
    sang: { calories: 340, protein: 15, carbs: 40, fat: 13 },
    trang_mieng: { calories: 345, protein: 6, carbs: 48, fat: 15 },
  };
  const profile = base[category] || base.man;
  const jitter = (seed % 7) * 8;
  return {
    calories: profile.calories + jitter,
    protein: profile.protein + (seed % 3),
    carbs: profile.carbs + (seed % 5),
    fat: profile.fat + (seed % 2),
  };
}

function classifyAisle(name: string): Ingredient['aisle'] {
  const value = normalizeDishName(name);
  const has = (words: string[]) => words.some((word) => value.includes(word));

  if (has(['fish', 'prawn', 'shrimp', 'squid', 'crab', 'mussel', 'clam', 'oyster', 'salmon', 'tuna', 'anchov', 'cod', 'seafood', 'scallop', 'octopus'])) {
    return 'seafood';
  }
  if (has(['beef', 'pork', 'chicken', 'lamb', 'bacon', 'sausage', 'ham', 'turkey', 'duck', 'goat', 'mince', 'liver', 'ribs', 'oxtail', 'veal', 'meat', 'chorizo', 'prosciutto', 'pancetta'])) {
    return 'meat';
  }
  if (has(['salt', 'sugar', 'sauce', 'oil', 'vinegar', 'spice', 'powder', 'cumin', 'paprika', 'cinnamon', 'oregano', 'honey', 'syrup', 'extract', 'yeast', 'stock', 'paste', 'mustard', 'mayonnaise', 'ketchup', 'vanilla', 'pepper', 'chilli', 'chili', 'cardamom', 'turmeric', 'coriander', 'saffron', 'sesame', 'baking', 'water'])) {
    return 'spice';
  }
  if (has(['flour', 'rice', 'pasta', 'noodle', 'bread', 'milk', 'cream', 'butter', 'cheese', 'egg', 'coconut', 'can', 'tin', 'bean', 'lentil', 'couscous', 'oat', 'chocolate', 'biscuit', 'yoghurt', 'yogurt', 'gelatin', 'wine', 'juice'])) {
    return 'pantry';
  }
  return 'vegetable';
}

function buildIngredients(meal: MealDbMeal): Ingredient[] {
  const ingredients: Ingredient[] = [];
  for (let i = 1; i <= 20; i += 1) {
    const rawName = meal[`strIngredient${i}`];
    const rawMeasure = meal[`strMeasure${i}`];
    const name = (rawName || '').trim();
    if (!name) continue;
    ingredients.push({
      name: name.replace(/\s+/g, ' '),
      amount: (rawMeasure || '').trim(),
      unit: '',
      aisle: classifyAisle(name) as Ingredient['aisle'],
    });
  }
  return ingredients;
}

function stripStepNumbering(line: string): string {
  return line
    .replace(/^\s*(?:step\s*\d+\s*[:.)-]?|\d{1,2}\s*[.)-])\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSteps(meal: MealDbMeal): CookingStep[] {
  const raw = (meal.strInstructions || '').replace(/\r/g, '');
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const line of lines) {
    const stripped = stripStepNumbering(line);
    if (!stripped) continue;
    // Very long paragraphs are split on sentence boundaries so the cooking mode stays readable.
    if (stripped.length > 320) {
      chunks.push(...stripped.split(/(?<=\.)\s+(?=[A-Z])/).map((part) => part.trim()).filter(Boolean));
    } else {
      chunks.push(stripped);
    }
  }

  // Some entries repeat (part of) the dish name as a title line before the actual steps.
  if (chunks.length > 1) {
    const dishWords = normalizeDishName(meal.strMeal).split(' ');
    const firstWords = normalizeDishName(chunks[0]).split(' ');
    const isTitleLine = firstWords.length <= 4 && firstWords.every((word) => dishWords.includes(word));
    if (isTitleLine) chunks.shift();
  }

  if (!chunks.length) {
    chunks.push('Xem hướng dẫn chi tiết tại nguồn TheMealDB.');
  }

  return chunks.map((instruction, index) => ({
    stepNumber: index + 1,
    instruction,
    instructionEn: instruction,
  }));
}

export function buildRecipeFromMeal(meal: MealDbMeal, addedAt = new Date().toISOString()): Recipe {
  const seed = simpleHash(meal.idMeal);
  const country = resolveCountry(meal);
  const { category, labelVi, labelEn } = resolveCategory(meal);
  const nutrition = estimateNutrition(category, seed);
  const steps = buildSteps(meal);
  const difficulty: Recipe['difficulty'] = steps.length <= 3 ? 'easy' : steps.length <= 7 ? 'medium' : 'hard';
  const mealTime: Recipe['mealTime'] = category === 'sang' ? 'sang' : category === 'trang_mieng' ? 'all' : 'trua';
  const prepTimeMinutes = 10 + (seed % 15);
  const cookTimeMinutes = 20 + (seed % 30);
  const sourceTags = (meal.strTags || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  return {
    id: `world-${meal.idMeal}`,
    title: meal.strMeal,
    titleEn: meal.strMeal,
    description: `${meal.strMeal} là ${labelVi} đặc trưng của ẩm thực ${country.label}, được cập nhật tự động từ cơ sở dữ liệu TheMealDB. Nguyên liệu và hướng dẫn giữ nguyên bản tiếng Anh từ nguồn.`,
    descriptionEn: `${meal.strMeal} is a classic ${labelEn} from ${meal.strCountry || meal.strArea || country.label}. Auto-imported from TheMealDB; instructions are kept in the original English.`,
    category,
    mealTime,
    prepTimeMinutes,
    cookTimeMinutes,
    servings: 4,
    calories: nutrition.calories,
    protein: nutrition.protein,
    carbs: nutrition.carbs,
    fat: nutrition.fat,
    difficulty,
    region: 'all',
    country: country.label,
    countryCode: country.code || undefined,
    cuisineZone: country.zone,
    image: meal.strMealThumb || '',
    ingredients: buildIngredients(meal),
    steps,
    author: {
      name: 'Bếp Việt Quốc Tế',
      avatar: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=120&q=80',
      isVerified: true,
      badgeTitle: 'Cập nhật tự động',
    },
    likesCount: 40 + (seed % 400),
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: ['Quốc tế', country.label, ...sourceTags, 'TheMealDB'],
    source: {
      provider: 'themealdb',
      id: meal.idMeal,
      url: `https://www.themealdb.com/meal/${meal.idMeal}`,
      addedAt,
    },
  };
}

async function fetchDishesByArea(area: string): Promise<{ idMeal: string; strMeal: string }[]> {
  const data = await getJson<{ meals: { idMeal: string; strMeal: string }[] | null }>(
    `${API_V1}/${TEST_KEY}/filter.php?a=${encodeURIComponent(area)}`
  );
  return Array.isArray(data?.meals) ? data!.meals : [];
}

async function fetchAreas(): Promise<string[]> {
  const data = await getJson<{ meals: { strArea: string }[] | null }>(`${API_V1}/${TEST_KEY}/list.php?a=list`);
  return (data?.meals || []).map((item) => item.strArea).filter(Boolean);
}

async function lookupMeal(id: string): Promise<MealDbMeal | null> {
  const data = await getJson<{ meals: MealDbMeal[] | null }>(`${API_V1}/${TEST_KEY}/lookup.php?i=${encodeURIComponent(id)}`);
  return Array.isArray(data?.meals) && data!.meals.length ? data!.meals[0] : null;
}

async function fetchRandomMeal(): Promise<MealDbMeal | null> {
  const data = await getJson<{ meals: MealDbMeal[] | null }>(`${API_V1}/${TEST_KEY}/random.php`);
  return Array.isArray(data?.meals) && data!.meals.length ? data!.meals[0] : null;
}

async function fetchLatestMeals(): Promise<MealDbMeal[]> {
  // Not part of the free tier contract: returns 1 item with the test key, more for supporters.
  const data = await getJson<{ meals: MealDbMeal[] | null }>(`${API_V2}/${TEST_KEY}/latest.php`);
  return Array.isArray(data?.meals) ? data!.meals.filter((meal) => meal && meal.idMeal) : [];
}

/**
 * Collects up to `limit` dishes that are not in `existing`, blending:
 * 1. the newest additions on TheMealDB,
 * 2. cuisines the catalog does not cover yet,
 * 3. random dishes as a fallback.
 */
export async function fetchNewWorldDishes(
  existing: Recipe[],
  limit: number = DAILY_DISH_LIMIT
): Promise<DishSyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { added: [], skippedDuplicates: 0, attempted: 0, error: 'offline' };
  }

  const knownNames = new Set<string>();
  existing.forEach((recipe) => {
    knownNames.add(normalizeDishName(recipe.title));
    knownNames.add(normalizeDishName(recipe.titleEn));
  });
  const knownCountries = new Set(existing.map((recipe) => recipe.countryCode).filter(Boolean) as string[]);

  const picked: MealDbMeal[] = [];
  const seenIds = new Set<string>();
  let skippedDuplicates = 0;
  let attempted = 0;

  const accept = (meal: MealDbMeal | null): boolean => {
    if (!meal || !meal.idMeal || !meal.strMeal) return false;
    attempted += 1;
    const key = normalizeDishName(meal.strMeal);
    if (seenIds.has(meal.idMeal) || knownNames.has(key)) {
      skippedDuplicates += 1;
      return false;
    }
    seenIds.add(meal.idMeal);
    knownNames.add(key);
    picked.push(meal);
    return true;
  };

  // 1. Newest dishes worldwide.
  if (picked.length < limit) {
    const latest = await fetchLatestMeals();
    for (const meal of latest) {
      if (picked.length >= limit) break;
      accept(meal);
    }
  }

  // 2. Cuisines this catalog has never covered.
  if (picked.length < limit) {
    const areas = await fetchAreas();
    const unexplored = areas.filter((area) => {
      const info = AREA_INFO[normalizeDishName(area)];
      return info ? !knownCountries.has(info.code) : true;
    });
    // Shuffle so the same cuisines are not always tried first.
    unexplored.sort(() => Math.random() - 0.5);

    for (const area of unexplored.slice(0, 8)) {
      if (picked.length >= limit) break;
      const dishes = await fetchDishesByArea(area);
      if (!dishes.length) continue;
      const candidate = pickRandom(dishes);
      if (!candidate) continue;
      if (knownNames.has(normalizeDishName(candidate.strMeal))) {
        skippedDuplicates += 1;
        continue;
      }
      const meal = await lookupMeal(candidate.idMeal);
      accept(meal);
    }
  }

  // 3. Random fallback.
  let guard = 0;
  while (picked.length < limit && guard < limit * 3) {
    guard += 1;
    const meal = await fetchRandomMeal();
    if (!meal) break;
    accept(meal);
  }

  if (!picked.length) {
    return { added: [], skippedDuplicates, attempted, error: attempted ? 'no-new-dishes' : 'network' };
  }

  const addedAt = new Date().toISOString();
  return {
    added: picked.map((meal) => buildRecipeFromMeal(meal, addedAt)),
    skippedDuplicates,
    attempted,
  };
}
