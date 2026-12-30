const GLYPHS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseAmount(raw: string): number | null {
  const text = raw.trim();
  if (GLYPHS[text] !== undefined) return GLYPHS[text];
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const decimal = text.match(/^\d+(?:[.,]\d+)?$/);
  if (decimal) return Number(text.replace(',', '.'));
  return null;
}

function formatAmount(value: number): string {
  if (value === 0.625) return '5/8';
  if (value === 0.875) return '7/8';
  if (value === 0.125) return '1/8';
  if (value === 0.375) return '3/8';
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - 0.5) < 0.011) return '1/2';
  if (Math.abs(rounded - 0.25) < 0.011) return '1/4';
  if (Math.abs(rounded - 0.75) < 0.011) return '3/4';
  if (Math.abs(rounded - 1 / 3) < 0.011) return '1/3';
  if (Math.abs(rounded - 2 / 3) < 0.011) return '2/3';
  return String(rounded);
}

/** Nhân định lượng theo số người ăn; chuỗi không phải số ("một nhúm") giữ nguyên. */
export function scaleAmount(raw: string, factor: number, unit = ''): string {
  if (factor === 1) return raw;
  const range = raw.trim().match(/^(\d+(?:[.,]\d+)?)\s*([-\u2013])\s*(\d+(?:[.,]\d+)?)$/);
  if (range) {
    const endpoint = (s: string) => scaleAmount(s, factor, unit);
    const low = endpoint(range[1]);
    const high = endpoint(range[3]);
    const result = low === high ? low : low + range[2] + high;
    return raw.includes(',') ? result.replaceAll('.', ',') : result;
  }
  const value = parseAmount(raw);
  if (value === null) return raw;
  // Preserve explicit fractional measures such as half a lime.
  if (/^(quả|trái|eggs?)$/iu.test(unit.trim()) && Number.isInteger(value) && value > 0 && factor > 0) {
    return String(Math.max(1, Math.round(value * factor)));
  }
  if (raw.includes('/') || GLYPHS[raw.trim()] !== undefined) {
    const scaled = value * factor;
    for (let d = 1; d <= 128; d++) {
      const n = Math.round(scaled * d);
      if (Math.abs(scaled * d - n) < 1e-8) {
        if (d === 1) return String(n);
        return (n >= d ? Math.floor(n / d) + ' ' : '') + (n % d) + '/' + d;
      }
    }
  }
  const result = formatAmount(value * factor);
  return raw.includes(',') ? result.replace('.', ',') : result;
}

export function scaleFactor(servings: number, baseServings: number): number {
  if (!baseServings || baseServings <= 0) return 1;
  return servings / baseServings;
}

export function scaledGrams(amount: string, unit: string, factor: number): number | null {
  if (!/^(?:lbs?|oz)$/i.test(unit.trim())) return null;
  const value = parseAmount(amount);
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  // Convert before rounding so fractional pounds scale correctly.
  return value * factor * 453.59237 / (unit.trim().toLowerCase() === 'oz' ? 16 : 1);
}

const CULINARY_UNITS = [
  'muỗng canh',
  'muỗng cà phê',
  'thìa canh',
  'thìa cà phê',
  'muỗng',
  'thìa',
  'kilogram',
  'gram',
  'kg',
  'gr',
  'g',
  'lạng',
  'ml',
  'lít',
  'tablespoons?',
  'teaspoons?',
  'tbsp',
  'tsp',
  'cups?',
  'chén',
  'cốc',
  'ly',
  'litres?',
  'liters?',
  'grams?',
  'bát',
  'tép',
  'nhánh',
  'củ',
  'quả',
  'eggs?',
  'trái',
  'cây',
  'bó',
  'mớ',
  'bìa',
  'miếng',
  'gói',
  'hộp',
  'lon',
  'oz',
  'lbs?',
].join('|');

const STEP_AMOUNT_REGEX = new RegExp(
  `(?<![\\d.,/])(\\d+\\s+\\d+\\/\\d+|\\d+(?:\\s*\\/\\s*\\d+|[.,]\\d+)?(?:\\s*[-\\u2013]\\s*\\d+(?:[.,]\\d+)?)?|[½¼¾⅓⅔])(\\s*)(${CULINARY_UNITS})(?![\\p{L}\\d])`,
  'giu'
);

/**
 * Tự động co giãn các định lượng nguyên liệu nằm trong văn bản các bước nấu
 * khi đổi khẩu phần (không chạm vào phút, giờ, độ C hay số thứ tự).
 */
export function scaleInstructionText(text: string, factor: number): string {
  if (!text || !Number.isFinite(factor) || Math.abs(factor - 1) < 0.001) return text;
  // The English Eton Mess source spells out both counts.
  const count = scaleAmount('4', factor);
  const counted = text
    .replace(/reserving four for decoration/i, `reserving ${count} for decoration`)
    .replace(/into four cold wine glasses/i, `into ${count} cold wine ${count === '1' ? 'glass' : 'glasses'}`);
  return counted.replace(STEP_AMOUNT_REGEX, (_match, rawNum: string, space: string, unit: string) => {
    const trimmedNum = rawNum.trim();
    const cleanFraction = trimmedNum.replace(/\s*\/\s*/, '/');
    const scaled = scaleAmount(cleanFraction, factor, unit);
    const amount = /[^a-z ]/i.test(unit) || /\d,\d/.test(text) ? scaled.replaceAll('.', ',') : scaled;
    if (/^eggs?$/i.test(unit)) return amount + space + (scaled === '1' ? 'egg' : 'eggs');
    return amount + space + unit;
  });
}
