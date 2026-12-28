import type {
  AisleType,
  Ingredient,
  PantryExpiryState,
  PantryItem,
  PantryZone,
  Recipe,
  RecipeIngredientMatch,
  RecipePantryMatch,
  ShoppingItem,
} from '../types';
import {
  mergeQuantities,
  normalizeIngredientName,
  parseQuantityPart,
  resolveShoppingAisle,
} from './shopping';

export interface QuickPantryPreset {
  name: string;
  nameEn: string;
  defaultQuantity: string;
  aisle: AisleType;
  zone: PantryZone;
  defaultDays?: number;
}

export const QUICK_PANTRY_PRESETS: QuickPantryPreset[] = [
  // Thit & Trung
  { name: 'Thịt ba chỉ', nameEn: 'Pork belly', defaultQuantity: '500 g', aisle: 'meat', zone: 'fridge', defaultDays: 3 },
  { name: 'Thịt heo xay', nameEn: 'Ground pork', defaultQuantity: '300 g', aisle: 'meat', zone: 'fridge', defaultDays: 2 },
  { name: 'Sườn non', nameEn: 'Pork ribs', defaultQuantity: '500 g', aisle: 'meat', zone: 'fridge', defaultDays: 3 },
  { name: 'Thịt bò', nameEn: 'Beef', defaultQuantity: '300 g', aisle: 'meat', zone: 'fridge', defaultDays: 3 },
  { name: 'Ức gà', nameEn: 'Chicken breast', defaultQuantity: '400 g', aisle: 'meat', zone: 'fridge', defaultDays: 3 },
  { name: 'Trứng gà', nameEn: 'Chicken eggs', defaultQuantity: '10 quả', aisle: 'meat', zone: 'fridge', defaultDays: 14 },
  { name: 'Đậu phụ', nameEn: 'Tofu', defaultQuantity: '2 bìa', aisle: 'pantry', zone: 'fridge', defaultDays: 3 },
  // Hai san
  { name: 'Tôm tươi', nameEn: 'Fresh shrimp', defaultQuantity: '300 g', aisle: 'seafood', zone: 'freezer', defaultDays: 7 },
  { name: 'Cá lóc', nameEn: 'Snakehead fish', defaultQuantity: '500 g', aisle: 'seafood', zone: 'fridge', defaultDays: 2 },
  { name: 'Cá hồi', nameEn: 'Salmon', defaultQuantity: '300 g', aisle: 'seafood', zone: 'fridge', defaultDays: 2 },
  { name: 'Mực tươi', nameEn: 'Fresh squid', defaultQuantity: '300 g', aisle: 'seafood', zone: 'freezer', defaultDays: 7 },
  { name: 'Ngao', nameEn: 'Clams', defaultQuantity: '500 g', aisle: 'seafood', zone: 'fridge', defaultDays: 1 },
  // Rau cu
  { name: 'Cà chua', nameEn: 'Tomatoes', defaultQuantity: '4 quả', aisle: 'vegetable', zone: 'fridge', defaultDays: 5 },
  { name: 'Rau muống', nameEn: 'Water spinach', defaultQuantity: '1 bó', aisle: 'vegetable', zone: 'fridge', defaultDays: 3 },
  { name: 'Hành lá', nameEn: 'Scallions', defaultQuantity: '1 bó', aisle: 'vegetable', zone: 'fridge', defaultDays: 4 },
  { name: 'Cà rốt', nameEn: 'Carrots', defaultQuantity: '2 củ', aisle: 'vegetable', zone: 'fridge', defaultDays: 10 },
  { name: 'Khoai tây', nameEn: 'Potatoes', defaultQuantity: '3 củ', aisle: 'vegetable', zone: 'pantry', defaultDays: 14 },
  { name: 'Dưa leo', nameEn: 'Cucumber', defaultQuantity: '2 quả', aisle: 'vegetable', zone: 'fridge', defaultDays: 5 },
  { name: 'Khổ qua', nameEn: 'Bitter melon', defaultQuantity: '2 quả', aisle: 'vegetable', zone: 'fridge', defaultDays: 4 },
  { name: 'Gừng', nameEn: 'Ginger', defaultQuantity: '1 củ', aisle: 'vegetable', zone: 'pantry', defaultDays: 14 },
  { name: 'Sả', nameEn: 'Lemongrass', defaultQuantity: '4 cây', aisle: 'vegetable', zone: 'fridge', defaultDays: 7 },
  // Do kho & Gia vi
  { name: 'Gạo tẻ', nameEn: 'White rice', defaultQuantity: '2 kg', aisle: 'pantry', zone: 'pantry', defaultDays: 60 },
  { name: 'Mì Ý Spaghetti', nameEn: 'Spaghetti', defaultQuantity: '500 g', aisle: 'pantry', zone: 'pantry', defaultDays: 90 },
  { name: 'Bún tươi', nameEn: 'Rice vermicelli', defaultQuantity: '500 g', aisle: 'pantry', zone: 'fridge', defaultDays: 2 },
  { name: 'Nước dừa tươi', nameEn: 'Coconut water', defaultQuantity: '500 ml', aisle: 'pantry', zone: 'fridge', defaultDays: 3 },
  { name: 'Kim chi', nameEn: 'Kimchi', defaultQuantity: '300 g', aisle: 'pantry', zone: 'fridge', defaultDays: 14 },
  { name: 'Phô mai', nameEn: 'Cheese', defaultQuantity: '200 g', aisle: 'pantry', zone: 'fridge', defaultDays: 14 },
  { name: 'Bơ lạt', nameEn: 'Unsalted butter', defaultQuantity: '200 g', aisle: 'pantry', zone: 'fridge', defaultDays: 21 },
];

/** Các cụm từ gia vị cơ bản thường có sẵn trong mọi gian bếp Việt. */
const BASIC_STAPLE_PHRASES = [
  'muoi',
  'duong',
  'nuoc mam',
  'nuoc tuong',
  'xi dau',
  'dau an',
  'dau thuc vat',
  'dau oliu',
  'dau olive',
  'tieu',
  'hat tieu',
  'toi',
  'hanh tim',
  'hanh kho',
  'hat nem',
  'bot ngot',
  'mi chinh',
  'giam',
  'ot',
  'nuoc loc',
  'nuoc soi',
  'nuoc tinh khiet',
  'salt',
  'sugar',
  'fish sauce',
  'soy sauce',
  'cooking oil',
  'vegetable oil',
  'olive oil',
  'black pepper',
  'white pepper',
  'garlic',
  'shallot',
  'shallots',
  'vinegar',
  'water',
  'seasoning',
];

/** Các từ dễ gây nhầm khi so khớp chuỗi con ngắn. */
const AMBIGUOUS_COMPOUND_BLOCKS: Record<string, string[]> = {
  ca: ['ca chua', 'ca rot', 'ca phe', 'ca tim', 'ca ri', 'ca phao', 'ca can'],
  bo: ['bo lat', 'bo thuc vat', 'bo dau phong', 'qua bo', 'bo sua'],
  dua: ['dua leo', 'dua chuot', 'dua cai', 'dua hau', 'nuoc dua', 'com dua', 'cot dua'],
  me: ['me trang', 'me den', 'hat me', 'dau me'],
  ot: ['ot chuong'],
};

/** Nhóm đồng nghĩa thực phẩm phổ biến ở Việt Nam (đã bỏ dấu). */
const SYNONYM_GROUPS: string[][] = [
  ['dau phu', 'dau hu', 'tofu'],
  ['thit heo', 'thit lon', 'pork'],
  ['thit ba chi', 'ba chi heo', 'ba roi', 'pork belly'],
  ['dua leo', 'dua chuot', 'cucumber'],
  ['kho qua', 'muop dang', 'bitter melon'],
  ['ngo ngot', 'bap my', 'bap ngot', 'sweet corn'],
  ['hanh la', 'hanh hoa', 'scallion', 'scallions', 'green onion'],
  ['ngao', 'ngheu', 'clams'],
  ['trung', 'trung ga', 'trung vit', 'trung cut', 'egg', 'eggs'],
  ['ca chua', 'tomato', 'tomatoes'],
  ['ca tim', 'eggplant', 'eggplants', 'aubergine', 'aubergines'],
  ['thit bo', 'beef'],
  ['thit ga', 'uc ga', 'dui ga', 'chicken'],
  ['tom', 'tom tuoi', 'tom su', 'tom the', 'shrimp', 'prawns'],
];

/** Nhóm nguyên liệu tổng quát có thể khớp các phần cụ thể hơn. */
const BROAD_TO_SPECIFIC: Record<string, string[]> = {
  'thit heo': ['thit ba chi', 'ba chi', 'ba roi', 'suon non', 'suon heo', 'thit nac', 'thit xay', 'chan gio', 'cot let'],
  'thit lon': ['thit ba chi', 'ba chi', 'ba roi', 'suon non', 'suon heo', 'thit nac', 'thit xay', 'chan gio', 'cot let'],
  'thit ga': ['uc ga', 'dui ga', 'canh ga', 'ga ta', 'ga cong nghiep'],
  'thit bo': ['bap bo', 'than bo', 'nac bo', 'ba chi bo', 'bo xay', 'gu bo'],
  trung: ['trung ga', 'trung vit', 'trung cut', 'trung muoi'],
  ca: ['ca loc', 'ca hoi', 'ca thu', 'ca basa', 'ca ro', 'ca dieu hong', 'ca tram', 'ca nuc', 'ca chep', 'ca bong'],
  tom: ['tom su', 'tom the', 'tom dong', 'tom hum', 'tom kho', 'tom tuoi'],
};

function containsWholePhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  return ` ${haystack} `.includes(` ${needle} `);
}

function containsWholePhrasePadded(paddedHaystack: string, needle: string): boolean {
  return paddedHaystack.includes(` ${needle} `);
}

function cleanBaseName(value: string): string {
  const withoutParens = value.replace(/\([^)]*\)/g, ' ');
  return normalizeIngredientName(withoutParens).replace(/[,/&+-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const BROAD_ENTRIES = Object.entries(BROAD_TO_SPECIFIC);

interface PreparedName {
  clean: string;
  padded: string;
  broadBits: number;
  specificBits: number;
  synonymBits: number;
}

const preparedNameCache = new Map<string, PreparedName>();
const MAX_NAME_CACHE = 4000;

function isBlockedCompoundPadded(shortTerm: string, paddedText: string): boolean {
  const blocked = AMBIGUOUS_COMPOUND_BLOCKS[shortTerm];
  if (!blocked) return false;
  for (let i = 0; i < blocked.length; i++) {
    if (containsWholePhrasePadded(paddedText, blocked[i])) return true;
  }
  return false;
}

/** Chuẩn hóa tên và tính sẵn bitmask đồng nghĩa / nhóm tổng quát để so khớp O(1) không tạo RegExp. */
function prepareName(raw: string): PreparedName {
  const cached = preparedNameCache.get(raw);
  if (cached) return cached;

  // Chuẩn hóa cụm trước khi tách từ để "Egg Plants" không mang nghĩa "egg".
  const clean = cleanBaseName(raw)
    .replace(/\begg plants?\b/g, 'eggplant')
    .replace(/\bchicken eggs?\b/g, 'egg');
  const padded = clean ? ` ${clean} ` : '';
  let broadBits = 0;
  let specificBits = 0;
  let synonymBits = 0;

  if (clean) {
    for (let i = 0; i < BROAD_ENTRIES.length; i++) {
      const [broad, specifics] = BROAD_ENTRIES[i];
      const bit = 1 << i;
      if (!isBlockedCompoundPadded(broad, padded)) {
        if (containsWholePhrasePadded(padded, broad)) broadBits |= bit;
        for (let j = 0; j < specifics.length; j++) {
          if (containsWholePhrasePadded(padded, specifics[j])) {
            specificBits |= bit;
            break;
          }
        }
      }
    }

    for (let g = 0; g < SYNONYM_GROUPS.length; g++) {
      const group = SYNONYM_GROUPS[g];
      for (let t = 0; t < group.length; t++) {
        const term = group[t];
        if (containsWholePhrasePadded(padded, term) && !isBlockedCompoundPadded(term, padded)) {
          synonymBits |= 1 << g;
          break;
        }
      }
    }
  }

  const entry: PreparedName = { clean, padded, broadBits, specificBits, synonymBits };
  if (preparedNameCache.size >= MAX_NAME_CACHE) preparedNameCache.clear();
  preparedNameCache.set(raw, entry);
  return entry;
}

function preparedNamesMatch(a: PreparedName, b: PreparedName): boolean {
  if (!a.clean || !b.clean) return false;
  if (a.clean === b.clean) return true;
  if (((a.broadBits & b.specificBits) | (b.broadBits & a.specificBits)) !== 0) return true;
  if ((a.synonymBits & b.synonymBits) !== 0) return true;
  if (a.clean.length >= 2 && containsWholePhrasePadded(b.padded, a.clean) && !isBlockedCompoundPadded(a.clean, b.padded)) {
    return true;
  }
  if (b.clean.length >= 2 && containsWholePhrasePadded(a.padded, b.clean) && !isBlockedCompoundPadded(b.clean, a.padded)) {
    return true;
  }
  return false;
}

export function defaultZoneForAisle(aisle: AisleType): PantryZone {
  if (aisle === 'spice' || aisle === 'pantry') return 'pantry';
  return 'fridge';
}

export function defaultExpiryDaysForAisle(aisle: AisleType): number | null {
  switch (aisle) {
    case 'meat':
      return 3;
    case 'seafood':
      return 2;
    case 'vegetable':
      return 5;
    case 'pantry':
      return 30;
    case 'spice':
    default:
      return null;
  }
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(days: number, fromDate: Date = new Date()): string {
  const target = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  target.setDate(target.getDate() + days);
  return toIsoDate(target);
}

function parseIsoDateLocal(value?: string): Date | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function getExpiryStatus(
  expiresAt?: string,
  now: Date = new Date(),
): { state: PantryExpiryState; daysLeft: number | null } {
  const expiryDate = parseIsoDateLocal(expiresAt);
  if (!expiryDate) return { state: 'none', daysLeft: null };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.round((expiryDate.getTime() - today.getTime()) / msPerDay);
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= 2) return { state: 'soon', daysLeft };
  return { state: 'fresh', daysLeft };
}

const basicStapleCache = new Map<string, boolean>();

export function isBasicStaple(ingredient: Pick<Ingredient, 'name' | 'nameEn' | 'aisle'>): boolean {
  const cacheKey = `${ingredient.name}\0${ingredient.nameEn ?? ''}\0${ingredient.aisle}`;
  const cached = basicStapleCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const vi = prepareName(ingredient.name);
  const en = ingredient.nameEn ? prepareName(ingredient.nameEn) : null;
  const candidates = en && en.clean ? [vi, en] : vi.clean ? [vi] : [];

  let result = false;
  outer: for (const entry of candidates) {
    const { clean: text, padded } = entry;
    // Khong xem ot chuong hay bo lat la gia vi co ban.
    if (containsWholePhrasePadded(padded, 'ot chuong') || containsWholePhrasePadded(padded, 'bell pepper')) {
      result = false;
      break;
    }
    if (containsWholePhrasePadded(padded, 'bo lat') || containsWholePhrasePadded(padded, 'butter')) {
      result = false;
      break;
    }
    if (containsWholePhrasePadded(padded, 'nuoc dua') || containsWholePhrasePadded(padded, 'coconut')) {
      result = false;
      break;
    }
    for (let i = 0; i < BASIC_STAPLE_PHRASES.length; i++) {
      const phrase = BASIC_STAPLE_PHRASES[i];
      if (containsWholePhrasePadded(padded, phrase)) {
        // Tranh nhan nham cac mon chinh chua tu "muoi" (vd: "trung muoi", "ca muoi").
        if (phrase === 'muoi' && ingredient.aisle !== 'spice') continue;
        if (phrase === 'tieu' && ingredient.aisle !== 'spice') continue;
        if (phrase === 'ot' && ingredient.aisle !== 'spice' && !text.startsWith('ot ')) continue;
        result = true;
        break outer;
      }
    }
  }

  if (basicStapleCache.size >= MAX_NAME_CACHE) basicStapleCache.clear();
  basicStapleCache.set(cacheKey, result);
  return result;
}

export function pantryItemMatchesIngredient(
  pantryItem: Pick<PantryItem, 'name' | 'nameEn'>,
  ingredient: Pick<Ingredient, 'name' | 'nameEn'>,
): boolean {
  const pVi = pantryItem.name?.trim() ? prepareName(pantryItem.name) : null;
  const pEn = pantryItem.nameEn?.trim() ? prepareName(pantryItem.nameEn) : null;
  const iVi = ingredient.name?.trim() ? prepareName(ingredient.name) : null;
  const iEn = ingredient.nameEn?.trim() ? prepareName(ingredient.nameEn) : null;

  if (pVi && iVi && preparedNamesMatch(pVi, iVi)) return true;
  if (pVi && iEn && preparedNamesMatch(pVi, iEn)) return true;
  if (pEn && iVi && preparedNamesMatch(pEn, iVi)) return true;
  if (pEn && iEn && preparedNamesMatch(pEn, iEn)) return true;
  return false;
}

export function usablePantryItems(items?: Pick<PantryItem, 'name' | 'expiresAt'>[], now = new Date()) {
  return Array.isArray(items) ? items.filter(item =>
    typeof item?.name === 'string' && item.name.trim() && getExpiryStatus(item.expiresAt, now).state !== 'expired'
  ) : [];
}

interface PreparedPantryEntry {
  item: PantryItem;
  state: PantryExpiryState;
  priority: number;
  vi: PreparedName | null;
  en: PreparedName | null;
}

function preparePantryEntries(pantry: PantryItem[], now: Date): PreparedPantryEntry[] {
  return pantry
    .map((item) => {
      const { state, daysLeft } = getExpiryStatus(item.expiresAt, now);
      return {
        item,
        state,
        priority: daysLeft ?? Infinity,
        vi: item.name?.trim() ? prepareName(item.name) : null,
        en: item.nameEn?.trim() ? prepareName(item.nameEn) : null,
      };
    })
    .filter(entry => entry.state !== 'expired')
    .sort((left, right) => left.priority - right.priority);
}

function evaluateRecipeWithPreparedPantry(
  recipe: Recipe,
  preparedPantry: PreparedPantryEntry[],
  assumeBasicStaples: boolean,
): RecipePantryMatch {
  const ingredientStatuses: RecipeIngredientMatch[] = [];
  const missingIngredients: Ingredient[] = [];
  const matchedPantryItemIds = new Set<string>();
  const expiringItemNames = new Set<string>();
  let pantryMatchedCount = 0;
  let stapleCount = 0;

  for (const ingredient of recipe.ingredients) {
    const iVi = ingredient.name?.trim() ? prepareName(ingredient.name) : null;
    const iEn = ingredient.nameEn?.trim() ? prepareName(ingredient.nameEn) : null;

    let chosenEntry: PreparedPantryEntry | null = null;
    for (let p = 0; p < preparedPantry.length; p++) {
      const entry = preparedPantry[p];
      if (
        (entry.vi && iVi && preparedNamesMatch(entry.vi, iVi)) ||
        (entry.vi && iEn && preparedNamesMatch(entry.vi, iEn)) ||
        (entry.en && iVi && preparedNamesMatch(entry.en, iVi)) ||
        (entry.en && iEn && preparedNamesMatch(entry.en, iEn))
      ) {
        chosenEntry = entry;
        break;
      }
    }

    if (chosenEntry) {
      const { item: chosen, state } = chosenEntry;
      const isExpiring = state === 'soon';
      pantryMatchedCount += 1;
      matchedPantryItemIds.add(chosen.id);
      if (isExpiring) expiringItemNames.add(chosen.name);
      ingredientStatuses.push({
        ingredient,
        status: 'pantry',
        matchedPantryItem: chosen,
        isExpiring,
      });
      continue;
    }

    if (assumeBasicStaples && isBasicStaple(ingredient)) {
      stapleCount += 1;
      ingredientStatuses.push({
        ingredient,
        status: 'staple',
      });
      continue;
    }

    missingIngredients.push(ingredient);
    ingredientStatuses.push({
      ingredient,
      status: 'missing',
    });
  }

  const totalCount = recipe.ingredients.length;
  const matchedCount = pantryMatchedCount + stapleCount;
  const matchPercent = totalCount > 0 ? Math.round((matchedCount / totalCount) * 100) : 0;

  return {
    totalCount,
    matchedCount,
    pantryMatchedCount,
    stapleCount,
    matchPercent,
    usesExpiringItems: expiringItemNames.size > 0,
    expiringItemNames: Array.from(expiringItemNames),
    missingIngredients,
    matchedPantryItemIds: Array.from(matchedPantryItemIds),
    ingredientStatuses,
  };
}

export function evaluateRecipePantryMatch(
  recipe: Recipe,
  pantry: PantryItem[],
  options?: { assumeBasicStaples?: boolean; now?: Date },
): RecipePantryMatch {
  const assumeBasicStaples = options?.assumeBasicStaples ?? true;
  const now = options?.now ?? new Date();
  return evaluateRecipeWithPreparedPantry(recipe, preparePantryEntries(pantry, now), assumeBasicStaples);
}

/** Tính bảng khớp tủ lạnh cho toàn bộ danh sách công thức với chỉ 1 lần chuẩn bị nguyên liệu tủ lạnh. */
export function buildPantryMatchMap(
  recipes: Recipe[],
  pantry: PantryItem[],
  options?: { assumeBasicStaples?: boolean; now?: Date },
): Map<string, RecipePantryMatch> {
  const map = new Map<string, RecipePantryMatch>();
  if (pantry.length === 0) return map;
  const assumeBasicStaples = options?.assumeBasicStaples ?? true;
  const preparedPantry = preparePantryEntries(pantry, options?.now ?? new Date());
  for (let i = 0; i < recipes.length; i++) {
    const recipe = recipes[i];
    map.set(recipe.id, evaluateRecipeWithPreparedPantry(recipe, preparedPantry, assumeBasicStaples));
  }
  return map;
}

export function sortRecipesByPantryMatch(
  recipes: Recipe[],
  matchMap: Map<string, RecipePantryMatch>,
): Recipe[] {
  return [...recipes].sort((a, b) => {
    const ma = matchMap.get(a.id);
    const mb = matchMap.get(b.id);
    if (!ma || !mb) return 0;

    // 1) Mon dung nguyen lieu sap het han len dau (khi thuc su co nguyen lieu tu lanh khop).
    const aExp = ma.pantryMatchedCount > 0 && ma.usesExpiringItems ? 1 : 0;
    const bExp = mb.pantryMatchedCount > 0 && mb.usesExpiringItems ? 1 : 0;
    if (aExp !== bExp) return bExp - aExp;

    // 2) Ty le khop cao hon len truoc.
    if (ma.matchPercent !== mb.matchPercent) return mb.matchPercent - ma.matchPercent;

    // 3) So luong nguyen lieu thuc te trong tu lanh khop nhieu hon len truoc.
    if (ma.pantryMatchedCount !== mb.pantryMatchedCount) return mb.pantryMatchedCount - ma.pantryMatchedCount;

    // 4) Thieu it nguyen lieu hon len truoc.
    return ma.missingIngredients.length - mb.missingIngredients.length;
  });
}

export interface ExpiringPantrySummaryItem {
  item: PantryItem;
  daysLeft: number;
}

export interface RescueRecipeSuggestion {
  recipe: Recipe;
  match: RecipePantryMatch;
  rescuedItems: ExpiringPantrySummaryItem[];
  earliestDaysLeft: number;
}

/**
 * Tìm các nguyên liệu trong tủ lạnh còn hạn nhưng sắp hết hạn trong vòng `maxDays` ngày (mặc định <= 3 ngày).
 */
export function findExpiringItemsWithinDays(
  pantry: PantryItem[],
  maxDays = 3,
  now: Date = new Date()
): ExpiringPantrySummaryItem[] {
  const result: ExpiringPantrySummaryItem[] = [];
  for (const item of pantry) {
    const { state, daysLeft } = getExpiryStatus(item.expiresAt, now);
    if (state === 'expired' || daysLeft === null) continue;
    if (daysLeft >= 0 && daysLeft <= maxDays) {
      result.push({ item, daysLeft });
    }
  }
  result.sort((a, b) => a.daysLeft - b.daysLeft || a.item.name.localeCompare(b.item.name, 'vi'));
  return result;
}

/**
 * Xếp hạng các công thức giúp giải cứu nhiều nguyên liệu sắp hết hạn (<= maxDays ngày) nhất,
 * ưu tiên cứu nguyên liệu gần hạn nhất và có tỷ lệ khớp tủ lạnh cao.
 */
export function getRescueRecipesForExpiringItems(
  recipes: Recipe[],
  pantry: PantryItem[],
  matchMap: Map<string, RecipePantryMatch>,
  options: { maxDays?: number; limit?: number; now?: Date } = {}
): {
  expiringItems: ExpiringPantrySummaryItem[];
  suggestions: RescueRecipeSuggestion[];
} {
  const maxDays = options.maxDays ?? 3;
  const limit = options.limit ?? 3;
  const now = options.now ?? new Date();

  const expiringItems = findExpiringItemsWithinDays(pantry, maxDays, now);
  if (expiringItems.length === 0) {
    return { expiringItems: [], suggestions: [] };
  }

  const expiringById = new Map<string, ExpiringPantrySummaryItem>(
    expiringItems.map((entry) => [entry.item.id, entry])
  );

  const suggestions: RescueRecipeSuggestion[] = [];
  for (const recipe of recipes) {
    const match = matchMap.get(recipe.id);
    if (!match || match.pantryMatchedCount === 0) continue;

    const rescuedMap = new Map<string, ExpiringPantrySummaryItem>();
    for (const status of match.ingredientStatuses) {
      if (status.status !== 'pantry' || !status.matchedPantryItem) continue;
      const found = expiringById.get(status.matchedPantryItem.id);
      if (found) rescuedMap.set(found.item.id, found);
    }

    if (rescuedMap.size === 0) continue;
    const rescuedItems = Array.from(rescuedMap.values()).sort((a, b) => a.daysLeft - b.daysLeft);
    suggestions.push({
      recipe,
      match,
      rescuedItems,
      earliestDaysLeft: rescuedItems[0].daysLeft,
    });
  }

  suggestions.sort((a, b) => {
    if (b.rescuedItems.length !== a.rescuedItems.length) {
      return b.rescuedItems.length - a.rescuedItems.length;
    }
    if (a.earliestDaysLeft !== b.earliestDaysLeft) {
      return a.earliestDaysLeft - b.earliestDaysLeft;
    }
    if (b.match.matchPercent !== a.match.matchPercent) {
      return b.match.matchPercent - a.match.matchPercent;
    }
    return a.match.missingIngredients.length - b.match.missingIngredients.length;
  });

  return {
    expiringItems,
    suggestions: suggestions.slice(0, limit),
  };
}

export function mergePantryItems(existing: PantryItem[], incoming: PantryItem[]): PantryItem[] {
  const result = existing.map((item) => ({ ...item }));
  let insertAt = 0;

  for (const item of incoming) {
    const normalized = normalizeIngredientName(item.name);
    if (!normalized) continue;
    const index = result.findIndex(
      (candidate) =>
        candidate.aisle === item.aisle && candidate.zone === item.zone &&
        candidate.expiresAt === item.expiresAt && normalizeIngredientName(candidate.name) === normalized,
    );

    if (index === -1) {
      result.splice(insertAt, 0, { ...item });
      insertAt += 1;
      continue;
    }

    const previous = result[index];
    result[index] = {
      ...previous,
      nameEn: previous.nameEn || item.nameEn,
      quantity: mergeQuantities(previous.quantity, item.quantity),
    };
  }

  return result;
}

export function shoppingItemsToPantryItems(items: ShoppingItem[], now: Date = new Date()): PantryItem[] {
  const addedAt = now.toISOString();
  return items.map((item, idx) => {
    const aisle = resolveShoppingAisle(item);
    const name = normalizeIngredientName(item.name);
    const preset = QUICK_PANTRY_PRESETS.find(p => normalizeIngredientName(p.name) === name);
    const defaultDays = preset?.defaultDays;
    return {
      id: `pantry-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      nameEn: item.nameEn,
      quantity: item.quantity || '1 phần',
      aisle,
      zone: preset?.zone ?? defaultZoneForAisle(aisle),
      expiresAt: defaultDays ? addDaysToIsoDate(defaultDays, now) : undefined,
      addedAt,
    };
  });
}

function toBaseUnit(value: number, unit: string): { value: number; base: string; displayUnit: string } {
  const norm = normalizeIngredientName(unit);
  if (['quả', 'trái', 'cái', 'chiếc', 'qua', 'trai', 'cai', 'chiec', 'pc', 'pcs', 'piece', 'pieces'].includes(norm)) {
    return { value, base: 'count', displayUnit: unit.trim() };
  }
  if (norm === 'kg' || norm === 'kilogram') return { value: value * 1000, base: 'g', displayUnit: 'g' };
  if (norm === 'g' || norm === 'gr' || norm === 'gram') return { value, base: 'g', displayUnit: 'g' };
  if (norm === 'l' || norm === 'lit' || norm === 'liter') return { value: value * 1000, base: 'ml', displayUnit: 'ml' };
  if (norm === 'ml') return { value, base: 'ml', displayUnit: 'ml' };
  return { value, base: norm, displayUnit: unit.trim() };
}

/** Giữ nguyên tồn kho nếu không xác định được lượng đã dùng. */
export function subtractQuantity(
  currentQty: string,
  usedQty?: string,
): { remaining: string | null; depleted: boolean } {
  const unchanged = { remaining: currentQty, depleted: false };
  if (!usedQty?.trim()) return unchanged;
  const current = parseQuantityPart(currentQty);
  const used = parseQuantityPart(usedQty);
  if (!current || !used || !(used.value > 0) || !Number.isFinite(current.value + used.value)
    || /[\d+\u2013-]/.test(current.unit + used.unit)) return unchanged;

  const cBase = toBaseUnit(current.value, current.unit);
  const uBase = toBaseUnit(used.value, used.unit);
  const compatibleCounts = [cBase.base, uBase.base].every(unit => unit === '' || unit === 'count');
  if (!compatibleCounts && cBase.base !== uBase.base) return unchanged;

  const diff = cBase.value - uBase.value;
  if (diff <= 0) return { remaining: null, depleted: true };

  if (cBase.base === 'g' && diff >= 1000 && diff % 100 === 0) {
    return { remaining: `${diff / 1000} kg`, depleted: false };
  }
  if (cBase.base === 'ml' && diff >= 1000 && diff % 100 === 0) {
    return { remaining: `${diff / 1000} l`, depleted: false };
  }
  return { remaining: `${Number(diff.toFixed(10)) || diff} ${cBase.displayUnit}`.trim(), depleted: false };
}

export interface PantryDeductionInput {
  pantryItemId: string;
  usedQuantity?: string;
  removeCompletely?: boolean;
}

export function deductPantryAfterCooking(
  pantry: PantryItem[],
  deductions: PantryDeductionInput[],
  now = new Date(),
): PantryItem[] {
  const byId = new Map<string, PantryDeductionInput>();
  for (const d of deductions) {
    byId.set(d.pantryItemId, d);
  }

  const next: PantryItem[] = [];
  for (const item of pantry) {
    const deduction = byId.get(item.id);
    if (!deduction || getExpiryStatus(item.expiresAt, now).state === 'expired') {
      next.push(item);
      continue;
    }
    if (deduction.removeCompletely) continue;
    const { remaining, depleted } = subtractQuantity(item.quantity, deduction.usedQuantity);
    if (!depleted && remaining !== null) {
      next.push({ ...item, quantity: remaining });
    }
  }
  return next;
}

export function extendExpiryDate(
  currentExpiresAt: string | undefined,
  extraDays: number,
  now: Date = new Date()
): string {
  const base = currentExpiresAt && /^\d{4}-\d{2}-\d{2}$/.test(currentExpiresAt)
    ? new Date(`${currentExpiresAt}T00:00:00`)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = base.getTime() >= todayMidnight.getTime() ? base : todayMidnight;
  start.setDate(start.getDate() + extraDays);
  if (extraDays < 0 && start.getTime() < todayMidnight.getTime()) {
    start.setTime(todayMidnight.getTime());
  }
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function countExpiringPantryItems(pantry: PantryItem[], now: Date = new Date()): {
  expired: number;
  soon: number;
  totalAlert: number;
} {
  let expired = 0;
  let soon = 0;
  for (const item of pantry) {
    const { state } = getExpiryStatus(item.expiresAt, now);
    if (state === 'expired') expired += 1;
    else if (state === 'soon') soon += 1;
  }
  return { expired, soon, totalAlert: expired + soon };
}
