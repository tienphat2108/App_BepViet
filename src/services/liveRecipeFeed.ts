import type { CookingStep, Ingredient, Recipe, RecipeCategory } from '../types';
import { sanitizeExternalDishImageUrl } from '../assets/images';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { resolveMeal, normalizeDishName } from './dishSync';
import { findBestDishImage } from './dishImageResolver';
import { translateRecipesToVietnamese } from './recipeTranslator';
import { localizeRecipe, translateDishTitleToVi } from '../utils/recipeLocalization';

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
  {
    id: 'rss-justonecookbook',
    name: 'Just One Cookbook (Món Nhật & Á Đông)',
    homepageUrl: 'https://www.justonecookbook.com',
    feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fwww.justonecookbook.com%2Ffeed%2F',
    kind: 'rss2json',
  },
  {
    id: 'rss-thewoksoflife',
    name: 'The Woks of Life (Món Á & Gia đình)',
    homepageUrl: 'https://thewoksoflife.com',
    feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fthewoksoflife.com%2Ffeed%2F',
    kind: 'rss2json',
  },
  {
    id: 'rss-recipetineats',
    name: 'RecipeTin Eats (Món ngon mỗi ngày)',
    homepageUrl: 'https://www.recipetineats.com',
    feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fwww.recipetineats.com%2Ffeed%2F',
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

function stripHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#8217;|&rsquo;/gi, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;|[\u2012-\u2015]/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanRssSummary(raw: string): string {
  return raw
    .replace(/\bThe post\b[\s\S]*?\bappeared first on\b[^.]*\.?/gi, '')
    .replace(/\bREAD:\s*[\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ParsedWprmRecipe {
  ingredients: Ingredient[];
  steps: CookingStep[];
  summary?: string;
  prepTimeMinutes?: number;
  cookTimeMinutes?: number;
  servings?: number;
}

function classifyRssAisle(name: string): Ingredient['aisle'] {
  const norm = normalizeDishName(name);
  if (/(salmon|shrimp|prawn|fish|tuna|crab|squid|clam|mussel|seafood)/.test(norm)) return 'seafood';
  if (/(chicken|beef|pork|steak|bacon|sausage|turkey|lamb|duck|ham|meat)/.test(norm)) return 'meat';
  if (/(salt|pepper|sauce|oil|vinegar|spice|cinnamon|vanilla|paprika|cumin|curry|honey|syrup|sugar|cocoa|matcha|powder|extract|seasoning)/.test(norm)) {
    return 'spice';
  }
  if (/(flour|rice|pasta|noodle|bread|milk|cream|butter|cheese|egg|chocolate|oreo|oat|almond|peanut|walnut|pecan|nut|coconut|yogurt|tofu|bean|lentil|chickpea)/.test(norm)) {
    return 'pantry';
  }
  return 'vegetable';
}

function parseTimerFromInstruction(text: string): number | undefined {
  const match = text.match(/(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?(?:minutes?|mins?|phút)\b/i);
  if (!match) return undefined;
  const mins = Number(match[1]);
  return mins >= 1 && mins <= 180 ? mins * 60 : undefined;
}

/** Tách công thức thật (nguyên liệu, bước nấu, thời gian, khẩu phần, tóm tắt) từ thẻ WP Recipe Maker trong RSS HTML. */
function parseWprmFromHtml(html: string): ParsedWprmRecipe | null {
  if (!html || !html.includes('wprm-recipe-ingredient')) return null;

  const ingredients: Ingredient[] = [];
  const ingRe = /<li[^>]*class=["'][^"']*wprm-recipe-ingredient\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi;
  for (const match of html.matchAll(ingRe)) {
    const li = match[1];
    const pick = (cls: string) => {
      const m = li.match(new RegExp(`<span[^>]*class=["'][^"']*${cls}[^"']*["'][^>]*>([\\s\\S]*?)<\\/span>`, 'i'));
      return m ? stripHtml(m[1]) : '';
    };
    const name = pick('wprm-recipe-ingredient-name');
    if (!name) continue;
    const amount = pick('wprm-recipe-ingredient-amount') || 'vừa đủ';
    const unit = pick('wprm-recipe-ingredient-unit');
    ingredients.push({
      name,
      nameEn: name,
      amount,
      unit,
      aisle: classifyRssAisle(name),
    });
    if (ingredients.length >= 24) break;
  }

  const steps: CookingStep[] = [];
  const stepRe = /<li[^>]*class=["'][^"']*wprm-recipe-instruction\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi;
  for (const match of html.matchAll(stepRe)) {
    const text = stripHtml(match[1]);
    if (text.length < 8) continue;
    const timerSeconds = parseTimerFromInstruction(text);
    steps.push({
      stepNumber: steps.length + 1,
      instruction: text,
      instructionEn: text,
      ...(timerSeconds ? { timerSeconds } : {}),
    });
    if (steps.length >= 16) break;
  }

  if (ingredients.length < 2 && steps.length < 2) return null;

  const summaryMatch = html.match(/class=["'][^"']*wprm-recipe-summary[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const summary = summaryMatch ? cleanRssSummary(stripHtml(summaryMatch[1])) : undefined;

  const parseWprmMins = (kind: 'prep_time' | 'cook_time'): number | undefined => {
    const hrsM = html.match(new RegExp(`wprm-recipe-${kind}-hours["'][^>]*>(\\d+)`, 'i'));
    const minsM = html.match(new RegExp(`wprm-recipe-${kind}-minutes["'][^>]*>(\\d+)`, 'i'));
    const total = (hrsM ? Number(hrsM[1]) * 60 : 0) + (minsM ? Number(minsM[1]) : 0);
    return total > 0 && total <= 480 ? total : undefined;
  };
  const servingsM = html.match(/data-servings=["'](\d+)["']/i);
  const servings = servingsM ? Math.min(24, Math.max(1, Number(servingsM[1]))) : undefined;

  return {
    ingredients,
    steps,
    ...(summary ? { summary } : {}),
    ...(parseWprmMins('prep_time') ? { prepTimeMinutes: parseWprmMins('prep_time') } : {}),
    ...(parseWprmMins('cook_time') ? { cookTimeMinutes: parseWprmMins('cook_time') } : {}),
    ...(servings ? { servings } : {}),
  };
}

function extractFirstImageUrl(item: Rss2JsonItem): string | null {
  const candidates: Array<string | undefined> = [item.enclosure?.link];
  const html = `${item.content || ''} ${item.description || ''}`;
  const imgMatches = html.matchAll(/<img[^>]+src=["'](https:\/\/[^"']+)["']/gi);
  for (const match of imgMatches) {
    candidates.push(match[1]);
  }
  candidates.push(item.enclosure?.thumbnail, item.thumbnail);
  for (const url of candidates) {
    const clean = sanitizeExternalDishImageUrl(url);
    if (clean) return clean;
  }
  return null;
}

function inferCategory(text: string): RecipeCategory {
  const norm = normalizeDishName(text);
  if (/(cake|cookie|pie|tart|brownie|dessert|ice cream|pudding|sweet|chocolate|cocoa|muffin|cupcake|cheesecake|oreo|toffee|fudge|candy|truffle|almond|cinnamon roll|sake|cocktail|smoothie|lassi)/.test(norm)) {
    return 'trang_mieng';
  }
  if (/(breakfast|pancake|waffle|dutch baby|oatmeal|granola|eggs|toast|brunch)/.test(norm)) {
    return 'sang';
  }
  if (/(soup|stew|broth|chili|chowder|ramen|pho|noodle soup)/.test(norm)) {
    return 'canh';
  }
  if (/(stir fry|noodle|fried rice|pasta|skillet|saute|manicotti)/.test(norm)) {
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
  const normTitle = normalizeDishName(title);
  const norm = normalizeDishName(`${title} ${summary}`);
  if (!title.trim() || title.trim().length < 4) return false;
  // Loại bỏ các bài thông báo/tổng hợp không phải 1 công thức nấu ăn cụ thể
  if (/(podcast|giveaway|merch|book tour|newsletter|job opening|weekly roundup|souvenir guide|gift guide|where to buy|merry christmas|happy new year)/.test(norm)) {
    return false;
  }
  if (/^\d+\s+(?:[a-z]+\s+){0,3}(?:recipes|ideas|dishes|meals|cocktails|breakfasts|dinners)\b/.test(normTitle)) {
    return false;
  }
  return true;
}

type RssDishStyle = 'drink' | 'sweet_snack' | 'baked_sweet' | 'salad' | 'savory';

function detectRssDishStyle(title: string, category: RecipeCategory): RssDishStyle {
  const norm = normalizeDishName(title);
  if (/\b(smoothie|lassi|cocktail|mocktail|sake|otoso|tea|coffee|latte|drink|juice|lemonade|punch|cider)\b/.test(norm)) {
    return 'drink';
  }
  if (/\b(almond|oreo|truffle|fudge|candy|bark|toffee|praline|cocoa dusted|chocolate covered|dipped)\b/.test(norm)) {
    return 'sweet_snack';
  }
  if (
    category === 'trang_mieng' ||
    /\b(cake|cookie|pie|tart|brownie|muffin|cupcake|cheesecake|pudding|ice cream|cinnamon roll|pancake|waffle|dutch baby|granola|oatmeal|chocolate|cocoa)\b/.test(norm)
  ) {
    return 'baked_sweet';
  }
  if (/\b(salad|slaw|salsa)\b/.test(norm)) {
    return 'salad';
  }
  return 'savory';
}

const FALLBACK_INGREDIENT_RULES: Array<[RegExp, Ingredient]> = [
  [/\balmonds?\b/, { name: 'Hạnh nhân rang', nameEn: 'Almonds', amount: '200', unit: 'g', aisle: 'pantry' }],
  [/\bcocoa\b/, { name: 'Bột ca cao nguyên chất', nameEn: 'Cocoa powder', amount: '30', unit: 'g', aisle: 'spice' }],
  [/\bchocolate\b/, { name: 'Sô cô la đun chảy', nameEn: 'Chocolate', amount: '150', unit: 'g', aisle: 'pantry' }],
  [/\boreos?\b/, { name: 'Bánh quy Oreo', nameEn: 'Oreo cookies', amount: '12', unit: 'cái', aisle: 'pantry' }],
  [/\bblueberr(?:y|ies)\b/, { name: 'Việt quất tươi', nameEn: 'Blueberries', amount: '150', unit: 'g', aisle: 'vegetable' }],
  [/\bstrawberr(?:y|ies)\b/, { name: 'Dâu tây tươi', nameEn: 'Strawberries', amount: '150', unit: 'g', aisle: 'vegetable' }],
  [/\bmango\b/, { name: 'Xoài chín', nameEn: 'Ripe mango', amount: '2', unit: 'quả', aisle: 'vegetable' }],
  [/\bcinnamon\b/, { name: 'Bột quế thơm', nameEn: 'Ground cinnamon', amount: '1', unit: 'muỗng cà phê', aisle: 'spice' }],
  [/\bhoney\b/, { name: 'Mật ong nguyên chất', nameEn: 'Honey', amount: '2', unit: 'muỗng canh', aisle: 'spice' }],
  [/\bmaple\b/, { name: 'Si-rô cây phong', nameEn: 'Maple syrup', amount: '2', unit: 'muỗng canh', aisle: 'spice' }],
  [/\bvanilla\b/, { name: 'Tinh chất vani', nameEn: 'Vanilla extract', amount: '1', unit: 'muỗng cà phê', aisle: 'spice' }],
  [/\bmatcha\b/, { name: 'Bột trà xanh matcha', nameEn: 'Matcha powder', amount: '2', unit: 'muỗng cà phê', aisle: 'spice' }],
  [/\bsake\b/, { name: 'Rượu sake Nhật', nameEn: 'Sake', amount: '300', unit: 'ml', aisle: 'pantry' }],
  [/\btoffee|caramel\b/, { name: 'Đường nâu & sốt caramel', nameEn: 'Brown sugar & caramel', amount: '120', unit: 'g', aisle: 'spice' }],
  [/\boates?|oatmeal\b/, { name: 'Yến mạch cán', nameEn: 'Rolled oats', amount: '120', unit: 'g', aisle: 'pantry' }],
  [/\bbutter\b/, { name: 'Bơ lạt', nameEn: 'Unsalted butter', amount: '60', unit: 'g', aisle: 'pantry' }],
  [/\bcream\b/, { name: 'Kem tươi (heavy cream)', nameEn: 'Heavy cream', amount: '150', unit: 'ml', aisle: 'pantry' }],
  [/\bcheese|cheddar|mozzarella|parmesan|ricotta\b/, { name: 'Phô mai', nameEn: 'Cheese', amount: '150', unit: 'g', aisle: 'pantry' }],
  [/\bchicken\b/, { name: 'Thịt gà tươi', nameEn: 'Chicken', amount: '450', unit: 'g', aisle: 'meat' }],
  [/\bbeef|steak|roast\b/, { name: 'Thịt bò tươi', nameEn: 'Beef', amount: '450', unit: 'g', aisle: 'meat' }],
  [/\bpork|bacon\b/, { name: 'Thịt heo', nameEn: 'Pork', amount: '400', unit: 'g', aisle: 'meat' }],
  [/\bsalmon\b/, { name: 'Phi lê cá hồi', nameEn: 'Salmon fillets', amount: '400', unit: 'g', aisle: 'seafood' }],
  [/\bshrimp|prawn\b/, { name: 'Tôm tươi bóc vỏ', nameEn: 'Shrimp', amount: '350', unit: 'g', aisle: 'seafood' }],
  [/\bfish\b/, { name: 'Phi lê cá tươi', nameEn: 'Fresh fish', amount: '400', unit: 'g', aisle: 'seafood' }],
  [/\btofu\b/, { name: 'Đậu phụ', nameEn: 'Tofu', amount: '300', unit: 'g', aisle: 'pantry' }],
  [/\bpasta|manicotti|spaghetti|noodle|pad thai\b/, { name: 'Mì / pasta', nameEn: 'Pasta or noodles', amount: '300', unit: 'g', aisle: 'pantry' }],
  [/\brice\b/, { name: 'Gạo thơm', nameEn: 'Rice', amount: '250', unit: 'g', aisle: 'pantry' }],
  [/\bgarlic\b/, { name: 'Tỏi băm', nameEn: 'Garlic', amount: '3', unit: 'tép', aisle: 'vegetable' }],
  [/\bginger\b/, { name: 'Gừng tươi', nameEn: 'Fresh ginger', amount: '1', unit: 'nhánh', aisle: 'vegetable' }],
  [/\bcranberr(?:y|ies)\b/, { name: 'Nam việt quất', nameEn: 'Cranberries', amount: '80', unit: 'g', aisle: 'vegetable' }],
  [/\borange\b/, { name: 'Cam tươi', nameEn: 'Orange', amount: '1', unit: 'quả', aisle: 'vegetable' }],
  [/\blemon|lime\b/, { name: 'Chanh tươi', nameEn: 'Fresh lemon or lime', amount: '1', unit: 'quả', aisle: 'vegetable' }],
  [/\btomato\b/, { name: 'Cà chua', nameEn: 'Tomatoes', amount: '250', unit: 'g', aisle: 'vegetable' }],
  [/\bmushroom\b/, { name: 'Nấm tươi', nameEn: 'Mushrooms', amount: '200', unit: 'g', aisle: 'vegetable' }],
  [/\bavocado\b/, { name: 'Bơ sáp chín', nameEn: 'Avocado', amount: '1', unit: 'quả', aisle: 'vegetable' }],
];

function buildFallbackIngredients(title: string, summary: string, category: RecipeCategory): Ingredient[] {
  const style = detectRssDishStyle(title, category);
  const norm = normalizeDishName(`${title} ${summary.slice(0, 220)}`);
  const base: Ingredient[] = [];
  const seen = new Set<string>();
  const add = (ing: Ingredient) => {
    if (seen.has(ing.name)) return;
    seen.add(ing.name);
    base.push({ ...ing });
  };

  for (const [re, ing] of FALLBACK_INGREDIENT_RULES) {
    // Khong nhap nham hanh/toi/thit vao mon ngot hoac do uong chi vi chu mo ta blog
    if ((style === 'drink' || style === 'sweet_snack' || style === 'baked_sweet') && (ing.aisle === 'meat' || ing.aisle === 'seafood' || ing.name === 'Tỏi băm')) {
      continue;
    }
    if (re.test(norm)) add(ing);
    if (base.length >= 4) break;
  }

  if (style === 'drink') {
    if (base.length === 0) add({ name: 'Nguyên liệu pha chế chính', nameEn: 'Main beverage base', amount: '250', unit: 'ml', aisle: 'pantry' });
    if (base.length < 3) add({ name: 'Mật ong hoặc đường tạo ngọt', nameEn: 'Honey or sugar', amount: '1-2', unit: 'muỗng canh', aisle: 'spice' });
    if (base.length < 3) add({ name: 'Nước lọc / đá viên', nameEn: 'Water or ice', amount: 'vừa đủ', unit: '', aisle: 'pantry' });
    return base;
  }

  if (style === 'sweet_snack') {
    if (base.length === 0) add({ name: 'Hạt hoặc bánh quy nền', nameEn: 'Nuts or cookies', amount: '200', unit: 'g', aisle: 'pantry' });
    if (base.length < 3) add({ name: 'Đường bột hoặc mật ngọt tự nhiên', nameEn: 'Sweetener or powdered sugar', amount: '2', unit: 'muỗng canh', aisle: 'spice' });
    if (base.length < 3) add({ name: 'Dầu dừa hoặc bơ lạt', nameEn: 'Coconut oil or butter', amount: '1', unit: 'muỗng canh', aisle: 'pantry' });
    return base;
  }

  if (style === 'baked_sweet') {
    if (!base.some((i) => /bột|yến mạch|oreo|hạnh nhân/i.test(i.name))) {
      add({ name: 'Bột mì làm bánh', nameEn: 'All-purpose flour', amount: '200', unit: 'g', aisle: 'pantry' });
    }
    if (!base.some((i) => /đường|mật|si-rô/i.test(i.name))) {
      add({ name: 'Đường cát hoặc đường nâu', nameEn: 'Sugar', amount: '100', unit: 'g', aisle: 'spice' });
    }
    if (base.length < 3) {
      add({ name: 'Trứng gà & bơ lạt', nameEn: 'Eggs & unsalted butter', amount: '1', unit: 'phần', aisle: 'pantry' });
    }
    return base;
  }

  if (style === 'salad') {
    if (base.length < 2) add({ name: 'Rau xanh và thảo mộc tươi', nameEn: 'Fresh salad greens & herbs', amount: '200', unit: 'g', aisle: 'vegetable' });
    add({ name: 'Sốt trộn dầu ô liu & chanh', nameEn: 'Olive oil & citrus dressing', amount: '3', unit: 'muỗng canh', aisle: 'spice' });
    return base;
  }

  if (base.length === 0) {
    add({ name: 'Nguyên liệu chính của món', nameEn: 'Primary dish ingredient', amount: '400', unit: 'g', aisle: 'vegetable' });
  }
  if (base.length < 3) {
    add({ name: 'Hành tỏi băm thơm', nameEn: 'Minced garlic & shallots', amount: '2', unit: 'muỗng canh', aisle: 'vegetable' });
  }
  if (base.length < 3) {
    add({ name: 'Gia vị nêm cơ bản (muối, tiêu, dầu ăn)', nameEn: 'Basic seasonings (salt, pepper, oil)', amount: 'vừa đủ', unit: '', aisle: 'spice' });
  }
  return base;
}

function buildFallbackSteps(titleVi: string, rawTitle: string, style: RssDishStyle): CookingStep[] {
  if (style === 'drink') {
    return [
      {
        stepNumber: 1,
        instruction: `Chuẩn bị đầy đủ nguyên liệu tươi và dụng cụ pha chế cho món ${titleVi}.`,
        instructionEn: `Measure and prepare all ingredients for ${rawTitle}.`,
        timerSeconds: 180,
      },
      {
        stepNumber: 2,
        instruction: `Pha trộn hoặc ngâm ủ đều các thành phần để hương vị hòa quyện tự nhiên, điều chỉnh độ ngọt theo khẩu vị.`,
        instructionEn: `Combine and mix or steep the ingredients evenly, adjusting sweetness to taste.`,
        timerSeconds: 300,
      },
      {
        stepNumber: 3,
        instruction: `Rót ${titleVi} ra ly, thêm đá hoặc dùng ấm tùy thích rồi thưởng thức ngay.`,
        instructionEn: `Pour ${rawTitle} into glasses and serve chilled or warm as preferred.`,
      },
    ];
  }

  if (style === 'sweet_snack') {
    return [
      {
        stepNumber: 1,
        instruction: `Chuẩn bị nguyên liệu khô và lót sẵn giấy nến ra khay cho món ${titleVi}.`,
        instructionEn: `Measure ingredients and line a tray with parchment paper for ${rawTitle}.`,
        timerSeconds: 180,
      },
      {
        stepNumber: 2,
        instruction: `Làm nóng chảy phần phủ (sô cô la/mật) hoặc xóc đều lớp bột ca cao bám kín từng miếng ${titleVi}.`,
        instructionEn: `Coat each piece evenly with the melted chocolate or cocoa dusting mixture.`,
        timerSeconds: 420,
      },
      {
        stepNumber: 3,
        instruction: `Để nguội hoặc làm lạnh khoảng 15-20 phút cho lớp áo khô ráo, định hình rồi bảo quản trong hũ kín để thưởng thức.`,
        instructionEn: `Let cool or chill 15-20 minutes until set, then serve or store in an airtight jar.`,
        timerSeconds: 900,
      },
    ];
  }

  if (style === 'baked_sweet') {
    return [
      {
        stepNumber: 1,
        instruction: `Làm nóng lò ở 175-180°C (nếu nướng), cân đong chuẩn nguyên liệu khô và ướt cho món ${titleVi}.`,
        instructionEn: `Preheat the oven if baking and measure all dry and wet ingredients for ${rawTitle}.`,
        timerSeconds: 300,
      },
      {
        stepNumber: 2,
        instruction: `Trộn đều hỗn hợp bột và nhân cho mịn mượt rồi cho vào khuôn, nướng chín vàng thơm (hoặc để lạnh định hình với món lạnh).`,
        instructionEn: `Combine the batter evenly and bake until golden and fragrant (or chill until set for no-bake desserts).`,
        timerSeconds: 1200,
      },
      {
        stepNumber: 3,
        instruction: `Để bánh nguội bớt trên rack trước khi cắt miếng và thưởng thức món ${titleVi}.`,
        instructionEn: `Cool slightly on a rack before slicing and serving ${rawTitle}.`,
        timerSeconds: 300,
      },
    ];
  }

  if (style === 'salad') {
    return [
      {
        stepNumber: 1,
        instruction: `Rửa sạch, để thật ráo và cắt miếng vừa ăn toàn bộ rau củ/trái cây cho món ${titleVi}.`,
        instructionEn: `Wash, dry thoroughly, and chop all fresh produce for ${rawTitle}.`,
        timerSeconds: 300,
      },
      {
        stepNumber: 2,
        instruction: `Khuấy đều phần nước sốt trộn cho cân bằng vị chua, ngọt và béo nhẹ.`,
        instructionEn: `Whisk together the dressing ingredients until smooth and balanced.`,
        timerSeconds: 180,
      },
      {
        stepNumber: 3,
        instruction: `Rưới sốt và trộn nhẹ tay ngay trước khi ăn để giữ độ tươi giòn của món ${titleVi}.`,
        instructionEn: `Drizzle with dressing and toss gently right before serving ${rawTitle}.`,
      },
    ];
  }

  return [
    {
      stepNumber: 1,
      instruction: `Sơ chế sạch các nguyên liệu cho món ${titleVi} và chuẩn bị đầy đủ gia vị cần thiết.`,
      instructionEn: `Prepare and measure all fresh ingredients for ${rawTitle}.`,
      timerSeconds: 300,
    },
    {
      stepNumber: 2,
      instruction: `Chế biến món ${titleVi} trên lửa vừa đến khi nguyên liệu chín thơm và nêm nếm hài hòa.`,
      instructionEn: `Cook ${rawTitle} over medium heat until tender and aromatic, then season to taste.`,
      timerSeconds: 900,
    },
    {
      stepNumber: 3,
      instruction: `Trình bày món ${titleVi} ra đĩa và thưởng thức khi còn nóng.`,
      instructionEn: `Plate ${rawTitle} warm and serve.`,
      timerSeconds: 180,
    },
  ];
}

export function buildRecipeFromRssItem(
  item: Rss2JsonItem,
  sourceName: string,
  addedAt = new Date().toISOString(),
  fallbackImageUrl?: string
): Recipe | null {
  const rawTitle = stripHtml(item.title || '');
  const rawHtml = `${item.content || ''} ${item.description || ''}`;
  const summaryText = cleanRssSummary(stripHtml(item.description || item.content || ''));
  if (!isLikelyCookingRecipe(rawTitle, summaryText)) return null;

  const link = item.link && /^https?:\/\//i.test(item.link) ? item.link : '';
  if (!link) return null;

  const slug = normalizeDishName(rawTitle).replace(/\s+/g, '-').slice(0, 42);
  const seed = hashText(`${sourceName}-${rawTitle}-${link}`);
  const category = inferCategory(`${rawTitle} ${(item.categories || []).join(' ')}`);
  // Ưu tiên ảnh gốc từ bài RSS; chỉ dùng ảnh tự tìm theo đúng tên món nếu bài thiếu thẻ ảnh.
  const image = extractFirstImageUrl(item) || sanitizeExternalDishImageUrl(fallbackImageUrl);
  if (!image) return null;

  const pubMs = item.pubDate ? Date.parse(item.pubDate) : NaN;
  const publishedIso = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : addedAt;

  const wprm = parseWprmFromHtml(rawHtml);
  const style = detectRssDishStyle(rawTitle, category);
  const titleVi = translateDishTitleToVi(rawTitle);

  const ingredients =
    wprm && wprm.ingredients.length >= 2
      ? wprm.ingredients
      : buildFallbackIngredients(rawTitle, summaryText, category);

  const steps =
    wprm && wprm.steps.length >= 2
      ? wprm.steps
      : buildFallbackSteps(titleVi, rawTitle, style);

  const bestSummaryEn = wprm?.summary || summaryText;
  const cleanDescEn =
    bestSummaryEn.length > 260 ? `${bestSummaryEn.slice(0, 257).trim()}...` : bestSummaryEn;

  const prepTimeMinutes = wprm?.prepTimeMinutes ?? (style === 'sweet_snack' || style === 'drink' || style === 'salad' ? 10 : 15);
  const cookTimeMinutes =
    wprm?.cookTimeMinutes ??
    (style === 'drink' || style === 'salad' ? 0 : style === 'sweet_snack' ? 10 : 25 + (seed % 15));
  const servings = wprm?.servings ?? 4;

  const caloriesBase: Record<RecipeCategory, number> = {
    man: 440,
    canh: 240,
    xao: 370,
    chay: 290,
    sang: 330,
    trang_mieng: 320,
  };

  return localizeRecipe({
    id: `world-rss-${seed}-${slug || 'dish'}`,
    title: titleVi,
    titleEn: rawTitle,
    description: '',
    descriptionEn: cleanDescEn,
    category,
    mealTime: category === 'sang' ? 'sang' : category === 'trang_mieng' ? 'all' : 'toi',
    prepTimeMinutes,
    cookTimeMinutes,
    servings,
    calories: caloriesBase[category] + (seed % 5) * 15,
    protein: category === 'man' ? 28 : 14,
    carbs: category === 'trang_mieng' ? 46 : 30,
    fat: 14,
    difficulty: steps.length <= 3 ? 'easy' : steps.length <= 6 ? 'medium' : 'hard',
    region: 'all',
    country: 'Quốc tế',
    countryCode: 'US',
    cuisineZone: 'western',
    image,
    ingredients,
    steps,
    author: { ...LIVE_ADMIN_AUTHOR },
    likesCount: 0,
    createdAt: publishedIso,
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: Array.from(new Set(['Món mới thế giới', ...(item.categories || []).slice(0, 2)])),
    source: {
      provider: 'world-rss',
      id: `${seed}`,
      url: link,
      addedAt,
    },
  });
}

async function fetchJsonWithTimeout<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = globalThis.setTimeout(abort, 8000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    signal?.throwIfAborted();
    return null;
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/**
 * Quét trực tiếp các nguồn món ăn mới ra mắt trên thế giới (TheMealDB Latest + RSS ẩm thực quốc tế)
 * để phát hiện và đẩy ngay món mới lên web/app.
 */
export async function pollLiveWorldNewRecipes(
  existing: Recipe[],
  limit = 4,
  signal?: AbortSignal,
  sources = LIVE_WORLD_RECIPE_SOURCES
): Promise<LivePollResult> {
  signal?.throwIfAborted();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { added: [], sourcesChecked: 0, error: 'offline' };
  }

  const knownIds = new Set(existing.map((r) => r.id));
  const knownNames = new Set(
    existing.flatMap((r) => [normalizeDishName(r.title), normalizeDishName(r.titleEn)]).filter(Boolean)
  );
  const knownUrls = new Set(existing.map((r) => r.source?.url).filter(Boolean) as string[]);
  const knownImages = new Set(existing.map((r) => r.image).filter(Boolean));

  const now = new Date().toISOString();
  const added: Recipe[] = [];

  const accept = (recipe: Recipe | null): boolean => {
    if (!recipe || added.length >= limit) return false;
    const norm = normalizeDishName(recipe.title);
    if (!norm || knownIds.has(recipe.id) || knownNames.has(norm)) return false;
    if (recipe.image && knownImages.has(recipe.image)) return false;
    if (recipe.source?.url && knownUrls.has(recipe.source.url)) return false;
    knownIds.add(recipe.id);
    knownNames.add(norm);
    if (recipe.image) knownImages.add(recipe.image);
    if (recipe.source?.url) knownUrls.add(recipe.source.url);
    added.push(recipe);
    return true;
  };

  const results = await Promise.allSettled(
    sources.map(async (source) => {
      if (source.kind === 'themealdb-latest') {
        const data = await fetchJsonWithTimeout<{ meals: ({ idMeal: string; strMeal: string } & Record<string, string | null>)[] | null }>(source.feedUrl, signal);
        const meals = Array.isArray(data?.meals) ? data!.meals : [];
        return Promise.all(meals.slice(0, 3).map((meal) => resolveMeal(meal, now, knownImages, signal)));
      }
      const rss = await fetchJsonWithTimeout<Rss2JsonResponse>(source.feedUrl, signal);
      const items = Array.isArray(rss?.items) ? rss!.items : [];
      const builtList: Recipe[] = [];
      for (const item of items.slice(0, 4)) {
        const direct = buildRecipeFromRssItem(item, source.name, now);
        if (direct) {
          builtList.push(direct);
          continue;
        }
        // Bài RSS hợp lệ nhưng thiếu thẻ ảnh -> tự tìm ảnh món từ nguồn mở (TheMealDB/Wikipedia/Wikimedia).
        const rawTitle = stripHtml(item.title || '');
        const summary = stripHtml(item.description || item.content || '');
        if (!isLikelyCookingRecipe(rawTitle, summary) || !item.link || !/^https?:\/\//i.test(item.link)) continue;
        if (knownNames.has(normalizeDishName(rawTitle)) || knownUrls.has(item.link)) continue;
        const resolvedImg = await findBestDishImage(rawTitle, { signal, excludeUrls: knownImages });
        if (!resolvedImg) continue;
        const withResolvedImg = buildRecipeFromRssItem(item, source.name, now, resolvedImg);
        if (withResolvedImg) builtList.push(withResolvedImg);
      }
      return builtList;
    })
  );

  signal?.throwIfAborted();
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

  const translated = added.length > 0 ? await translateRecipesToVietnamese(added, { forceStepsFromEn: true }) : [];
  signal?.throwIfAborted();
  return { added: translated, sourcesChecked };
}
