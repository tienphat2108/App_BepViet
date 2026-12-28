import { reviewMealDb } from '../utils/mealDbReview';
import { isOssoBuco } from '../utils/ossoBuco';
import type { CookingStep, Ingredient, Recipe } from '../types';
import { isDinnerPartyPotRoast } from '../utils/dinnerPartyPotRoast';
import {
  buildConsumerDescriptionVi,
  formatIngredientUnit,
  hasExactDishTitleTranslation,
  hasVietnameseText,
  localizeMeasureTextVi,
  localizeRecipe,
  recipeNeedsVietnameseTranslation,
  textHasUntranslatedEnglish,
  toVietnameseTitleCase,
  translateIngredientNameToVi,
  translateTagToVi,
} from '../utils/recipeLocalization';

const GTX_TRANSLATE_URL =
  'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=';
const MAX_ENCODED_BATCH_CHARS = 1600;
const REQUEST_TIMEOUT_MS = 6500;

const translationCache = new Map<string, string>();

export interface TranslateRecipeOptions {
  fetchFn?: typeof fetch;
  /** Khi dịch hàng loạt dữ liệu nguồn tiếng Anh (như githubRecipes.json), dịch lại cả các bước có instructionEn để câu văn tự nhiên 100%. */
  forceStepsFromEn?: boolean;
  /** Bỏ qua bước lọc phát hiện nhanh và dịch toàn bộ trường còn tiếng Anh từ bản gốc EN. */
  forceAllFromEn?: boolean;
}

function sanitizeTranslatedText(raw: string): string {
  return raw
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\bthìa canh\b/gi, 'muỗng canh')
    .replace(/\bthìa cà phê\b/gi, 'muỗng cà phê')
    .replace(/\bMẹo ra\b/g, 'Đổ ra')
    .replace(/\bmẹo ra\b/g, 'đổ ra')
    .replace(/\bKhi trời rất nóng\b/g, 'Khi chảo thật nóng')
    .replace(/\bkhi trời rất nóng\b/g, 'khi chảo thật nóng')
    .replace(/\btrong trời nóng\b/g, 'khi chảo nóng')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizeFirst(text: string): string {
  const clean = text.trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function normalizeSingleLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function requestGtxTranslate(
  joinedText: string,
  fetchFn: typeof fetch
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchFn(`${GTX_TRANSLATE_URL}${encodeURIComponent(joinedText)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) return null;
    const translated = (payload[0] as unknown[])
      .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
      .join('');
    return translated || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Dịch hàng loạt các chuỗi tiếng Anh sang tiếng Việt, gộp nhiều dòng trong mỗi request
 * và tự chia nhỏ theo giới hạn URL. Khi mất mạng hoặc lỗi API, trả lại nguyên bản an toàn.
 */
export async function translateTextsToVietnamese(
  texts: string[],
  fetchFn?: typeof fetch
): Promise<string[]> {
  if (texts.length === 0) return [];
  // Không gọi trực tiếp endpoint không chính thức translate.googleapis.com từ trình duyệt người dùng (tránh lỗi 429 và kết nối Google ngoài cam kết riêng tư).
  if (typeof window !== 'undefined' && !fetchFn) {
    return texts;
  }
  const activeFetch = fetchFn ?? fetch;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return texts;
  }

  const normalized = texts.map(normalizeSingleLine);
  const results = [...normalized];
  const pendingIndices: number[] = [];

  for (let i = 0; i < normalized.length; i += 1) {
    const item = normalized[i];
    if (!item) continue;
    const cached = translationCache.get(item);
    if (cached !== undefined) {
      results[i] = cached;
    } else {
      pendingIndices.push(i);
    }
  }

  if (pendingIndices.length === 0) return results;

  // Deduplicate identical source strings before calling the endpoint.
  const uniquePending: string[] = [];
  const indicesByText = new Map<string, number[]>();
  for (const idx of pendingIndices) {
    const src = normalized[idx];
    const bucket = indicesByText.get(src);
    if (bucket) {
      bucket.push(idx);
    } else {
      uniquePending.push(src);
      indicesByText.set(src, [idx]);
    }
  }

  const batches: string[][] = [];
  let currentBatch: string[] = [];
  let currentEncodedLen = 0;

  for (const item of uniquePending) {
    const itemLen = encodeURIComponent(item).length + 3;
    if (currentBatch.length > 0 && currentEncodedLen + itemLen > MAX_ENCODED_BATCH_CHARS) {
      batches.push(currentBatch);
      currentBatch = [];
      currentEncodedLen = 0;
    }
    currentBatch.push(item);
    currentEncodedLen += itemLen;
  }
  if (currentBatch.length > 0) batches.push(currentBatch);

  for (const batch of batches) {
    const joined = batch.join('\n');
    const translatedJoined = await requestGtxTranslate(joined, activeFetch);
    if (translatedJoined) {
      const lines = translatedJoined.split('\n');
      if (lines.length === batch.length) {
        for (let i = 0; i < batch.length; i += 1) {
          const clean = sanitizeTranslatedText(lines[i] || '');
          const finalValue = clean || batch[i];
          translationCache.set(batch[i], finalValue);
          for (const targetIdx of indicesByText.get(batch[i]) ?? []) {
            results[targetIdx] = finalValue;
          }
        }
        continue;
      }
    }

    // Nếu số dòng trả về lệch do dấu xuống dòng, dịch từng câu ngắn để không bao giờ lệch trường.
    for (const item of batch) {
      const single = await requestGtxTranslate(item, activeFetch);
      if (single) {
        const clean = sanitizeTranslatedText(single);
        const finalValue = clean || item;
        translationCache.set(item, finalValue);
        for (const targetIdx of indicesByText.get(item) ?? []) {
          results[targetIdx] = finalValue;
        }
      }
    }
  }

  return results;
}

/**
 * Chuyển đổi toàn diện một công thức quốc tế/tự đồng bộ sang tiếng Việt tự nhiên,
 * đồng thời giữ nguyên các trường tiếng Anh (titleEn, descriptionEn, nameEn, instructionEn) cho chế độ song ngữ.
 */
export async function translateRecipeToVietnamese(
  recipe: Recipe,
  options: TranslateRecipeOptions = {}
): Promise<Recipe> {
  if (!recipe || recipe.isCustom) return recipe;
  const base = localizeRecipe(recipe);
  // The browser has no remote translator. Never feed an English echo back as a translation.
  if (typeof window !== 'undefined' && !options.fetchFn) return base;
  if (isOssoBuco(base) || isDinnerPartyPotRoast(base)) return base;
  const forceAll = Boolean(options.forceAllFromEn);
  const forceSteps = Boolean(options.forceStepsFromEn || forceAll);

  if (!forceAll && !recipeNeedsVietnameseTranslation(base)) {
    return base;
  }

  const queue: string[] = [];
  const enqueue = (text: string): number => {
    const idx = queue.length;
    queue.push(text);
    return idx;
  };

  const titleEn = (base.titleEn || base.title || '').trim();
  const shouldTranslateTitle =
    Boolean(titleEn) &&
    !hasVietnameseText(titleEn) &&
    !hasExactDishTitleTranslation(titleEn) &&
    (forceAll || textHasUntranslatedEnglish(base.title, 'title') || !hasVietnameseText(base.title));
  const titleSlot = shouldTranslateTitle ? enqueue(titleEn) : -1;

  const ingNameSlots: number[] = [];
  const ingAmountSlots: number[] = [];
  const baseIngredients: Ingredient[] = base.ingredients.map((ing) => {
    const cleanAmount = localizeMeasureTextVi(ing.amount);
    const cleanUnit = formatIngredientUnit(ing.unit, 'vi');
    const nameEn = (ing.nameEn || ing.name || '').trim();

    // Thử chuẩn hóa lại từ nameEn qua bộ từ điển mới nhất trước để khử các cụm ghép cũ (vd: "Black ô liu", "Cooking wine").
    let candidateName = ing.name;
    if (nameEn && textHasUntranslatedEnglish(candidateName, 'ingredient')) {
      const reDict = translateIngredientNameToVi(nameEn);
      if (reDict) candidateName = reDict;
    }

    const needName =
      Boolean(nameEn) &&
      (textHasUntranslatedEnglish(candidateName, 'ingredient') ||
        (forceAll && !hasVietnameseText(candidateName)));
    ingNameSlots.push(needName ? enqueue(nameEn) : -1);

    const needAmount = textHasUntranslatedEnglish(cleanAmount, 'ingredient');
    ingAmountSlots.push(needAmount ? enqueue(cleanAmount) : -1);

    return { ...ing, name: candidateName, amount: cleanAmount, unit: cleanUnit };
  });

  const stepSlots: number[] = base.steps.map((step) => {
    const sourceEn = (step.instructionEn || '').trim();
    const currentVi = (step.instruction || '').trim();
    const shouldTranslate =
      textHasUntranslatedEnglish(currentVi, 'step') ||
      (forceSteps && Boolean(sourceEn) && !hasVietnameseText(sourceEn));
    if (!shouldTranslate) return -1;
    return enqueue(sourceEn || currentVi);
  });

  const baseTags = Array.from(
    new Set(
      (base.tags || [])
        .map((tag) => translateTagToVi(tag))
        .filter((tag): tag is string => Boolean(tag))
    )
  );
  const tagSlots: number[] = baseTags.map((tag) => {
    if (hasVietnameseText(tag)) return -1;
    if (/^(salad|pizza|pasta|ramen|sushi|bbq|keto|detox|smoothie|curry|tacos|tapas)$/i.test(tag)) {
      return -1;
    }
    return enqueue(tag);
  });

  const ingredientsChangedLocally = baseIngredients.some(
    (ing, i) =>
      ing.name !== base.ingredients[i]?.name ||
      ing.amount !== base.ingredients[i]?.amount ||
      ing.unit !== base.ingredients[i]?.unit
  );

  if (queue.length === 0) {
    if (!ingredientsChangedLocally && baseTags.length === (base.tags || []).length) {
      return base;
    }
    const totalMinutes = (base.prepTimeMinutes || 0) + (base.cookTimeMinutes || 0);
    return reviewMealDb({
      ...base,
      description: ingredientsChangedLocally
        ? buildConsumerDescriptionVi(
            base.title,
            base.category,
            base.country,
            baseIngredients,
            totalMinutes,
            base.servings,
            base.steps,
            base.titleEn
          )
        : base.description,
      ingredients: baseIngredients,
      tags: baseTags.length > 0 ? baseTags : [base.country || 'Quốc tế'],
    });
  }

  const translated = await translateTextsToVietnamese(queue, options.fetchFn);

  let nextTitle = base.title;
  if (titleSlot >= 0) {
    const candidate = translated[titleSlot];
    if (candidate && hasVietnameseText(candidate)) {
      nextTitle = toVietnameseTitleCase(candidate);
    }
  }

  const nextIngredients: Ingredient[] = baseIngredients.map((ing, i) => {
    const nameSlot = ingNameSlots[i];
    const amtSlot = ingAmountSlots[i];
    const translatedName =
      nameSlot >= 0 && translated[nameSlot] && hasVietnameseText(translated[nameSlot])
        ? capitalizeFirst(translated[nameSlot])
        : ing.name;
    const translatedAmount =
      amtSlot >= 0 && translated[amtSlot] && hasVietnameseText(translated[amtSlot])
        ? localizeMeasureTextVi(translated[amtSlot])
        : ing.amount;
    return {
      ...ing,
      name: translatedName,
      amount: translatedAmount,
    };
  });

  const nextSteps: CookingStep[] = base.steps.map((step, i) => {
    const slot = stepSlots[i];
    if (slot < 0) return step;
    const candidate = translated[slot];
    if (!candidate || !hasVietnameseText(candidate)) return step;
    return {
      ...step,
      instruction: capitalizeFirst(candidate),
      instructionEn: step.instructionEn || step.instruction,
    };
  });

  const nextTags = Array.from(
    new Set(
      baseTags
        .map((tag, i) => {
          const slot = tagSlots[i];
          if (slot < 0) return tag;
          const candidate = translated[slot];
          return candidate && hasVietnameseText(candidate) ? capitalizeFirst(candidate) : tag;
        })
        .filter(Boolean)
    )
  );

  const totalMinutes = (base.prepTimeMinutes || 0) + (base.cookTimeMinutes || 0);
  const nextDescription =
    nextTitle !== base.title ||
    textHasUntranslatedEnglish(base.description, 'step') ||
    !hasVietnameseText(base.description)
      ? buildConsumerDescriptionVi(
          nextTitle,
          base.category,
          base.country,
          nextIngredients,
          totalMinutes,
          base.servings,
          nextSteps,
          base.titleEn
        )
      : base.description;

  return reviewMealDb({
    ...base,
    title: nextTitle,
    description: nextDescription,
    ingredients: nextIngredients,
    steps: nextSteps,
    tags: nextTags.length > 0 ? nextTags : [base.country || 'Quốc tế'],
  });
}

/** Dịch song song có giới hạn đồng thời để tránh chạm giới hạn tốc độ khi nạp nhiều món mới. */
export async function translateRecipesToVietnamese(
  recipes: Recipe[],
  options: TranslateRecipeOptions & { concurrency?: number } = {}
): Promise<Recipe[]> {
  if (recipes.length === 0) return [];
  const concurrency = Math.max(1, Math.min(6, options.concurrency ?? 3));
  const out = new Array<Recipe>(recipes.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < recipes.length) {
      const idx = cursor;
      cursor += 1;
      out[idx] = await translateRecipeToVietnamese(recipes[idx], options);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, recipes.length) }, worker));
  return out;
}
