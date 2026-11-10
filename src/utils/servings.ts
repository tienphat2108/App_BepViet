const GLYPHS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseAmount(raw: string): number | null {
  const text = raw.trim();
  if (GLYPHS[text] !== undefined) return GLYPHS[text];
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const range = text.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/);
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