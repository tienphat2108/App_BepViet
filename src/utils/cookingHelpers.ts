import { unverifiedDuration } from './mealDbReview';
import type { CookingStep, Ingredient, Language, Recipe, UserDietaryProfile } from '../types';
import { normalizeIngredientName } from './shopping';

export type RecipeSortOption = 'default' | 'fastest' | 'popular' | 'pantry' | 'budget';

export type AllergenKey = 'seafood' | 'dairy' | 'nuts' | 'eggs';

export type BudgetTier = 'all' | 'under_50k' | '50k_100k' | 'over_100k';

export const ALLERGEN_OPTIONS: { id: AllergenKey; labelVi: string; labelEn: string }[] = [
  { id: 'seafood', labelVi: 'Hải sản', labelEn: 'Seafood' },
  { id: 'dairy', labelVi: 'Sữa & Phô mai', labelEn: 'Dairy' },
  { id: 'nuts', labelVi: 'Đậu phộng / Hạt', labelEn: 'Peanuts & Nuts' },
  { id: 'eggs', labelVi: 'Trứng', labelEn: 'Eggs' },
];

export const BUDGET_OPTIONS: { id: BudgetTier; labelVi: string; labelEn: string }[] = [
  { id: 'all', labelVi: 'Mọi mức giá', labelEn: 'Any budget' },
  { id: 'under_50k', labelVi: 'Dưới 50k', labelEn: 'Under 50k' },
  { id: '50k_100k', labelVi: '50k - 100k', labelEn: '50k - 100k' },
  { id: 'over_100k', labelVi: 'Trên 100k', labelEn: 'Over 100k' },
];

export function incompleteIngredients(recipe: Recipe): boolean {
  if (recipe.detailLoaded === false && !recipe.ingredients?.length && (recipe.ingredientKeys?.length ?? 0) > 0) {
    return false;
  }
  return !recipe.ingredients?.length || recipe.ingredients.some(i =>
    !i.name?.trim() || /theo công thức gốc|main recipe ingredients|unknown ingredient/i.test(i.name + ' ' + i.nameEn));
}

export function recipeHasAllergen(recipe: Recipe, allergen: AllergenKey): boolean {
  const ingredients = recipe.ingredients ?? [];
  const raw = [recipe.title, recipe.titleEn, recipe.description, recipe.descriptionEn,
    ...(recipe.tags ?? []), ...(recipe.ingredientKeys ?? []), ...ingredients.flatMap(i => [i.name, i.nameEn]),
    ...(recipe.steps ?? []).flatMap(s => [s.instruction, s.instructionEn])].join('\n').toLowerCase();
  const text = normalizeIngredientName(raw);
  switch (allergen) {
    case 'seafood':
      // Không bỏ dấu "của", "cà" rồi so với "cua", "cá".
      return ingredients.some(i => i.aisle === 'seafood') ||
        /(?:^|[^\p{L}])(?:cá|cua|ghẹ|mực|ốc|hến|sò|hàu|tép|lươn|sứa)(?!\p{L})/u.test(raw.replace(/tép\s+tỏi/g, '')) ||
        /\b(tom|tep kho|hai san|ngao|ngheu|bach tuoc|cha cua|cua dong|cua bien|ca (loc|hoi|thu|ro|basa|chep|ngu|com|tram|tre|nuc|bong|dieu hong|phi le)|nuoc mam|mam (ruoc|tep|ca)|dau hao|prawns?|shrimps?|crabs?|fish|seafood|shellfish|squid|octopus|salmon|tuna|cod|sardines?|anchov(?:y|ies)|oysters?|clams?|mussels?|scallops?|lobsters?|surimi)\b/.test(text) ||
        ingredients.some(i => /^(ca|cua|muc|ghe)$/i.test(i.name?.trim()));
    case 'eggs':
      return /\b(trung|eggs?|yolks?)\b/.test(text.replace(/\begg[ -]?plants?\b|\btrung (quoc|bo|binh|tam|dong)\b/g, ''));
    case 'nuts':
      return /\b(dau phong|lac rang|hat dieu|hanh nhan|oc cho|hat de|mac ca|peanuts?|almonds?|cashews?|walnuts?|pistachios?|hazelnuts?)\b/.test(text)
        || ingredients.some(i => /^lạc\b/i.test(i.name));
    case 'dairy':
      return /\b(sua tuoi|sua dac|sua chua|sua bot|whipping|cream|pho mai|pho mat|cheese|bo lat|milk|butter|yogurt|yoghurt|whey)\b/.test(text)
        || ingredients.some(i => /^sữa$/i.test(i.name));
    default:
      return false;
  }
}

export function matchesDietaryExclusions(recipe: Recipe, excluded: string[]): boolean {
  return excluded.length > 0 && (incompleteIngredients(recipe) ||
    excluded.some(key => recipeHasAllergen(recipe, key as AllergenKey)));
}

export function matchesBudgetTier(costVnd: number, tier: BudgetTier): boolean {
  if (tier === 'all') return true;
  if (tier === 'under_50k') return costVnd < 50000;
  if (tier === '50k_100k') return costVnd >= 50000 && costVnd <= 100000;
  return costVnd > 100000;
}

interface SubstitutionRule {
  keywords: string[];
  vi: string;
  en: string;
}

const SUBSTITUTION_RULES: SubstitutionRule[] = [
  {
    keywords: ['nuoc dua'],
    vi: 'Thay bằng nước lọc pha 1-2 muỗng đường phèn (thêm 1 muỗng nước cốt dừa nếu muốn béo).',
    en: 'Use water with 1-2 tbsp rock sugar (add 1 tbsp coconut milk for richness).',
  },
  {
    keywords: ['nuoc mam'],
    vi: 'Thay bằng nước tương (xì dầu) + chút muối, hoặc nước mắm chay nấm hương.',
    en: 'Swap with soy sauce + a pinch of salt, or mushroom vegan fish sauce.',
  },
  {
    keywords: ['dau hao'],
    vi: 'Trộn nước tương với mật ong hoặc đường nâu theo tỉ lệ 2:1.',
    en: 'Mix soy sauce with honey or brown sugar in a 2:1 ratio.',
  },
  {
    keywords: ['doc mung', 'bac ha'],
    vi: 'Thay bằng bắp chuối bào, giá đỗ hoặc thân cần tây cắt vát.',
    en: 'Substitute with banana blossom, bean sprouts, or sliced celery stalks.',
  },
  {
    keywords: ['me chua', 'cot me'],
    vi: 'Thay bằng nước cốt chanh tươi, sấu, khế chua hoặc cà chua chín.',
    en: 'Replace with fresh lime juice, sour starfruit, or extra ripe tomatoes.',
  },
  {
    keywords: ['whipping', 'kem tuoi'],
    vi: 'Thay bằng sữa tươi không đường đánh cùng chút bơ lạt hoặc sữa chua Hy Lạp.',
    en: 'Use whole milk with melted butter or Greek yogurt.',
  },
  {
    keywords: ['ruou vang'],
    vi: 'Thay bằng nước ép nho không đường + 1 muỗng canh giấm táo hoặc nước dùng bò.',
    en: 'Swap with unsweetened grape juice + 1 tbsp apple cider vinegar or beef broth.',
  },
  {
    keywords: ['bo lat', 'butter'],
    vi: 'Thay bằng dầu ô liu hoặc dầu thực vật (giảm còn 3/4 định lượng).',
    en: 'Replace with olive oil or neutral vegetable oil (use 3/4 the amount).',
  },
  {
    keywords: ['mat ong', 'honey'],
    vi: 'Thay bằng đường nâu, đường thốt nốt hoặc siro mạch nha.',
    en: 'Substitute with brown sugar, palm sugar, or maple syrup.',
  },
  {
    keywords: ['ba chi', 'ba roi'],
    vi: 'Thay bằng thịt nạc vai (ít mỡ hơn) hoặc đậu phụ chiên vàng nếu muốn ăn chay.',
    en: 'Use pork shoulder (leaner) or crispy fried tofu for a plant-based option.',
  },
  {
    keywords: ['ca loc'],
    vi: 'Thay bằng cá basa phi lê, cá điêu hồng hoặc cá bông lau đều hợp.',
    en: 'Swap with basa fillet, red tilapia, or catfish steaks.',
  },
  {
    keywords: ['hanh tim'],
    vi: 'Thay bằng hành tây cắt hạt lựu hoặc phần đầu trắng hành lá.',
    en: 'Use finely diced yellow onion or the white parts of scallions.',
  },
  {
    keywords: ['hoa hoi', 'thao qua'],
    vi: 'Thay bằng 1/2 muỗng cà phê ngũ vị hương hoặc gói gia vị nấu phở đóng sẵn.',
    en: 'Use 1/2 tsp five-spice powder or a pre-mixed pho spice packet.',
  },
  {
    keywords: ['bot nang', 'bot bap'],
    vi: 'Thay bằng bột mì đa dụng hoặc bột gạo (tăng thêm khoảng 20% lượng).',
    en: 'Substitute with all-purpose flour or rice flour (add ~20% more).',
  },
  {
    keywords: ['dau phu', 'dau hu'],
    vi: 'Thay bằng tàu hũ ky, đậu hũ non hoặc nấm đùi gà áp chảo.',
    en: 'Swap with tofu skin, silken tofu, or seared king oyster mushrooms.',
  },
  {
    keywords: ['sua tuoi', 'milk'],
    vi: 'Thay bằng sữa đậu nành không đường, sữa yến mạch hoặc sữa hạt.',
    en: 'Replace with unsweetened soy milk, oat milk, or almond milk.',
  },
  {
    keywords: ['pho mai', 'cheese'],
    vi: 'Có thể thay bằng bơ thực vật hoặc bỏ qua nếu ăn thanh đạm ít béo.',
    en: 'Use plant butter or omit for a lighter dairy-free version.',
  },
];

export function getIngredientSubstitution(
  ingredientName: string,
  language: Language
): string | null {
  const norm = normalizeIngredientName(ingredientName);
  if (!norm) return null;
  for (const rule of SUBSTITUTION_RULES) {
    if (rule.keywords.some((kw) => norm.includes(kw))) {
      return language === 'en' ? rule.en : rule.vi;
    }
  }
  return null;
}

export type VoiceCookingCommand = 'next' | 'prev' | 'read' | 'timer_toggle' | 'ingredients';

export type VoiceCookingAction =
  | { type: VoiceCookingCommand | 'timer_pause' | 'timer_start' | 'rescue' }
  | { type: 'timer_set'; minutes: number };

function spokenMinutes(text: string): number {
  if (/^\d+$/.test(text)) return Number(text);
  const digits = ['khong', 'mot', 'hai', 'ba', 'bon', 'nam', 'sau', 'bay', 'tam', 'chin'];
  const english = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const [first, second, third] = text.split(' ');
  if (!second) {
    if (first === 'muoi') return 10;
    if (tens.includes(first)) return (tens.indexOf(first) + 2) * 10;
    return Math.max(digits.indexOf(first), english.indexOf(first));
  }
  if (tens.includes(first)) {
    const unit = english.indexOf(second);
    return !third && unit > 0 && unit < 10 ? (tens.indexOf(first) + 2) * 10 + unit : 0;
  }
  const ten = first === 'muoi' ? 1 : second === 'muoi' ? digits.indexOf(first) : 0;
  const last = first === 'muoi' ? second : third;
  if (ten < 1 || (first === 'muoi' && third)) return 0;
  if (!last) return ten * 10;
  const unit = last === 'lam' ? 5 : last === 'tu' ? 4 : digits.indexOf(last);
  return unit > 0 ? ten * 10 + unit : 0;
}

export function parseVoiceCookingAction(transcript: string): VoiceCookingAction | null {
  const text = normalizeIngredientName(transcript).replace(/[.!?]+$/, '').trim()
    .replace(/^(?:please|hay) /, '').replace(/ (?:please|giup toi|giup minh)$/, '');
  const timer = text.match(/^(?:(?:dat |bat dau )?(?:hen gio|dong ho|dem gio)(?: trong)?|(?:(?:set|start) (?:a |the )?)?timer(?: for)?) ([a-z0-9]+(?: [a-z]+){0,2}) (?:phut|minutes?|mins?)$/)
    ?? text.match(/^(?:set |start )?(?:a )?([a-z0-9]+(?: [a-z]+){0,2})[ -]minute timer$/);
  if (timer) {
    const minutes = spokenMinutes(timer[1]);
    return minutes >= 1 && minutes <= 1440 ? { type: 'timer_set', minutes } : null;
  }
  if (/^(?:tam dung|dung gio|dung|pause|stop)(?: (?:hen gio|dong ho|the timer|timer))?$/.test(text)) return { type: 'timer_pause' };
  if (/^(?:bat dau|tiep tuc|start|resume)(?: (?:hen gio|dong ho|the timer|timer))?$/.test(text)) return { type: 'timer_start' };
  if (/^(?:mo |open )?(?:cuu mon(?: an)?|bac si cuu mon|dish rescue|rescue(?: my dish)?)$/.test(text)) return { type: 'rescue' };
  if (/^(?:tiep|tiep theo|(?:chuyen )?buoc (?:tiep(?: theo)?|sau)|next(?: step)?|forward)$/.test(text)) return { type: 'next' };
  if (/^(?:quay lai(?: buoc truoc)?|buoc truoc|lui lai|previous(?: step)?|(?:go )?back)$/.test(text)) return { type: 'prev' };
  if (/^(?:(?:doc(?: lai)?|nghe lai)(?: buoc(?: nay)?)?|(?:repeat|read|speak)(?: (?:this|the) step)?(?: again)?)$/.test(text)) return { type: 'read' };
  if (/^(?:hen gio|dem gio|timer)$/.test(text)) return { type: 'timer_toggle' };
  if (/^(?:mo |dong |show |hide )?(?:nguyen lieu|thanh phan|ingredients)$/.test(text)) return { type: 'ingredients' };
  return null;
}

export function parseVoiceCookingCommand(transcript: string): VoiceCookingCommand | null {
  const action = parseVoiceCookingAction(transcript);
  if (!action || action.type === 'rescue' || action.type === 'timer_set') return null;
  if (action.type === 'timer_pause' || action.type === 'timer_start') return 'timer_toggle';
  return action.type;
}

export interface CookwareItem {
  id: string;
  labelVi: string;
  labelEn: string;
}

interface CookwareRule extends CookwareItem {
  keywords: string[];
}

const COOKWARE_RULES: CookwareRule[] = [
  {
    id: 'air_fryer',
    labelVi: 'Nồi chiên không dầu',
    labelEn: 'Air fryer',
    keywords: ['noi chien khong dau', 'air fryer', 'air-fryer'],
  },
  {
    id: 'rice_cooker',
    labelVi: 'Nồi cơm điện',
    labelEn: 'Rice cooker',
    keywords: ['noi com dien', 'rice cooker'],
  },
  {
    id: 'pressure_cooker',
    labelVi: 'Nồi áp suất',
    labelEn: 'Pressure cooker',
    keywords: ['noi ap suat', 'pressure cooker', 'instant pot'],
  },
  {
    id: 'claypot',
    labelVi: 'Nồi đất / tộ kho',
    labelEn: 'Claypot',
    keywords: ['noi dat', 'to dat', 'claypot', 'clay pot', 'tagine'],
  },
  {
    id: 'steamer',
    labelVi: 'Nồi / xửng hấp',
    labelEn: 'Steamer',
    keywords: ['xung hap', 'noi hap', 'hap cach thuy', 'steamer', 'steam basket'],
  },
  {
    id: 'oven',
    labelVi: 'Lò nướng & khay',
    labelEn: 'Oven & baking tray',
    keywords: ['lo nuong', 'khay nuong', 'dut lo', 'oven', 'baking sheet', 'baking tray', 'roasting tin'],
  },
  {
    id: 'grill',
    labelVi: 'Vỉ / bếp nướng',
    labelEn: 'Grill',
    keywords: ['vi nuong', 'than hoa', 'bep nuong', 'grill', 'barbecue'],
  },
  {
    id: 'pan',
    labelVi: 'Chảo',
    labelEn: 'Pan / Skillet',
    keywords: ['chao', 'ap chao', 'xao', 'chien', 'ran', 'phi thom', 'skillet', 'frying pan', 'wok', 'saute', 'pan-fry', 'stir-fry'],
  },
  {
    id: 'pot',
    labelVi: 'Nồi nấu',
    labelEn: 'Cooking pot',
    keywords: ['noi', 'dun soi', 'ham', 'ninh', 'luoc', 'chan', 'kho', 'nau canh', 'saucepan', 'stockpot', 'boil', 'simmer', 'pot'],
  },
  {
    id: 'blender',
    labelVi: 'Máy xay',
    labelEn: 'Blender',
    keywords: ['may xay', 'xay nhuyen', 'xay min', 'blender', 'food processor'],
  },
  {
    id: 'strainer',
    labelVi: 'Rây lọc / rổ',
    labelEn: 'Strainer / Colander',
    keywords: ['ray loc', 'ray', 'vot ra', 'de rao', 'loc qua', 'strainer', 'sieve', 'colander', 'drain'],
  },
  {
    id: 'knife_board',
    labelVi: 'Dao & thớt',
    labelEn: 'Knife & cutting board',
    keywords: ['cat', 'thai', 'bam', 'xat', 'got vo', 'dap dap', 'bo doi', 'chop', 'slice', 'dice', 'mince', 'peel', 'cut'],
  },
  {
    id: 'mixing_bowl',
    labelVi: 'Tô trộn / ướp',
    labelEn: 'Mixing bowl',
    keywords: ['uop', 'tron deu', 'to lon', 'au tron', 'bat tron', 'pha sot', 'pha nuoc cham', 'marinate', 'mixing bowl', 'whisk'],
  },
];

const INGREDIENT_MATCH_STOPWORDS = new Set([
  'tuoi', 'kho', 'chin', 'xay', 'bam', 'thai', 'cat', 'lat', 'mieng', 'cu', 'qua', 'trai', 'bo',
  'lon', 'nho', 'vua', 'ngon', 'nguyen', 'chat', 'khong', 'duong', 'it', 'nhieu', 'da', 'soc',
  'fresh', 'dried', 'ground', 'chopped', 'sliced', 'minced', 'diced', 'large', 'small', 'medium',
  'whole', 'boneless', 'skinless', 'extra', 'virgin', 'raw', 'cooked', 'ripe', 'optional', 'to', 'taste',
]);

const SHORT_AMBIGUOUS_TOKENS = new Set(['ca', 'bo', 'me', 'ot', 'dau', 'la', 'cu', 'da', 'de', 'an']);

function hasWholePhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  if (haystack === phrase) return true;
  return ` ${haystack} `.includes(` ${phrase} `);
}

function hasWholePhrasePadded(paddedHaystack: string, phrase: string): boolean {
  return paddedHaystack.includes(` ${phrase} `);
}

function buildIngredientSearchPhrases(ingredient: Ingredient): string[] {
  const rawNames = [ingredient.name, ingredient.nameEn].filter((v): v is string => Boolean(v && v.trim()));
  const phrases = new Set<string>();

  for (const raw of rawNames) {
    const cleaned = normalizeIngredientName(raw.replace(/\([^)]*\)/g, ' '));
    if (!cleaned) continue;
    phrases.add(cleaned);

    const words = cleaned.split(' ').filter((w) => w.length >= 2 && !INGREDIENT_MATCH_STOPWORDS.has(w));
    // Cụm 2 từ liền kề có nghĩa (VD: "thit ba", "ba chi", "nuoc mam", "hanh tim", "suon non")
    for (let i = 0; i < words.length - 1; i += 1) {
      phrases.add(`${words[i]} ${words[i + 1]}`);
    }
    // Từ đơn đủ dài và không mơ hồ (VD: "toi", "gung", "tom", "muc", "trung", "duong", "muoi")
    if (words.length === 1 && words[0].length >= 3 && !SHORT_AMBIGUOUS_TOKENS.has(words[0])) {
      phrases.add(words[0]);
    } else if (words.length > 1) {
      const head = words[0];
      if (head.length >= 4 && !SHORT_AMBIGUOUS_TOKENS.has(head) && head !== 'thit' && head !== 'nuoc' && head !== 'hat') {
        phrases.add(head);
      }
    }
  }

  return Array.from(phrases);
}

/** Trích xuất danh sách nguyên liệu của công thức xuất hiện trong một bước nấu cụ thể. */
export function extractStepIngredients(step: CookingStep, ingredients: Ingredient[]): Ingredient[] {
  const stepText = normalizeIngredientName(`${step.instruction || ''} ${step.instructionEn || ''}`);
  if (!stepText) return [];
  const paddedStep = ` ${stepText} `;

  const matched: Ingredient[] = [];
  for (const ing of ingredients) {
    const phrases = buildIngredientSearchPhrases(ing);
    if (phrases.some((phrase) => hasWholePhrasePadded(paddedStep, phrase))) {
      matched.push(ing);
    }
  }
  return matched;
}

const POT_CONFIRM_KEYWORDS = ['dun soi', 'ham', 'ninh', 'luoc', 'nau canh', 'boil', 'simmer'];
const cookwareCache = new WeakMap<Recipe, CookwareItem[]>();

/** Nhận diện dụng cụ bếp cần dùng từ hướng dẫn của một bước nấu. */
export function extractStepCookware(step: CookingStep): CookwareItem[] {
  const stepText = normalizeIngredientName(`${step.instruction || ''} ${step.instructionEn || ''}`);
  if (!stepText) return [];
  const paddedStep = ` ${stepText} `;

  const matched: CookwareItem[] = [];
  const matchedIds = new Set<string>();

  for (const rule of COOKWARE_RULES) {
    if (rule.keywords.some((kw) => hasWholePhrasePadded(paddedStep, kw))) {
      // Nếu đã nhận diện nồi đặc thù (chiên không dầu / cơm điện / áp suất / đất / hấp), tránh trùng "nồi nấu" trừ khi có từ động từ đun/luộc/kho
      if (
        rule.id === 'pot' &&
        (matchedIds.has('air_fryer') ||
          matchedIds.has('rice_cooker') ||
          matchedIds.has('pressure_cooker') ||
          matchedIds.has('claypot') ||
          matchedIds.has('steamer')) &&
        !POT_CONFIRM_KEYWORDS.some((kw) => hasWholePhrasePadded(paddedStep, kw))
      ) {
        continue;
      }
      matchedIds.add(rule.id);
      matched.push({ id: rule.id, labelVi: rule.labelVi, labelEn: rule.labelEn });
    }
  }

  return matched;
}

/** Tổng hợp toàn bộ dụng cụ bếp cần chuẩn bị cho cả công thức trước khi vào Bước 1. */
export function extractRecipeCookware(recipe: Recipe): CookwareItem[] {
  const cached = cookwareCache.get(recipe);
  if (cached) return cached;
  const seen = new Map<string, CookwareItem>();
  for (const step of recipe.steps) {
    for (const item of extractStepCookware(step)) {
      if (!seen.has(item.id)) {
        seen.set(item.id, item);
      }
    }
  }
  const result =
    seen.size === 0
      ? [{ id: 'basic_prep', labelVi: 'Dao, thớt & tô trộn', labelEn: 'Knife, board & bowl' }]
      : Array.from(seen.values());
  cookwareCache.set(recipe, result);
  return result;
}

// ==========================================
// DISLIKES (Tách riêng với dị ứng y khoa) & PRACTICAL HOME-COOKING TAGS
// ==========================================

export type DislikeKey = 'scallion' | 'cilantro' | 'bitter_melon' | 'shrimp_paste' | 'offal' | 'spicy';

export const DISLIKE_OPTIONS: { id: DislikeKey; labelVi: string; labelEn: string; keywords: string[] }[] = [
  {
    id: 'scallion',
    labelVi: 'Hành lá',
    labelEn: 'Scallions',
    keywords: ['hanh la', 'hanh hoa', 'scallion', 'scallions', 'green onion', 'green onions', 'spring onion', 'spring onions'],
  },
  {
    id: 'cilantro',
    labelVi: 'Rau mùi / ngò rí',
    labelEn: 'Cilantro',
    keywords: ['rau mui', 'ngo ri', 'mui tau', 'ngo gai', 'cilantro', 'coriander'],
  },
  {
    id: 'bitter_melon',
    labelVi: 'Mướp đắng / khổ qua',
    labelEn: 'Bitter melon',
    keywords: ['kho qua', 'muop dang', 'bitter melon', 'bitter gourd'],
  },
  {
    id: 'shrimp_paste',
    labelVi: 'Mắm tôm / mắm ruốc',
    labelEn: 'Shrimp paste',
    keywords: ['mam tom', 'mam ruoc', 'mam nem', 'shrimp paste'],
  },
  {
    id: 'offal',
    labelVi: 'Nội tạng',
    labelEn: 'Offal',
    keywords: ['noi tang', 'chao long', 'pha lau', 'long heo', 'long lon', 'long bo', 'gan heo', 'gan ga', 'tim heo', 'bao tu', 'da day', 'cat heo', 'liver', 'tripe', 'offal', 'gizzard', 'pork kidney', 'beef kidney', 'intestines'],
  },
  {
    id: 'spicy',
    labelVi: 'Đồ cay / ớt',
    labelEn: 'Spicy / Chili',
    keywords: ['ot hiem', 'ot tuoi', 'ot bot', 'tuong ot', 'sa te', 'kim chi', 'spicy', 'chili', 'chilli', 'cay nong', 'sriracha', 'cay dam'],
  },
];

export type KitchenFilters = Partial<Pick<UserDietaryProfile,
  'excludedAllergens' | 'dislikedIngredients' | 'kitchenAppliances' | 'dietGoal' | 'householdSize'>>;

export function matchesKitchenProfile(recipe: Recipe, profile?: KitchenFilters, extraAllergens: string[] = []): boolean {
  if (matchesDietaryExclusions(recipe, extraAllergens) ||
      matchesDietaryExclusions(recipe, profile?.excludedAllergens ?? [])) return false;
  if (profile?.dislikedIngredients?.length &&
      (incompleteIngredients(recipe) || profile.dislikedIngredients.some(d => recipeHasDislike(recipe, d)))) return false;
  const tools = profile?.kitchenAppliances;
  if (!tools?.includes('no_oven') && !tools?.includes('single_stove')) return true;
  const steps = (recipe.steps ?? []).flatMap(s => [s.instruction, s.instructionEn]);
  const text = normalizeIngredientName([recipe.title, recipe.titleEn, recipe.description, recipe.descriptionEn,
    ...(recipe.tags ?? []), ...steps].join(' | '));
  if (tools.includes('no_oven') && /\b(lo nuong|dut lo|(lam nong lo|cho vao lo)(?! vi song)|oven|bake (at|for|until)|broiler)\b/.test(
    text.replace(/\b(khong (can|dung) lo nuong|no[- ]oven|oven[- ]free|dutch oven)\b/g, ''))) return false;
  return !tools.includes('single_stove') || !/\b((hai|2|nhieu) bep|bep (doi|thu hai)|second burner|two burners)\b/.test(text);
}

export function recipeHasDislike(recipe: Recipe, dislike: string): boolean {
  const normalized = normalizeIngredientName(dislike);
  if (!normalized) return false;
  const option = DISLIKE_OPTIONS.find(o => o.id === normalized || o.keywords.includes(normalized) ||
    normalizeIngredientName(o.labelVi) === normalized);
  const raw = [recipe.title, recipe.titleEn, recipe.description, recipe.descriptionEn,
    ...(recipe.tags ?? []), ...(recipe.ingredientKeys ?? []),
    ...(recipe.ingredients ?? []).flatMap(i => [i.name, i.nameEn]),
    ...(recipe.steps ?? []).flatMap(s => [s.instruction, s.instructionEn])].join(' | ').toLowerCase();
  if (option?.id === 'spicy' && /(?<!\p{L})(cay|ớt(?!\s+chuông))(?!\p{L})/u.test(raw)) return true;
  if (option?.id === 'offal' && /(?<!\p{L})(gan|tim|lòng|ruột|thận|cật|dạ dày|mề|phổi|óc|huyết|tiết)\s+(bò|gà|vịt|heo|lợn|dê|ngỗng|non|già)(?!\p{L})/u.test(raw)) return true;
  const text = normalizeIngredientName(raw).replace(/[^a-z0-9]+/g, ' ').trim();
  return (option?.keywords ?? [normalized]).some(k => hasWholePhrase(text, k.trim()));
}

export type PracticalMealTag = 'lunchbox' | 'reheat_friendly' | 'freezable' | 'one_pot';

export const PRACTICAL_MEAL_TAG_OPTIONS: {
  id: PracticalMealTag;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
}[] = [
  {
    id: 'lunchbox',
    labelVi: 'Cơm hộp văn phòng',
    labelEn: 'Office lunchbox',
    shortVi: 'Cơm hộp',
    shortEn: 'Lunchbox',
  },
  {
    id: 'reheat_friendly',
    labelVi: 'Hâm lại vẫn ngon',
    labelEn: 'Reheat-friendly',
    shortVi: 'Hâm ngon',
    shortEn: 'Reheats well',
  },
  {
    id: 'freezable',
    labelVi: 'Trữ đông được',
    labelEn: 'Freezable',
    shortVi: 'Trữ đông',
    shortEn: 'Freezable',
  },
  {
    id: 'one_pot',
    labelVi: 'Nấu 1 nồi (ít rửa chén)',
    labelEn: 'One-pot meal',
    shortVi: 'Nấu 1 nồi',
    shortEn: 'One-pot',
  },
];

const FRESH_FRAGILE_KEYWORDS = [
  'goi cuon', 'salad', 'nom ', 'sinh to', 'smoothie', 'kem ', 'ice cream', 'banh mi', 'bruschetta', 'taco', 'mojito', 'caipirinha',
];

const BRAISE_STEW_KEYWORDS = [
  'kho', 'rim', 'ham', 'ca ri', 'curry', 'stew', 'sot ca', 'sot tieu', 'sot chua ngot', 'xao', 'ap chao', 'rang', 'nuong', 'braised', 'roast', 'teriyaki', 'bolognese', 'ragu', 'chilli', 'tagine',
];

const FREEZABLE_KEYWORDS = [
  'kho', 'ham', 'ca ri', 'curry', 'stew', 'sot', 'thit vien', 'cha gio', 'ha cao', 'dumpling', 'banh bao', 'nuong', 'braised', 'meatball', 'bolognese', 'tagine', 'chilli',
];

const practicalBlobCache = new WeakMap<Recipe, string>();

export function recipeMatchesPracticalTag(recipe: Recipe, tag: PracticalMealTag): boolean {
  if (tag === 'one_pot') {
    if (unverifiedDuration(recipe) || recipe.prepTimeMinutes + recipe.cookTimeMinutes > 50) return false;
    const cookware = extractRecipeCookware(recipe);
    const heatVessels = cookware.filter((c) =>
      ['pot', 'pan', 'claypot', 'rice_cooker', 'pressure_cooker', 'air_fryer', 'steamer', 'oven'].includes(c.id)
    );
    return heatVessels.length <= 1;
  }

  let blob = practicalBlobCache.get(recipe);
  if (blob === undefined) {
    blob = normalizeIngredientName(
      `${recipe.title} ${recipe.titleEn ?? ''} ${recipe.description} ${(recipe.tags || []).join(' ')}`
    );
    practicalBlobCache.set(recipe, blob);
  }
  const isFragileFresh = FRESH_FRAGILE_KEYWORDS.some((kw) => blob.includes(kw));

  if (tag === 'lunchbox') {
    if (recipe.category === 'canh' || recipe.category === 'trang_mieng') return false;
    if (isFragileFresh && !blob.includes('com to')) return false;
    if (blob.includes('pho ') || blob.includes('bun rieu') || blob.includes('bun bo') || blob.includes('ramen') || blob.includes('chao ')) {
      return false;
    }
    return recipe.category === 'man' || recipe.category === 'xao' || recipe.category === 'chay' || BRAISE_STEW_KEYWORDS.some((kw) => blob.includes(kw));
  }

  if (tag === 'reheat_friendly') {
    if (isFragileFresh || recipe.category === 'trang_mieng') return false;
    return (
      recipe.category === 'man' ||
      recipe.category === 'canh' ||
      BRAISE_STEW_KEYWORDS.some((kw) => blob.includes(kw))
    );
  }

  if (tag === 'freezable') {
    if (isFragileFresh || recipe.category === 'trang_mieng' || recipe.category === 'xao') return false;
    return FREEZABLE_KEYWORDS.some((kw) => blob.includes(kw));
  }

  return false;
}

export function getRecipePracticalTags(recipe: Recipe): PracticalMealTag[] {
  return PRACTICAL_MEAL_TAG_OPTIONS.filter((opt) => recipeMatchesPracticalTag(recipe, opt.id)).map(
    (opt) => opt.id
  );
}

const BASIC_PREVIEW_SKIP = new Set([
  'muoi', 'duong', 'nuoc loc', 'nuoc soi', 'nuoc', 'dau an', 'tieu', 'hat tieu', 'bot ngot', 'hat nem',
  'salt', 'sugar', 'water', 'cooking oil', 'vegetable oil', 'black pepper', 'pepper', 'oil',
]);

/** Lấy 4-5 nguyên liệu chính tiêu biểu để hiện nhanh ngay dưới tên món trên kết quả tìm kiếm. */
export function getRecipeKeyIngredientsPreview(
  recipe: Recipe,
  language: Language,
  limit = 4
): string[] {
  const isEn = language === 'en';
  const primary: string[] = [];
  const secondary: string[] = [];

  if (recipe.ingredients.length === 0 && recipe.ingredientKeys && recipe.ingredientKeys.length > 0) {
    return recipe.ingredientKeys.slice(0, limit);
  }

  for (const ing of recipe.ingredients) {
    const label = (isEn && ing.nameEn ? ing.nameEn : ing.name).replace(/\([^)]*\)/g, '').trim();
    if (!label) continue;
    const norm = normalizeIngredientName(ing.name);
    if (BASIC_PREVIEW_SKIP.has(norm)) {
      secondary.push(label);
    } else {
      primary.push(label);
    }
  }

  const combined = [...primary, ...secondary];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of combined) {
    const key = normalizeIngredientName(item);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= limit) break;
  }
  return unique;
}
