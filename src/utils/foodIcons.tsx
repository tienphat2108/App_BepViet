import React from 'react';
import {
  Apple,
  Banana,
  Bean,
  Beef,
  Beer,
  CakeSlice,
  Candy,
  Carrot,
  Cherry,
  Citrus,
  Coffee,
  Cookie,
  Croissant,
  CupSoda,
  Donut,
  Droplets,
  Drumstick,
  Egg,
  EggFried,
  Fish,
  Flame,
  GlassWater,
  Grape,
  Ham,
  IceCreamBowl,
  Leaf,
  Milk,
  Nut,
  Pizza,
  Popcorn,
  Salad,
  Sandwich,
  Shell,
  Shrimp,
  Soup,
  UtensilsCrossed,
  Wheat,
  Wine,
} from 'lucide-react';
import type { FoodCategory } from '../types';

export interface IconSvgProps extends React.SVGProps<SVGSVGElement> {
  strokeWidth?: number | string;
}

type FoodIconComponent = React.ComponentType<IconSvgProps>;

const svgBase = (props: IconSvgProps) => ({
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: props.strokeWidth ?? 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  ...props,
});

/** Bát cơm có đũa gác ngang - dùng cho Cơm trắng, Cơm gạo lứt, Xôi, nhóm Tinh bột */
export const RiceBowlIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M4 12.5h16a8 8 0 0 1-16 0Z" />
    <path d="M6.5 12.5c.8-2.8 2.9-4.5 5.5-4.5s4.7 1.7 5.5 4.5" />
    <path d="M13 8.2 19.5 4" />
    <path d="M15.2 9.4 20.5 6.4" />
    <path d="M9 20.5h6" />
  </svg>
);
RiceBowlIcon.displayName = 'RiceBowlIcon';

/** Tô phở / bún / hủ tiếu / mì sợi gắp đũa */
export const NoodleBowlIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M4 13h16a8 8 0 0 1-16 0Z" />
    <path d="M9 21h6" />
    <path d="M5 5.5 19.5 4" />
    <path d="M5 8 19.5 7" />
    <path d="M9 8v5" />
    <path d="M12 7.5v5.5" />
    <path d="M15 7.3v5.7" />
  </svg>
);
NoodleBowlIcon.displayName = 'NoodleBowlIcon';

/** Bánh chưng vuông buộc lạt */
export const BanhChungIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <rect x="4" y="4" width="16" height="16" rx="2.5" />
    <path d="M9.5 4v16" />
    <path d="M14.5 4v16" />
    <path d="M4 9.5h16" />
    <path d="M4 14.5h16" />
  </svg>
);
BanhChungIcon.displayName = 'BanhChungIcon';

/** Củ khoai lang / khoai tây */
export const PotatoIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M6.2 17.8c-2.2-2.2-1.4-6.4 1.8-9.6s7.4-4 9.6-1.8 1.4 6.4-1.8 9.6-7.4 4-9.6 1.8Z" />
    <path d="M10.5 10h.01" />
    <path d="M14 11.5h.01" />
    <path d="M11 14.5h.01" />
  </svg>
);
PotatoIcon.displayName = 'PotatoIcon';

/** Cuốn nem rán / chả giò / gỏi cuốn */
export const SpringRollIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <rect x="4" y="6.5" width="14" height="5.5" rx="2.75" transform="rotate(-30 11 9.25)" />
    <rect x="6" y="12.5" width="14" height="5.5" rx="2.75" transform="rotate(-30 13 15.25)" />
  </svg>
);
SpringRollIcon.displayName = 'SpringRollIcon';

/** Miếng đậu hũ khối vuông */
export const TofuIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M12 4.5 4.5 8.5v7L12 19.5l7.5-4v-7L12 4.5Z" />
    <path d="M4.5 8.5 12 12.5l7.5-4" />
    <path d="M12 12.5v7" />
  </svg>
);
TofuIcon.displayName = 'TofuIcon';

/** Hũ sữa chua kèm thìa */
export const YogurtCupIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M5 9.5h14" />
    <path d="M6.5 9.5 8 19a1.5 1.5 0 0 0 1.5 1.5h5A1.5 1.5 0 0 0 16 19l1.5-9.5" />
    <path d="M14 9.5 16.5 4" />
    <path d="M8.5 14h7" />
  </svg>
);
YogurtCupIcon.displayName = 'YogurtCupIcon';

/** Miếng phô mai / bơ */
export const CheeseWedgeIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M4 11.5 18.5 6 20 11.5H4Z" />
    <path d="M4 11.5h16v6.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6.5Z" />
    <circle cx="9.5" cy="15" r="1.2" />
    <circle cx="15" cy="15.5" r="1" />
  </svg>
);
CheeseWedgeIcon.displayName = 'CheeseWedgeIcon';

/** Chai dầu ăn / nước mắm / sốt gia vị */
export const SauceBottleIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M10 3h4v3l2.2 2.8c.5.6.8 1.4.8 2.2V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8c0-.8.3-1.6.8-2.2L10 6V3Z" />
    <path d="M9.5 3h5" />
    <path d="M7 13h10" />
    <path d="M7 17h10" />
  </svg>
);
SauceBottleIcon.displayName = 'SauceBottleIcon';

/** Hũ mật ong */
export const HoneyJarIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M8.5 4h7" />
    <path d="M9 4v2.5h6V4" />
    <path d="M6.5 10.5C6.5 8 8 6.5 12 6.5s5.5 1.5 5.5 4V16c0 2.5-1.5 4-5.5 4s-5.5-1.5-5.5-4v-5.5Z" />
    <path d="M6.8 11c1.2 1.2 2.3 1.2 3.2 0 .9 1.4 2.1 1.4 3 0 .9 1.2 2.1 1.2 4.2 0" />
  </svg>
);
HoneyJarIcon.displayName = 'HoneyJarIcon';

/** Miếng dưa hấu */
export const WatermelonIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M3 12.5a9 9 0 0 0 18 0H3Z" />
    <path d="M6 12.5a6 6 0 0 0 12 0" />
    <path d="M9.5 15h.01" />
    <path d="M12 16.5h.01" />
    <path d="M14.5 15h.01" />
  </svg>
);
WatermelonIcon.displayName = 'WatermelonIcon';

/** Quả bơ bổ đôi */
export const AvocadoIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <path d="M12 3.5c-2.3 0-4.2 2.8-5.2 6.2-1 3.7.8 9.8 5.2 9.8s6.2-6.1 5.2-9.8C16.2 6.3 14.3 3.5 12 3.5Z" />
    <circle cx="12" cy="14" r="2.4" />
  </svg>
);
AvocadoIcon.displayName = 'AvocadoIcon';

/** Quả cà chua */
export const TomatoIcon: FoodIconComponent = (props) => (
  <svg {...svgBase(props)}>
    <circle cx="12" cy="13.5" r="6.5" />
    <path d="M12 7V4" />
    <path d="M12 7.5 9 6" />
    <path d="M12 7.5 15 6" />
    <path d="M12 8.2 10 9.8" />
    <path d="M12 8.2 14 9.8" />
  </svg>
);
TomatoIcon.displayName = 'TomatoIcon';

export interface FoodIconSpec {
  icon: FoodIconComponent;
  /** Màu icon khi đứng trên nền thẻ/chip trung tính */
  tint: string;
  /** Màu nền dịu cho khung thumbnail món ăn */
  bg: string;
}

const TONE = {
  amber: {
    tint: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-900/70',
  },
  rose: {
    tint: 'text-rose-600 dark:text-rose-400',
    bg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-900/70',
  },
  orange: {
    tint: 'text-orange-600 dark:text-orange-400',
    bg: 'bg-orange-50 dark:bg-orange-950/50 border-orange-200/80 dark:border-orange-900/70',
  },
  emerald: {
    tint: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-900/70',
  },
  sky: {
    tint: 'text-sky-600 dark:text-sky-400',
    bg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-900/70',
  },
  indigo: {
    tint: 'text-indigo-600 dark:text-indigo-400',
    bg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-900/70',
  },
  stone: {
    tint: 'text-stone-600 dark:text-stone-300',
    bg: 'bg-stone-100 dark:bg-stone-800/80 border-stone-200/80 dark:border-stone-700',
  },
} as const;

export const CATEGORY_ICON_META: Record<FoodCategory, FoodIconSpec> = {
  'tinh-bot': { icon: RiceBowlIcon, ...TONE.amber },
  dam: { icon: Drumstick, ...TONE.rose },
  'rau-cu': { icon: Salad, ...TONE.emerald },
  'trai-cay': { icon: Apple, ...TONE.orange },
  'sua-trung': { icon: Milk, ...TONE.sky },
  'do-uong': { icon: CupSoda, ...TONE.indigo },
  'an-vat': { icon: Cookie, ...TONE.amber },
  'gia-vi': { icon: SauceBottleIcon, ...TONE.orange },
};

/**
 * Ánh xạ chính xác 1-1 cho toàn bộ danh sách món Việt dựng sẵn trong src/data/foods.ts,
 * đảm bảo không bao giờ bị nhầm do trùng từ khóa tiếng Việt hoặc tiếng Anh.
 */
const LOCAL_FOOD_ICONS: Record<string, FoodIconSpec> = {
  // Tinh bột
  'local-com-trang': { icon: RiceBowlIcon, ...TONE.amber },
  'local-com-gao-lut': { icon: RiceBowlIcon, ...TONE.orange },
  'local-bun-tuoi': { icon: NoodleBowlIcon, ...TONE.amber },
  'local-pho-bo': { icon: NoodleBowlIcon, ...TONE.amber },
  'local-bun-bo-hue': { icon: NoodleBowlIcon, ...TONE.rose },
  'local-hu-tieu': { icon: NoodleBowlIcon, ...TONE.amber },
  'local-banh-mi-thit': { icon: Sandwich, ...TONE.amber },
  'local-banh-mi-khong': { icon: Croissant, ...TONE.amber },
  'local-xoi-man': { icon: RiceBowlIcon, ...TONE.amber },
  'local-khoai-lang-luoc': { icon: PotatoIcon, ...TONE.orange },
  'local-khoai-tay-luoc': { icon: PotatoIcon, ...TONE.amber },
  'local-yen-mach': { icon: Wheat, ...TONE.amber },
  'local-mi-y': { icon: NoodleBowlIcon, ...TONE.orange },
  'local-banh-chung': { icon: BanhChungIcon, ...TONE.emerald },
  'local-chao-trang': { icon: Soup, ...TONE.amber },
  'local-banh-canh': { icon: NoodleBowlIcon, ...TONE.orange },

  // Đạm
  'local-uc-ga': { icon: Drumstick, ...TONE.orange },
  'local-dui-ga-bo-da': { icon: Drumstick, ...TONE.orange },
  'local-thit-heo-nac': { icon: Ham, ...TONE.rose },
  'local-thit-kho-tau': { icon: Beef, ...TONE.amber },
  'local-thit-bo-nac': { icon: Beef, ...TONE.rose },
  'local-ca-loc-hap': { icon: Fish, ...TONE.sky },
  'local-ca-hoi': { icon: Fish, ...TONE.orange },
  'local-ca-kho-to': { icon: Fish, ...TONE.amber },
  'local-tom-luoc': { icon: Shrimp, ...TONE.orange },
  'local-muc-hap': { icon: Shell, ...TONE.indigo },
  'local-ngao-hap': { icon: Shell, ...TONE.sky },
  'local-trung-ga-luoc': { icon: Egg, ...TONE.amber },
  'local-trung-vit-lon': { icon: Egg, ...TONE.amber },
  'local-dau-hu': { icon: TofuIcon, ...TONE.stone },
  'local-dau-hu-ran': { icon: TofuIcon, ...TONE.amber },
  'local-cha-ca': { icon: Fish, ...TONE.amber },
  'local-gio-lua': { icon: Ham, ...TONE.rose },
  'local-nem-ran': { icon: SpringRollIcon, ...TONE.amber },
  'local-goi-cuon': { icon: SpringRollIcon, ...TONE.emerald },
  'local-ga-kho-gung': { icon: Drumstick, ...TONE.amber },
  'local-suon-nuong': { icon: Beef, ...TONE.rose },
  'local-bo-luc-lac': { icon: Beef, ...TONE.rose },
  'local-ga-ran': { icon: Drumstick, ...TONE.orange },

  // Rau củ & canh
  'local-rau-muong-luoc': { icon: Leaf, ...TONE.emerald },
  'local-cai-thia-luoc': { icon: Leaf, ...TONE.emerald },
  'local-bi-dao-luoc': { icon: Leaf, ...TONE.emerald },
  'local-bi-do-hap': { icon: Leaf, ...TONE.orange },
  'local-canh-bi-dao-tom': { icon: Soup, ...TONE.emerald },
  'local-canh-chua-ca': { icon: Soup, ...TONE.orange },
  'local-canh-kho-qua': { icon: Soup, ...TONE.emerald },
  'local-canh-rau-ngot': { icon: Soup, ...TONE.emerald },
  'local-ca-chua': { icon: TomatoIcon, ...TONE.rose },
  'local-dua-leo': { icon: Leaf, ...TONE.emerald },
  'local-ca-rot': { icon: Carrot, ...TONE.orange },
  'local-salad-tron': { icon: Salad, ...TONE.emerald },
  'local-rau-lang-xao': { icon: Leaf, ...TONE.emerald },
  'local-dau-bap-luoc': { icon: Leaf, ...TONE.emerald },

  // Trái cây
  'local-chuoi': { icon: Banana, ...TONE.amber },
  'local-tao': { icon: Apple, ...TONE.rose },
  'local-bo-sap': { icon: AvocadoIcon, ...TONE.emerald },
  'local-xoai': { icon: Apple, ...TONE.amber },
  'local-du-du': { icon: Apple, ...TONE.orange },
  'local-cam': { icon: Citrus, ...TONE.orange },
  'local-nho': { icon: Grape, ...TONE.indigo },
  'local-thanh-long': { icon: Cherry, ...TONE.rose },
  'local-dua-hau': { icon: WatermelonIcon, ...TONE.rose },

  // Sữa & trứng
  'local-sua-tuoi-khong-duong': { icon: Milk, ...TONE.sky },
  'local-sua-chua-khong-duong': { icon: YogurtCupIcon, ...TONE.sky },
  'local-sua-chua-co-duong': { icon: YogurtCupIcon, ...TONE.sky },
  'local-pho-mai-lat': { icon: CheeseWedgeIcon, ...TONE.amber },
  'local-whey': { icon: Milk, ...TONE.indigo },

  // Đồ uống
  'local-ca-phe-sua-da': { icon: Coffee, ...TONE.amber },
  'local-ca-phe-den': { icon: Coffee, ...TONE.stone },
  'local-tra-sua-tran-chau': { icon: CupSoda, ...TONE.amber },
  'local-nuoc-ngot': { icon: CupSoda, ...TONE.rose },
  'local-nuoc-dua': { icon: GlassWater, ...TONE.sky },
  'local-nuoc-cam': { icon: Citrus, ...TONE.orange },
  'local-sinh-to-bo': { icon: CupSoda, ...TONE.emerald },
  'local-bia': { icon: Beer, ...TONE.amber },
  'local-ruou-vang': { icon: Wine, ...TONE.rose },

  // Ăn vặt
  'local-hanh-nhan': { icon: Nut, ...TONE.amber },
  'local-oc-cho': { icon: Nut, ...TONE.amber },
  'local-dau-phong': { icon: Bean, ...TONE.amber },
  'local-banh-flan': { icon: CakeSlice, ...TONE.amber },
  'local-che-dau-den': { icon: IceCreamBowl, ...TONE.indigo },
  'local-banh-quy-bo': { icon: Cookie, ...TONE.amber },
  'local-khoai-tay-chien': { icon: Popcorn, ...TONE.orange },
  'local-sua-dac': { icon: Milk, ...TONE.amber },
  'local-mat-ong': { icon: HoneyJarIcon, ...TONE.amber },

  // Gia vị & dầu mỡ
  'local-dau-an': { icon: SauceBottleIcon, ...TONE.amber },
  'local-duong-cat': { icon: Candy, ...TONE.stone },
  'local-nuoc-mam': { icon: SauceBottleIcon, ...TONE.orange },
  'local-bo-lat': { icon: CheeseWedgeIcon, ...TONE.amber },
  'local-tuong-ot': { icon: Flame, ...TONE.rose },
  'local-mayonnaise': { icon: SauceBottleIcon, ...TONE.stone },
};

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface DishIconRule {
  pattern: RegExp;
  spec: FoodIconSpec;
}

/**
 * Luật nhận diện theo từ nguyên vẹn (\b) trên chuỗi đã bỏ dấu,
 * dùng cho sản phẩm đóng gói, công thức trong app và mục nhật ký ăn uống.
 */
const DISH_ICON_RULES: DishIconRule[] = [
  // Món nước, phở, bún, hủ tiếu, mì sợi (kiểm tra trước để tránh khớp nhầm phụ từ)
  { pattern: /\b(pho|bun|hu tieu|banh canh|mi y|mi tom|my tom|hao hao|mi goi|my goi|mi an lien|ramen|udon|spaghetti|pasta|noodle|noodles)\b/, spec: { icon: NoodleBowlIcon, ...TONE.amber } },
  { pattern: /\b(canh|chao|sup|soup|porridge)\b/, spec: { icon: Soup, ...TONE.emerald } },
  { pattern: /\b(banh chung|banh tet)\b/, spec: { icon: BanhChungIcon, ...TONE.emerald } },
  { pattern: /\b(nem ran|cha gio|goi cuon|spring roll|spring rolls)\b/, spec: { icon: SpringRollIcon, ...TONE.amber } },
  { pattern: /\b(salad)\b/, spec: { icon: Salad, ...TONE.emerald } },

  // Đồ uống
  { pattern: /\b(ca phe|cafe|coffee|espresso|latte|cappuccino|americano)\b/, spec: { icon: Coffee, ...TONE.amber } },
  { pattern: /\b(bia|beer)\b/, spec: { icon: Beer, ...TONE.amber } },
  { pattern: /\b(ruou|ruou vang|wine)\b/, spec: { icon: Wine, ...TONE.rose } },
  { pattern: /\b(nuoc cam|nuoc chanh|orange juice|lemonade)\b/, spec: { icon: Citrus, ...TONE.orange } },
  { pattern: /\b(nuoc dua|nuoc loc|nuoc suoi|coconut water|mineral water|sparkling water|water)\b/, spec: { icon: GlassWater, ...TONE.sky } },
  { pattern: /\b(tra sua|nuoc ngot|soda|sinh to|smoothie|nuoc ep|juice|cola|pepsi|coca|sting|monster|energy drink|oolong|tra dao|tra chanh|tra xanh|tea)\b/, spec: { icon: CupSoda, ...TONE.indigo } },

  // Sữa chua, phô mai, sữa
  { pattern: /\b(sua chua|yogurt|yougurt|yaourt|sour cream)\b/, spec: { icon: YogurtCupIcon, ...TONE.sky } },
  { pattern: /\b(khoai tay chien|french fries|bap rang|popcorn|chips|crisps|snack|bim bim|lays)\b/, spec: { icon: Popcorn, ...TONE.orange } },
  { pattern: /\b(pho mai|cheese|bo lat|butter|beurre)\b/, spec: { icon: CheeseWedgeIcon, ...TONE.amber } },
  { pattern: /\b(sua|milk|soymilk|oatmilk|nutrimilk|whey|milo|vinamilk)\b/, spec: { icon: Milk, ...TONE.sky } },

  // Bánh mì, pizza, cơm, xôi, ngũ cốc
  { pattern: /\b(pizza)\b/, spec: { icon: Pizza, ...TONE.orange } },
  { pattern: /\b(banh mi thit|sandwich|burger|hamburger|pate)\b/, spec: { icon: Sandwich, ...TONE.amber } },
  { pattern: /\b(banh mi|baguette|croissant|banh sung bo|bread)\b/, spec: { icon: Croissant, ...TONE.amber } },
  { pattern: /\b(yen mach|oats|oatmeal|cereal|granola|ngu coc|bot chien|bot mi|flour)\b/, spec: { icon: Wheat, ...TONE.amber } },
  { pattern: /\b(com|xoi|rice)\b/, spec: { icon: RiceBowlIcon, ...TONE.amber } },

  // Món ăn vặt & tráng miệng
  { pattern: /\b(che|kem|ice cream)\b/, spec: { icon: IceCreamBowl, ...TONE.rose } },
  { pattern: /\b(banh flan|banh kem|banh ngot|flan|pudding|tiramisu|custard|cake)\b/, spec: { icon: CakeSlice, ...TONE.rose } },
  { pattern: /\b(donut|banh ran)\b/, spec: { icon: Donut, ...TONE.amber } },
  { pattern: /\b(banh quy|cookie|cookies|biscuit|cracker|crackers)\b/, spec: { icon: Cookie, ...TONE.amber } },
  { pattern: /\b(mat ong|honey)\b/, spec: { icon: HoneyJarIcon, ...TONE.amber } },
  { pattern: /\b(keo|chocolate|socola|candy|duong cat|sugar|nougat)\b/, spec: { icon: Candy, ...TONE.amber } },

  // Trứng, đậu hũ, thịt, hải sản
  { pattern: /\b(op la|trung chien|fried egg)\b/, spec: { icon: EggFried, ...TONE.amber } },
  { pattern: /\b(trung|egg|eggs|balut)\b/, spec: { icon: Egg, ...TONE.amber } },
  { pattern: /\b(dau hu|dau phu|tofu)\b/, spec: { icon: TofuIcon, ...TONE.stone } },
  { pattern: /\b(tom|shrimp|prawn)\b/, spec: { icon: Shrimp, ...TONE.orange } },
  { pattern: /\b(cha ca|ca loc|ca hoi|ca kho|ca thu|ca basa|ca ngu|ca|fish|salmon|tuna)\b/, spec: { icon: Fish, ...TONE.sky } },
  { pattern: /\b(muc|ngheu|ngao|hau|so|cua|squid|clam|oyster|crab)\b/, spec: { icon: Shell, ...TONE.indigo } },
  { pattern: /\b(uc ga|dui ga|thit ga|ga kho|ga ran|ga nuong|ga luoc|ga|chicken|vit|duck)\b/, spec: { icon: Drumstick, ...TONE.orange } },
  { pattern: /\b(thit bo|bo luc lac|bo kho|suon|thit kho|beef|steak|ribs)\b/, spec: { icon: Beef, ...TONE.rose } },
  { pattern: /\b(thit heo|thit lon|gio lua|cha lua|xuc xich|pork|ham|sausage|bacon)\b/, spec: { icon: Ham, ...TONE.rose } },

  // Hạt & đậu
  { pattern: /\b(hanh nhan|oc cho|hat dieu|macadamia|almond|almonds|walnut|walnuts|cashew|cashews|hazelnut|pistachio|nuts)\b/, spec: { icon: Nut, ...TONE.amber } },
  { pattern: /\b(dau phong|dau den|dau xanh|dau do|dau nanh|peanut|peanuts|bean|beans)\b/, spec: { icon: Bean, ...TONE.amber } },

  // Rau củ & trái cây
  { pattern: /\b(ca rot|carrot)\b/, spec: { icon: Carrot, ...TONE.orange } },
  { pattern: /\b(khoai lang|khoai tay|sweet potato|potato)\b/, spec: { icon: PotatoIcon, ...TONE.orange } },
  { pattern: /\b(ca chua|tomato)\b/, spec: { icon: TomatoIcon, ...TONE.rose } },
  { pattern: /\b(dua hau|watermelon)\b/, spec: { icon: WatermelonIcon, ...TONE.rose } },
  { pattern: /\b(bo sap|avocado)\b/, spec: { icon: AvocadoIcon, ...TONE.emerald } },
  { pattern: /\b(chuoi|banana)\b/, spec: { icon: Banana, ...TONE.amber } },
  { pattern: /\b(cam|chanh|buoi|quyt|orange|lemon|lime|citrus)\b/, spec: { icon: Citrus, ...TONE.orange } },
  { pattern: /\b(nho|grape|grapes)\b/, spec: { icon: Grape, ...TONE.indigo } },
  { pattern: /\b(thanh long|dau tay|viet quat|cherry|berry|blueberry|strawberry|dragon fruit)\b/, spec: { icon: Cherry, ...TONE.rose } },
  { pattern: /\b(tao|xoai|du du|le|oi|apple|mango|papaya|fruit)\b/, spec: { icon: Apple, ...TONE.orange } },
  { pattern: /\b(rau|cai|bi dao|bi do|dua leo|dau bap|kho qua|bong cai|spinach|bok choy|cucumber|pumpkin|okra|broccoli|vegetable)\b/, spec: { icon: Leaf, ...TONE.emerald } },

  // Gia vị & dầu mỡ
  { pattern: /\b(tuong ot|sa te|chili|spicy)\b/, spec: { icon: Flame, ...TONE.rose } },
  { pattern: /\b(dau an|nuoc mam|nuoc tuong|xi dau|mayonnaise|giam|sot|oil|sauce|vinegar|spread)\b/, spec: { icon: SauceBottleIcon, ...TONE.amber } },
  { pattern: /\b(dau|fat)\b/, spec: { icon: Droplets, ...TONE.amber } },
];

function matchRules(folded: string): FoodIconSpec | null {
  if (!folded) return null;
  for (const rule of DISH_ICON_RULES) {
    if (rule.pattern.test(folded)) {
      return rule.spec;
    }
  }
  return null;
}

export function resolveFoodIcon(food: {
  id?: string;
  foodId?: string;
  name: string;
  nameEn?: string;
  category?: FoodCategory;
}): FoodIconSpec {
  const exactId = food.id || food.foodId;
  if (exactId && LOCAL_FOOD_ICONS[exactId]) {
    return LOCAL_FOOD_ICONS[exactId];
  }

  const byVi = matchRules(foldText(food.name));
  if (byVi) return byVi;

  if (food.nameEn) {
    const byEn = matchRules(foldText(food.nameEn));
    if (byEn) return byEn;
  }

  if (food.category && CATEGORY_ICON_META[food.category]) {
    return CATEGORY_ICON_META[food.category];
  }
  return { icon: UtensilsCrossed, ...TONE.stone };
}
