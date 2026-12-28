import { CookingStep, CuisineZone, Ingredient, Recipe, RecipeCategory } from '../types';
import { sanitizeExternalDishImageUrl } from '../assets/images';
import { COUNTRIES } from '../data/countries';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { localizeRecipe } from '../utils/recipeLocalization';
import { translateRecipesToVietnamese } from './recipeTranslator';
import { resolveDishImage } from './dishImageResolver';

/**
 * Daily world-dish & GitHub open-dataset recipe sync.
 *
 * Sources (all free, public, CORS-enabled, no signup required):
 *  1. GitHub Open Recipe Feeds (raw.githubusercontent.com):
 *     - Ovi/DummyJSON (database/recipes.json - 50 structured dishes with CDN photos & calories)
 *     - sami9644/Food-recipes-json-file (recipes.json - 1,617 BBC Good Food dishes)
 *     - kodecocodes/recipes (Recipes.json - structured recipes with step timers)
 *  2. TheMealDB (https://www.themealdb.com/api.php - 195 countries, updated continuously):
 *     - /v1/1/list.php?a=list     -> every cuisine area
 *     - /v1/1/filter.php?a=Area   -> dishes for one area
 *     - /v1/1/lookup.php?i=ID     -> full recipe for one dish
 *     - /v1/1/random.php          -> fallback random dish
 *     - /v2/1/latest.php          -> newest additions
 */

const API_V1 = 'https://www.themealdb.com/api/json/v1';
const API_V2 = 'https://www.themealdb.com/api/json/v2';
const TEST_KEY = '1';

export const GITHUB_RECIPE_SOURCES = [
  {
    id: 'github-dummyjson' as const,
    name: 'GitHub · Ovi/DummyJSON Recipes',
    repoUrl: 'https://github.com/Ovi/DummyJSON',
    rawUrl: 'https://raw.githubusercontent.com/Ovi/DummyJSON/master/database/recipes.json',
  },
  {
    id: 'github-bbc' as const,
    name: 'GitHub · Food Recipes JSON (1.600+ món)',
    repoUrl: 'https://github.com/sami9644/Food-recipes-json-file',
    rawUrl: 'https://raw.githubusercontent.com/sami9644/Food-recipes-json-file/main/recipes.json',
  },
  {
    id: 'github-kodeco' as const,
    name: 'GitHub · Kodeco Recipes',
    repoUrl: 'https://github.com/kodecocodes/recipes',
    rawUrl: 'https://raw.githubusercontent.com/kodecocodes/recipes/master/Recipes.json',
  },
  {
    id: 'themealdb' as const,
    name: 'TheMealDB Global API (195 quốc gia)',
    repoUrl: 'https://www.themealdb.com',
    rawUrl: 'https://www.themealdb.com/api/json/v1/1/list.php?a=list',
  },
] as const;

export const DAILY_DISH_LIMIT = 6;

const SYNC_ADMIN_AUTHOR: Recipe['author'] = {
  id: 'user-admin',
  email: 'admin@bepviet.vn',
  name: 'Bếp Việt',
  avatar: SYSTEM_LOGO_AVATAR,
  isVerified: true,
  badgeTitle: 'Quản Trị Viên',
};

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

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  signal?.throwIfAborted();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    signal?.throwIfAborted();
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

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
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
  algerian: { code: 'DZ', vi: 'Algeria', zone: 'all' },
  american: { code: 'US', vi: 'Mỹ (USA)', zone: 'americas' },
  argentine: { code: 'AR', vi: 'Argentina', zone: 'americas' },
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
  'saudi arabian': { code: 'SA', vi: 'Ả Rập Xê Út', zone: 'all' },
  serbian: { code: 'RS', vi: 'Serbia', zone: 'western' },
  slovakian: { code: 'SK', vi: 'Slovakia', zone: 'western' },
  spanish: { code: 'ES', vi: 'Tây Ban Nha', zone: 'western' },
  swedish: { code: 'SE', vi: 'Thụy Điển', zone: 'western' },
  swiss: { code: 'CH', vi: 'Thụy Sĩ', zone: 'western' },
  syrian: { code: 'SY', vi: 'Syria', zone: 'all' },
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
  const info =
    AREA_INFO[areaKey] ||
    AREA_INFO[COUNTRY_ALIASES[areaKey] || ''] ||
    AREA_INFO[COUNTRY_ALIASES[countryKey] || ''];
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
    .replace(/^\s*(?:▢|\d{1,2})\s*$/, '')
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

export async function resolveMeal(meal: MealDbMeal, now: string, excludeUrls: Set<string>, signal?: AbortSignal) {
  const strMealThumb = await resolveDishImage(meal.strMealThumb, meal.strMeal, { signal, excludeUrls });
  return strMealThumb ? buildRecipeFromMeal({ ...meal, strMealThumb }, now) : null;
}

export function buildRecipeFromMeal(meal: MealDbMeal, addedAt = new Date().toISOString()): Recipe | null {
  const seed = simpleHash(meal.idMeal);
  const country = resolveCountry(meal);
  const { category } = resolveCategory(meal);
  const nutrition = estimateNutrition(category, seed);
  const steps = buildSteps(meal);
  const difficulty: Recipe['difficulty'] = steps.length <= 3 ? 'easy' : steps.length <= 7 ? 'medium' : 'hard';
  const mealTime: Recipe['mealTime'] = category === 'sang' ? 'sang' : category === 'trang_mieng' ? 'all' : 'trua';
  const prepTimeMinutes = 0;
  const cookTimeMinutes = 0;
  const sourceTags = (meal.strTags || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  // Approved catalog dishes can request a replacement from the card even without a photo.
  const image = typeof meal.strMealThumb === 'string' ? sanitizeExternalDishImageUrl(meal.strMealThumb) : '';

  return localizeRecipe({
    id: `world-${meal.idMeal}`,
    title: meal.strMeal,
    titleEn: meal.strMeal,
    description: '',
    descriptionEn: '',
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
    image,
    ingredients: buildIngredients(meal),
    steps,
    author: { ...SYNC_ADMIN_AUTHOR },
    likesCount: 0,
    createdAt: addedAt,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: Array.from(new Set(['Quốc tế', country.label, ...sourceTags])),
    source: {
      provider: 'themealdb',
      id: meal.idMeal,
      url: `https://www.themealdb.com/meal/${meal.idMeal}`,
      addedAt,
    },
  });
}

export interface DummyJsonRecipeRaw {
  id: number;
  name: string;
  ingredients?: string[];
  instructions?: string[];
  prepTimeMinutes?: number;
  cookTimeMinutes?: number;
  servings?: number;
  difficulty?: string;
  cuisine?: string;
  caloriesPerServing?: number;
  tags?: string[];
  image?: string;
  mealType?: string[];
}

export interface GithubBbcRecipeRaw {
  Name?: string;
  url?: string;
  Description?: string;
  Ingredients?: string[];
  Method?: string[];
  image?: string;
}

export interface GithubKodecoRecipeRaw {
  name?: string;
  ingredients?: { quantity?: string; name?: string; type?: string }[];
  steps?: string[];
  timers?: number[];
  imageURL?: string;
  originalURL?: string;
}

const CUISINE_TO_AREA: Record<string, string> = {
  italian: 'italian',
  asian: 'chinese',
  american: 'american',
  mexican: 'mexican',
  mediterranean: 'greek',
  pakistani: 'pakistani',
  japanese: 'japanese',
  moroccan: 'moroccan',
  korean: 'korean',
  greek: 'greek',
  thai: 'thai',
  indian: 'indian',
  turkish: 'turkish',
  smoothie: 'american',
  russian: 'russian',
  lebanese: 'turkish',
  brazilian: 'brazilian',
  spanish: 'spanish',
  vietnamese: 'vietnamese',
  hawaiian: 'american',
};

function parseIngredientLine(line: string): Ingredient {
  const clean = line.replace(/\s+/g, ' ').trim();
  const m = clean.match(/^(\d+(?:[.,/]\d+)?(?:\s+\d+\/\d+)?)\s*(g|kg|ml|l|tbsp|tsp|cup|cups|oz|lb|cloves?|slices?|cans?|bunch|pinch|dash)?\s+(.+)$/i);
  if (m) {
    return {
      amount: m[1].trim(),
      unit: (m[2] || '').trim(),
      name: m[3].trim(),
      aisle: classifyAisle(m[3]),
    };
  }
  return {
    amount: /\bto taste\b/i.test(clean) ? 'tùy khẩu vị' : 'chưa ghi lượng',
    unit: '',
    name: clean,
    aisle: classifyAisle(clean),
  };
}

function inferCategoryFromText(text: string): RecipeCategory {
  const n = normalizeDishName(text);
  if (/(dessert|cake|pie|tart|cookie|brownie|pudding|mousse|sweet|tiramisu|ice cream|smoothie|cheesecake|chocolate|pancake)/.test(n)) {
    return 'trang_mieng';
  }
  if (/(breakfast|omelette|toast|waffle|porridge|granola|eggs benedict|muffin)/.test(n)) {
    return 'sang';
  }
  if (/(soup|broth|ramen|pho|stew|chowder|bisque|laksa|tom yum)/.test(n)) {
    return 'canh';
  }
  if (/(stir fry|noodle|fried rice|pad thai|wok|saute)/.test(n)) {
    return 'xao';
  }
  if (/(salad|vegan|vegetarian|tofu|veggie|caprese|hummus|falafel|quinoa)/.test(n)) {
    return 'chay';
  }
  return 'man';
}

export function buildRecipeFromDummyJson(
  raw: DummyJsonRecipeRaw,
  addedAt = new Date().toISOString()
): Recipe | null {
  const name = (raw.name || '').trim();
  const rawIngredients = Array.isArray(raw.ingredients) ? raw.ingredients.filter(Boolean) : [];
  const rawSteps = Array.isArray(raw.instructions) ? raw.instructions.filter(Boolean) : [];
  if (!name || rawIngredients.length === 0 || rawSteps.length === 0) return null;

  const seed = simpleHash(`dummy-${raw.id}-${name}`);
  const cuisineNorm = normalizeDishName(raw.cuisine || '');
  const mappedArea = CUISINE_TO_AREA[cuisineNorm] || cuisineNorm;
  const areaInfo = AREA_INFO[mappedArea];
  const knownCountry = areaInfo ? COUNTRIES.find((c) => c.code === areaInfo.code) : undefined;
  const countryLabel = knownCountry?.name || areaInfo?.vi || raw.cuisine || 'Quốc tế';
  const countryCode = knownCountry?.code || areaInfo?.code || undefined;
  const cuisineZone: CuisineZone = knownCountry?.cuisineZone || areaInfo?.zone || 'all';

  const mealTypes = (raw.mealType || []).map((m) => normalizeDishName(m));
  let category: RecipeCategory = inferCategoryFromText(`${name} ${(raw.tags || []).join(' ')}`);
  if (mealTypes.includes('dessert') || mealTypes.includes('beverage')) category = 'trang_mieng';
  else if (mealTypes.includes('breakfast')) category = 'sang';

  const mealTime: Recipe['mealTime'] =
    mealTypes.includes('breakfast')
      ? 'sang'
      : mealTypes.includes('dinner')
        ? 'toi'
        : mealTypes.includes('lunch')
          ? 'trua'
          : category === 'trang_mieng'
            ? 'all'
            : 'trua';

  const nutrition = estimateNutrition(category, seed);
  const calories =
    typeof raw.caloriesPerServing === 'number' && raw.caloriesPerServing > 40 && raw.caloriesPerServing < 2500
      ? Math.round(raw.caloriesPerServing)
      : nutrition.calories;

  const diffNorm = normalizeDishName(raw.difficulty || '');
  const difficulty: Recipe['difficulty'] =
    diffNorm === 'easy' ? 'easy' : diffNorm === 'hard' ? 'hard' : 'medium';

  const prepTimeMinutes = Math.max(5, Number(raw.prepTimeMinutes) || 15);
  const cookTimeMinutes = Math.max(5, Number(raw.cookTimeMinutes) || 20);
  const servings = Math.min(12, Math.max(1, Number(raw.servings) || 4));
  const image = sanitizeExternalDishImageUrl(raw.image);
  if (!image) return null;

  return localizeRecipe({
    id: `gh-dummy-${raw.id}`,
    title: name,
    titleEn: name,
    description: '',
    descriptionEn: '',
    category,
    mealTime,
    prepTimeMinutes,
    cookTimeMinutes,
    servings,
    calories,
    protein: nutrition.protein,
    carbs: nutrition.carbs,
    fat: nutrition.fat,
    difficulty,
    region: countryCode === 'VN' ? 'all' : 'all',
    country: countryLabel,
    countryCode,
    cuisineZone,
    image,
    ingredients: rawIngredients.map(parseIngredientLine),
    steps: rawSteps.map((step, idx) => ({
      stepNumber: idx + 1,
      instruction: step.trim(),
      instructionEn: step.trim(),
    })),
    author: { ...SYNC_ADMIN_AUTHOR },
    likesCount: 0,
    createdAt: addedAt,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: Array.from(new Set(['Quốc tế', countryLabel, ...(raw.tags || [])])).slice(0, 6),
    source: {
      provider: 'github-dummyjson',
      id: String(raw.id),
      url: 'https://github.com/Ovi/DummyJSON/blob/master/database/recipes.json',
      addedAt,
    },
  });
}

export function buildRecipeFromGithubBbc(
  raw: GithubBbcRecipeRaw,
  index: number,
  addedAt = new Date().toISOString()
): Recipe | null {
  const name = (raw.Name || '').trim();
  const rawIngredients = Array.isArray(raw.Ingredients) ? raw.Ingredients.filter(Boolean) : [];
  const rawSteps = Array.isArray(raw.Method) ? raw.Method.filter(Boolean) : [];
  if (!name || rawIngredients.length < 3 || rawSteps.length < 2) return null;

  const image = sanitizeExternalDishImageUrl(raw.image);
  if (!image) return null;

  const seed = simpleHash(`bbc-${index}-${name}`);
  const piernik = /^piernik \(polish gingerbread\)$/i.test(name);
  const country = piernik ? AREA_INFO.polish : AREA_INFO.british;
  const category = inferCategoryFromText(`${name} ${raw.Description || ''}`);
  const nutrition = estimateNutrition(category, seed);
  const steps: CookingStep[] = rawSteps.slice(0, 10).map((step, idx) => ({
    stepNumber: idx + 1,
    instruction: stripStepNumbering(step),
    instructionEn: stripStepNumbering(step),
  }));

  const slug = normalizeDishName(name).replace(/\s+/g, '-').slice(0, 40) || String(index);
  return localizeRecipe({
    id: `gh-bbc-${index}-${slug}`,
    title: name,
    titleEn: name,
    description: '',
    descriptionEn: (raw.Description || '').trim(),
    category,
    mealTime: category === 'sang' ? 'sang' : category === 'trang_mieng' ? 'all' : 'toi',
    prepTimeMinutes: piernik ? 60 : 15 + (seed % 15),
    cookTimeMinutes: piernik ? 65 : 20 + (seed % 35),
    servings: piernik ? 10 : 4,
    calories: nutrition.calories,
    protein: nutrition.protein,
    carbs: nutrition.carbs,
    fat: nutrition.fat,
    difficulty: steps.length <= 3 ? 'easy' : steps.length <= 6 ? 'medium' : 'hard',
    region: 'all',
    country: country.vi,
    countryCode: country.code,
    cuisineZone: 'western',
    image,
    ingredients: rawIngredients.slice(0, 18).map(parseIngredientLine),
    steps,
    author: { ...SYNC_ADMIN_AUTHOR },
    likesCount: 0,
    createdAt: addedAt,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: ['Quốc tế', country.vi],
    source: {
      provider: 'github-bbc',
      id: String(index),
      url:
        raw.url && /^https?:\/\//i.test(raw.url)
          ? raw.url
          : 'https://github.com/sami9644/Food-recipes-json-file',
      addedAt,
    },
  });
}

export function buildRecipeFromKodeco(
  raw: GithubKodecoRecipeRaw,
  index: number,
  addedAt = new Date().toISOString()
): Recipe | null {
  const name = (raw.name || '').trim();
  const rawIngredients = Array.isArray(raw.ingredients) ? raw.ingredients.filter((i) => i?.name) : [];
  const rawSteps = Array.isArray(raw.steps) ? raw.steps.filter(Boolean) : [];
  if (!name || rawIngredients.length === 0 || rawSteps.length === 0) return null;

  const seed = simpleHash(`kodeco-${index}-${name}`);
  const category = inferCategoryFromText(name);
  const nutrition = estimateNutrition(category, seed);
  const timers = Array.isArray(raw.timers) ? raw.timers : [];
  const totalCookMins = timers.reduce((acc, m) => acc + (Number(m) > 0 ? Number(m) : 0), 0);

  const image = sanitizeExternalDishImageUrl(raw.imageURL);
  if (!image) return null;

  const slug = normalizeDishName(name).replace(/\s+/g, '-').slice(0, 40) || String(index);
  return localizeRecipe({
    id: `gh-kodeco-${index}-${slug}`,
    title: name,
    titleEn: name,
    description: '',
    descriptionEn: '',
    category,
    mealTime: category === 'sang' ? 'sang' : category === 'trang_mieng' ? 'all' : 'toi',
    prepTimeMinutes: 15,
    cookTimeMinutes: Math.min(180, Math.max(15, totalCookMins || 30)),
    servings: 4,
    calories: nutrition.calories,
    protein: nutrition.protein,
    carbs: nutrition.carbs,
    fat: nutrition.fat,
    difficulty: rawSteps.length <= 4 ? 'easy' : 'medium',
    region: 'all',
    country: 'Mỹ (USA)',
    countryCode: 'US',
    cuisineZone: 'americas',
    image,
    ingredients: rawIngredients.map((i) => ({
      name: (i.name || '').trim(),
      amount: (i.quantity || '1').trim(),
      unit: '',
      aisle: classifyAisle(i.name || ''),
    })),
    steps: rawSteps.map((step, idx) => ({
      stepNumber: idx + 1,
      instruction: stripStepNumbering(step),
      instructionEn: stripStepNumbering(step),
      ...(timers[idx] && timers[idx] > 0 ? { timerSeconds: Math.min(7200, timers[idx] * 60) } : {}),
    })),
    author: { ...SYNC_ADMIN_AUTHOR },
    likesCount: 0,
    createdAt: addedAt,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: ['Quốc tế', 'Mỹ (USA)'],
    source: {
      provider: 'github-kodeco',
      id: String(index),
      url: 'https://github.com/kodecocodes/recipes/blob/master/Recipes.json',
      addedAt,
    },
  });
}

async function fetchDishesByArea(area: string, signal?: AbortSignal): Promise<{ idMeal: string; strMeal: string }[]> {
  const data = await getJson<{ meals: { idMeal: string; strMeal: string }[] | null }>(
    `${API_V1}/${TEST_KEY}/filter.php?a=${encodeURIComponent(area)}`, signal
  );
  return Array.isArray(data?.meals) ? data!.meals : [];
}

async function fetchAreas(signal?: AbortSignal): Promise<string[]> {
  const data = await getJson<{ meals: { strArea: string }[] | null }>(`${API_V1}/${TEST_KEY}/list.php?a=list`, signal);
  return (data?.meals || []).map((item) => item.strArea).filter(Boolean);
}

async function lookupMeal(id: string, signal?: AbortSignal): Promise<MealDbMeal | null> {
  const data = await getJson<{ meals: MealDbMeal[] | null }>(`${API_V1}/${TEST_KEY}/lookup.php?i=${encodeURIComponent(id)}`, signal);
  return Array.isArray(data?.meals) && data!.meals.length ? data!.meals[0] : null;
}

async function fetchRandomMeal(signal?: AbortSignal): Promise<MealDbMeal | null> {
  const data = await getJson<{ meals: MealDbMeal[] | null }>(`${API_V1}/${TEST_KEY}/random.php`, signal);
  return Array.isArray(data?.meals) && data!.meals.length ? data!.meals[0] : null;
}

async function fetchLatestMeals(signal?: AbortSignal): Promise<MealDbMeal[]> {
  // Not part of the free tier contract: returns 1 item with the test key, more for supporters.
  const data = await getJson<{ meals: MealDbMeal[] | null }>(`${API_V2}/${TEST_KEY}/latest.php`, signal);
  return Array.isArray(data?.meals) ? data!.meals.filter((meal) => meal && meal.idMeal) : [];
}

async function fetchGithubDummyJson(signal?: AbortSignal): Promise<DummyJsonRecipeRaw[]> {
  const data = await getJson<DummyJsonRecipeRaw[]>(GITHUB_RECIPE_SOURCES[0].rawUrl, signal);
  return Array.isArray(data) ? data : [];
}

/**
 * Collects up to `limit` fresh dishes that are not in `existing`, blending:
 * 1. GitHub Open Recipe Datasets (Ovi/DummyJSON & Food-recipes-json-file - 1,600+ dishes),
 * 2. TheMealDB newest additions & unexplored global/Asian cuisines,
 * 3. Random TheMealDB fallback.
 */
export async function fetchNewWorldDishes(
  existing: Recipe[],
  limit: number = DAILY_DISH_LIMIT,
  signal?: AbortSignal
): Promise<DishSyncResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { added: [], skippedDuplicates: 0, attempted: 0, error: 'offline' };
  }

  const knownIds = new Set<string>(existing.map((r) => r.id));
  const knownNames = new Set<string>();
  const knownImages = new Set<string>(existing.map((r) => r.image).filter(Boolean));
  existing.forEach((recipe) => {
    knownNames.add(normalizeDishName(recipe.title));
    knownNames.add(normalizeDishName(recipe.titleEn));
  });
  const knownCountries = new Set(existing.map((recipe) => recipe.countryCode).filter(Boolean) as string[]);

  const addedAt = new Date().toISOString();
  const collected: Recipe[] = [];
  let skippedDuplicates = 0;
  let attempted = 0;

  const acceptRecipe = (recipe: Recipe | null): boolean => {
    if (!recipe || !recipe.id || !recipe.title) return false;
    attempted += 1;
    const key = normalizeDishName(recipe.title);
    if (knownIds.has(recipe.id) || knownNames.has(key) || (recipe.image && knownImages.has(recipe.image))) {
      skippedDuplicates += 1;
      return false;
    }
    knownIds.add(recipe.id);
    knownNames.add(key);
    if (recipe.image) knownImages.add(recipe.image);
    collected.push(recipe);
    return true;
  };

  // 1. GitHub Ovi/DummyJSON (50 structured recipes with CDN images & calories)
  if (collected.length < limit) {
    const ghDummy = await fetchGithubDummyJson(signal);
    const shuffled = shuffle(ghDummy);
    for (const item of shuffled) {
      if (collected.length >= Math.min(limit, 2)) break;
      if (knownIds.has(`gh-dummy-${item.id}`) || knownNames.has(normalizeDishName(item.name))) {
        skippedDuplicates += 1;
        continue;
      }
      acceptRecipe(buildRecipeFromDummyJson({ ...item, image: await resolveDishImage(item.image, item.name, { signal, excludeUrls: knownImages }) }, addedAt));
    }
  }

  // 2. TheMealDB newest dishes worldwide
  if (collected.length < limit) {
    const latest = await fetchLatestMeals(signal);
    for (const meal of latest) {
      if (collected.length >= limit) break;
      acceptRecipe(await resolveMeal(meal, addedAt, knownImages, signal));
    }
  }

  // 3. TheMealDB cuisines (prioritizing Vietnam/Asia + unexplored areas)
  if (collected.length < limit) {
    const areas = await fetchAreas(signal);
    const preferredAreas = ['Vietnamese', 'Thai', 'Japanese', 'Chinese', 'Korean', 'Malaysian', 'Filipino'];
    const unexplored = areas.filter((area) => {
      const info = AREA_INFO[normalizeDishName(area)];
      return info ? !knownCountries.has(info.code) : true;
    });
    const candidateAreas = [
      ...preferredAreas.filter((a) => areas.includes(a)),
      ...shuffle(unexplored),
    ];

    for (const area of [...new Set(candidateAreas)].slice(0, 8)) {
      if (collected.length >= limit) break;
      const dishes = await fetchDishesByArea(area, signal);
      if (!dishes.length) continue;
      const freshCandidates = dishes.filter((d) => !knownNames.has(normalizeDishName(d.strMeal)));
      const candidate = pickRandom(freshCandidates);
      if (!candidate) continue;
      const meal = await lookupMeal(candidate.idMeal, signal);
      if (meal) acceptRecipe(await resolveMeal(meal, addedAt, knownImages, signal));
    }
  }

  // 4. Random TheMealDB fallback (mỗi món đều có ảnh thật từ TheMealDB)
  let guard = 0;
  while (collected.length < limit && guard < limit * 2) {
    guard += 1;
    const meal = await fetchRandomMeal(signal);
    if (!meal) break;
    acceptRecipe(await resolveMeal(meal, addedAt, knownImages, signal));
  }

  // 5. GitHub BBC Recipes kèm tự tìm ảnh món từ nguồn mở (chỉ nhận khi tìm được ảnh đạt chuẩn)
  if (collected.length < limit) {
    const bbcList = await getJson<GithubBbcRecipeRaw[]>(GITHUB_RECIPE_SOURCES[1].rawUrl, signal);
    if (Array.isArray(bbcList) && bbcList.length > 0) {
      const start = Math.floor(Date.now() / 86_400_000) % bbcList.length;
      for (let step = 0; step < Math.min(10, bbcList.length) && collected.length < limit; step += 1) {
        const idx = (start + step * 17) % bbcList.length;
        const candidate = bbcList[idx];
        const name = (candidate?.Name || '').trim();
        if (!name || knownNames.has(normalizeDishName(name))) continue;
        const image = await resolveDishImage(candidate.image, name, { signal, excludeUrls: knownImages });
        if (!image) continue;
        acceptRecipe(buildRecipeFromGithubBbc({ ...candidate, image }, idx, addedAt));
      }
    }
  }

  signal?.throwIfAborted();
  if (!collected.length) {
    return { added: [], skippedDuplicates, attempted, error: attempted ? 'no-new-dishes' : 'network' };
  }

  const translated = await translateRecipesToVietnamese(collected, { forceStepsFromEn: true });

  return {
    added: translated,
    skippedDuplicates,
    attempted,
  };
}
