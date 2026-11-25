import type { ShoppingItem } from '../types';

const COMBINED_SEPARATOR = ' + ';
const PART_SPLITTER = /\s\+\s/;

/** Bỏ dấu tiếng Việt để "Thịt ba chỉ" và "thit ba chi" được coi là cùng một nguyên liệu. */
export function normalizeIngredientName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

interface QuantityPart {
  value: number;
  unit: string;
}

function parseNumberToken(token: string): number | null {
  const mixed = token.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = token.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const decimal = token.match(/^\d+(?:[.,]\d+)?$/);
  if (decimal) return Number(token.replace(',', '.'));
  return null;
}

function normalizeUnit(unit: string): string {
  return unit.toLowerCase().replace(/\s+/g, ' ').trim();
}

function parseQuantityPart(raw: string): QuantityPart | null {
  const text = raw.trim();
  if (!text) return null;
  const match = text.match(/^(\d+(?:\s+\d+\s*\/\s*\d+|\s*\/\s*\d+|[.,]\d+)?)\s*(.*)$/);
  if (!match) return null;
  const value = parseNumberToken(match[1].trim());
  if (value === null) return null;
  return { value, unit: match[2].trim() };
}

function formatQuantityValue(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - 0.5) < 0.011) return '1/2';
  if (Math.abs(rounded - 0.25) < 0.011) return '1/4';
  if (Math.abs(rounded - 0.75) < 0.011) return '3/4';
  return Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(1)));
}

function formatQuantityPart(part: QuantityPart): string {
  return `${formatQuantityValue(part.value)}${part.unit ? ` ${part.unit}` : ''}`;
}

/**
 * Cộng dồn số lượng cùng đơn vị; khác đơn vị thì nối bằng " + ".
 * Chuỗi không phải số ("vừa đủ") giữ nguyên, chỉ nối khi nội dung khác nhau.
 */
function mergeQuantities(previous: string, next: string): string {
  const previousText = previous.trim();
  const nextText = next.trim();
  if (!nextText) return previousText;
  if (!previousText) return nextText;

  type Segment = { kind: 'part'; part: QuantityPart } | { kind: 'text'; text: string };
  const segments: Segment[] = [];

  // Gom các phần đã nối trước đó: "1 củ + 2 củ" -> "3 củ".
  for (const rawPart of previousText.split(PART_SPLITTER)) {
    const text = rawPart.trim();
    if (!text) continue;
    const parsed = parseQuantityPart(text);
    if (!parsed) {
      segments.push({ kind: 'text', text });
      continue;
    }
    const sameUnit = segments.find(
      (segment): segment is { kind: 'part'; part: QuantityPart } =>
        segment.kind === 'part' && normalizeUnit(segment.part.unit) === normalizeUnit(parsed.unit),
    );
    if (sameUnit) {
      sameUnit.part.value += parsed.value;
    } else {
      segments.push({ kind: 'part', part: parsed });
    }
  }

  const incoming = parseQuantityPart(nextText);
  if (incoming) {
    const sameUnit = segments.find(
      (segment): segment is { kind: 'part'; part: QuantityPart } =>
        segment.kind === 'part' && normalizeUnit(segment.part.unit) === normalizeUnit(incoming.unit),
    );
    if (sameUnit) {
      sameUnit.part.value += incoming.value;
    } else {
      segments.push({ kind: 'part', part: incoming });
    }
  } else {
    const normalizedNext = normalizeIngredientName(nextText);
    const duplicated = segments.some(
      (segment) => segment.kind === 'text' && normalizeIngredientName(segment.text) === normalizedNext,
    );
    if (duplicated) return previousText;
    segments.push({ kind: 'text', text: nextText });
  }

  return segments
    .map((segment) => (segment.kind === 'part' ? formatQuantityPart(segment.part) : segment.text))
    .join(COMBINED_SEPARATOR);
}

function mergeOrigins(previous?: string, next?: string): string | undefined {
  const origins: string[] = [];
  for (const source of [previous, next]) {
    if (!source) continue;
    for (const chunk of source.split(',')) {
      const title = chunk.trim();
      if (!title) continue;
      if (origins.some((origin) => normalizeIngredientName(origin) === normalizeIngredientName(title))) continue;
      origins.push(title);
    }
  }
  return origins.length > 0 ? origins.join(', ') : undefined;
}

/**
 * Gộp nguyên liệu mới vào danh sách đi chợ: cùng tên (bỏ dấu, không phân biệt hoa thường)
 * và cùng quầy thì cộng dồn số lượng, gộp nguồn công thức, bỏ trạng thái đã mua.
 */
export function mergeShoppingItems(existing: ShoppingItem[], incoming: ShoppingItem[]): ShoppingItem[] {
  const result = existing.map((item) => ({ ...item }));
  let insertAt = 0;

  for (const item of incoming) {
    const normalizedName = normalizeIngredientName(item.name);
    const index = result.findIndex(
      (candidate) =>
        candidate.aisle === item.aisle && normalizeIngredientName(candidate.name) === normalizedName,
    );

    if (index === -1) {
      result.splice(insertAt, 0, { ...item });
      insertAt += 1;
      continue;
    }

    const previous = result[index];
    const quantity = mergeQuantities(previous.quantity, item.quantity);
    result[index] = {
      ...previous,
      nameEn: previous.nameEn || item.nameEn,
      quantity,
      checked: quantity === previous.quantity ? previous.checked : false,
      recipeOrigin: mergeOrigins(previous.recipeOrigin, item.recipeOrigin),
    };
  }

  return result;
}
