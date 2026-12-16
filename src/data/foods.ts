import type { FoodCategory, FoodItem } from '../types';

type Row = [
  id: string,
  name: string,
  nameEn: string,
  category: FoodCategory,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number,
  grams: number,
  servingVi: string,
  servingEn: string,
];

/**
 * Giá trị dinh dưỡng trên 100 g (đồ uống: 100 ml) đối chiếu USDA FoodData Central
 * SR Legacy và Bảng thành phần thực phẩm Việt Nam (Viện Dinh dưỡng).
 */
const ROWS: Row[] = [
  ['com-trang', 'Cơm trắng', 'Steamed white rice', 'tinh-bot', 130, 2.7, 28.2, 0.3, 0.4, 150, '1 chén cơm', '1 bowl'],
  ['com-gao-lut', 'Cơm gạo lứt', 'Steamed brown rice', 'tinh-bot', 123, 2.7, 25.6, 1, 1.6, 150, '1 chén cơm', '1 bowl'],
  ['bun-tuoi', 'Bún tươi', 'Fresh rice vermicelli', 'tinh-bot', 110, 1.7, 25, 0.2, 0.5, 150, '1 chén bún', '1 bowl'],
  ['pho-bo', 'Phở bò', 'Beef noodle soup', 'tinh-bot', 70, 4.5, 8, 2.2, 0.4, 600, '1 tô', '1 bowl'],
  ['bun-bo-hue', 'Bún bò Huế', 'Hue style beef noodle soup', 'tinh-bot', 85, 5, 9, 3, 0.6, 650, '1 tô', '1 bowl'],
  ['hu-tieu', 'Hủ tiếu Nam Vang', 'Hu Tieu noodle soup', 'tinh-bot', 75, 4.5, 8.5, 2.5, 0.5, 550, '1 tô', '1 bowl'],
  ['banh-mi-thit', 'Bánh mì thịt pâté', 'Vietnamese pork baguette', 'tinh-bot', 240, 11, 28, 9, 1.2, 190, '1 ổ', '1 sandwich'],
  ['banh-mi-khong', 'Bánh mì không', 'Plain Vietnamese baguette', 'tinh-bot', 270, 8.5, 55, 1.5, 2.2, 80, '1 ổ', '1 roll'],
  ['xoi-man', 'Xôi mặn', 'Savory sticky rice', 'tinh-bot', 210, 6, 32, 6.5, 1, 150, '1 phần', '1 serving'],
  ['khoai-lang-luoc', 'Khoai lang luộc', 'Boiled sweet potato', 'tinh-bot', 86, 1.6, 20.1, 0.1, 3, 150, '1 củ vừa', '1 medium'],
  ['khoai-tay-luoc', 'Khoai tây luộc', 'Boiled potato', 'tinh-bot', 87, 1.9, 20.1, 0.1, 1.8, 150, '1 củ vừa', '1 medium'],
  ['yen-mach', 'Yến mạch cán (khô)', 'Rolled oats, dry', 'tinh-bot', 389, 16.9, 66.3, 6.9, 10.6, 40, '1 phần ăn', '1 serving'],
  ['mi-y', 'Mì Ý luộc', 'Cooked pasta', 'tinh-bot', 158, 5.8, 30.9, 0.9, 1.8, 150, '1 đĩa', '1 plate'],
  ['banh-chung', 'Bánh chưng', 'Square sticky rice cake', 'tinh-bot', 230, 6, 36, 7, 1.2, 150, '1 miếng', '1 slice'],
  ['chao-trang', 'Cháo trắng', 'Plain rice porridge', 'tinh-bot', 40, 0.9, 8.8, 0.2, 0.1, 300, '1 tô', '1 bowl'],
  ['banh-canh', 'Bánh canh cua', 'Crab tapioca noodle soup', 'tinh-bot', 80, 5, 9, 2.5, 0.4, 550, '1 tô', '1 bowl'],

  ['uc-ga', 'Ức gà không da', 'Skinless chicken breast', 'dam', 165, 31, 0, 3.6, 0, 100, '1 miếng', '1 piece'],
  ['dui-ga-bo-da', 'Đùi gà bỏ da', 'Skinless chicken thigh', 'dam', 179, 24, 0, 8.5, 0, 100, '1 đùi', '1 thigh'],
  ['thit-heo-nac', 'Thịt heo nạc luộc', 'Boiled lean pork', 'dam', 190, 27, 0, 8.5, 0, 100, '1 phần', '1 serving'],
  ['thit-kho-tau', 'Thịt kho tàu', 'Caramelized pork belly & egg', 'dam', 290, 14, 6, 23, 0, 120, '1 phần', '1 serving'],
  ['thit-bo-nac', 'Thịt bò nạc', 'Lean beef', 'dam', 200, 26, 0, 10, 0, 100, '1 phần', '1 serving'],
  ['ca-loc-hap', 'Cá lóc hấp', 'Steamed snakehead fish', 'dam', 96, 20, 0, 1.5, 0, 150, '1 khúc', '1 fillet'],
  ['ca-hoi', 'Cá hồi áp chảo', 'Pan seared salmon', 'dam', 208, 20, 0, 13, 0, 120, '1 miếng', '1 fillet'],
  ['ca-kho-to', 'Cá kho tộ', 'Clay pot braised fish', 'dam', 180, 18, 6, 9, 0, 120, '1 phần', '1 serving'],
  ['tom-luoc', 'Tôm luộc', 'Boiled shrimp', 'dam', 99, 24, 0.2, 0.3, 0, 100, '8-10 con', '8-10 pieces'],
  ['muc-hap', 'Mực hấp', 'Steamed squid', 'dam', 92, 15.6, 1.6, 1.4, 0, 100, '1 phần', '1 serving'],
  ['ngao-hap', 'Nghêu hấp', 'Steamed clams', 'dam', 86, 14.7, 3.6, 1, 0, 100, '1 chén thịt', '1 cup meat'],
  ['trung-ga-luoc', 'Trứng gà luộc', 'Boiled chicken egg', 'dam', 155, 12.6, 1.1, 10.6, 0, 50, '1 quả', '1 egg'],
  ['trung-vit-lon', 'Trứng vịt lộn', 'Balut', 'dam', 260, 13.6, 4, 21, 0, 70, '1 quả', '1 egg'],
  ['dau-hu', 'Đậu hũ trắng', 'Fresh tofu', 'dam', 76, 8, 1.9, 4.8, 0.3, 100, '1 miếng', '1 block'],
  ['dau-hu-ran', 'Đậu hũ chiên', 'Fried tofu', 'dam', 270, 17, 9, 20, 0.5, 80, '1 miếng', '1 block'],
  ['cha-ca', 'Chả cá', 'Vietnamese fish cake', 'dam', 170, 18, 8, 7, 0.3, 100, '1 phần', '1 serving'],
  ['gio-lua', 'Giò lụa', 'Vietnamese pork sausage', 'dam', 230, 18, 4, 16, 0, 60, '3 lát', '3 slices'],
  ['nem-ran', 'Nem rán / chả giò', 'Fried spring roll', 'dam', 300, 10, 22, 19, 1, 40, '1 cái', '1 roll'],
  ['goi-cuon', 'Gỏi cuốn tôm thịt', 'Fresh shrimp spring roll', 'dam', 110, 7, 15, 2.5, 1, 80, '1 cuốn', '1 roll'],
  ['ga-kho-gung', 'Gà kho gừng', 'Ginger braised chicken', 'dam', 200, 20, 5, 11, 0.3, 120, '1 phần', '1 serving'],
  ['suon-nuong', 'Sườn nướng', 'Grilled pork ribs', 'dam', 290, 20, 6, 20, 0, 120, '1 phần', '1 serving'],
  ['bo-luc-lac', 'Bò lúc lắc', 'Shaking beef', 'dam', 230, 20, 6, 14, 0.8, 150, '1 đĩa', '1 plate'],
  ['ga-ran', 'Gà rán', 'Fried chicken', 'dam', 290, 21, 10, 18, 0.5, 150, '1 miếng', '1 piece'],

  ['rau-muong-luoc', 'Rau muống luộc', 'Boiled water spinach', 'rau-cu', 25, 2.6, 3.9, 0.2, 2, 150, '1 đĩa', '1 plate'],
  ['cai-thia-luoc', 'Cải thìa luộc', 'Boiled bok choy', 'rau-cu', 20, 2.2, 3, 0.2, 1.6, 150, '1 đĩa', '1 plate'],
  ['bi-dao-luoc', 'Bí đao luộc', 'Boiled winter melon', 'rau-cu', 13, 0.6, 3, 0.1, 1, 200, '1 đĩa', '1 plate'],
  ['bi-do-hap', 'Bí đỏ hấp', 'Steamed pumpkin', 'rau-cu', 26, 1, 6.5, 0.1, 0.5, 150, '1 đĩa', '1 plate'],
  ['canh-bi-dao-tom', 'Canh bí đao nấu tôm', 'Winter melon & shrimp soup', 'rau-cu', 35, 3, 3, 1, 0.8, 250, '1 chén', '1 bowl'],
  ['canh-chua-ca', 'Canh chua cá', 'Sour fish soup', 'rau-cu', 45, 4, 4, 1.5, 1, 250, '1 chén', '1 bowl'],
  ['canh-kho-qua', 'Canh khổ qua nhồi thịt', 'Stuffed bitter melon soup', 'rau-cu', 55, 5, 4, 2, 1.4, 250, '1 chén', '1 bowl'],
  ['canh-rau-ngot', 'Canh rau ngót thịt băm', 'Katuk & minced pork soup', 'rau-cu', 40, 3.5, 3.5, 1.2, 1.5, 250, '1 chén', '1 bowl'],
  ['ca-chua', 'Cà chua', 'Tomato', 'rau-cu', 18, 0.9, 3.9, 0.2, 1.2, 120, '1 quả', '1 fruit'],
  ['dua-leo', 'Dưa leo', 'Cucumber', 'rau-cu', 15, 0.7, 3.6, 0.1, 0.5, 100, '1 quả', '1 fruit'],
  ['ca-rot', 'Cà rốt', 'Carrot', 'rau-cu', 41, 0.9, 9.6, 0.2, 2.8, 80, '1 củ', '1 root'],
  ['salad-tron', 'Salad rau trộn dầu giấm', 'Green salad with vinaigrette', 'rau-cu', 60, 1.5, 5, 4, 2, 150, '1 đĩa', '1 plate'],
  ['rau-lang-xao', 'Rau lang xào tỏi', 'Stir fried sweet potato greens', 'rau-cu', 60, 2.5, 5, 3.5, 2.5, 150, '1 đĩa', '1 plate'],
  ['dau-bap-luoc', 'Đậu bắp luộc', 'Boiled okra', 'rau-cu', 33, 1.9, 7, 0.2, 3.2, 100, '1 đĩa nhỏ', '1 small plate'],

  ['chuoi', 'Chuối chín', 'Ripe banana', 'trai-cay', 89, 1.1, 22.8, 0.3, 2.6, 118, '1 quả', '1 fruit'],
  ['tao', 'Táo', 'Apple', 'trai-cay', 52, 0.3, 13.8, 0.2, 2.4, 182, '1 quả', '1 fruit'],
  ['bo-sap', 'Bơ sáp', 'Avocado', 'trai-cay', 160, 2, 8.5, 14.7, 6.7, 100, 'nửa quả', 'half fruit'],
  ['xoai', 'Xoài chín', 'Ripe mango', 'trai-cay', 60, 0.8, 15, 0.4, 1.6, 150, '1 phần', '1 serving'],
  ['du-du', 'Đu đủ', 'Papaya', 'trai-cay', 43, 0.5, 10.8, 0.3, 1.7, 150, '1 phần', '1 serving'],
  ['cam', 'Cam', 'Orange', 'trai-cay', 47, 0.9, 11.8, 0.1, 2.4, 130, '1 quả', '1 fruit'],
  ['nho', 'Nho', 'Grapes', 'trai-cay', 69, 0.7, 18, 0.2, 0.9, 100, '1 chùm nhỏ', '1 small bunch'],
  ['thanh-long', 'Thanh long', 'Dragon fruit', 'trai-cay', 60, 1.2, 13, 0.4, 3, 200, 'nửa quả', 'half fruit'],
  ['dua-hau', 'Dưa hấu', 'Watermelon', 'trai-cay', 30, 0.6, 7.6, 0.2, 0.4, 200, '1 miếng', '1 slice'],

  ['sua-tuoi-khong-duong', 'Sữa tươi không đường', 'Unsweetened fresh milk', 'sua-trung', 60, 3.2, 4.8, 3.3, 0, 180, '1 ly 180ml', '1 glass 180ml'],
  ['sua-chua-khong-duong', 'Sữa chua không đường', 'Plain unsweetened yogurt', 'sua-trung', 60, 5.3, 7, 1.6, 0, 100, '1 hũ', '1 cup'],
  ['sua-chua-co-duong', 'Sữa chua có đường', 'Sweetened yogurt', 'sua-trung', 95, 3.5, 15, 2.5, 0, 100, '1 hũ', '1 cup'],
  ['pho-mai-lat', 'Phô mai lát', 'Cheese slice', 'sua-trung', 300, 18, 3, 24, 0, 20, '1 lát', '1 slice'],
  ['whey', 'Whey protein', 'Whey protein powder', 'sua-trung', 380, 75, 8, 5, 0, 30, '1 muỗng', '1 scoop'],

  ['ca-phe-sua-da', 'Cà phê sữa đá', 'Iced milk coffee', 'do-uong', 55, 1.2, 9, 1.6, 0, 250, '1 ly', '1 glass'],
  ['ca-phe-den', 'Cà phê đen không đường', 'Black coffee, no sugar', 'do-uong', 2, 0.1, 0.4, 0, 0, 200, '1 ly', '1 cup'],
  ['tra-sua-tran-chau', 'Trà sữa trân châu', 'Bubble milk tea', 'do-uong', 85, 1.2, 16, 2.2, 0.2, 500, '1 ly', '1 cup'],
  ['nuoc-ngot', 'Nước ngọt có gas', 'Soda', 'do-uong', 41, 0, 10.6, 0, 0, 330, '1 lon', '1 can'],
  ['nuoc-dua', 'Nước dừa tươi', 'Fresh coconut water', 'do-uong', 19, 0.7, 3.7, 0.2, 1.1, 300, '1 trái', '1 coconut'],
  ['nuoc-cam', 'Nước cam vắt không đường', 'Fresh orange juice', 'do-uong', 45, 0.7, 10.4, 0.2, 0.2, 250, '1 ly', '1 glass'],
  ['sinh-to-bo', 'Sinh tố bơ sữa', 'Avocado smoothie with milk', 'do-uong', 130, 2, 17, 6, 2, 300, '1 ly', '1 glass'],
  ['bia', 'Bia', 'Beer', 'do-uong', 43, 0.5, 3.6, 0, 0, 330, '1 lon', '1 can'],
  ['ruou-vang', 'Rượu vang', 'Wine', 'do-uong', 83, 0.1, 2.6, 0, 0, 150, '1 ly', '1 glass'],

  ['hanh-nhan', 'Hạnh nhân', 'Almonds', 'an-vat', 579, 21.2, 21.6, 49.9, 12.5, 28, '1 nắm', '1 handful'],
  ['oc-cho', 'Óc chó', 'Walnuts', 'an-vat', 654, 15.2, 13.7, 65.2, 6.7, 28, '1 nắm', '1 handful'],
  ['dau-phong', 'Đậu phộng rang', 'Roasted peanuts', 'an-vat', 585, 25.8, 16.1, 49.2, 8.5, 28, '1 nắm', '1 handful'],
  ['banh-flan', 'Bánh flan', 'Caramel custard', 'an-vat', 150, 4, 22, 5, 0, 100, '1 cái', '1 cup'],
  ['che-dau-den', 'Chè đậu đen', 'Sweet black bean dessert', 'an-vat', 120, 3, 22, 2, 2.5, 250, '1 chén', '1 bowl'],
  ['banh-quy-bo', 'Bánh quy bơ', 'Butter cookies', 'an-vat', 480, 6, 65, 21, 1, 30, '3 cái', '3 pieces'],
  ['khoai-tay-chien', 'Khoai tây chiên', 'French fries', 'an-vat', 312, 3.4, 41, 15, 3.8, 100, '1 phần', '1 serving'],
  ['sua-dac', 'Sữa đặc có đường', 'Sweetened condensed milk', 'an-vat', 321, 7.9, 54.4, 8.7, 0, 20, '1 muỗng canh', '1 tbsp'],
  ['mat-ong', 'Mật ong', 'Honey', 'an-vat', 304, 0.3, 82.4, 0, 0.2, 21, '1 muỗng canh', '1 tbsp'],

  ['dau-an', 'Dầu ăn', 'Cooking oil', 'gia-vi', 884, 0, 0, 100, 0, 14, '1 muỗng canh', '1 tbsp'],
  ['duong-cat', 'Đường cát', 'Granulated sugar', 'gia-vi', 387, 0, 99.8, 0, 0, 4, '1 muỗng cà phê', '1 tsp'],
  ['nuoc-mam', 'Nước mắm', 'Fish sauce', 'gia-vi', 35, 5.5, 3.6, 0, 0, 16, '1 muỗng canh', '1 tbsp'],
  ['bo-lat', 'Bơ lạt', 'Unsalted butter', 'gia-vi', 717, 0.9, 0.1, 81, 0, 10, '1 muỗng cà phê', '1 tsp'],
  ['tuong-ot', 'Tương ớt', 'Chili sauce', 'gia-vi', 100, 1.5, 22, 0.5, 1, 15, '1 muỗng canh', '1 tbsp'],
  ['mayonnaise', 'Sốt mayonnaise', 'Mayonnaise', 'gia-vi', 680, 1, 0.6, 75, 0, 15, '1 muỗng canh', '1 tbsp'],
];

export const LOCAL_FOODS: FoodItem[] = ROWS.map(
  ([id, name, nameEn, category, kcal, protein, carbs, fat, fiber, grams, servingVi, servingEn]) => ({
    id: `local-${id}`,
    name,
    nameEn,
    category,
    basis: '100g' as const,
    calories: kcal,
    protein,
    carbs,
    fat,
    fiber,
    servingGrams: grams,
    servingLabelVi: servingVi,
    servingLabelEn: servingEn,
    image: `/images/foods/${id}.webp`,
    source: 'local' as const,
  }),
);

const LOCAL_FOOD_IMAGE_BY_ID: Record<string, string> = Object.fromEntries(
  LOCAL_FOODS.map((food) => [food.id, food.image!]),
);

export const FOOD_CATEGORY_FALLBACK_IMAGES: Record<FoodCategory, string> = {
  'tinh-bot': '/images/foods/com-trang.webp',
  dam: '/images/foods/uc-ga.webp',
  'rau-cu': '/images/foods/rau-muong-luoc.webp',
  'trai-cay': '/images/foods/chuoi.webp',
  'sua-trung': '/images/foods/sua-tuoi-khong-duong.webp',
  'do-uong': '/images/foods/ca-phe-sua-da.webp',
  'an-vat': '/images/foods/hanh-nhan.webp',
  'gia-vi': '/images/foods/dau-an.webp',
};

const FALLBACK_IMAGE_RULES: Array<[RegExp, string]> = [
  [/\b(pho)\b/, '/images/foods/pho-bo.webp'],
  [/\b(bun bo)\b/, '/images/foods/bun-bo-hue.webp'],
  [/\b(hu tieu)\b/, '/images/foods/hu-tieu.webp'],
  [/\b(bun|vermicelli)\b/, '/images/foods/bun-tuoi.webp'],
  [/\b(banh mi|baguette|bread|sandwich)\b/, '/images/foods/banh-mi-thit.webp'],
  [/\b(mi |mì|noodle|ramen|pasta|spaghetti)\b/, '/images/foods/mi-y.webp'],
  [/\b(yen mach|oat|cereal|granola|musli|mysli)\b/, '/images/foods/yen-mach.webp'],
  [/\b(chao|porridge|congee)\b/, '/images/foods/chao-trang.webp'],
  [/\b(xoi|sticky rice)\b/, '/images/foods/xoi-man.webp'],
  [/\b(com|rice)\b/, '/images/foods/com-trang.webp'],
  [/\b(sua chua|yogurt|yaourt)\b/, '/images/foods/sua-chua-khong-duong.webp'],
  [/\b(pho mai|cheese)\b/, '/images/foods/pho-mai-lat.webp'],
  [/\b(whey|protein powder)\b/, '/images/foods/whey.webp'],
  [/\b(sua dac|condensed milk)\b/, '/images/foods/sua-dac.webp'],
  [/\b(sua|milk)\b/, '/images/foods/sua-tuoi-khong-duong.webp'],
  [/\b(trung|egg)\b/, '/images/foods/trung-ga-luoc.webp'],
  [/\b(ca phe|coffee|espresso|latte|cappuccino)\b/, '/images/foods/ca-phe-sua-da.webp'],
  [/\b(tra sua|bubble tea|boba|tra |tea)\b/, '/images/foods/tra-sua-tran-chau.webp'],
  [/\b(nuoc dua|coconut)\b/, '/images/foods/nuoc-dua.webp'],
  [/\b(nuoc cam|juice|orange)\b/, '/images/foods/nuoc-cam.webp'],
  [/\b(sinh to|smoothie)\b/, '/images/foods/sinh-to-bo.webp'],
  [/\b(bia|beer)\b/, '/images/foods/bia.webp'],
  [/\b(ruou|wine)\b/, '/images/foods/ruou-vang.webp'],
  [/\b(coca|pepsi|soda|cola|sting|red bull|nuoc ngot|sparkling)\b/, '/images/foods/nuoc-ngot.webp'],
  [/\b(ga|chicken)\b/, '/images/foods/uc-ga.webp'],
  [/\b(bo|beef|steak)\b/, '/images/foods/thit-bo-nac.webp'],
  [/\b(heo|lon|pork|ham|sausage|xuc xich|gio|cha)\b/, '/images/foods/thit-heo-nac.webp'],
  [/\b(ca hoi|salmon)\b/, '/images/foods/ca-hoi.webp'],
  [/\b(ca|fish|tuna)\b/, '/images/foods/ca-kho-to.webp'],
  [/\b(tom|shrimp|prawn)\b/, '/images/foods/tom-luoc.webp'],
  [/\b(muc|squid)\b/, '/images/foods/muc-hap.webp'],
  [/\b(dau hu|dau phu|tofu)\b/, '/images/foods/dau-hu.webp'],
  [/\b(banh quy|cookie|biscuit|cracker|wafer|snack|chip|fries|khoai tay)\b/, '/images/foods/banh-quy-bo.webp'],
  [/\b(flan|pudding|cake|banh)\b/, '/images/foods/banh-flan.webp'],
  [/\b(hanh nhan|oc cho|hat|peanut|dau phong|almond|walnut|nut)\b/, '/images/foods/hanh-nhan.webp'],
  [/\b(mat ong|honey)\b/, '/images/foods/mat-ong.webp'],
  [/\b(tuong ot|chili|sriracha)\b/, '/images/foods/tuong-ot.webp'],
  [/\b(mayonnaise|mayo)\b/, '/images/foods/mayonnaise.webp'],
  [/\b(nuoc mam|nuoc tuong|sauce)\b/, '/images/foods/nuoc-mam.webp'],
  [/\b(duong|sugar)\b/, '/images/foods/duong-cat.webp'],
  [/\b(bo lat|butter)\b/, '/images/foods/bo-lat.webp'],
  [/\b(dau an|oil)\b/, '/images/foods/dau-an.webp'],
  [/\b(salad|rau|canh|soup|vegetable)\b/, '/images/foods/salad-tron.webp'],
  [/\b(chuoi|banana)\b/, '/images/foods/chuoi.webp'],
  [/\b(tao|apple)\b/, '/images/foods/tao.webp'],
  [/\b(xoai|mango)\b/, '/images/foods/xoai.webp'],
  [/\b(nho|grape)\b/, '/images/foods/nho.webp'],
];

function foldForImageMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Trả về ảnh thật cục bộ cho thực phẩm khi chưa có ảnh riêng hoặc ảnh ngoài lỗi tải. */
export function resolveFoodFallbackImage(food: {
  id?: string;
  foodId?: string;
  name?: string;
  nameEn?: string;
  category?: FoodCategory;
}): string {
  const exactId = food.id || food.foodId;
  if (exactId && LOCAL_FOOD_IMAGE_BY_ID[exactId]) {
    return LOCAL_FOOD_IMAGE_BY_ID[exactId];
  }
  const haystack = foldForImageMatch(`${food.name || ''} ${food.nameEn || ''}`);
  if (haystack) {
    for (const [pattern, img] of FALLBACK_IMAGE_RULES) {
      if (pattern.test(haystack)) return img;
    }
  }
  if (food.category && FOOD_CATEGORY_FALLBACK_IMAGES[food.category]) {
    return FOOD_CATEGORY_FALLBACK_IMAGES[food.category];
  }
  return '/images/foods/com-trang.webp';
}

/** Gợi ý sẵn khi ô tra cứu còn trống: những món người Việt ăn nhiều nhất. */
export const POPULAR_FOOD_IDS = [
  'local-com-trang',
  'local-uc-ga',
  'local-trung-ga-luoc',
  'local-pho-bo',
  'local-banh-mi-thit',
  'local-rau-muong-luoc',
  'local-canh-bi-dao-tom',
  'local-chuoi',
  'local-sua-chua-khong-duong',
  'local-khoai-lang-luoc',
  'local-ca-hoi',
  'local-tra-sua-tran-chau',
];

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, { vi: string; en: string }> = {
  'tinh-bot': { vi: 'Tinh bột', en: 'Carbs' },
  dam: { vi: 'Đạm', en: 'Protein' },
  'rau-cu': { vi: 'Rau củ & canh', en: 'Vegetables' },
  'trai-cay': { vi: 'Trái cây', en: 'Fruit' },
  'sua-trung': { vi: 'Sữa & trứng', en: 'Dairy & eggs' },
  'do-uong': { vi: 'Đồ uống', en: 'Drinks' },
  'an-vat': { vi: 'Ăn vặt', en: 'Snacks' },
  'gia-vi': { vi: 'Gia vị & dầu mỡ', en: 'Condiments' },
};