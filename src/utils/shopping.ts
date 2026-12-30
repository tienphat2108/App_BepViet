import type { AisleType, ShoppingItem } from '../types';

const COMBINED_SEPARATOR = ' + ';
const PART_SPLITTER = /\s*\+\s*/;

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

export function parseQuantityPart(raw: string): QuantityPart | null {
  const text = raw.trim();
  if (!text) return null;
  const match = text.match(/^(\d+(?:\s+\d+\s*\/\s*\d+|\s*\/\s*\d+|[.,]\d+)?)\s*(.*)$/);
  if (!match) return null;
  const value = parseNumberToken(match[1].trim());
  if (value === null || !Number.isFinite(value)) return null;
  return { value, unit: match[2].trim() };
}

export function validShoppingQuantity(raw: string): boolean {
  return raw.split(PART_SPLITTER).every(part => {
    const text = part.trim();
    if (/^\p{L}/u.test(text)) return true;
    const parsed = parseQuantityPart(text);
    return !!parsed && parsed.value > 0 && !/^[\/.,]/.test(parsed.unit);
  });
}

export function formatQuantityValue(value: number): string {
  const rounded = Number(value.toFixed(3));
  if (rounded === 0.5) return '1/2';
  if (rounded === 0.25) return '1/4';
  if (rounded === 0.75) return '3/4';
  return String(rounded || value);
}

export function formatQuantityPart(part: QuantityPart): string {
  return `${formatQuantityValue(part.value)}${part.unit ? ` ${part.unit}` : ''}`;
}

/**
 * Cộng dồn số lượng cùng đơn vị; khác đơn vị thì nối bằng " + ".
 * Chuỗi không phải số ("vừa đủ") giữ nguyên, chỉ nối khi nội dung khác nhau.
 */
export function mergeQuantities(previous: string, next: string): string {
  const previousText = previous.trim();
  const nextText = next.trim();
  if (!nextText) return previousText;
  if (!previousText) return nextText;

  type Segment = { kind: 'part'; part: QuantityPart } | { kind: 'text'; text: string };
  const segments: Segment[] = [];

  // Gom các phần đã nối trước đó: "1 củ + 2 củ" -> "3 củ".
  const descriptions = new Set<string>();
  for (const rawPart of [previousText, nextText].flatMap(q => q.split(PART_SPLITTER))) {
    const text = rawPart.trim();
    if (!text) continue;
    const parsed = parseQuantityPart(text);
    if (!parsed) {
      const normalized = normalizeIngredientName(text);
      if (descriptions.has(normalized)) continue;
      descriptions.add(normalized);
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
 * Tự động phân loại nguyên liệu vào đúng quầy hàng siêu thị/chợ Việt.
 * Ưu tiên kiểm tra gia vị tổng hợp trước (vd: "mắm tôm", "dầu hào", "hạt nêm gà")
 * để không bị nhận nhầm sang quầy hải sản hoặc thịt.
 */
export function classifyIngredientAisle(name: string, fallback: AisleType = 'vegetable'): AisleType {
  const raw = name.toLowerCase().trim();
  const n = normalizeIngredientName(name);
  if (!n) return fallback;

  const hasAny = (keywords: string[]): boolean => keywords.some((kw) => n.includes(kw));
  const words = ' ' + n.replace(/[^a-z0-9]+/g, ' ') + ' ';

  // 1. Gia vị & nước chấm (kiểm tra trước để tránh "mắm tôm", "hạt nêm gà", "dầu hào" nhảy nhầm quầy)
  if (
    hasAny([
      'nuoc mam',
      'mam tom',
      'mam ruoc',
      'mam nem',
      'nuoc tuong',
      'xi dau',
      'dau hao',
      'tuong ot',
      'tuong ca',
      'tuong den',
      'tuong ban',
      'sa te',
      'hat nem',
      'bot ngot',
      'mi chinh',
      'ngu vi huong',
      'hoa hoi',
      'thao qua',
      'que chi',
      'nuoc mau',
      'gia vi',
      'mat ong',
      'duong ',
      'duong phen',
      'duong trang',
      'duong nau',
      'muoi',
      'tieu ',
      'hat tieu',
      'tieu xay',
      'bot nghe',
      'bot ot',
      'bot toi',
      'bot hanh',
      'giam',
      'me chua',
      'cot me',
      'dau an',
      'dau me',
      'dau oliu',
      'dau o liu',
      'sot ',
      'xot ',
      'mayonnaise',
      'hanh phi',
      'toi phi',
      'bo lat',
      'bo man',
      'bo thuc vat',
      'ca ri',
      'fish sauce',
      'soy sauce',
      'oyster sauce',
      'vinegar',
      'sugar',
      'salt',
      'pepper',
      'honey',
      'spice',
      'oil',
    ]) ||
    n === 'duong' ||
    n === 'tieu' ||
    n === 'bo'
  ) {
    return 'spice';
  }

  // 1b. Tách rõ một số món dễ trùng âm khi bỏ dấu trước khi kiểm tra hải sản/thịt
  if (hasAny(['ca chua', 'ca tim', 'ca rot', 'ca phao', 'eggplant', 'egg plants', 'aubergine'])) {
    return 'vegetable';
  }
  if (hasAny(['mi tom', 'banh phong tom', 'ca phe'])) {
    return 'pantry';
  }

  // 2. Cá & thủy hải sản
  if (
    raw.startsWith('cá ') ||
    raw === 'cá' ||
    [
      'ca loc',
      'ca thu',
      'ca hoi',
      'ca basa',
      'ca chep',
      'ca ro',
      'ca dieu hong',
      'ca tuyet',
      'ca phi le',
      'ca bong',
      'ca ngu',
      'ca moi',
      'ca trac',
      'ca chim',
      'ca mu',
      'ca nuc',
      'tom',
      'muc',
      'cua',
      'ghe',
      'ngao',
      'ngheu',
      'so huyet',
      'so diep',
      'oc',
      'hen',
      'bach tuoc',
      'cha ca',
      'hai san',
      'luon',
      'salmon',
      'shrimp',
      'prawn',
      'squid',
      'fish',
      'clam',
      'crab',
      'seafood',
      'cod',
    ].some(term => words.includes(' ' + term + ' ')) ||
    n === 'ca' ||
    n === 'oc'
  ) {
    return 'seafood';
  }

  // 3. Thịt & trứng
  if (
    hasAny([
      'thit',
      'ba chi',
      'ba roi',
      'suon',
      'nac vai',
      'nac dam',
      'chan gio',
      'mong gio',
      'xuong ong',
      'xuong heo',
      'xuong bo',
      'xuong ga',
      'bap bo',
      'than bo',
      'bit tet',
      'ribeye',
      'bo ham',
      'bo bam',
      'bo xay',
      'thit bo',
      'thit heo',
      'thit lon',
      'uc ga',
      'dui ga',
      'canh ga',
      'chan ga',
      'ga ta',
      'thit ga',
      'vit ',
      'thit vit',
      'ngan',
      'trung',
      'xuc xich',
      'gio lua',
      'cha lua',
      'gio song',
      'pate',
      'lap xuong',
      'pork',
      'beef',
      'chicken',
      'duck',
      'egg',
      'rib',
      'steak',
      'sausage',
      'bacon',
      'meat',
    ]) ||
    n === 'ga' ||
    n === 'vit'
  ) {
    return 'meat';
  }

  // 4. Đồ khô, đậu phụ, bún phở, sữa & lương thực
  if (
    hasAny([
      'gao',
      'nep',
      'bun',
      'pho',
      'mien',
      'mi tom',
      'mi y',
      'mi soi',
      'mi trung',
      'hu tieu',
      'banh da',
      'banh trang',
      'banh mi',
      'bot mi',
      'bot nang',
      'bot gao',
      'bot bap',
      'bot chien',
      'dau phu',
      'dau hu',
      'tau hu',
      'nuoc dua',
      'nuoc cot dua',
      'sua tuoi',
      'sua dac',
      'sua chua',
      'whipping',
      'cream',
      'pho mai',
      'cheese',
      'gelatin',
      'hanh nhan',
      'hat dieu',
      'dau phong',
      'lac rang',
      'vung',
      'hat me',
      'nam huong kho',
      'moc nhi',
      'nam meo',
      'yen mach',
      'nui',
      'pasta',
      'spaghetti',
      'rice',
      'noodle',
      'tofu',
      'flour',
      'milk',
      'coconut',
    ])
  ) {
    return 'pantry';
  }

  // 5. Rau củ quả tươi sống
  if (
    hasAny([
      'rau',
      'cai',
      'muong',
      'mong toi',
      'xa lach',
      'sup lo',
      'bong cai',
      'bi dao',
      'bi do',
      'muop',
      'bau',
      'kho qua',
      'ca chua',
      'ca tim',
      'ca rot',
      'khoai',
      'cu cai',
      'dua leo',
      'dua chuot',
      'dua ',
      'thom',
      'khom',
      'dau bap',
      'dau que',
      'dau dua',
      'gia do',
      'doc mung',
      'bac ha',
      'hanh la',
      'hanh tay',
      'hanh tim',
      'cu hanh',
      'toi',
      'gung',
      'sa ',
      'cu sa',
      'ot ',
      'chanh',
      'tac',
      'quat',
      'ngo',
      'thi la',
      'hung',
      'la lot',
      'tia to',
      'nam ',
      'mang',
      'can tay',
      'xoai',
      'buoi',
      'nhan',
      'tao',
      'chuoi',
      'cam',
      'tomato',
      'onion',
      'garlic',
      'ginger',
      'carrot',
      'potato',
      'lettuce',
      'spinach',
      'mushroom',
      'lemon',
      'lime',
    ]) ||
    n === 'hanh' ||
    n === 'ot' ||
    n === 'sa' ||
    n === 'nam'
  ) {
    return 'vegetable';
  }

  return fallback;
}

interface PriceProfile {
  perKg: number;
  perUnit: number;
  perPack: number;
  perLiter?: number;
}

function getIngredientPriceProfile(name: string, aisle: AisleType): PriceProfile {
  const n = normalizeIngredientName(name);

  // Ưu tiên nhóm gia vị/nước chấm trước để "mắm tôm", "hạt nêm gà", "bơ lạt" không bị tính theo giá hải sản hay thịt
  if (aisle === 'spice') {
    if (
      n.includes('mam') ||
      n.includes('dau hao') ||
      n.includes('nuoc tuong') ||
      n.includes('xi dau') ||
      n.includes('dau an') ||
      n.includes('dau oliu') ||
      n.includes('dau o liu') ||
      n.includes('dau me') ||
      n.includes('mat ong') ||
      n.includes('mayonnaise') ||
      n.includes('tuong ') ||
      n.includes('sa te') ||
      n.includes('giam') ||
      n.includes('sot ') ||
      n.includes('xot ')
    ) {
      return { perKg: 95000, perUnit: 18000, perPack: 25000, perLiter: 85000 };
    }
    return { perKg: 85000, perUnit: 4000, perPack: 15000, perLiter: 75000 };
  }

  // Mì gói/mì tôm nằm ở nhóm đồ khô
  if (aisle === 'pantry' && (n.includes('mi tom') || n.includes('mi goi'))) {
    return { perKg: 45000, perUnit: 5000, perPack: 5000 };
  }

  // Thịt cao cấp & phổ thông (chỉ áp cho nhóm thịt)
  if (aisle === 'meat') {
    if (n.includes('bit tet') || n.includes('ribeye') || n.includes('than bo')) {
      return { perKg: 340000, perUnit: 95000, perPack: 140000 };
    }
    if (n.includes('bo ') || n.includes('thit bo') || n.includes('bap bo') || n.includes('beef')) {
      return { perKg: 270000, perUnit: 75000, perPack: 110000 };
    }
    if (n.includes('suon') || n.includes('ba chi') || n.includes('ba roi') || n.includes('thit heo') || n.includes('thit lon') || n.includes('thit nac') || n.includes('pork')) {
      return { perKg: 160000, perUnit: 55000, perPack: 75000 };
    }
    if (n.includes('xuong')) {
      return { perKg: 100000, perUnit: 40000, perPack: 50000 };
    }
    if (n.includes('trung cut')) {
      return { perKg: 70000, perUnit: 1200, perPack: 15000 };
    }
    if (n.includes('trung') || n.includes('egg')) {
      return { perKg: 65000, perUnit: 4000, perPack: 38000 };
    }
    if (n.includes('ga') || n.includes('vit') || n.includes('chicken') || n.includes('duck')) {
      return { perKg: 115000, perUnit: 45000, perPack: 55000 };
    }
    return { perKg: 155000, perUnit: 45000, perPack: 65000 };
  }

  // Thủy hải sản (chỉ áp cho nhóm hải sản)
  if (aisle === 'seafood') {
    if (n.includes('ca hoi') || n.includes('salmon')) {
      return { perKg: 380000, perUnit: 95000, perPack: 130000 };
    }
    if (n.includes('tom') || n.includes('muc') || n.includes('cua') || n.includes('ghe') || n.includes('shrimp') || n.includes('squid')) {
      return { perKg: 240000, perUnit: 65000, perPack: 90000 };
    }
    if (n.includes('ngao') || n.includes('ngheu') || n.includes('so') || n.includes('hen') || n.includes('clam')) {
      return { perKg: 45000, perUnit: 20000, perPack: 25000 };
    }
    return { perKg: 150000, perUnit: 55000, perPack: 65000 };
  }

  // Đồ khô, sữa, đậu phụ
  if (n.includes('dau phu') || n.includes('dau hu') || n.includes('tofu')) {
    return { perKg: 35000, perUnit: 6000, perPack: 15000 };
  }
  if (n.includes('nuoc dua')) {
    return { perKg: 30000, perUnit: 18000, perPack: 22000, perLiter: 30000 };
  }
  if (n.includes('pho mai') || n.includes('cheese') || n.includes('whipping') || n.includes('hanh nhan')) {
    return { perKg: 280000, perUnit: 35000, perPack: 55000, perLiter: 180000 };
  }
  if (n.includes('sua') || n.includes('milk')) {
    return { perKg: 40000, perUnit: 12000, perPack: 32000, perLiter: 38000 };
  }

  // Gia vị tươi (hành, tỏi, gừng, ớt, chanh, sả)
  if (n.includes('hanh') || n.includes('toi') || n.includes('gung') || n.includes('sa') || n.includes('ot') || n.includes('chanh')) {
    return { perKg: 60000, perUnit: 4000, perPack: 10000 };
  }

  if (aisle === 'pantry') {
    return { perKg: 42000, perUnit: 12000, perPack: 22000, perLiter: 36000 };
  }
  return { perKg: 35000, perUnit: 6000, perPack: 15000 };
}

function estimateSegmentVnd(segment: string, profile: PriceProfile, aisle: AisleType): number {
  const parsed = parseQuantityPart(segment);
  if (!parsed) {
    return aisle === 'spice' ? 3000 : profile.perPack;
  }

  const unit = normalizeIngredientName(parsed.unit);
  const value = Math.max(0.05, parsed.value);

  // Đơn vị khối lượng
  if (unit === 'kg' || unit === 'ky' || unit === 'ki' || unit === 'kilogram') {
    return value * profile.perKg;
  }
  if (unit === 'g' || unit === 'gr' || unit === 'gram') {
    return (value / 1000) * profile.perKg;
  }
  if (unit === 'lang') {
    return (value / 10) * profile.perKg;
  }

  // Đơn vị thể tích
  if (unit === 'l' || unit === 'lit' || unit === 'liter') {
    return value * (profile.perLiter ?? profile.perKg);
  }
  if (unit === 'ml') {
    return (value / 1000) * (profile.perLiter ?? profile.perKg);
  }

  // Đơn vị gia vị nhỏ (muỗng / thìa)
  if (unit.includes('muong canh') || unit.includes('thia canh') || unit === 'tbsp') {
    return value * (aisle === 'spice' ? 2000 : 3500);
  }
  if (unit.includes('muong ca phe') || unit.includes('thia ca phe') || unit.includes('muong') || unit.includes('thia') || unit === 'tsp') {
    return value * (aisle === 'spice' ? 1000 : 2000);
  }

  // Bó / mớ / gói / hộp / chai / lon / túi
  if (unit.includes('chai') || unit.includes('lo')) {
    return value * (aisle === 'spice' ? 35000 : profile.perPack);
  }
  if (unit.includes('bo') || unit.includes('mo')) {
    return value * 12000;
  }
  if (unit.includes('goi') || unit.includes('hop') || unit.includes('lon') || unit.includes('tui') || unit.includes('vi')) {
    return value * profile.perPack;
  }

  // Quả / trái / củ / miếng / bìa / cây / nhánh / con / lát / tép
  if (unit.includes('tep') || unit.includes('nhanh') || unit.includes('lat') || unit.includes('la')) {
    return value * 2000;
  }
  if (unit.includes('cay') || unit.includes('cu') || unit.includes('qua') || unit.includes('trai') || unit.includes('bia') || unit.includes('mieng')) {
    return value * profile.perUnit;
  }
  if (unit.includes('con')) {
    return value * Math.max(profile.perUnit, aisle === 'meat' ? 140000 : 75000);
  }
  if (unit.includes('bat') || unit.includes('chen') || unit.includes('cup')) {
    return value * Math.round(profile.perPack * 0.6);
  }
  if (unit.includes('phan') || unit === '') {
    return value * (aisle === 'meat' || aisle === 'seafood' ? Math.round(profile.perKg * 0.3) : profile.perPack);
  }

  return value * profile.perUnit;
}

/**
 * Ước tính chi phí tham khảo (VND) dựa trên tên nguyên liệu, định lượng và quầy hàng.
 * Làm tròn về bội số 1.000đ để dễ nhìn khi đi chợ.
 */
export function estimateIngredientPriceVnd(
  name: string,
  quantity: string,
  aisle?: AisleType
): number {
  const resolvedAisle = aisle ?? classifyIngredientAisle(name);
  const profile = getIngredientPriceProfile(name, resolvedAisle);
  const parts = quantity
    .split(PART_SPLITTER)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawTotal =
    parts.length > 0
      ? parts.reduce((sum, part) => sum + estimateSegmentVnd(part, profile, resolvedAisle), 0)
      : resolvedAisle === 'spice'
        ? 3000
        : profile.perPack;

  const rounded = Math.round(rawTotal / 1000) * 1000;
  return Math.max(2000, rounded);
}

/**
 * Chuẩn hóa một mục đi chợ đã lưu: tự sửa nhóm quầy nếu mục cũ từng bị gắn mặc định
 * "vegetable" (vd: "Thịt ba chỉ" nằm ở Rau củ) và cập nhật lại giá ước tính VND chuẩn xác.
 */
export function resolveShoppingAisle(item: ShoppingItem): AisleType {
  if (item.aisle !== 'pantry') return item.aisle;
  const name = normalizeIngredientName(item.name);
  if (/\b(kho|bot|dong hop|say|sot|dried|canned|powder)\b/.test(name)) return item.aisle;
  return classifyIngredientAisle(item.name, item.aisle);
}

// Round the combined shopping quantity, not each fractional ingredient in a recipe.
function wholeShoppingCounts(item: ShoppingItem): string {
  if (item.checked || !item.recipeOrigin || /^(custom-shop-|restock-)/.test(item.id)) return item.quantity;
  return item.quantity.replace(/[^+]+/g, text => {
    const part = parseQuantityPart(text);
    if (!part || part.value <= 0 || Number.isInteger(part.value) || !/^(quả|trái|eggs?)$/iu.test(part.unit)) return text;
    return text.replace(text.trim(), Math.max(1, Math.round(part.value)) + ' ' + part.unit);
  });
}

export function normalizeShoppingItem(item: ShoppingItem): ShoppingItem {
  const repairedAisle =
    item.aisle === 'vegetable'
      ? classifyIngredientAisle(item.name, 'vegetable')
      : resolveShoppingAisle(item);
  const quantity = wholeShoppingCounts(item);
  const estimatedPriceVnd = estimateIngredientPriceVnd(item.name, quantity, repairedAisle);
  if (quantity === item.quantity && repairedAisle === item.aisle && estimatedPriceVnd === item.estimatedPriceVnd) {
    return item;
  }
  return {
    ...item,
    quantity,
    aisle: repairedAisle,
    estimatedPriceVnd,
  };
}

/**
 * Gộp nguyên liệu mới vào danh sách đi chợ: cùng tên (bỏ dấu, không phân biệt hoa thường)
 * và cùng quầy thì cộng dồn số lượng, gộp nguồn công thức, cập nhật giá ước tính và bỏ trạng thái đã mua.
 */
export function mergeShoppingItems(existing: ShoppingItem[], incoming: ShoppingItem[]): ShoppingItem[] {
  const result = existing.map((item) => ({ ...item }));
  const added: ShoppingItem[] = [];
  const byKey = new Map<string, ShoppingItem>();
  for (const item of result) {
    const key = item.aisle + ':' + normalizeIngredientName(item.name);
    if (!byKey.has(key)) byKey.set(key, item);
  }

  for (const raw of incoming) {
    const aisle = resolveShoppingAisle(raw);
    const item = aisle === raw.aisle ? raw : { ...raw, aisle, estimatedPriceVnd: undefined };
    const key = aisle + ':' + normalizeIngredientName(item.name);
    const previous = byKey.get(key);
    if (!previous) {
      const estimatedPriceVnd =
        item.estimatedPriceVnd && item.estimatedPriceVnd > 0
          ? item.estimatedPriceVnd
          : estimateIngredientPriceVnd(item.name, item.quantity, item.aisle);
      const entry = { ...item, estimatedPriceVnd };
      added.push(entry);
      byKey.set(key, entry);
      continue;
    }

    const quantity = mergeQuantities(previous.quantity, item.quantity);
    Object.assign(previous, {
      nameEn: previous.nameEn || item.nameEn,
      quantity,
      checked: quantity === previous.quantity ? previous.checked : false,
      recipeOrigin: mergeOrigins(previous.recipeOrigin, item.recipeOrigin),
      estimatedPriceVnd: estimateIngredientPriceVnd(previous.name, quantity, previous.aisle),
    });
  }

  return [...added, ...result].map(item => {
    const quantity = wholeShoppingCounts(item);
    return quantity === item.quantity ? item : {
      ...item, quantity, estimatedPriceVnd: estimateIngredientPriceVnd(item.name, quantity, item.aisle),
    };
  });
}

export interface RecipeShoppingGroup {
  origin: string;
  items: ShoppingItem[];
  isFallback: boolean;
}

export function splitRecipeOrigins(recipeOrigin?: string): string[] {
  if (!recipeOrigin) return [];
  return recipeOrigin
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Nhóm danh sách đi chợ theo từng món ăn (dựa trên `recipeOrigin`).
 * Nếu một nguyên liệu dùng chung cho nhiều món, mục đó sẽ xuất hiện dưới từng món kèm danh sách món dùng chung.
 */
export function groupShoppingItemsByRecipe(
  items: ShoppingItem[],
  fallbackLabel = 'Tự thêm'
): RecipeShoppingGroup[] {
  const map = new Map<string, { origin: string; items: ShoppingItem[]; isFallback: boolean }>();

  for (const item of items) {
    const origins = splitRecipeOrigins(item.recipeOrigin);
    if (origins.length === 0) {
      const key = `__fallback__`;
      const existing = map.get(key) ?? { origin: fallbackLabel, items: [], isFallback: true };
      existing.items.push(item);
      map.set(key, existing);
      continue;
    }

    for (const origin of origins) {
      const key = normalizeIngredientName(origin);
      const isCustom =
        key === 'tu them' ||
        key === 'custom item' ||
        key === 'mua bu tu tu lanh' ||
        key === 'restock from fridge';
      const existing = map.get(key) ?? { origin, items: [], isFallback: isCustom };
      existing.items.push(item);
      map.set(key, existing);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
    if (b.items.length !== a.items.length) return b.items.length - a.items.length;
    return a.origin.localeCompare(b.origin, 'vi');
  });
}

/**
 * Gỡ tên một món khỏi chuỗi `recipeOrigin` (dùng khi nguyên liệu thuộc nhiều món).
 */
export function removeOriginFromString(recipeOrigin: string | undefined, originToRemove: string): string | undefined {
  const targetNorm = normalizeIngredientName(originToRemove);
  const remaining = splitRecipeOrigins(recipeOrigin).filter(
    (entry) => normalizeIngredientName(entry) !== targetNorm
  );
  return remaining.length > 0 ? remaining.join(', ') : undefined;
}

export type MeasurementSystem = 'metric' | 'kitchen';

function roundHalfStep(val: number): number {
  return Math.max(0.25, Math.round(val * 2) / 2);
}

function roundQuarterStep(val: number): number {
  return Math.max(0.25, Math.round(val * 4) / 4);
}

/**
 * Quy đổi định lượng chuẩn (g / kg / ml / l) sang đơn vị đo quen thuộc trong bếp nhà Việt
 * (thìa cà phê, muỗng canh, chén, lạng) khi nhà không có cân tiểu ly.
 */
export function formatKitchenMeasure(
  rawAmount: string,
  rawUnit: string,
  ingredientName: string,
  language: 'vi' | 'en'
): { text: string; converted: boolean } {
  const amountText = rawAmount.trim();
  const unitText = rawUnit.trim();
  const isEn = language === 'en';
  const fallback = `${amountText} ${unitText}`.trim();

  const parsed = parseQuantityPart(`${amountText} ${unitText}`);
  if (!parsed || parsed.value <= 0) {
    return { text: fallback, converted: false };
  }

  const unitNorm = normalizeIngredientName(parsed.unit);
  const nameNorm = normalizeIngredientName(ingredientName);

  // 1. Thể tích lỏng (ml / l)
  if (unitNorm === 'ml' || unitNorm === 'l' || unitNorm === 'lit' || unitNorm === 'liter') {
    const ml = unitNorm === 'ml' ? parsed.value : parsed.value * 1000;
    if (ml <= 12) {
      const tsp = roundHalfStep(ml / 5);
      return {
        text: `~${formatQuantityValue(tsp)} ${isEn ? 'tsp' : 'thìa cà phê'}`,
        converted: true,
      };
    }
    if (ml <= 95) {
      const tbsp = roundHalfStep(ml / 15);
      return {
        text: `~${formatQuantityValue(tbsp)} ${isEn ? 'tbsp' : 'muỗng canh'}`,
        converted: true,
      };
    }
    const cups = roundQuarterStep(ml / 200);
    return {
      text: `~${formatQuantityValue(cups)} ${isEn ? 'cup' : 'chén'}`,
      converted: true,
    };
  }

  // 2. Khối lượng (g / gr / gram / kg)
  if (unitNorm === 'g' || unitNorm === 'gr' || unitNorm === 'gram' || unitNorm === 'kg' || unitNorm === 'kilogram') {
    const grams = unitNorm.startsWith('k') ? parsed.value * 1000 : parsed.value;

    const isPowderOrFlour = ['bot ', 'flour', 'starch', 'tinh bot', 'cacao', 'matcha', 'tieu', 'ngu vi', 'ca ri'].some((kw) =>
      nameNorm.includes(kw)
    );
    const isSpiceOrCondiment =
      isPowderOrFlour ||
      /(?:^|\s)dầu(?:\s|$)/iu.test(ingredientName) ||
      ['muoi', 'duong', 'hat nem', 'bot ngot', 'bo ', 'butter', 'sot', 'tuong', 'mam', 'mat ong', 'giam', 'salt', 'sugar', 'oil', 'sauce', 'honey', 'me ', 'vung', 'sesame'].some((kw) =>
        nameNorm.includes(kw)
      );
    const isGrainOrDry = ['gao', 'nep', 'yen mach', 'dau xanh', 'dau do', 'dau den', 'hat ', 'rice', 'oats', 'quinoa', 'lentil', 'bean', 'couscous'].some((kw) =>
      nameNorm.includes(kw)
    );

    if (isSpiceOrCondiment) {
      const gramsPerTbsp = isPowderOrFlour ? 10 : 15;
      if (grams <= 10) {
        const tsp = roundHalfStep(grams / 5);
        return {
          text: `~${formatQuantityValue(tsp)} ${isEn ? 'tsp' : 'thìa cà phê'}`,
          converted: true,
        };
      }
      if (grams <= 95) {
        const tbsp = roundHalfStep(grams / gramsPerTbsp);
        return {
          text: `~${formatQuantityValue(tbsp)} ${isEn ? 'tbsp' : 'muỗng canh'}`,
          converted: true,
        };
      }
      const cups = roundQuarterStep(grams / 150);
      return {
        text: `~${formatQuantityValue(cups)} ${isEn ? 'cup' : 'chén'}`,
        converted: true,
      };
    }

    if (isGrainOrDry && grams >= 60) {
      const cups = roundQuarterStep(grams / 160);
      return {
        text: `~${formatQuantityValue(cups)} ${isEn ? 'cup' : 'chén'}`,
        converted: true,
      };
    }

    // Thịt, cá, rau củ: quy sang lạng (100g = 1 lạng) cho tiếng Việt hoặc oz cho tiếng Anh
    if (grams >= 100) {
      if (isEn) {
        const oz = Math.round((grams / 28.35) * 2) / 2;
        return { text: `~${formatQuantityValue(oz)} oz`, converted: true };
      }
      const lang = Math.round((grams / 100) * 2) / 2;
      return { text: `~${formatQuantityValue(lang)} lạng`, converted: true };
    }

    // Khối lượng nhỏ (< 100g) của nguyên liệu thường (tỏi, hành, gừng, phô mai...)
    if (grams <= 15) {
      const tsp = roundHalfStep(grams / 5);
      return {
        text: `~${formatQuantityValue(tsp)} ${isEn ? 'tsp' : 'thìa cà phê'}`,
        converted: true,
      };
    }
    const tbsp = roundHalfStep(grams / 15);
    return {
      text: `~${formatQuantityValue(tbsp)} ${isEn ? 'tbsp' : 'muỗng canh'}`,
      converted: true,
    };
  }

  return { text: fallback, converted: false };
}
