import type { CookingStep, Ingredient, Recipe, RecipeCategory } from '../types';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { buildRecipeFromMeal, normalizeDishName } from './dishSync';

/**
 * Luồng theo dõi món ăn mới ra mắt trên thế giới (live polling, CORS-safe).
 * Khi nguồn có công thức mới xuất bản, hệ thống chuẩn hóa sang Recipe thuộc Admin
 * và đẩy tự động lên Cộng đồng & Khám phá.
 */
export interface LiveWorldSource {
  id: string;
  name: string;
  homepageUrl: string;
  feedUrl: string;
  kind: 'rss2json' | 'themealdb-latest';
}

export const LIVE_WORLD_RECIPE_SOURCES: LiveWorldSource[] = [
  {
    id: 'themealdb-latest',
    name: 'TheMealDB Latest Releases',
    homepageUrl: 'https://www.themealdb.com',
    feedUrl: 'https://www.themealdb.com/api/json/v2/1/latest.php',
    kind: 'themealdb-latest',
  },
  {
    id: 'rss-budgetbytes',
    name: 'Budget Bytes (Món mới hằng ngày)',
    homepageUrl: 'https://www.budgetbytes.com',
    feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fwww.budgetbytes.com%2Ffeed%2F',
    kind: 'rss2json',
  },
  {
    id: 'rss-smittenkitchen',
    name: 'Smitten Kitchen (Công thức mới toàn cầu)',
    homepageUrl: 'https://smittenkitchen.com',
    feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fsmittenkitchen.com%2Ffeed%2F',
    kind: 'rss2json',
  },
  {
    id: 'rss-minimalistbaker',
    name: 'Minimalist Baker (Món mới mỗi tuần)',
    homepageUrl: 'https://minimalistbaker.com',
    feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fminimalistbaker.com%2Ffeed%2F',
    kind: 'rss2json',
  },
];

export interface Rss2JsonItem {
  title?: string;
  pubDate?: string;
  link?: string;
  guid?: string;
  thumbnail?: string;
  description?: string;
  content?: string;
  categories?: string[];
  enclosure?: { link?: string; thumbnail?: string };
}

interface Rss2JsonResponse {
  status?: string;
  items?: Rss2JsonItem[];
}

export interface LivePollResult {
  added: Recipe[];
  sourcesChecked: number;
  error?: string;
}

const LIVE_ADMIN_AUTHOR: Recipe['author'] = {
  id: 'user-admin',
  email: 'admin@bepviet.vn',
  name: 'Bếp Việt',
  avatar: SYSTEM_LOGO_AVATAR,
  isVerified: true,
  badgeTitle: 'Quản Trị Viên',
};

const FALLBACK_IMAGES: Record<RecipeCategory, string> = {
  man: '/images/dishes/steak-bo-my.jpg',
  canh: '/images/dishes/tom-yum-goong-thai.jpg',
  xao: '/images/dishes/pad-thai-thai-lan.jpg',
  chay: '/images/dishes/salad-uc-ga-sot-me.jpg',
  sang: '/images/dishes/croissant-bo-toi-phap.jpg',
  trang_mieng: '/images/dishes/che-khuc-bach.jpg',
};

function stripHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\u2014/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstImageUrl(item: Rss2JsonItem): string | null {
  const candidates = [item.thumbnail, item.enclosure?.link, item.enclosure?.thumbnail];
  for (const url of candidates) {
    if (typeof url === 'string' && /^https:\/\//i.test(url.trim())) {
      return url.trim();
    }
  }
  const html = `${item.content || ''} ${item.description || ''}`;
  const imgMatch = html.match(/<img[^>]+src=["'](https:\/\/[^"']+)["']/i);
  return imgMatch ? imgMatch[1] : null;
}

function inferCategory(text: string): RecipeCategory {
  const norm = normalizeDishName(text);
  if (/(cake|cookie|pie|tart|brownie|dessert|ice cream|pudding|sweet|chocolate|muffin|cupcake|cheesecake)/.test(norm)) {
    return 'trang_mieng';
  }
  if (/(breakfast|pancake|waffle|oatmeal|granola|eggs|toast|brunch)/.test(norm)) {
    return 'sang';
  }
  if (/(soup|stew|broth|chili|chowder|ramen|pho|noodle soup)/.test(norm)) {
    return 'canh';
  }
  if (/(stir fry|noodle|fried rice|pasta|skillet|saute)/.test(norm)) {
    return 'xao';
  }
  if (/(salad|vegan|vegetarian|tofu|bowl|veggie|bean|lentil)/.test(norm)) {
    return 'chay';
  }
  return 'man';
}

function hashText(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) % 100000;
  }
  return Math.abs(h);
}

function isLikelyCookingRecipe(title: string, summary: string): boolean {
  const norm = normalizeDishName(`${title} ${summary}`);
  if (!title.trim() || title.trim().length < 4) return false;
  // Loại bỏ các bài thông báo không phải món ăn (ví dụ: giveaway, podcast, newsletter)
  if (/(podcast|giveaway|merch|book tour|newsletter|job opening|weekly roundup)/.test(norm)) {
    return false;
  }
  return true;
}

function buildFallbackIngredients(title: string, category: RecipeCategory): Ingredient[] {
  const norm = normalizeDishName(title);
  const base: Ingredient[] = [];
  if (norm.includes('chicken')) base.push({ name: 'Thịt gà tươi', nameEn: 'Chicken', amount: '450', unit: 'g', aisle: 'meat' });
  else if (norm.includes('beef') || norm.includes('steak')) base.push({ name: 'Thịt bò tươi', nameEn: 'Beef', amount: '400', unit: 'g', aisle: 'meat' });
  else if (norm.includes('pork')) base.push({ name: 'Thịt heo', nameEn: 'Pork', amount: '400', unit: 'g', aisle: 'meat' });
  else if (norm.includes('salmon') || norm.includes('shrimp') || norm.includes('fish')) {
    base.push({ name: 'Hải sản / cá tươi', nameEn: 'Fresh seafood', amount: '350', unit: 'g', aisle: 'seafood' });
  } else if (category === 'trang_mieng') {
    base.push({ name: 'Bột làm bánh & đường', nameEn: 'Flour & sugar', amount: '250', unit: 'g', aisle: 'pantry' });
  } else {
    base.push({ name: 'Nguyên liệu chính theo công thức gốc', nameEn: 'Main recipe ingredients', amount: '400', unit: 'g', aisle: 'vegetable' });
  }

  base.push(
    { name: 'Hành tỏi & rau thơm tươi', nameEn: 'Aromatics & herbs', amount: '1', unit: 'phần', aisle: 'vegetable' },
    { name: 'Dầu ăn, muối, tiêu và gia vị nêm', nameEn: 'Oil & seasonings', amount: 'vừa đủ', unit: 'phần', aisle: 'spice' }
  );
  return base;
}

export function buildRecipeFromRssItem(
  item: Rss2JsonItem,
  sourceName: string,
  addedAt = new Date().toISOString()
): Recipe | null {
  const rawTitle = stripHtml(item.title || '');
  const summaryText = stripHtml(item.description || item.content || '');
  if (!isLikelyCookingRecipe(rawTitle, summaryText)) return null;

  const link = item.link && /^https?:\/\//i.test(item.link) ? item.link : '';
  if (!link) return null;

  const slug = normalizeDishName(rawTitle).replace(/\s+/g, '-').slice(0, 42);
  const seed = hashText(`${sourceName}-${rawTitle}-${link}`);
  const category = inferCategory(`${rawTitle} ${(item.categories || []).join(' ')}`);
  const image = extractFirstImageUrl(item) || FALLBACK_IMAGES[category];

  const pubMs = item.pubDate ? Date.parse(item.pubDate) : NaN;
  const publishedIso = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : addedAt;

  const cleanDesc =
    summaryText.length > 260 ? `${summaryText.slice(0, 257).trim()}...` : summaryText;

  const steps: CookingStep[] = [
    {
      stepNumber: 1,
      instruction: `Sơ chế sạch các nguyên liệu cho món ${rawTitle} và chuẩn bị đầy đủ gia vị cần thiết.`,
      instructionEn: `Prepare and measure all fresh ingredients for ${rawTitle}.`,
      timerSeconds: 300,
    },
    {
      stepNumber: 2,
      instruction:
        cleanDesc ||
        `Chế biến món ${rawTitle} theo hướng dẫn chuẩn từ nguồn quốc tế ${sourceName}, nêm nếm hài hòa theo khẩu vị gia đình.`,
      instructionEn:
        cleanDesc ||
        `Cook ${rawTitle} following the original recipe from ${sourceName} and season to taste.`,
      timerSeconds: 900,
    },
    {
      stepNumber: 3,
      instruction: `Trình bày thành phẩm nóng hổi. Bạn có thể mở liên kết nguồn gốc (${sourceName}) để xem thêm ghi chú chi tiết của tác giả.`,
      instructionEn: `Plate warm and serve. Open the original ${sourceName} source link for full author notes.`,
      timerSeconds: 180,
    },
  ];

  const caloriesBase: Record<RecipeCategory, number> = {
    man: 440,
    canh: 240,
    xao: 370,
    chay: 290,
    sang: 330,
    trang_mieng: 320,
  };

  return {
    id: `world-rss-${seed}-${slug || 'dish'}`,
    title: rawTitle,
    titleEn: rawTitle,
    description:
      cleanDesc ||
      `${rawTitle} - món ăn mới vừa ra mắt trên thế giới từ ${sourceName}, tự động cập nhật lên Bếp Việt.`,
    descriptionEn:
      cleanDesc || `${rawTitle} - newly published world recipe from ${sourceName}.`,
    category,
    mealTime: category === 'sang' ? 'sang' : category === 'trang_mieng' ? 'all' : 'toi',
    prepTimeMinutes: 15,
    cookTimeMinutes: 25 + (seed % 20),
    servings: 4,
    calories: caloriesBase[category] + (seed % 5) * 15,
    protein: category === 'man' ? 28 : 14,
    carbs: category === 'trang_mieng' ? 46 : 30,
    fat: 14,
    difficulty: 'medium',
    region: 'all',
    country: 'Quốc tế',
    countryCode: 'US',
    cuisineZone: 'western',
    image,
    ingredients: buildFallbackIngredients(rawTitle, category),
    steps,
    author: { ...LIVE_ADMIN_AUTHOR },
    likesCount: 0,
    createdAt: publishedIso,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: Array.from(new Set(['Món mới thế giới', sourceName.split(' (')[0], ...(item.categories || []).slice(0, 2)])),
    source: {
      provider: 'world-rss',
      id: `${seed}`,
      url: link,
      addedAt,
    },
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Quét trực tiếp các nguồn món ăn mới ra mắt trên thế giới (TheMealDB Latest + RSS ẩm thực quốc tế)
 * để phát hiện và đẩy ngay món mới lên web/app.
 */
export async function pollLiveWorldNewRecipes(
  existing: Recipe[],
  limit = 4
): Promise<LivePollResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { added: [], sourcesChecked: 0, error: 'offline' };
  }

  const knownIds = new Set(existing.map((r) => r.id));
  const knownNames = new Set(
    existing.flatMap((r) => [normalizeDishName(r.title), normalizeDishName(r.titleEn)]).filter(Boolean)
  );
  const knownUrls = new Set(existing.map((r) => r.source?.url).filter(Boolean) as string[]);

  const now = new Date().toISOString();
  const added: Recipe[] = [];

  const accept = (recipe: Recipe | null): boolean => {
    if (!recipe || added.length >= limit) return false;
    const norm = normalizeDishName(recipe.title);
    if (!norm || knownIds.has(recipe.id) || knownNames.has(norm)) return false;
    if (recipe.source?.url && knownUrls.has(recipe.source.url)) return false;
    knownIds.add(recipe.id);
    knownNames.add(norm);
    if (recipe.source?.url) knownUrls.add(recipe.source.url);
    added.push(recipe);
    return true;
  };

  const results = await Promise.allSettled(
    LIVE_WORLD_RECIPE_SOURCES.map(async (source) => {
      if (source.kind === 'themealdb-latest') {
        const data = await fetchJsonWithTimeout<{ meals: ({ idMeal: string; strMeal: string } & Record<string, string | null>)[] | null }>(source.feedUrl);
        const meals = Array.isArray(data?.meals) ? data!.meals : [];
        return meals.slice(0, 3).map((meal) => buildRecipeFromMeal(meal, now));
      }
      const rss = await fetchJsonWithTimeout<Rss2JsonResponse>(source.feedUrl);
      const items = Array.isArray(rss?.items) ? rss!.items : [];
      return items
        .slice(0, 3)
        .map((item) => buildRecipeFromRssItem(item, source.name, now))
        .filter((r): r is Recipe => Boolean(r));
    })
  );

  let sourcesChecked = 0;
  for (const res of results) {
    if (res.status === 'fulfilled') {
      sourcesChecked += 1;
      for (const recipe of res.value) {
        if (added.length >= limit) break;
        accept(recipe);
      }
    }
  }

  return { added, sourcesChecked };
}
