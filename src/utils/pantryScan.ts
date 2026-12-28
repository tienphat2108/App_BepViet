import type { AisleType, FoodItem, PantryItem, PantryZone, ShoppingItem } from '../types';
import type { FoodVisionAnalysis } from '../services/foodVision';
import { addDaysToIsoDate, defaultExpiryDaysForAisle, defaultZoneForAisle } from './pantry';
import { classifyIngredientAisle, estimateIngredientPriceVnd, normalizeIngredientName } from './shopping';

export interface ScannedPantryDraft {
  id: string;
  name: string;
  quantity: string;
  aisle: AisleType;
  zone: PantryZone;
  priceVnd?: number;
  selected: boolean;
}

const DECLARED_TOTAL = /^(?:tong(?: cong| thanh toan| tien)?|thanh tien|can thanh toan|grand total|total)\b/i;
const RECEIPT_SEPARATOR = /[\r\n;]+|(?<!\d),|,(?!\d)/;
const SKIP_RECEIPT_LINES = /^(tien mat|tien khach (?:dua|tra)|khach dua|tien thua|chiet khau|giam gia|vat|thue|hoa don|cam on|tui nilon|tui xop|phi giao|ngay|gio(?=\s*(?:in\b|ban\b|:|\d{1,2}:))|nhan vien|quay|ma gd)\b/i;

function parseVndToken(raw: string): number | undefined {
  const kMatch = raw.match(/^(\d+(?:[.,]\d+)?)\s*k$/i);
  if (kMatch) {
    const val = Math.round(Number(kMatch[1].replace(',', '.')) * 1000);
    return val > 0 && val <= 20_000_000 ? val : undefined;
  }
  const vndMatch = raw.match(/^(\d{1,3}(?:[.,]\d{3})+|\d{4,7})\s*(?:đ|d|vnd)?$/i);
  if (vndMatch) {
    const digits = Number(vndMatch[1].replace(/[.,]/g, ''));
    return Number.isFinite(digits) && digits >= 1000 && digits <= 20_000_000 ? digits : undefined;
  }
  return undefined;
}

export function extractDeclaredReceiptTotalVnd(rawText: string): number | null {
  let total: number | null = null;
  for (const line of rawText.split(RECEIPT_SEPARATOR)) {
    const folded = normalizeIngredientName(line.replace(/^[-•*\s]+/, ''));
    if (!DECLARED_TOTAL.test(folded)) continue;
    const amount = parseVndToken(folded.replace(DECLARED_TOTAL, '').replace(/^\s*[:|]?\s*/, ''));
    if (amount === undefined) continue;
    if (total !== null && amount !== total) return null;
    total = amount;
  }
  return total;
}

function formatGrams(grams?: number): string {
  if (!grams || !Number.isFinite(grams) || grams <= 0) return '1 phần';
  if (grams >= 1000) {
    const kg = Math.round((grams / 1000) * 10) / 10;
    return `${kg} kg`;
  }
  return `${Math.round(grams)} g`;
}

/**
 * Tách văn bản dán từ hóa đơn siêu thị hoặc ghi chú nhanh thành danh sách nguyên liệu + giá tiền.
 * Ví dụ: "Thịt ba chỉ 500g 85.000đ", "Cà chua 1kg - 25k", "Trứng gà 10 quả 35000".
 */
export function parseReceiptOrFridgeText(rawText: string): ScannedPantryDraft[] {
  const lines = rawText
    .split(RECEIPT_SEPARATOR)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter(Boolean);

  const drafts: ScannedPantryDraft[] = [];
  lines.forEach((line, idx) => {
    const folded = normalizeIngredientName(line);
    if (!folded || folded.length < 2 || DECLARED_TOTAL.test(folded) || SKIP_RECEIPT_LINES.test(folded)) return;

    let working = line;
    let priceVnd: number | undefined;

    // Tách giá tiền ở cuối dòng (85.000đ, 25k, 35000 VND...)
    const tailPriceMatch = working.match(/(?:[-:|]\s*)?(\d+(?:[.,]\d+)?\s*k|\d{1,3}(?:[.,]\d{3})+\s*(?:đ|d|vnd)?|\d{4,7}\s*(?:đ|d|vnd)?)\s*$/i);
    if (tailPriceMatch) {
      const parsed = parseVndToken(tailPriceMatch[1]);
      if (parsed) {
        priceVnd = parsed;
        working = working.slice(0, tailPriceMatch.index).replace(/[-:|]\s*$/, '').trim();
      }
    }

    // Tách định lượng phổ biến (500g, 1.5 kg, 2 bó, 10 quả, 1 vỉ, 500ml...)
    let quantity = '1 phần';
    const qtyMatch = working.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gam|lạng|lang|ml|lít|lit|l|quả|qua|trái|trai|bó|bo|mớ|mo|vỉ|vi|hộp|hop|gói|goi|chai|lon|bìa|bia|củ|cu|nhánh|nhanh|con|miếng|mieng)(?![\p{L}\p{M}\d])/iu);
    if (qtyMatch) {
      quantity = `${qtyMatch[1].replace(',', '.')} ${qtyMatch[2].toLowerCase()}`;
      working = `${working.slice(0, qtyMatch.index)} ${working.slice((qtyMatch.index ?? 0) + qtyMatch[0].length)}`
        .replace(/\s+/g, ' ')
        .replace(/[-:|]\s*$/, '')
        .trim();
    }

    const name = working.replace(/^[-:|]+|[-:|]+$/g, '').trim();
    const key = normalizeIngredientName(name);
    if (!key || key.length < 2 || SKIP_RECEIPT_LINES.test(key)) return;

    const aisle = classifyIngredientAisle(name, 'vegetable');
    drafts.push({
      id: `scan-text-${idx}-${key.replace(/\s+/g, '-')}`,
      name,
      quantity,
      aisle,
      zone: defaultZoneForAisle(aisle),
      priceVnd,
      selected: true,
    });
  });

  return drafts;
}

/** Chuyển kết quả AI Vision (/api/analyze-food) sang danh sách nguyên liệu có thể chỉnh sửa trước khi nhập. */
export function visionAnalysisToScanDrafts(analysis: FoodVisionAnalysis): ScannedPantryDraft[] {
  const sourceItems =
    analysis.items && analysis.items.length > 0
      ? analysis.items
      : analysis.dishName
        ? [{ name: analysis.dishName, grams: analysis.grams }]
        : [];

  const seen = new Set<string>();
  const drafts: ScannedPantryDraft[] = [];

  sourceItems.forEach((entry, idx) => {
    const cleanName = entry.name.trim();
    const key = normalizeIngredientName(cleanName);
    if (!key || seen.has(key)) return;
    seen.add(key);

    const aisle = classifyIngredientAisle(cleanName, 'vegetable');
    drafts.push({
      id: `scan-ai-${idx}-${key.replace(/\s+/g, '-')}`,
      name: cleanName,
      quantity: formatGrams(entry.grams),
      aisle,
      zone: defaultZoneForAisle(aisle),
      priceVnd: typeof entry.priceVnd === 'number' && entry.priceVnd > 0 ? Math.round(entry.priceVnd) : undefined,
      selected: true,
    });
  });

  return drafts;
}

/** Chuyển sản phẩm tra cứu từ mã vạch (không cần AI) sang mục nháp nhập Tủ Lạnh Ảo. */
export function foodItemToScanDraft(food: FoodItem): ScannedPantryDraft {
  const baseName = food.name.trim();
  const displayName =
    food.brand && !normalizeIngredientName(baseName).includes(normalizeIngredientName(food.brand))
      ? `${baseName} (${food.brand.trim()})`
      : baseName;
  const aisle = classifyIngredientAisle(displayName, food.category === 'gia-vi' ? 'spice' : 'pantry');
  const quantity =
    food.servingGrams && food.servingGrams > 0 ? formatGrams(food.servingGrams) : '1 hộp';

  return {
    id: `scan-barcode-${food.barcode || food.id}-${Date.now()}`,
    name: displayName,
    quantity,
    aisle,
    zone: defaultZoneForAisle(aisle),
    selected: true,
  };
}

/** Chuyển các mục đã chọn sang PantryItem[] và ShoppingItem[] (để ghi nhận Sổ chi tiêu). */
export function draftsToPantryAndSpend(
  drafts: ScannedPantryDraft[],
  now: Date = new Date(),
): {
  pantryItems: PantryItem[];
  spendItems: ShoppingItem[];
  totalSpendVnd: number;
} {
  const active = drafts.filter((d) => d.selected && d.name.trim().length > 0);
  const addedAt = now.toISOString();

  const pantryItems: PantryItem[] = active.map((d, idx) => {
    const days = defaultExpiryDaysForAisle(d.aisle);
    return {
      id: `pantry-scan-${now.getTime()}-${idx}`,
      name: d.name.trim(),
      quantity: d.quantity.trim() || '1 phần',
      aisle: d.aisle,
      zone: d.zone,
      addedAt,
      ...(days !== null ? { expiresAt: addDaysToIsoDate(days, now) } : {}),
    };
  });

  const spendItems: ShoppingItem[] = active
    .filter((d) => typeof d.priceVnd === 'number' && d.priceVnd > 0)
    .map((d, idx) => ({
      id: `receipt-spend-${now.getTime()}-${idx}`,
      name: d.name.trim(),
      quantity: d.quantity.trim() || '1 phần',
      aisle: d.aisle,
      checked: true,
      actualPriceVnd: d.priceVnd,
      estimatedPriceVnd: d.priceVnd ?? estimateIngredientPriceVnd(d.name, d.quantity, d.aisle),
    }));

  const totalSpendVnd = spendItems.reduce((sum, item) => sum + (item.actualPriceVnd || 0), 0);
  return { pantryItems, spendItems, totalSpendVnd };
}
