export type KitchenUnit = 'g' | 'ml' | 'tsp' | 'tbsp' | 'cup' | 'bowl' | 'oz';

export interface IngredientDensity {
  id: string;
  labelVi: string;
  labelEn: string;
  /** Gram trên mỗi 1 ml (tỷ trọng thực tế trong bếp). */
  gramsPerMl: number;
}

export const INGREDIENT_DENSITIES: IngredientDensity[] = [
  { id: 'water', labelVi: 'Nước / Sữa tươi / Nước dùng', labelEn: 'Water / Milk / Broth', gramsPerMl: 1.0 },
  { id: 'flour', labelVi: 'Bột mì / Bột năng / Bột bắp', labelEn: 'All-purpose / Tapioca flour', gramsPerMl: 0.53 },
  { id: 'rice', labelVi: 'Gạo tẻ / Gạo nếp (khô)', labelEn: 'Uncooked rice', gramsPerMl: 0.85 },
  { id: 'sugar', labelVi: 'Đường cát trắng / Đường nâu', labelEn: 'Granulated sugar', gramsPerMl: 0.85 },
  { id: 'oil', labelVi: 'Dầu ăn / Dầu ô liu', labelEn: 'Cooking / Olive oil', gramsPerMl: 0.92 },
  { id: 'fish_sauce', labelVi: 'Nước mắm / Nước tương', labelEn: 'Fish sauce / Soy sauce', gramsPerMl: 1.18 },
  { id: 'honey', labelVi: 'Mật ong / Sữa đặc', labelEn: 'Honey / Condensed milk', gramsPerMl: 1.42 },
];

export const KITCHEN_UNIT_LABELS: Record<KitchenUnit, { vi: string; en: string; mlPerUnit?: number; gramsPerUnit?: number }> = {
  g: { vi: 'Gram (g)', en: 'Grams (g)', gramsPerUnit: 1 },
  oz: { vi: 'Ounce (oz)', en: 'Ounces (oz)', gramsPerUnit: 28.3495 },
  ml: { vi: 'Mililít (ml)', en: 'Milliliters (ml)', mlPerUnit: 1 },
  tsp: { vi: 'Muỗng cà phê (5 ml)', en: 'Teaspoon (5 ml)', mlPerUnit: 5 },
  tbsp: { vi: 'Muỗng canh (15 ml)', en: 'Tablespoon (15 ml)', mlPerUnit: 15 },
  bowl: { vi: 'Chén ăn cơm VN (~200 ml)', en: 'VN rice bowl (~200 ml)', mlPerUnit: 200 },
  cup: { vi: 'Cốc đong chuẩn (240 ml)', en: 'US cup (240 ml)', mlPerUnit: 240 },
};

/** Quy đổi định lượng bếp chính xác theo tỷ trọng từng loại nguyên liệu. */
export function convertKitchenMeasure(
  value: number,
  from: KitchenUnit,
  to: KitchenUnit,
  ingredientId = 'water',
): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  if (from === to) return roundMeasure(value);

  const density =
    INGREDIENT_DENSITIES.find((d) => d.id === ingredientId)?.gramsPerMl ?? 1.0;

  const fromMeta = KITCHEN_UNIT_LABELS[from];
  const toMeta = KITCHEN_UNIT_LABELS[to];

  // Đưa về đơn vị trung gian gram
  const grams =
    fromMeta.gramsPerUnit !== undefined
      ? value * fromMeta.gramsPerUnit
      : value * (fromMeta.mlPerUnit ?? 1) * density;

  const result =
    toMeta.gramsPerUnit !== undefined
      ? grams / toMeta.gramsPerUnit
      : grams / density / (toMeta.mlPerUnit ?? 1);

  return roundMeasure(result);
}

function roundMeasure(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isFinite(rounded) ? rounded : null;
}

export function convertTemperature(value: number, from: 'C' | 'F'): {
  celsius: number;
  fahrenheit: number;
  airFryerCelsius: number;
} | null {
  const celsius = from === 'C' ? value : ((value - 32) * 5) / 9;
  const fahrenheit = from === 'F' ? value : (value * 9) / 5 + 32;
  if (!Number.isFinite(celsius) || !Number.isFinite(fahrenheit)) return null;
  // Nồi chiên không dầu luân chuyển khí nóng mạnh hơn lò nướng thường khoảng 15 - 20 độ C.
  const airFryerCelsius = Math.max(80, Math.round((celsius - 20) / 5) * 5);
  return {
    celsius: Math.round(celsius),
    fahrenheit: Math.round(fahrenheit),
    airFryerCelsius,
  };
}

export interface CookingTimerPreset {
  id: string;
  group: 'boil' | 'airfryer' | 'steam';
  nameVi: string;
  nameEn: string;
  detailVi: string;
  detailEn: string;
  minutes: number;
  tempC?: number;
}

export const COOKING_TIMER_PRESETS: CookingTimerPreset[] = [
  { id: 'egg-soft', group: 'boil', nameVi: 'Trứng luộc lòng đào', nameEn: 'Soft-boiled egg', detailVi: 'Thả trứng vào nước sôi nhẹ, ngâm nước lạnh ngay sau khi vớt', detailEn: 'Drop into simmering water, chill immediately in ice water', minutes: 6 },
  { id: 'egg-medium', group: 'boil', nameVi: 'Trứng luộc chín dẻo', nameEn: 'Jammy boiled egg', detailVi: 'Lòng đỏ sệt mịn, phù hợp ăn mì hoặc salad', detailEn: 'Creamy yolk, great for noodles or salads', minutes: 8 },
  { id: 'egg-hard', group: 'boil', nameVi: 'Trứng luộc chín kỹ', nameEn: 'Hard-boiled egg', detailVi: 'Chín đều, không bị viền xám quanh lòng đỏ', detailEn: 'Firm yolk without grey ring', minutes: 11 },
  { id: 'pork-boil', group: 'boil', nameVi: 'Luộc thịt ba chỉ (500g)', nameEn: 'Boiled pork belly (500g)', detailVi: 'Lửa vừa kèm hành tím đập dập, xăm đũa không ra nước hồng', detailEn: 'Medium simmer with shallots until juices run clear', minutes: 22 },
  { id: 'chicken-breast', group: 'boil', nameVi: 'Luộc ức gà mềm mọng', nameEn: 'Poached chicken breast', detailVi: 'Đun sôi 2 phút rồi hạ lửa nhỏ liu riu, tắt bếp ủ thêm 5 phút', detailEn: 'Simmer gently, then rest covered 5 mins', minutes: 15 },
  { id: 'fish-steam', group: 'steam', nameVi: 'Hấp cá nguyên con (~700g)', nameEn: 'Steamed whole fish (~700g)', detailVi: 'Đun nước thật sôi trước khi cho cá vào xửng cùng gừng sả', detailEn: 'Steam over boiling water with ginger and scallion', minutes: 14 },
  { id: 'sticky-rice', group: 'steam', nameVi: 'Đồ xôi nếp đã ngâm', nameEn: 'Steamed soaked sticky rice', detailVi: 'Tạo vài lỗ thoát hơi giữa xửng để hạt nếp chín đều', detailEn: 'Poke steam vents so glutinous rice cooks evenly', minutes: 30 },
  { id: 'af-wings', group: 'airfryer', nameVi: 'Nồi chiên: Cánh gà da giòn', nameEn: 'Air fryer: Crispy chicken wings', detailVi: '180°C, lật mặt giữa giờ để vàng đều hai bên', detailEn: '180°C, flip halfway for even crisping', minutes: 18, tempC: 180 },
  { id: 'af-salmon', group: 'airfryer', nameVi: 'Nồi chiên: Cá hồi phi lê', nameEn: 'Air fryer: Salmon fillet', detailVi: '180°C, không cần lật, mặt trên xém nhẹ bên trong ẩm', detailEn: '180°C, no flip needed for tender center', minutes: 12, tempC: 180 },
  { id: 'af-sweet-potato', group: 'airfryer', nameVi: 'Nồi chiên: Khoai lang mật', nameEn: 'Air fryer: Honey sweet potato', detailVi: '190°C, chọn củ cỡ vừa, trở mặt ở phút thứ 15', detailEn: '190°C, medium tubers, turn at 15 mins', minutes: 25, tempC: 190 },
  { id: 'af-tofu', group: 'airfryer', nameVi: 'Nồi chiên: Đậu hũ giòn rụm', nameEn: 'Air fryer: Crispy tofu cubes', detailVi: '190°C, xịt lớp dầu mỏng và lắc giỏ ở phút thứ 8', detailEn: '190°C, light oil mist, shake at 8 mins', minutes: 14, tempC: 190 },
];

export interface SpiceSubstitution {
  missingVi: string;
  missingEn: string;
  substituteVi: string;
  substituteEn: string;
  ratioVi: string;
  ratioEn: string;
}

export const SPICE_SUBSTITUTIONS: SpiceSubstitution[] = [
  { missingVi: 'Giấm gạo', missingEn: 'Rice vinegar', substituteVi: 'Nước cốt chanh tươi hoặc giấm táo', substituteEn: 'Fresh lime juice or apple cider vinegar', ratioVi: 'Tỷ lệ 1:1 (giảm nhẹ đường nếu dùng giấm táo)', ratioEn: '1:1 ratio' },
  { missingVi: 'Bột năng / bột bắp', missingEn: 'Tapioca / corn starch', substituteVi: 'Bột mì đa dụng', substituteEn: 'All-purpose flour', ratioVi: 'Dùng gấp đôi lượng bột năng, khuấy tan với nước lạnh', ratioEn: 'Use 2x amount, whisk in cold water' },
  { missingVi: 'Nước mắm (khi ăn chay)', missingEn: 'Fish sauce (plant-based)', substituteVi: 'Nước tương + chút muối + nước dứa/nấm', substituteEn: 'Soy sauce + pinch of salt + mushroom broth', ratioVi: '1 muỗng canh nước tương thay 1 muỗng nước mắm', ratioEn: '1:1 soy sauce + umami pinch' },
  { missingVi: 'Rượu nấu ăn (Mirin / rượu trắng)', missingEn: 'Cooking wine / Mirin', substituteVi: 'Gừng giã + nước cốt chanh hoặc giấm gạo pha chút đường', substituteEn: 'Ginger + splash of rice vinegar & pinch of sugar', ratioVi: '1 muỗng canh hỗn hợp thay 1 muỗng rượu', ratioEn: '1:1 replacement' },
  { missingVi: 'Đường thốt nốt / đường nâu', missingEn: 'Palm / brown sugar', substituteVi: 'Đường cát trắng + 1 ít mật ong hoặc nước màu', substituteEn: 'White sugar + touch of honey or caramel sauce', ratioVi: '1:1 về độ ngọt', ratioEn: '1:1 sweetness' },
  { missingVi: 'Sữa tươi không đường', missingEn: 'Unsweetened milk', substituteVi: 'Sữa đậu nành không đường hoặc nước cốt dừa pha loãng', substituteEn: 'Unsweetened soy milk or diluted coconut milk', ratioVi: '1:1 cho món hầm, cà ri hoặc làm bánh', ratioEn: '1:1 for curries and baking' },
];

export interface StorageTip {
  source?: string;
  itemVi: string;
  itemEn: string;
  fridgeVi: string;
  fridgeEn: string;
  freezerVi: string;
  freezerEn: string;
  tipVi: string;
  tipEn: string;
}

export const STORAGE_GUIDES: StorageTip[] = [
  { itemVi: 'Rau lá xanh (rau muống, cải, xà lách)', itemEn: 'Leafy greens', fridgeVi: '3 - 5 ngày', fridgeEn: '3 - 5 days', freezerVi: 'Không nên', freezerEn: 'Not advised', tipVi: 'Nhặt sạch lá úa, để ráo khô rồi lót giấy ăn trong hộp kín.', tipEn: 'Pat dry and line an airtight box with paper towels.' },
  { itemVi: 'Thịt heo / thịt bò tươi', itemEn: 'Fresh pork / beef', fridgeVi: '2 - 3 ngày (0 - 4°C)', fridgeEn: '2 - 3 days', freezerVi: '2 - 3 tháng', freezerEn: '2 - 3 months', tipVi: 'Chia sẵn thành từng phần 1 bữa trước khi cấp đông để không rã đông lại.', tipEn: 'Portion per meal before freezing so you thaw only what is needed.' },
  { itemVi: 'Cá & hải sản tươi', itemEn: 'Fresh fish & seafood', fridgeVi: '1 - 2 ngày', fridgeEn: '1 - 2 days', freezerVi: '1 - 2 tháng', freezerEn: '1 - 2 months', tipVi: 'Làm sạch ruột, thấm khô và bọc kín 2 lớp tránh ám mùi tủ.', tipEn: 'Gut, pat dry, and double-wrap to prevent odor transfer.' },
  { itemVi: 'Hành lá, rau mùi, ngò gai', itemEn: 'Scallions & fresh herbs', fridgeVi: '7 - 10 ngày', fridgeEn: '7 - 10 days', freezerVi: '1 tháng (cắt nhỏ)', freezerEn: '1 month (chopped)', tipVi: 'Cắm gốc vào ly nước nông hoặc cắt nhỏ trữ đông cho món canh.', tipEn: 'Stand stems in shallow water or freeze chopped for soups.' },
  { itemVi: 'Đậu hũ tươi', itemEn: 'Fresh tofu', fridgeVi: '3 - 4 ngày', fridgeEn: '3 - 4 days', freezerVi: '1 tháng (dai xốp)', freezerEn: '1 month (chewy)', tipVi: 'Ngâm ngập nước sạch trong hộp kín, thay nước mỗi ngày.', tipEn: 'Submerge in clean water and change daily.' },
  {
    itemVi: 'Cơm đã nấu', itemEn: 'Cooked rice',
    fridgeVi: '≤ 4°C, dùng trong 24 giờ', fridgeEn: '≤ 4°C, use within 24 hours',
    freezerVi: 'Cấp đông sớm nếu để lâu hơn', freezerEn: 'Freeze promptly for longer storage',
    tipVi: 'Chia cơm thành phần nhỏ trong hộp nông, làm lạnh nhanh và cất tủ trong vòng 1 giờ. Không để nguội trong nồi. Đậy kín khi lạnh. Chỉ hâm một lần cho nóng đều đến tận giữa. Bỏ cơm bảo quản sai cách vì hâm lại có thể không loại được độc tố.',
    tipEn: 'Divide into shallow portions, cool quickly and refrigerate within one hour. Do not leave in the cooker. Cover when chilled. Reheat only once until steaming throughout. Discard improperly stored rice as toxins can survive reheating.',
    source: 'https://www.food.gov.uk/sites/default/files/media/document/sfbb-chinese-05-cooking-04-rice_0.pdf',
  },
  {
    itemVi: 'Món kho đã nấu', itemEn: 'Cooked braised dishes',
    fridgeVi: '≤ 4°C, dùng trong 48 giờ', fridgeEn: '≤ 4°C, use within 48 hours',
    freezerVi: 'Cấp đông sớm nếu để lâu hơn', freezerEn: 'Freeze promptly for longer storage',
    tipVi: 'Chia vào hộp nông, đậy kín và cất tủ sớm. Bỏ nếu để ngoài quá 2 giờ, hoặc quá 1 giờ khi trời trên 32°C. Hâm một lần đến ít nhất 74°C ở tâm món ăn.',
    tipEn: 'Divide into shallow covered containers and chill promptly. Discard after more than 2 hours out, or 1 hour above 32°C. Reheat once to at least 74°C throughout.',
    source: 'https://ask.fsis.usda.gov/article/How-do-I-handle-leftovers-safely/',
  },
];
