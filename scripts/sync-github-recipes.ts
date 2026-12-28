import fs from 'node:fs';
import path from 'node:path';
import type { Recipe } from '../src/types';
import {
  buildRecipeFromDummyJson,
  buildRecipeFromGithubBbc,
  buildRecipeFromKodeco,
  resolveMeal,
  GITHUB_RECIPE_SOURCES,
  normalizeDishName,
  type DummyJsonRecipeRaw,
  type GithubBbcRecipeRaw,
  type GithubKodecoRecipeRaw,
} from '../src/services/dishSync';
import { INTERNATIONAL_RECIPES } from '../src/data/internationalRecipes';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { hasVietnameseRecipeContent, localizeRecipe } from '../src/utils/recipeLocalization';
import { translateRecipesToVietnamese } from '../src/services/recipeTranslator';
import { sanitizeExternalDishImageUrl } from '../src/assets/images';
import { findBestDishImage, resolveDishImage } from '../src/services/dishImageResolver';
import { LIVE_WORLD_RECIPE_SOURCES, pollLiveWorldNewRecipes } from '../src/services/liveRecipeFeed';

const OUTPUT_PATH = path.resolve(process.cwd(), 'src/data/githubRecipes.json');
const MEALDB_V1 = 'https://www.themealdb.com/api/json/v1/1';

const PRIORITY_MEALDB_AREAS = [
  'Vietnamese',
  'Thai',
  'Japanese',
  'Chinese',
  'Malaysian',
  'Filipino',
  'India',
  'Italian',
  'France',
  'Mexican',
  'Greek',
  'Spanish',
  'Turkish',
  'Moroccan',
  'Jamaican',
  'Polish',
  'Canadian',
  'Australian',
  'Saudi Arabian',
  'Algerian',
  'Uruguayan',
  'Croatian',
  'Egyptian',
  'Irish',
  'Portuguese',
  'Tunisian',
  'Russian',
  'Ukrainian',
  'Syrian',
  'Kenyan',
  'Netherlands',
  'Norway',
  'Austria',
  'Belgium',
  'Denmark',
  'Argentina',
  'Brazil',
  'Colombia',
  'Venezuela',
];

const BOOST_AREAS: Record<string, number> = {
  Vietnamese: 14,
  France: 6,
  India: 6,
  Netherlands: 4,
  Norway: 4,
  Argentina: 4,
  Brazil: 4,
  Colombia: 4,
  Belgium: 4,
  Denmark: 4,
  Austria: 3,
  Venezuela: 3,
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeText(value: string): string {
  return value.replace(/[\u2014\u2015]/g, ' - ').replace(/[\u2012\u2013]/g, '-').trim();
}

function safeExternalUrl(value: string | undefined): string | undefined {
  if (!value || value.length > 2048) return undefined;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function safeImageUrl(value: string): string {
  if (value.startsWith('/images/')) return value;
  return safeExternalUrl(value) ?? '';
}

function sanitizeRecipe(recipe: Recipe): Recipe {
  const localized = localizeRecipe(recipe);
  const safeSourceUrl = safeExternalUrl(localized.source?.url);
  return {
    ...localized,
    title: sanitizeText(localized.title),
    titleEn: sanitizeText(localized.titleEn),
    description: sanitizeText(localized.description),
    descriptionEn: sanitizeText(localized.descriptionEn),
    image: safeImageUrl(localized.image),
    ...(localized.source
      ? {
          source: {
            ...localized.source,
            url: safeSourceUrl ?? 'https://www.themealdb.com',
          },
        }
      : {}),
    ingredients: localized.ingredients.map((i) => ({
      ...i,
      name: sanitizeText(i.name),
      ...(i.nameEn ? { nameEn: sanitizeText(i.nameEn) } : {}),
      amount: sanitizeText(i.amount),
      unit: sanitizeText(i.unit),
    })),
    steps: localized.steps.map((s) => ({
      ...s,
      instruction: sanitizeText(s.instruction),
      instructionEn: sanitizeText(s.instructionEn),
      ...(s.tip ? { tip: sanitizeText(s.tip) } : {}),
    })),
    tags: localized.tags.map(sanitizeText),
  };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function loadExistingCatalog(): Recipe[] {
  if (!fs.existsSync(OUTPUT_PATH)) return [];
  const parsed = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('Invalid existing recipe catalog');
  return parsed;
}

async function needsRepair(raw: string) {
  const url = sanitizeExternalDishImageUrl(raw);
  if (!url) return true;
  if (url.startsWith('/images/')) return !fs.existsSync(path.join('public', url));
  if (!url.startsWith('https://')) return false;
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(5000) });
    return res.status === 404 || res.status === 410 || (res.ok && res.headers.has('content-type') && !res.headers.get('content-type')?.startsWith('image/'));
  } catch {
    return false; // Không thay ảnh chỉ vì mất mạng.
  }
}

async function main() {
  const existingExternal = loadExistingCatalog();
  const knownIds = new Set<string>();
  const knownNames = new Set<string>();
  const knownImages = new Set<string>();

  for (const r of [...INITIAL_RECIPES, ...INTERNATIONAL_RECIPES, ...existingExternal]) {
    knownIds.add(r.id);
    knownNames.add(normalizeDishName(r.title));
    knownNames.add(normalizeDishName(r.titleEn));
    if (r.image) knownImages.add(r.image);
  }

  for (let i = 0; i < existingExternal.length; i += 5) {
    const batch = existingExternal.slice(i, i + 5);
    const broken = await Promise.all(batch.map(r => needsRepair(r.image)));
    for (const [index, recipe] of batch.entries()) {
      if (!broken[index]) continue;
      const image = await findBestDishImage(recipe.title, { titleEn: recipe.titleEn, excludeUrls: knownImages });
      if (image) {
        recipe.image = image;
        knownImages.add(image);
      }
    }
  }

  const now = new Date().toISOString();
  const added: Recipe[] = [];

  const pushUnique = (recipe: Recipe | null): boolean => {
    if (!recipe || !recipe.id || !recipe.title) return false;
    const clean = sanitizeRecipe(recipe);
    if (!clean.image || knownImages.has(clean.image)) return false;
    const key = normalizeDishName(clean.title);
    if (!key || knownIds.has(clean.id) || knownNames.has(key)) return false;
    knownIds.add(clean.id);
    knownNames.add(key);
    knownImages.add(clean.image);
    added.push(clean);
    return true;
  };

  // 1. GitHub: Ovi/DummyJSON (50 global recipes with CDN WebP photos & calories)
  const dummyList = await fetchJson<DummyJsonRecipeRaw[]>(GITHUB_RECIPE_SOURCES[0].rawUrl);
  if (Array.isArray(dummyList)) {
    for (const item of dummyList) {
      pushUnique(buildRecipeFromDummyJson({ ...item, image: await resolveDishImage(item.image, item.name, { excludeUrls: knownImages }) }, now));
    }
  }
  console.log(`[sync:recipes] Sau Ovi/DummyJSON: +${added.length} món mới`);

  // 2. GitHub: kodecocodes/recipes (structured recipes with per-step timers)
  const kodecoList = await fetchJson<GithubKodecoRecipeRaw[]>(GITHUB_RECIPE_SOURCES[2].rawUrl);
  if (Array.isArray(kodecoList)) {
    for (const [idx, item] of kodecoList.entries()) {
      const imageURL = await resolveDishImage(item.imageURL, item.name || '', { excludeUrls: knownImages });
      pushUnique(buildRecipeFromKodeco({ ...item, imageURL }, idx, now));
    }
  }
  console.log(`[sync:recipes] Sau kodecocodes/recipes: +${added.length} món mới`);

  // 3. TheMealDB: Vietnamese + Asian + Global dishes with real high-res photos
  const maxPerArea = (area: string) => BOOST_AREAS[area] ?? 3;
  for (const area of PRIORITY_MEALDB_AREAS) {
    const areaRes = await fetchJson<{ meals: { idMeal: string; strMeal: string }[] | null }>(
      `${MEALDB_V1}/filter.php?a=${encodeURIComponent(area)}`
    );
    const meals = Array.isArray(areaRes?.meals) ? areaRes!.meals : [];
    let areaAdded = 0;
    for (const candidate of meals) {
      if (areaAdded >= maxPerArea(area)) break;
      if (knownNames.has(normalizeDishName(candidate.strMeal))) continue;
      await sleep(120);
      const detailRes = await fetchJson<{ meals: Record<string, string | null>[] | null }>(
        `${MEALDB_V1}/lookup.php?i=${encodeURIComponent(candidate.idMeal)}`
      );
      const meal = detailRes?.meals?.[0];
      if (!meal || !meal.idMeal || !meal.strMeal) continue;
      const built = await resolveMeal(meal as { idMeal: string; strMeal: string }, now, knownImages);
      if (built) {
        const lowerTitle = `${built.titleEn} ${built.title}`.toLowerCase();
        if (/\b(soup|chowder|borscht|broth|bisque|soto|pho|ramen)\b/.test(lowerTitle)) {
          built.category = 'canh';
        } else if (/\b(stir[- ]?fry|fried rice|chow mein|pad thai|nasi goreng)\b/.test(lowerTitle)) {
          built.category = 'xao';
        }
      }
      if (pushUnique(built)) areaAdded += 1;
    }
    await sleep(120);
  }

  // 3b. TheMealDB: Bổ sung thêm nhóm Ăn sáng (Breakfast), Canh/Súp và Xào (Stir-fry)
  const breakfastRes = await fetchJson<{ meals: { idMeal: string; strMeal: string }[] | null }>(
    `${MEALDB_V1}/filter.php?c=Breakfast`
  );
  let breakfastAdded = 0;
  for (const candidate of Array.isArray(breakfastRes?.meals) ? breakfastRes!.meals : []) {
    if (breakfastAdded >= 8) break;
    if (knownNames.has(normalizeDishName(candidate.strMeal))) continue;
    await sleep(120);
    const detailRes = await fetchJson<{ meals: Record<string, string | null>[] | null }>(
      `${MEALDB_V1}/lookup.php?i=${encodeURIComponent(candidate.idMeal)}`
    );
    const meal = detailRes?.meals?.[0];
    if (!meal || !meal.idMeal || !meal.strMeal) continue;
    const built = await resolveMeal(meal as { idMeal: string; strMeal: string }, now, knownImages);
    if (built) built.category = 'sang';
    if (pushUnique(built)) breakfastAdded += 1;
  }

  for (const [kw, cat, cap] of [
    ['soup', 'canh', 8],
    ['stir', 'xao', 8],
  ] as const) {
    await sleep(150);
    const res = await fetchJson<{ meals: Record<string, string | null>[] | null }>(
      `${MEALDB_V1}/search.php?s=${encodeURIComponent(kw)}`
    );
    let kwAdded = 0;
    for (const meal of Array.isArray(res?.meals) ? res!.meals : []) {
      if (kwAdded >= cap) break;
      if (!meal.idMeal || !meal.strMeal) continue;
      if (knownNames.has(normalizeDishName(meal.strMeal))) continue;
      const built = await resolveMeal(meal as { idMeal: string; strMeal: string }, now, knownImages);
      if (built) built.category = cat;
      if (pushUnique(built)) kwAdded += 1;
    }
  }
  console.log(`[sync:recipes] Sau TheMealDB (Việt Nam & thế giới): +${added.length} món mới`);

  // 3c. RSS blog ẩm thực quốc tế có ảnh gốc (hoặc tự tìm ảnh mở nếu bài thiếu thẻ img)
  const rssSources = LIVE_WORLD_RECIPE_SOURCES.filter((s) => s.kind === 'rss2json');
  const rssPoll = await pollLiveWorldNewRecipes(
    [...INITIAL_RECIPES, ...INTERNATIONAL_RECIPES, ...existingExternal, ...added],
    12,
    undefined,
    rssSources
  );
  for (const rssRecipe of rssPoll.added) {
    pushUnique(rssRecipe);
  }
  console.log(`[sync:recipes] Sau RSS ẩm thực quốc tế: +${added.length} món mới`);

  // 4. GitHub: sami9644/Food-recipes-json-file (tự tìm ảnh món thật từ TheMealDB/Wikipedia/Wikimedia)
  const bbcCap = process.argv.includes('--include-bbc') ? 15 : 6;
  const bbcList = await fetchJson<GithubBbcRecipeRaw[]>(GITHUB_RECIPE_SOURCES[1].rawUrl);
  if (Array.isArray(bbcList) && bbcList.length > 0) {
    let bbcAdded = 0;
    const dayIndex = Math.floor(Date.now() / 86_400_000) % bbcList.length;
    for (let step = 0; step < Math.min(40, bbcList.length) && bbcAdded < bbcCap; step += 1) {
      const idx = (dayIndex + step * 13) % bbcList.length;
      const item = bbcList[idx];
      const name = (item?.Name || '').trim();
      if (!name || knownNames.has(normalizeDishName(name))) continue;
      const image = await resolveDishImage(item.image, name, { excludeUrls: knownImages });
      if (!image) continue;
      if (pushUnique(buildRecipeFromGithubBbc({ ...item, image }, idx, now))) {
        bbcAdded += 1;
      }
      await sleep(150);
    }
  }
  console.log(`[sync:recipes] Sau Food-recipes-json-file (GitHub + tự tìm ảnh): +${added.length} món mới`);

  const translatedAdded =
    added.length > 0
      ? (await translateRecipesToVietnamese(added, { forceAllFromEn: true, concurrency: 4 })).map(sanitizeRecipe)
      : [];
  const ready = translatedAdded.filter(hasVietnameseRecipeContent);
  for (const recipe of translatedAdded) {
    if (!ready.includes(recipe)) console.warn('[sync:recipes] Chờ duyệt bản dịch:', recipe.id);
  }
  const merged = [...ready, ...existingExternal];
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  console.log(`[sync:recipes] Hoàn tất! Đã lưu tổng cộng ${merged.length} món từ nguồn GitHub & TheMealDB vào src/data/githubRecipes.json.`);
}

main().catch((err) => {
  console.error('[sync:recipes] Lỗi:', err);
  process.exit(1);
});
