import type { CookingStep, Difficulty, Ingredient, RecipeCategory } from '../types';
import { classifyIngredientAisle } from './shopping';

export interface ParsedImportedRecipe {
  title: string;
  description: string;
  category: RecipeCategory;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  calories: number;
  difficulty: Difficulty;
  ingredients: Ingredient[];
  steps: CookingStep[];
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
 * Phân tích văn bản công thức thô (dán từ Facebook, Zalo, TikTok, blog) thành công thức có cấu trúc.
 */
export function parseRawRecipeText(rawInput: string): ParsedImportedRecipe {
  const lines = rawInput
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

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
  };
}
