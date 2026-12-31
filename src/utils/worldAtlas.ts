import type { Recipe } from '../types';
import { COUNTRIES } from '../data/countries';

export type AtlasContinentId =
  | 'all'
  | 'asia'
  | 'europe'
  | 'americas'
  | 'middle_east_africa'
  | 'oceania';

export interface AtlasContinentMeta {
  id: AtlasContinentId;
  labelVi: string;
  labelEn: string;
}

export const ATLAS_CONTINENTS: AtlasContinentMeta[] = [
  { id: 'all', labelVi: 'Tất cả', labelEn: 'All regions' },
  { id: 'asia', labelVi: 'Châu Á', labelEn: 'Asia' },
  { id: 'europe', labelVi: 'Châu Âu', labelEn: 'Europe' },
  { id: 'americas', labelVi: 'Châu Mỹ', labelEn: 'Americas' },
  { id: 'middle_east_africa', labelVi: 'Trung Đông & Châu Phi', labelEn: 'Middle East & Africa' },
  { id: 'oceania', labelVi: 'Châu Đại Dương', labelEn: 'Oceania' },
];

export interface AtlasCountryEntry {
  code: string;
  nameVi: string;
  nameEn: string;
  continent: Exclude<AtlasContinentId, 'all'>;
  descriptionVi: string;
  descriptionEn: string;
  recipes: Recipe[];
  cookedCount: number;
  unlocked: boolean;
  featuredRecipe: Recipe;
}

export interface WorldFoodAtlasSummary {
  countries: AtlasCountryEntry[];
  totalCountries: number;
  unlockedCountries: number;
  totalRecipes: number;
  completionPercent: number;
  countsByContinent: Record<AtlasContinentId, number>;
  nextSuggestedCountry: AtlasCountryEntry | null;
}

const CODE_CONTINENT: Record<string, Exclude<AtlasContinentId, 'all'>> = {
  VN: 'asia',
  JP: 'asia',
  KR: 'asia',
  CN: 'asia',
  TH: 'asia',
  MY: 'asia',
  PH: 'asia',
  ID: 'asia',
  IN: 'asia',
  PK: 'asia',
  KH: 'asia',
  IT: 'europe',
  FR: 'europe',
  ES: 'europe',
  GB: 'europe',
  DE: 'europe',
  GR: 'europe',
  PL: 'europe',
  PT: 'europe',
  HR: 'europe',
  IE: 'europe',
  RU: 'europe',
  UA: 'europe',
  NL: 'europe',
  NO: 'europe',
  AT: 'europe',
  BE: 'europe',
  DK: 'europe',
  SE: 'europe',
  CH: 'europe',
  AL: 'europe',
  BG: 'europe',
  US: 'americas',
  CA: 'americas',
  MX: 'americas',
  JM: 'americas',
  BR: 'americas',
  AR: 'americas',
  UY: 'americas',
  CO: 'americas',
  VE: 'americas',
  PE: 'americas',
  CU: 'americas',
  BS: 'americas',
  AG: 'americas',
  TR: 'middle_east_africa',
  MA: 'middle_east_africa',
  EG: 'middle_east_africa',
  TN: 'middle_east_africa',
  SA: 'middle_east_africa',
  DZ: 'middle_east_africa',
  SY: 'middle_east_africa',
  KE: 'middle_east_africa',
  IL: 'middle_east_africa',
  AU: 'oceania',
  NZ: 'oceania',
};

const NAME_FALLBACK_META: Record<string, { code: string; nameVi: string; nameEn: string; continent: Exclude<AtlasContinentId, 'all'> }> = {
  'antigua and barbuda': { code: 'AG', nameVi: 'Antigua & Barbuda', nameEn: 'Antigua and Barbuda', continent: 'americas' },
  albania: { code: 'AL', nameVi: 'Albania', nameEn: 'Albania', continent: 'europe' },
  bahamas: { code: 'BS', nameVi: 'Bahamas', nameEn: 'Bahamas', continent: 'americas' },
  bulgaria: { code: 'BG', nameVi: 'Bulgaria', nameEn: 'Bulgaria', continent: 'europe' },
  cambodia: { code: 'KH', nameVi: 'Campuchia', nameEn: 'Cambodia', continent: 'asia' },
  cuba: { code: 'CU', nameVi: 'Cuba', nameEn: 'Cuba', continent: 'americas' },
  pakistan: { code: 'PK', nameVi: 'Pakistan', nameEn: 'Pakistan', continent: 'asia' },
};

const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code.toUpperCase(), c]));

function inferContinent(code: string, recipe: Recipe): Exclude<AtlasContinentId, 'all'> {
  if (CODE_CONTINENT[code]) return CODE_CONTINENT[code];
  if (recipe.cuisineZone === 'vietnam' || recipe.cuisineZone === 'asia_east' || recipe.cuisineZone === 'asia_southeast' || recipe.cuisineZone === 'south_asia') {
    return 'asia';
  }
  if (recipe.cuisineZone === 'western') return 'europe';
  if (recipe.cuisineZone === 'americas') return 'americas';
  return 'middle_east_africa';
}

function normalizeCountryIdentity(recipe: Recipe): {
  code: string;
  nameVi: string;
  nameEn: string;
  continent: Exclude<AtlasContinentId, 'all'>;
  descriptionVi: string;
  descriptionEn: string;
} | null {
  const rawName = (recipe.country || '').trim();
  const lowerName = rawName.toLowerCase();
  if (lowerName === 'cocktail' || lowerName === 'quốc tế') return null;

  const rawCode = (recipe.countryCode || '').trim().toUpperCase();
  const known = rawCode ? COUNTRY_BY_CODE.get(rawCode) : undefined;
  if (known && known.code !== 'all') {
    return {
      code: known.code,
      nameVi: known.name,
      nameEn: known.nameEn,
      continent: inferContinent(known.code, recipe),
      descriptionVi: known.descriptionVi,
      descriptionEn: known.descriptionEn,
    };
  }

  const byFallback = NAME_FALLBACK_META[lowerName];
  if (byFallback) {
    return {
      ...byFallback,
      descriptionEn: 'Explore traditional dishes from ' + byFallback.nameEn + '.',
      descriptionVi: `Khám phá hương vị truyền thống đặc trưng của ẩm thực ${byFallback.nameVi}.`,
    };
  }

  if (!rawName && !rawCode) {
    const vn = COUNTRY_BY_CODE.get('VN');
    return {
      code: 'VN',
      nameVi: vn?.name ?? 'Việt Nam',
      nameEn: vn?.nameEn ?? 'Vietnam',
      continent: 'asia',
      descriptionEn: vn?.descriptionEn ?? 'Vietnamese home cooking.',
      descriptionVi: vn?.descriptionVi ?? 'Ẩm thực gia đình Việt Nam.',
    };
  }

  const code = rawCode || rawName.slice(0, 2).toUpperCase();
  return {
    code,
    nameVi: rawName || code,
    nameEn: rawName || code,
    continent: inferContinent(code, recipe),
    descriptionEn: 'Explore dishes from ' + (rawName || code) + '.',
    descriptionVi: `Tuyển chọn món ăn tiêu biểu từ ẩm thực ${rawName || code}.`,
  };
}

/**
 * Gom toàn bộ kho công thức thành Bản đồ & Hộ chiếu ẩm thực theo quốc gia và châu lục.
 * Một quốc gia được mở khóa tem khi người dùng đã nấu ít nhất 1 món thuộc quốc gia đó.
 */
export function buildWorldFoodAtlas(
  recipes: Recipe[],
  cookedRecipeIds: string[],
): WorldFoodAtlasSummary {
  const cookedSet = new Set(cookedRecipeIds);
  const grouped = new Map<
    string,
    {
      code: string;
      nameVi: string;
      nameEn: string;
      continent: Exclude<AtlasContinentId, 'all'>;
      descriptionVi: string;
      descriptionEn: string;
      recipes: Recipe[];
      cookedCount: number;
    }
  >();

  const seen = new Set<string>();

  for (const recipe of recipes) {
    if (recipe.isPrivate || seen.has(recipe.id)) continue;
    const identity = normalizeCountryIdentity(recipe);
    if (!identity) continue;
    seen.add(recipe.id);

    const existing = grouped.get(identity.code);
    const isCooked = cookedSet.has(recipe.id);
    if (existing) {
      existing.recipes.push(recipe);
      if (isCooked) existing.cookedCount += 1;
    } else {
      grouped.set(identity.code, {
        ...identity,
        recipes: [recipe],
        cookedCount: isCooked ? 1 : 0,
      });
    }
  }

  const countries: AtlasCountryEntry[] = Array.from(grouped.values())
    .map((entry) => ({
      ...entry,
      unlocked: entry.cookedCount > 0,
      featuredRecipe: entry.recipes[0],
    }))
    .sort((a, b) => {
      if (a.code === 'VN') return -1;
      if (b.code === 'VN') return 1;
      if (b.recipes.length !== a.recipes.length) return b.recipes.length - a.recipes.length;
      return a.nameVi.localeCompare(b.nameVi, 'vi');
    });

  const countsByContinent: Record<AtlasContinentId, number> = {
    all: countries.length,
    asia: 0,
    europe: 0,
    americas: 0,
    middle_east_africa: 0,
    oceania: 0,
  };
  let unlockedCountries = 0;

  for (const c of countries) {
    countsByContinent[c.continent] += 1;
    if (c.unlocked) unlockedCountries += 1;
  }

  const totalCountries = countries.length;
  const completionPercent = totalCountries > 0 ? Math.round((unlockedCountries / totalCountries) * 100) : 0;

  const nextSuggestedCountry =
    countries.find((c) => !c.unlocked && c.code !== 'VN' && c.recipes.length >= 3) ??
    countries.find((c) => !c.unlocked) ??
    null;

  return {
    countries,
    totalCountries,
    unlockedCountries,
    totalRecipes: seen.size,
    completionPercent,
    countsByContinent,
    nextSuggestedCountry,
  };
}

function foldSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function filterWorldFoodAtlas(
  countries: AtlasCountryEntry[],
  cooked: ReadonlySet<string>,
  continent: AtlasContinentId,
  stamp: 'all' | 'unlocked' | 'unvisited',
  query: string,
) {
  const folded = foldSearch(query);
  return countries.flatMap(country => {
    if (continent !== 'all' && country.continent !== continent) return [];
    if (stamp === 'unlocked' && !country.unlocked) return [];
    if (stamp === 'unvisited' && country.unlocked) return [];

    const byCountry = !folded || [country.code, country.nameVi, country.nameEn]
      .some(name => foldSearch(name).includes(folded));
    const recipes = country.recipes.filter(recipe =>
      (stamp !== 'unlocked' || cooked.has(recipe.id)) &&
      (byCountry || [recipe.title, recipe.titleEn].some(name => foldSearch(name || '').includes(folded))));
    return recipes.length ? [{ ...country, recipes, byCountry, total: country.recipes.length }] : [];
  }).sort((a, b) => Number(b.byCountry) - Number(a.byCountry));
}
