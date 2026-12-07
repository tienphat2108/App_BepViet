const GLYPHS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseAmount(raw: string): number | null {
  const text = raw.trim();
  if (GLYPHS[text] !== undefined) return GLYPHS[text];
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const range = text.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const decimal = text.match(/^\d+(?:[.,]\d+)?$/);
  if (decimal) return Number(text.replace(',', '.'));
  return null;
}

function formatAmount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - 0.5) < 0.011) return '1/2';
  if (Math.abs(rounded - 0.25) < 0.011) return '1/4';
  if (Math.abs(rounded - 0.75) < 0.011) return '3/4';
  if (Math.abs(rounded - 1 / 3) < 0.011) return '1/3';
  if (Math.abs(rounded - 2 / 3) < 0.011) return '2/3';
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(rounded < 10 ? 1 : 0);
}

/** Nhân định lượng theo số người ăn; chuỗi không phải số ("một nhúm") giữ nguyên. */
export function scaleAmount(raw: string, factor: number): string {
  if (factor === 1) return raw;
  const value = parseAmount(raw);
  if (value === null) return raw;
  return formatAmount(value * factor);
}

export function scaleFactor(servings: number, baseServings: number): number {
  if (!baseServings || baseServings <= 0) return 1;
  return servings / baseServings;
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
  'bát',
  'tép',
  'nhánh',
  'củ',
  'quả',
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
  `(?<![\\d.,/])(\\d+(?:\\s*\\/\\s*\\d+|[.,]\\d+)?(?:\\s*-\\s*\\d+(?:[.,]\\d+)?)?|[½¼¾⅓⅔])(\\s*)(${CULINARY_UNITS})(?![\\p{L}\\d])`,
  'giu'
);

/**
 * Tự động co giãn các định lượng nguyên liệu nằm trong văn bản các bước nấu
 * khi đổi khẩu phần (không chạm vào phút, giờ, độ C hay số thứ tự).
 */
export function scaleInstructionText(text: string, factor: number): string {
  if (!text || !Number.isFinite(factor) || Math.abs(factor - 1) < 0.001) return text;
  return text.replace(STEP_AMOUNT_REGEX, (match, rawNum: string, space: string, unit: string) => {
    const trimmedNum = rawNum.trim();
    const rangeMatch = trimmedNum.match(/^(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)$/);
    if (rangeMatch) {
      const a = parseAmount(rangeMatch[1]);
      const b = parseAmount(rangeMatch[2]);
      if (a === null || b === null) return match;
      return `${formatAmount(a * factor)}-${formatAmount(b * factor)}${space}${unit}`;
    }
    const cleanFraction = trimmedNum.replace(/\s*\/\s*/, '/');
    const parsed = parseAmount(cleanFraction);
    if (parsed === null || parsed <= 0) return match;
    return `${formatAmount(parsed * factor)}${space}${unit}`;
  });
}
