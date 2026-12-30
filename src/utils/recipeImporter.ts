import type { CookingStep, Difficulty, Ingredient, RecipeCategory } from '../types';
import { sanitizeExternalDishImageUrl } from '../assets/images';
import { classifyIngredientAisle } from './shopping';

export interface ParsedImportedRecipe {
  title: string;
  description: string;
  category: RecipeCategory;
  servings?: number;
  prepTimeMinutes?: number;
  cookTimeMinutes?: number;
  calories?: number;
  difficulty: Difficulty;
  ingredients: Ingredient[];
  steps: CookingStep[];
  image?: string;
  videoUrl?: string;
}

function extractJsonLdImageUrl(raw: unknown): string | undefined {
  const candidates: string[] = [];
  const collect = (val: unknown) => {
    if (typeof val === 'string') candidates.push(val);
    else if (Array.isArray(val)) val.forEach(collect);
    else if (val && typeof val === 'object') {
      const { url, contentUrl } = val as Record<string, unknown>;
      if (typeof url === 'string') candidates.push(url);
      if (typeof contentUrl === 'string') candidates.push(contentUrl);
    }
  };
  collect(raw);
  for (const url of candidates) {
    const safe = sanitizeExternalDishImageUrl(url);
    if (safe) return safe;
  }
  return undefined;
}

const VIDEO_PROMO_LINE_RE = /^(?:#\S+|đăng ký kênh|subscribe|follow|kênh tiktok|fanpage|liên hệ quảng cáo|link mua|shopee|lazada|tiki|music:|nhạc nền)/i;
const SAFE_VIDEO_URL_RE = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|tiktok\.com\/)/i;

function parseIsoDurationMinutes(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const mins = Number(match[3] || 0);
  const secs = Number(match[4] || 0);
  const total = days * 1440 + hours * 60 + mins + Math.round(secs / 60);
  return total > 0 && total <= 480 ? total : null;
}

function flattenJsonLdInstructions(raw: unknown): string[] {
  if (!raw) return [];
  if (typeof raw === 'string') {
    return raw
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Array.isArray(raw)) {
    return raw.flatMap((entry) => flattenJsonLdInstructions(entry));
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.itemListElement)) return flattenJsonLdInstructions(obj.itemListElement);
    if (typeof obj.text === 'string' && obj.text.trim()) return [obj.text.trim()];
    if (typeof obj.name === 'string' && obj.name.trim()) return [obj.name.trim()];
  }
  return [];
}

function findSchemaRecipeNode(parsed: unknown): Record<string, unknown> | null {
  if (!parsed) return null;
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const found = findSchemaRecipeNode(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const rawType = obj['@type'];
    const types = Array.isArray(rawType) ? rawType : [rawType];
    if (types.some((t) => typeof t === 'string' && t.toLowerCase() === 'recipe')) {
      return obj;
    }
    if (obj['@graph']) return findSchemaRecipeNode(obj['@graph']);
  }
  return null;
}

/** Phân tích công thức chuẩn schema.org/Recipe từ JSON-LD hoặc đoạn HTML dán từ blog nấu ăn. */
export function parseJsonLdRecipe(rawInput: string): ParsedImportedRecipe | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    candidates.push(trimmed);
  }
  const scriptRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(trimmed)) !== null) {
    if (match[1]?.trim()) candidates.push(match[1].trim());
  }

  for (const jsonText of candidates) {
    try {
      const parsed = JSON.parse(jsonText);
      const node = findSchemaRecipeNode(parsed);
      if (!node) continue;

      const title = typeof node.name === 'string' ? node.name.trim().slice(0, 120) : '';
      if (!title) continue;

      const description =
        typeof node.description === 'string'
          ? node.description.trim().slice(0, 260)
          : `Công thức ${title} nhập từ chuẩn JSON-LD.`;

      const yieldRaw = Array.isArray(node.recipeYield) ? node.recipeYield[0] : node.recipeYield;
      // “Makes 12” có thể là số bánh, không phải số người.
      const portions = String(yieldRaw ?? '').trim().match(/^(?:serves\s+)?(\d{1,2})(?:\s*(?:servings?|portions?|người|suất))?$/i);
      const count = Number(portions?.[1]);
      const servings = count >= 1 && count <= 50 ? count : undefined;

      const nutrition = (node.nutrition ?? {}) as Record<string, unknown>;
      const calMatch = String(nutrition.calories ?? '').trim().match(/^(\d{1,4}(?:\.\d+)?)\s*(?:kcal|calories?|cal)?$/i);
      const kcal = Math.round(Number(calMatch?.[1]));
      const calories = kcal >= 10 && kcal <= 3000 ? kcal : undefined;

      const rawIngredients = Array.isArray(node.recipeIngredient) ? node.recipeIngredient : [];
      const ingredients = rawIngredients
        .map((line) => parseIngredientLine(String(line ?? '')))
        .filter((item): item is Ingredient => item !== null);

      const stepTexts = flattenJsonLdInstructions(node.recipeInstructions);
      const steps: CookingStep[] = stepTexts.map((instruction, idx) => ({
        stepNumber: idx + 1,
        instruction,
        instructionEn: instruction,
        timerSeconds: extractTimerSecondsFromStep(instruction),
      }));

      const prep = parseIsoDurationMinutes(node.prepTime);
      const prepTimeMinutes = prep && prep <= 300 ? prep : undefined;
      const cookTimeMinutes = parseIsoDurationMinutes(node.cookTime) ?? undefined;
      const difficulty: Difficulty =
        steps.length >= 6 || (cookTimeMinutes ?? 0) >= 45
          ? 'hard'
          : steps.length <= 3 && cookTimeMinutes !== undefined && cookTimeMinutes <= 20
            ? 'easy'
            : 'medium';

      const videoObj = (node.video ?? {}) as Record<string, unknown>;
      const candidateVideo = typeof videoObj.contentUrl === 'string'
        ? videoObj.contentUrl
        : typeof videoObj.embedUrl === 'string'
          ? videoObj.embedUrl
          : undefined;
      const videoUrl = candidateVideo && SAFE_VIDEO_URL_RE.test(candidateVideo) ? candidateVideo : undefined;
      const image = extractJsonLdImageUrl(node.image);

      return {
        title,
        description,
        category: guessCategory(title, `${description} ${rawIngredients.join(' ')}`),
        servings,
        prepTimeMinutes,
        cookTimeMinutes,
        calories,
        difficulty,
        ingredients:
          ingredients.length > 0
            ? ingredients
            : [{ name: '', amount: '200', unit: 'g', aisle: 'vegetable' }],
        steps:
          steps.length > 0
            ? steps
            : [{ stepNumber: 1, instruction: '', instructionEn: '' }],
        ...(image ? { image } : {}),
        ...(videoUrl ? { videoUrl } : {}),
      };
    } catch {
      // Thử khối JSON-LD kế tiếp nếu có nhiều thẻ script.
    }
  }
  return null;
}

const KNOWN_UNITS = [
  'kg', 'g', 'gr', 'gram', 'lạng', 'ml', 'l', 'lít',
  'thìa canh', 'muỗng canh', 'thìa cà phê', 'muỗng cà phê', 'thìa', 'muỗng',
  'chén', 'bát', 'củ', 'quả', 'trái', 'nhánh', 'tép', 'bó', 'miếng', 'lát',
  'khúc', 'con', 'cái', 'gói', 'hộp', 'chai', 'lon', 'phần', 'cup', 'tbsp', 'tsp', 'oz', 'lb',
];

function extractTimerSecondsFromStep(text: string): number | undefined {
  const lower = text.toLowerCase();
  const hourMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:giờ|tiếng|hour|hours|hr)\b/);
  if (hourMatch) {
    const hrs = Number(hourMatch[1].replace(',', '.'));
    if (Number.isFinite(hrs) && hrs > 0 && hrs <= 8) return Math.round(hrs * 3600);
  }
  const minMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:-\s*\d+\s*)?(?:phút|phut|p\b|min|mins|minutes?)\b/);
  if (minMatch) {
    const mins = Number(minMatch[1].replace(',', '.'));
    if (Number.isFinite(mins) && mins >= 1 && mins <= 240) return Math.round(mins * 60);
  }
  const secMatch = lower.match(/(\d+)\s*(?:giây|giay|sec|seconds?)\b/);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs >= 10 && secs <= 600) return secs;
  }
  return undefined;
}

function guessCategory(title: string, body: string): RecipeCategory {
  const hay = `${title} ${body}`.toLowerCase();
  if (/(canh|súp|soup|lẩu|nấu chua)/.test(hay)) return 'canh';
  if (/(xào|luộc|nộm|gỏi|salad|trộn)/.test(hay)) return 'xao';
  if (/(chay|đậu hũ kho|nấm kho|rau củ kho)/.test(hay)) return 'chay';
  if (/(phở|bún|hủ tiếu|cháo|xôi|bánh mì|bánh cuốn|sáng)/.test(hay)) return 'sang';
  if (/(chè|bánh ngọt|sữa chua|tráng miệng|kem|flan|sinh tố)/.test(hay)) return 'trang_mieng';
  return 'man';
}

function parseIngredientLine(rawLine: string): Ingredient | null {
  const cleaned = rawLine.replace(/^[-*•+\d.)\s]+/, '').trim();
  if (!cleaned || cleaned.length < 2) return null;

  // Format 1: "300g thịt ba chỉ" or "2 thìa canh nước mắm"
  const leadNum = cleaned.match(/^(\d+(?:[.,/]\d+)?)\s*([a-zA-ZÀ-ỹ]+(?:\s+(?:canh|cà phê))?)?\s+(.+)$/);
  if (leadNum) {
    const amount = leadNum[1].replace(',', '.');
    const maybeUnit = (leadNum[2] || '').trim().toLowerCase();
    const rest = leadNum[3].trim();
    if (maybeUnit && KNOWN_UNITS.includes(maybeUnit)) {
      const name = rest.replace(/^[:\-\s]+/, '').trim();
      if (name) {
        return { name, amount, unit: maybeUnit, aisle: classifyIngredientAisle(name) };
      }
    }
    // Maybe number + name without unit ("3 quả trứng" -> handled above; "2 trứng gà")
    const fullName = maybeUnit ? `${leadNum[2]} ${rest}`.trim() : rest;
    return { name: fullName, amount, unit: 'phần', aisle: classifyIngredientAisle(fullName) };
  }

  // Format 2: "Thịt ba chỉ: 300g" or "Thịt ba chỉ - 300 g"
  const colonSplit = cleaned.split(/[:\-\u2013]/);
  if (colonSplit.length >= 2) {
    const name = colonSplit[0].trim();
    const qtyPart = colonSplit.slice(1).join(' ').trim();
    const qtyMatch = qtyPart.match(/^(\d+(?:[.,/]\d+)?)\s*(.*)$/);
    if (name && qtyMatch) {
      const amount = qtyMatch[1].replace(',', '.');
      const unit = qtyMatch[2].trim() || 'phần';
      return { name, amount, unit, aisle: classifyIngredientAisle(name) };
    }
  }

  return {
    name: cleaned,
    amount: '1',
    unit: 'phần',
    aisle: classifyIngredientAisle(cleaned),
  };
}

/**
 * Phân tích văn bản công thức thô (dán từ Facebook, Zalo, mô tả YouTube/TikTok, blog hoặc JSON-LD) thành công thức có cấu trúc.
 */
export function parseRawRecipeText(rawInput: string): ParsedImportedRecipe {
  const fromJsonLd = parseJsonLdRecipe(rawInput);
  if (fromJsonLd) return fromJsonLd;

  const detectedVideoUrl = rawInput
    .split(/\s+/)
    .map((tok) => tok.trim().replace(/[),.]+$/, ''))
    .find((tok) => SAFE_VIDEO_URL_RE.test(tok));

  const lines = rawInput
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim().replace(/^\d{1,2}:\d{2}(?::\d{2})?\s*[-\u2013|]?\s*/, '').trim())
    .filter((line) => Boolean(line) && !VIDEO_PROMO_LINE_RE.test(line));

  if (lines.length === 0) {
    return {
      title: '',
      description: '',
      category: 'man',
      servings: 4,
      prepTimeMinutes: 15,
      cookTimeMinutes: 25,
      calories: 380,
      difficulty: 'medium',
      ingredients: [{ name: '', amount: '200', unit: 'g', aisle: 'vegetable' }],
      steps: [{ stepNumber: 1, instruction: '', instructionEn: '' }],
    };
  }

  let title = lines[0].replace(/^(?:món|công thức|recipe|tên món)\s*[:\-]\s*/i, '').replace(/^[#*\s]+/, '').trim();
  if (/^https?:\/\//i.test(title) && lines.length > 1) {
    title = lines[1];
  }

  const fullText = lines.join('\n');
  const servingsMatch = fullText.match(/(\d+)\s*(?:người|khẩu phần|phần ăn|servings?)/i);
  const servings = servingsMatch ? Math.min(12, Math.max(1, Number(servingsMatch[1]))) : 4;

  const calMatch = fullText.match(/(\d{2,4})\s*(?:kcal|calo|calories)/i);
  const calories = calMatch ? Math.min(2000, Math.max(50, Number(calMatch[1]))) : 380;

  let mode: 'header' | 'ingredients' | 'steps' = 'header';
  const ingredientLines: string[] = [];
  const stepLines: string[] = [];
  const descLines: string[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const lower = line.toLowerCase();

    if (/^(?:nguyên liệu|chuẩn bị|ingredients?)\b/i.test(lower)) {
      mode = 'ingredients';
      const inline = line.replace(/^(?:nguyên liệu|chuẩn bị|ingredients?)\s*[:\-]?\s*/i, '').trim();
      if (inline) ingredientLines.push(inline);
      continue;
    }

    if (/^(?:cách làm|các bước|hướng dẫn|thực hiện|chế biến|steps?|instructions?|directions?)\b/i.test(lower)) {
      mode = 'steps';
      const inline = line.replace(/^(?:cách làm|các bước|hướng dẫn|thực hiện|chế biến|steps?|instructions?|directions?)\s*[:\-]?\s*/i, '').trim();
      if (inline) stepLines.push(inline);
      continue;
    }

    if (mode === 'ingredients') {
      ingredientLines.push(line);
    } else if (mode === 'steps') {
      stepLines.push(line);
    } else {
      // Heuristic classification when headers are omitted
      if (/^(?:bước\s*\d+|step\s*\d+|\d+[.)]\s+\S{15,})/i.test(line)) {
        mode = 'steps';
        stepLines.push(line);
      } else if (/^[-*•+]/.test(line) || /^\d+(?:[.,/]\d+)?\s*(?:g|kg|ml|l|thìa|muỗng|quả|củ|bó|nhánh)\b/i.test(line)) {
        ingredientLines.push(line);
      } else if (!/^https?:\/\//i.test(line)) {
        descLines.push(line);
      }
    }
  }

  const ingredients = ingredientLines
    .map(parseIngredientLine)
    .filter((item): item is Ingredient => item !== null);

  const steps: CookingStep[] = stepLines
    .map((line) => line.replace(/^(?:bước\s*\d+|step\s*\d+|\d+[.)]|[-*•])\s*[:\-]?\s*/i, '').trim())
    .filter(Boolean)
    .map((instruction, idx) => ({
      stepNumber: idx + 1,
      instruction,
      instructionEn: instruction,
      timerSeconds: extractTimerSecondsFromStep(instruction),
    }));

  const totalTimerMinutes = Math.round(
    steps.reduce((sum, s) => sum + (s.timerSeconds ?? 0), 0) / 60
  );
  const cookTimeMinutes = totalTimerMinutes >= 5 ? Math.min(180, totalTimerMinutes) : 25;
  const prepTimeMinutes = Math.min(45, Math.max(10, ingredients.length * 2));
  const difficulty: Difficulty =
    steps.length >= 6 || cookTimeMinutes >= 45
      ? 'hard'
      : steps.length <= 3 && cookTimeMinutes <= 20
        ? 'easy'
        : 'medium';

  return {
    title: title.slice(0, 120),
    description: descLines.join(' ').slice(0, 260) || `Công thức ${title} tự nhập từ ghi chú cá nhân.`,
    category: guessCategory(title, fullText),
    servings,
    prepTimeMinutes,
    cookTimeMinutes,
    calories,
    difficulty,
    ingredients:
      ingredients.length > 0
        ? ingredients
        : [{ name: '', amount: '200', unit: 'g', aisle: 'vegetable' }],
    steps:
      steps.length > 0
        ? steps
        : [{ stepNumber: 1, instruction: '', instructionEn: '' }],
    ...(detectedVideoUrl ? { videoUrl: detectedVideoUrl } : {}),
  };
}
