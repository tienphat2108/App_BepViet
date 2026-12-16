import type { FoodCategory, FoodItem, FoodLogEntry, MacroTargets } from '../types';
import { foldVi } from '../services/foodApi';

export type FoodAdvisoryLevel = 'limit' | 'caution';

export type FoodAdvisoryTag =
  | 'alcohol'
  | 'energy_drink'
  | 'sugary_drink'
  | 'instant_noodle'
  | 'fast_food'
  | 'high_sugar'
  | 'caffeine'
  | 'high_sodium'
  | 'high_cholesterol'
  | 'high_fat'
  | 'high_calorie';

export interface FoodHealthAdvisory {
  level: FoodAdvisoryLevel;
  tag: FoodAdvisoryTag;
  badgeVi: string;
  badgeEn: string;
  titleVi: string;
  titleEn: string;
  adviceVi: string;
  adviceEn: string;
  /** Ngưỡng khuyến nghị tham khảo cho 1 ngày (theo gram/ml hoặc số phần). */
  dailyCapAmount?: number;
  dailyCapUnit?: 'g' | 'ml' | 'serving';
}

export interface IntakeWarning {
  id: string;
  level: FoodAdvisoryLevel;
  textVi: string;
  textEn: string;
}

type FoodLike = {
  id?: string;
  foodId?: string;
  name: string;
  nameEn?: string;
  brand?: string;
  category?: FoodCategory;
  basis?: '100g' | 'serving';
  unit?: 'g' | 'serving';
  amount?: number;
  calories: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
  servingGrams?: number;
};

const ALCOHOL_RE = /\b(bia|ruou|beer|wine|vodka|whisky|whiskey|rum|gin|soju|sake|cider|cocktail|lager|ale|strongbow|heineken|tiger|saigon special|budweiser|corona|saporo|sapporo|333)\b/;
const COOKED_DISH_RE = /\b(ham|kho|sot|xao|nuong|ap chao|hap|canh|sup|soup|stew|braised|roast|roasted|curry|ca ri|nom|goi)\b/;
const ENERGY_DRINK_RE = /\b(red bull|redbull|monster|sting|number 1|number one|wake up 247|warrior|rockstar|tang luc|energy drink)\b/;
const SUGARY_DRINK_RE = /\b(coca|coke|pepsi|sprite|fanta|7up|mirinda|mountain dew|schweppes|soda|cola|nuoc ngot|tra sua|bubble tea|boba|revive|c2|tra xanh khong do|tra dao|tra tac|dr thanh|juice drink|soft drink|soda chanh|nuoc tang luc|nuoc giai khat)\b/;
const ZERO_SUGAR_RE = /\b(khong duong|zero sugar|sugar free|no sugar|unsweetened|khong calo|diet|khong beo)\b/;
const INSTANT_NOODLE_RE = /\b(hao hao|omachi|kokomi|indomie|samyang|shin ramyun|mi goi|mi tom|mi ly|mi an lien|instant noodle|stir fried noodle|cup noodle|pho goi|hu tieu goi)\b/;
const PACKAGED_RAMEN_RE = /\b(ramen|ramyun)\b/;
const FAST_FOOD_RE = /\b(ga ran|khoai tay chien|nem ran|cha gio|dau hu chien|dau hu ran|burger|hamburger|pizza|hot dog|hotdog|xuc xich|lap xuong|bacon|thit xong khoi|kabanos|nugget|fried chicken|french fries|frites|chips|snack khoai|potato chip|potato biscuit|corn dog|fried spring roll)\b/;
const CANDY_SWEETS_RE = /\b(keo|candy|chocolate|socola|choco|oreo|lindor|hershey|nutella|banh quy|cookie|biscuit|wafer|banh ngot|banh kem|donut|brownie|ice cream|kem tuoi|sua dac|condensed milk|duong cat|granulated sugar|sugar|che dau|che buoi|banh flan|caramel custard|marshmallow|gummy|syrup|siro|chocapic|froyo|spread cocoa)\b/;
const SWEET_CAKE_RE = /\b(cake|cupcake|cheesecake|tiramisu|pastry)\b/;
const SAVORY_CAKE_RE = /\b(fish cake|rice cake|banh chung|cha ca|banh bao|banh xeo|banh cuon)\b/;
const CAFFEINE_RE = /\b(ca phe|coffee|espresso|americano|cappuccino|latte|macchiato|bac xiu|trung nguyen|g7|nescafe|matcha)\b/;
const CONDIMENT_SALT_RE = /\b(nuoc mam|tuong ot|tuong den|xi dau|nuoc tuong|mam tom|mam nem|mam ruoc|fish sauce|chili sauce|soy sauce|hot jang|gochujang|sriracha|ketchup|bbq sauce|oyster sauce|dau hao|sot cham|muoi tom|muoi ot)\b/;
const HIGH_SODIUM_FOOD_RE = /\b(thit kho tau|ca kho to|gio lua|cha lua|cha ca|processed cheese|pho mai lat|banh mi thit|suon nuong|dua muoi|kim chi|kimchi|ca muoi|kho quet|thit hop|spam|ca hop)\b/;
const CHOLESTEROL_FOOD_RE = /\b(trung vit lon|balut|noi tang|long heo|gan heo|gan ga|oc heo|tiet canh)\b/;
const NUTS_SEEDS_RE = /\b(hanh nhan|oc cho|dau phong|hat dieu|macca|macadamia|hat de|almond|walnut|peanut|cashew|pistachio|hazelnut)\b/;
const PURE_FAT_RE = /\b(dau an|bo lat|mayonnaise|mayo|cooking oil|vegetable oil|olive oil|butter|margarine|mo heo|creme de coco|nuoc cot dua|coconut cream|whipping cream)\b/;
const HONEY_RE = /\b(mat ong|honey)\b/;
const MODERATE_SWEET_RE = /\b(sua chua co duong|sweetened yogurt|milo|ovaltine|sinh to bo|sua co duong|sua tuoi co duong|banh chung|xoi man)\b/;

function normalizeText(food: FoodLike): string {
  return foldVi(`${food.name || ''} ${food.nameEn || ''} ${food.brand || ''}`);
}

/**
 * Đánh giá rủi ro dinh dưỡng nếu ăn/uống quá nhiều cho bất kỳ thực phẩm nào
 * (Món Việt, thực phẩm đóng gói Open Food Facts, hoặc công thức trong app).
 * Trả về `null` cho thực phẩm lành mạnh/bình thường không cần cảnh báo.
 */
export function getFoodHealthAdvisory(food: FoodLike): FoodHealthAdvisory | null {
  const text = normalizeText(food);
  const isPer100 = food.basis ? food.basis === '100g' : food.unit ? food.unit === 'g' : true;
  // Quy về chuẩn 100g hoặc 1 phần khi nhận FoodLogEntry đã nhân khẩu phần.
  const normScale =
    !food.basis && food.unit && food.amount && food.amount > 0
      ? food.unit === 'g'
        ? 100 / food.amount
        : 1 / food.amount
      : 1;
  const carbs = (food.carbs ?? 0) * normScale;
  const fat = (food.fat ?? 0) * normScale;
  const fiber = (food.fiber ?? 0) * normScale;
  const kcal = (food.calories ?? 0) * normScale;
  const isZeroSugar = ZERO_SUGAR_RE.test(text);

  // 1. Đồ uống có cồn (tránh gắn nhầm món nấu hầm/sốt có dùng rượu làm gia vị)
  if (
    ALCOHOL_RE.test(text) &&
    !/\b(khong con|0%|non alcoholic|alcohol free)\b/.test(text) &&
    (food.category === 'do-uong' || (isPer100 && !COOKED_DISH_RE.test(text)))
  ) {
    return {
      level: 'limit',
      tag: 'alcohol',
      badgeVi: 'Có cồn',
      badgeEn: 'Alcohol',
      titleVi: 'Hạn chế đồ uống có cồn',
      titleEn: 'Limit alcoholic drinks',
      adviceVi: 'Cồn gây áp lực cho gan và nạp nhiều calo rỗng. Không uống quá 1 lon bia (330ml) hoặc 1 ly rượu vang (150ml)/ngày và tránh uống hằng ngày.',
      adviceEn: 'Alcohol strains the liver and adds empty calories. Stay within 1 beer (330ml) or 1 glass of wine (150ml) per day, and avoid daily drinking.',
      dailyCapAmount: text.includes('vang') || text.includes('wine') ? 150 : 330,
      dailyCapUnit: 'ml',
    };
  }

  // 2. Nước tăng lực
  if (ENERGY_DRINK_RE.test(text)) {
    return {
      level: 'limit',
      tag: 'energy_drink',
      badgeVi: 'Tăng lực',
      badgeEn: 'Energy drink',
      titleVi: 'Không uống quá nhiều nước tăng lực',
      titleEn: 'Do not overconsume energy drinks',
      adviceVi: 'Chứa caffeine và chất kích thích cao, dễ gây tim đập nhanh, mất ngủ. Không uống quá 1 lon (250-330ml)/ngày, tránh uống buổi tối hoặc lúc đói.',
      adviceEn: 'High in caffeine and stimulants, which can trigger palpitations and poor sleep. Limit to 1 can (250-330ml)/day and avoid in the evening.',
      dailyCapAmount: 330,
      dailyCapUnit: 'ml',
    };
  }

  // 3. Nước ngọt có gas, trà sữa, nước đóng chai nhiều đường
  const isSugaryDrink =
    (SUGARY_DRINK_RE.test(text) && !isZeroSugar) ||
    (food.category === 'do-uong' &&
      isPer100 &&
      carbs >= 8 &&
      !isZeroSugar &&
      !CAFFEINE_RE.test(text) &&
      !/\b(nuoc cam|nuoc ep|orange juice|nuoc dua|coconut water|sinh to)\b/.test(text));
  if (isSugaryDrink) {
    return {
      level: 'limit',
      tag: 'sugary_drink',
      badgeVi: 'Nhiều đường',
      badgeEn: 'Sugary drink',
      titleVi: 'Hạn chế nước ngọt và đồ uống nhiều đường',
      titleEn: 'Limit sugary drinks',
      adviceVi: 'Đường lỏng hấp thu rất nhanh, dễ gây tăng cân, gan nhiễm mỡ và tăng đường huyết. Nên giới hạn tối đa 1 lon/ly nhỏ (≤ 330ml) và ưu tiên nước lọc.',
      adviceEn: 'Liquid sugar spikes blood glucose and promotes weight gain. Keep to at most 1 small can/cup (≤ 330ml) and prefer plain water.',
      dailyCapAmount: 330,
      dailyCapUnit: 'ml',
    };
  }

  // Nước ngọt không đường (zero/diet soda) vẫn nên uống điều độ (axit, gas)
  if (SUGARY_DRINK_RE.test(text) && isZeroSugar && food.category === 'do-uong') {
    return {
      level: 'caution',
      tag: 'sugary_drink',
      badgeVi: 'Có gas',
      badgeEn: 'Diet soda',
      titleVi: 'Uống điều độ nước ngọt không đường',
      titleEn: 'Moderate zero-sugar sodas',
      adviceVi: 'Ít calo nhưng vẫn có axit và chất tạo ngọt nhân tạo, không nên thay thế nước lọc hằng ngày.',
      adviceEn: 'Low calorie, but still acidic with artificial sweeteners. Do not use it to replace daily drinking water.',
      dailyCapAmount: 350,
      dailyCapUnit: 'ml',
    };
  }

  // 4. Mì ăn liền / mì gói (chỉ gắn cho mì gói đóng gói, không gắn nhầm mì ramen nấu tươi)
  if (INSTANT_NOODLE_RE.test(text) || (isPer100 && PACKAGED_RAMEN_RE.test(text))) {
    return {
      level: 'limit',
      tag: 'instant_noodle',
      badgeVi: 'Mì ăn liền',
      badgeEn: 'Instant noodles',
      titleVi: 'Không nên ăn mì gói thường xuyên',
      titleEn: 'Limit instant noodles',
      adviceVi: 'Mì ăn liền rất nhiều muối (natri), dầu chiên và ít chất xơ. Chỉ nên ăn tối đa 1 gói/lần (1-2 gói/tuần), giảm bớt gói gia vị và thêm rau xanh, trứng.',
      adviceEn: 'High in sodium and fried oil with low fiber. Keep to 1 pack at a time (1-2/week), use less seasoning packet, and add vegetables and egg.',
      dailyCapAmount: 100,
      dailyCapUnit: 'g',
    };
  }

  // 5. Thức ăn nhanh, đồ chiên ngập dầu, thịt chế biến sẵn
  if (FAST_FOOD_RE.test(text)) {
    return {
      level: 'limit',
      tag: 'fast_food',
      badgeVi: 'Đồ chiên',
      badgeEn: 'Fried / fast',
      titleVi: 'Hạn chế thức ăn nhanh và đồ chiên rán',
      titleEn: 'Limit fast & deep-fried food',
      adviceVi: 'Giàu chất béo bão hòa, calo và muối - ăn thường xuyên dễ tăng mỡ máu và thừa cân. Nên ăn khẩu phần nhỏ (≤ 120-150g) kèm nhiều rau tươi.',
      adviceEn: 'High in saturated fat, calories, and sodium. Keep portions modest (≤ 120-150g) and pair with fresh vegetables.',
      dailyCapAmount: isPer100 ? 150 : 1,
      dailyCapUnit: isPer100 ? 'g' : 'serving',
    };
  }

  // 6. Bánh kẹo, đường tinh luyện, sữa đặc, đồ ngọt siêu chế biến
  const isSweetCake = SWEET_CAKE_RE.test(text) && !SAVORY_CAKE_RE.test(text);
  if (
    ((CANDY_SWEETS_RE.test(text) || isSweetCake) && !isZeroSugar) ||
    (food.category === 'an-vat' && isPer100 && carbs >= 45 && kcal >= 350 && !NUTS_SEEDS_RE.test(text) && !isZeroSugar)
  ) {
    return {
      level: 'limit',
      tag: 'high_sugar',
      badgeVi: 'Đồ ngọt',
      badgeEn: 'High sugar',
      titleVi: 'Ăn ít đồ ngọt và đường tinh luyện',
      titleEn: 'Keep sweets & refined sugar small',
      adviceVi: 'WHO khuyến nghị giữ đường tự do dưới 25g/ngày để giảm nguy cơ béo phì và tiểu đường. Chỉ nên dùng một phần nhỏ sau bữa chính.',
      adviceEn: 'WHO advises keeping free sugars under 25g/day. Enjoy only a small portion rather than frequent snacking.',
      dailyCapAmount: isPer100 ? 50 : 1,
      dailyCapUnit: isPer100 ? 'g' : 'serving',
    };
  }

  // 7. Trứng vịt lộn / nội tạng (cholesterol cao)
  if (CHOLESTEROL_FOOD_RE.test(text)) {
    return {
      level: 'caution',
      tag: 'high_cholesterol',
      badgeVi: 'Cholesterol',
      badgeEn: 'High cholesterol',
      titleVi: 'Ăn vừa phải thực phẩm giàu cholesterol',
      titleEn: 'Moderate high-cholesterol foods',
      adviceVi: 'Giàu đạm nhưng cholesterol cao. Người trưởng thành chỉ nên ăn 1-2 quả/tuần; người mỡ máu hoặc huyết áp cao nên hạn chế hơn.',
      adviceEn: 'Nutrient-dense but high in cholesterol. Stick to 1-2 pieces/week, and less if managing blood lipids or hypertension.',
      dailyCapAmount: 140,
      dailyCapUnit: 'g',
    };
  }

  // 8. Đồ uống chứa caffeine (cà phê, matcha)
  if (CAFFEINE_RE.test(text)) {
    return {
      level: 'caution',
      tag: 'caffeine',
      badgeVi: 'Caffeine',
      badgeEn: 'Caffeine',
      titleVi: 'Không uống quá nhiều caffeine',
      titleEn: 'Watch daily caffeine intake',
      adviceVi: 'Uống quá nhiều dễ gây bồn chồn, tăng nhịp tim và khó ngủ. Khuyến nghị tối đa 1-2 ly/ngày (≤ 400ml cà phê pha) và tránh uống sau 15h.',
      adviceEn: 'Too much caffeine can cause jitters and poor sleep. Keep to 1-2 cups/day (≤ 400ml) and avoid after 3 PM.',
      dailyCapAmount: 400,
      dailyCapUnit: 'ml',
    };
  }

  // 9. Gia vị / nước chấm mặn hoặc cay ngọt (chỉ khi bản thân là gia vị/đồ chấm, không phải món xào/canh)
  if (CONDIMENT_SALT_RE.test(text) && (food.category === 'gia-vi' || (isPer100 && !COOKED_DISH_RE.test(text)))) {
    return {
      level: 'caution',
      tag: 'high_sodium',
      badgeVi: 'Nhiều muối',
      badgeEn: 'High sodium',
      titleVi: 'Dùng lượng vừa đủ nước chấm & gia vị',
      titleEn: 'Use sauces & condiments sparingly',
      adviceVi: 'Nước chấm và sốt công nghiệp thường chứa nhiều natri hoặc đường. Chỉ nên dùng 1-2 muỗng (15-30g) để không vượt ngưỡng 5g muối/ngày.',
      adviceEn: 'Sauces pack concentrated sodium or sugar. Stick to 1-2 tbsp (15-30g) to stay within the 5g/day salt guideline.',
      dailyCapAmount: 30,
      dailyCapUnit: 'g',
    };
  }

  // 10. Món ăn thường ngày nhưng nhiều muối/béo (thịt kho, giò chả, phô mai lát, bánh mì thịt...)
  if (HIGH_SODIUM_FOOD_RE.test(text)) {
    return {
      level: 'caution',
      tag: 'high_sodium',
      badgeVi: 'Muối / béo',
      badgeEn: 'Salty / rich',
      titleVi: 'Ăn vừa phải món đậm muối hoặc nhiều béo',
      titleEn: 'Enjoy salty or rich dishes in moderation',
      adviceVi: 'Món quen thuộc nhưng chứa khá nhiều muối hoặc chất béo bão hòa. Nên giữ khẩu phần vừa phải và ăn kèm nhiều rau xanh, canh nhạt.',
      adviceEn: 'A familiar favorite, but higher in sodium or saturated fat. Keep portions moderate and pair with plain greens.',
      dailyCapAmount: isPer100 ? 180 : 1,
      dailyCapUnit: isPer100 ? 'g' : 'serving',
    };
  }

  // 11. Dầu ăn, bơ, mayonnaise, nước cốt dừa đặc (chỉ khi là chất béo nguyên chất/đóng gói)
  if (PURE_FAT_RE.test(text) && isPer100 && (food.category === 'gia-vi' || fat >= 18)) {
    return {
      level: 'caution',
      tag: 'high_fat',
      badgeVi: 'Giàu béo',
      badgeEn: 'High fat',
      titleVi: 'Đong lượng nhỏ dầu mỡ & sốt béo',
      titleEn: 'Measure oils, butter & creamy sauces',
      adviceVi: 'Mật độ năng lượng rất cao (tới 700-900 kcal/100g). Chỉ nên dùng 1-2 muỗng canh/bữa để kiểm soát calo và mỡ máu.',
      adviceEn: 'Very calorie-dense (up to 700-900 kcal/100g). Measure 1-2 tablespoons to keep calories and blood lipids in check.',
      dailyCapAmount: 30,
      dailyCapUnit: 'g',
    };
  }

  // 12. Các loại hạt (tốt cho tim mạch nhưng mật độ calo rất cao; không gắn nhầm sữa hạt/món canh có rắc đậu phộng)
  if (NUTS_SEEDS_RE.test(text) && isPer100 && kcal >= 450) {
    return {
      level: 'caution',
      tag: 'high_calorie',
      badgeVi: 'Calo cao',
      badgeEn: 'Calorie dense',
      titleVi: 'Tốt nhưng nên ăn đúng 1 nắm nhỏ/ngày',
      titleEn: 'Healthy fats, but keep to a small handful',
      adviceVi: 'Hạt giàu chất béo tốt và chất xơ nhưng rất nhiều calo (~600 kcal/100g). Khẩu phần lý tưởng là khoảng 25-30g (1 nắm tay)/ngày.',
      adviceEn: 'Rich in healthy fats and fiber, yet ~600 kcal/100g. Aim for one small handful (25-30g) per day.',
      dailyCapAmount: 45,
      dailyCapUnit: 'g',
    };
  }

  // 13. Mật ong nguyên chất
  if (HONEY_RE.test(text) && isPer100 && !COOKED_DISH_RE.test(text)) {
    return {
      level: 'caution',
      tag: 'high_sugar',
      badgeVi: 'Mật ong',
      badgeEn: 'Honey',
      titleVi: 'Dùng mật ong lượng nhỏ (không cho trẻ < 1 tuổi)',
      titleEn: 'Use honey sparingly (not for infants < 1 yr)',
      adviceVi: 'Dù tự nhiên, mật ong vẫn chứa > 80% đường. Chỉ nên dùng 1-2 muỗng/ngày và tuyệt đối không dùng cho trẻ dưới 12 tháng tuổi.',
      adviceEn: 'Still > 80% sugar despite being natural. Limit to 1-2 tbsp/day and never give to infants under 12 months.',
      dailyCapAmount: 30,
      dailyCapUnit: 'g',
    };
  }

  // 14. Đồ uống/món có đường bổ sung hoặc tinh bột đặc (sữa chua có đường, Milo, sinh tố bơ, bánh chưng, xôi mặn)
  if (MODERATE_SWEET_RE.test(text)) {
    const isDenseStarch = /\b(banh chung|xoi man)\b/.test(text);
    return {
      level: 'caution',
      tag: 'high_sugar',
      badgeVi: isDenseStarch ? 'Tinh bột cao' : 'Có đường',
      badgeEn: isDenseStarch ? 'Dense starch' : 'Added sugar',
      titleVi: 'Nên dùng khẩu phần vừa phải',
      titleEn: 'Keep portions moderate',
      adviceVi: 'Chứa đường bổ sung hoặc mật độ tinh bột/chất béo cao. Nên giữ ở mức 1 khẩu phần nhỏ và tránh dùng nhiều lần trong ngày.',
      adviceEn: 'Contains added sugar or dense starch/fat. Stick to 1 modest serving and balance the rest of the day.',
      dailyCapAmount: isPer100 ? 250 : 1,
      dailyCapUnit: isPer100 ? 'g' : 'serving',
    };
  }

  // 15. Rà soát dinh dưỡng tổng quát cho mọi thực phẩm đóng gói / món trong app chưa khớp từ khóa
  if (isPer100) {
    if (fat >= 25 && kcal >= 350 && !NUTS_SEEDS_RE.test(text)) {
      return {
        level: 'caution',
        tag: 'high_fat',
        badgeVi: 'Giàu béo',
        badgeEn: 'High fat',
        titleVi: 'Mật độ chất béo và calo cao',
        titleEn: 'High fat & calorie density',
        adviceVi: `Sản phẩm có ${Math.round(fat)}g chất béo và ${Math.round(kcal)} kcal mỗi 100g. Nên dùng phần nhỏ để tránh dư năng lượng.`,
        adviceEn: `Contains ${Math.round(fat)}g fat and ${Math.round(kcal)} kcal per 100g. Keep portions small to avoid excess calories.`,
        dailyCapAmount: 80,
        dailyCapUnit: 'g',
      };
    }
    if (food.category === 'an-vat' && kcal >= 400 && fiber < 4 && !isZeroSugar) {
      return {
        level: 'caution',
        tag: 'high_calorie',
        badgeVi: 'Calo cao',
        badgeEn: 'High kcal',
        titleVi: 'Đồ ăn vặt nhiều năng lượng, ít xơ',
        titleEn: 'Calorie-dense, low-fiber snack',
        adviceVi: `Chứa ${Math.round(kcal)} kcal/100g nhưng ít chất xơ. Nên ăn khẩu phần nhỏ (≤ 40-50g) để tránh nạp calo rỗng.`,
        adviceEn: `Packs ${Math.round(kcal)} kcal/100g with little fiber. Keep to a small snack portion (≤ 40-50g).`,
        dailyCapAmount: 50,
        dailyCapUnit: 'g',
      };
    }
  } else {
    // Món nấu trong app tính theo 1 phần ăn (`basis === 'serving'`)
    if (kcal >= 700 || fat >= 32) {
      return {
        level: 'caution',
        tag: 'high_calorie',
        badgeVi: 'Calo cao',
        badgeEn: 'Rich serving',
        titleVi: 'Món ăn có năng lượng hoặc chất béo khá cao',
        titleEn: 'Higher-calorie or richer dish',
        adviceVi: `Mỗi phần cung cấp ${Math.round(kcal)} kcal (${Math.round(fat)}g chất béo). Nên ăn kèm nhiều rau xanh và hạn chế ăn quá 1 phần/bữa.`,
        adviceEn: `Provides ${Math.round(kcal)} kcal (${Math.round(fat)}g fat) per serving. Pair with extra greens and stick to 1 serving.`,
        dailyCapAmount: 1,
        dailyCapUnit: 'serving',
      };
    }
  }

  return null;
}

/**
 * Cảnh báo động theo đúng số lượng người dùng đang chọn trước khi bấm "Thêm vào nhật ký".
 */
export function getPortionIntakeWarnings(params: {
  food: FoodItem;
  amount: number;
  previewCalories: number;
  todaySummaryCalories: number;
  targetCalories: number;
  todayEntries: FoodLogEntry[];
}): IntakeWarning[] {
  const { food, amount, previewCalories, todaySummaryCalories, targetCalories, todayEntries } = params;
  if (!(amount > 0)) return [];

  const warnings: IntakeWarning[] = [];
  const advisory = getFoodHealthAdvisory(food);

  // 1. Vượt ngưỡng khuyến nghị riêng của món đó (cộng dồn lượng đã ăn cùng món/nhóm trong ngày)
  if (advisory?.dailyCapAmount) {
    const sameTagAmount = todayEntries.reduce((sum, entry) => {
      const entryAdv = getFoodHealthAdvisory(entry);
      if (entryAdv?.tag === advisory.tag) {
        return sum + entry.amount;
      }
      return sum;
    }, 0);
    const projectedAmount = sameTagAmount + amount;

    if (projectedAmount > advisory.dailyCapAmount) {
      const unitLabel =
        advisory.dailyCapUnit === 'ml'
          ? 'ml'
          : advisory.dailyCapUnit === 'serving'
            ? 'phần'
            : 'g';
      const unitLabelEn =
        advisory.dailyCapUnit === 'ml'
          ? 'ml'
          : advisory.dailyCapUnit === 'serving'
            ? 'serving(s)'
            : 'g';
      const capText = `${advisory.dailyCapAmount} ${unitLabel}`;
      const capTextEn = `${advisory.dailyCapAmount} ${unitLabelEn}`;

      warnings.push({
        id: `cap-${advisory.tag}`,
        level: advisory.level,
        textVi:
          sameTagAmount > 0
            ? `Cộng thêm lần này, lượng nhóm "${advisory.badgeVi}" hôm nay đạt ${Math.round(projectedAmount)} ${unitLabel} (vượt mức khuyến nghị ${capText}/ngày). Nên giảm bớt lượng dùng.`
            : `Khẩu phần ${Math.round(amount)} ${unitLabel} vượt mức khuyến nghị cho nhóm "${advisory.badgeVi}" (≤ ${capText}/ngày). Bạn nên giảm lượng lại.`,
        textEn:
          sameTagAmount > 0
            ? `With this serving, today's "${advisory.badgeEn}" intake reaches ${Math.round(projectedAmount)} ${unitLabelEn} (over the ${capTextEn}/day guideline). Consider cutting back.`
            : `This ${Math.round(amount)} ${unitLabelEn} portion exceeds the "${advisory.badgeEn}" guideline (≤ ${capTextEn}/day). Consider a smaller portion.`,
      });
    }
  }

  // 2. Một lần ăn chiếm quá nhiều calo ngày hoặc đẩy tổng calo ngày vượt mục tiêu
  if (targetCalories > 0) {
    const share = previewCalories / targetCalories;
    const projectedTotal = todaySummaryCalories + previewCalories;
    if (share >= 0.45 && previewCalories >= 500) {
      warnings.push({
        id: 'large-single-meal',
        level: 'caution',
        textVi: `Riêng lần ghi này đã chiếm ${Math.round(share * 100)}% tổng calo cả ngày (${previewCalories} kcal). Hãy cân nhắc chia nhỏ khẩu phần.`,
        textEn: `This single item accounts for ${Math.round(share * 100)}% of your daily calorie target (${previewCalories} kcal). Consider a smaller portion.`,
      });
    } else if (projectedTotal > targetCalories * 1.05 && todaySummaryCalories <= targetCalories) {
      const overBy = Math.round(projectedTotal - targetCalories);
      warnings.push({
        id: 'exceeds-daily-target',
        level: 'caution',
        textVi: `Thêm món này sẽ làm tổng năng lượng hôm nay vượt mục tiêu khoảng ${overBy} kcal.`,
        textEn: `Adding this will put today's intake about ${overBy} kcal over your target.`,
      });
    }
  }

  return warnings;
}

/**
 * Rà soát toàn bộ nhật ký ăn uống trong ngày để cảnh báo thói quen uống nhiều nước ngọt,
 * ăn nhiều thức ăn nhanh/chiên rán, nạp thừa béo hoặc thiếu chất xơ.
 */
export function summarizeDailyIntakeWarnings(params: {
  entries: FoodLogEntry[];
  summary: { calories: number; protein: number; carbs: number; fat: number; fiber: number };
  macroTargets: MacroTargets;
}): IntakeWarning[] {
  const { entries, summary, macroTargets } = params;
  if (entries.length === 0) return [];

  const warnings: IntakeWarning[] = [];
  let sugaryDrinkCount = 0;
  let sugaryDrinkMl = 0;
  let energyDrinkCount = 0;
  let alcoholCount = 0;
  let fastOrInstantCount = 0;
  let highSugarCount = 0;
  let caffeineCount = 0;
  let caffeineMl = 0;

  for (const entry of entries) {
    const adv = getFoodHealthAdvisory(entry);
    if (!adv) continue;
    if (adv.tag === 'sugary_drink') {
      sugaryDrinkCount += 1;
      if (entry.unit === 'g') sugaryDrinkMl += entry.amount;
    } else if (adv.tag === 'energy_drink') {
      energyDrinkCount += 1;
    } else if (adv.tag === 'alcohol') {
      alcoholCount += 1;
    } else if (adv.tag === 'fast_food' || adv.tag === 'instant_noodle') {
      fastOrInstantCount += 1;
    } else if (adv.tag === 'high_sugar') {
      highSugarCount += 1;
    } else if (adv.tag === 'caffeine') {
      caffeineCount += 1;
      if (entry.unit === 'g') caffeineMl += entry.amount;
    }
  }

  if (alcoholCount >= 2) {
    warnings.push({
      id: 'daily-alcohol',
      level: 'limit',
      textVi: `Hôm nay đã ghi ${alcoholCount} lần đồ uống có cồn. Không nên uống thêm, hãy uống nhiều nước lọc để bảo vệ gan.`,
      textEn: `${alcoholCount} alcoholic drinks logged today. Avoid more alcohol and hydrate with plain water.`,
    });
  } else if (alcoholCount === 1) {
    warnings.push({
      id: 'daily-alcohol-note',
      level: 'caution',
      textVi: 'Hôm nay bạn đã uống đồ có cồn - nên dừng lại ở mức này và uống thêm nước lọc.',
      textEn: 'You have logged alcohol today - best to stop here and drink water.',
    });
  }

  if (energyDrinkCount >= 1) {
    warnings.push({
      id: 'daily-energy-drink',
      level: 'limit',
      textVi:
        energyDrinkCount >= 2
          ? `Đã uống ${energyDrinkCount} lần nước tăng lực hôm nay - vượt mức an toàn caffeine/chất kích thích. Ngưng dùng thêm.`
          : 'Hôm nay đã dùng nước tăng lực - không nên uống thêm lon thứ 2 hoặc thêm cà phê đậm.',
      textEn:
        energyDrinkCount >= 2
          ? `${energyDrinkCount} energy drinks logged today - exceeds safe stimulant intake. Avoid having more.`
          : 'Energy drink logged today - avoid a second can or extra strong coffee.',
    });
  }

  if (sugaryDrinkCount >= 2 || sugaryDrinkMl > 350) {
    warnings.push({
      id: 'daily-sugary-drink',
      level: 'limit',
      textVi: `Hôm nay đã nạp nhiều nước ngọt/đồ uống có đường (${sugaryDrinkCount} lần${sugaryDrinkMl > 0 ? ` · ${Math.round(sugaryDrinkMl)} ml` : ''}). Hãy chuyển sang nước lọc hoặc trà không đường.`,
      textEn: `High sugary drink intake today (${sugaryDrinkCount} item(s)${sugaryDrinkMl > 0 ? ` · ${Math.round(sugaryDrinkMl)} ml` : ''}). Switch to plain water or unsweetened tea.`,
    });
  } else if (sugaryDrinkCount === 1) {
    warnings.push({
      id: 'daily-sugary-drink-note',
      level: 'caution',
      textVi: 'Hôm nay đã có 1 phần đồ uống có đường - tránh uống thêm nước ngọt hoặc trà sữa trong ngày.',
      textEn: '1 sugary drink logged today - avoid adding more soda or milk tea.',
    });
  }

  if (fastOrInstantCount >= 2) {
    warnings.push({
      id: 'daily-fast-food',
      level: 'limit',
      textVi: `Hôm nay đã ăn ${fastOrInstantCount} món thức ăn nhanh/mì gói/chiên rán. Bữa còn lại nên ưu tiên rau xanh, canh thanh và đạm nạc hấp/luộc.`,
      textEn: `${fastOrInstantCount} fast-food, instant-noodle, or fried items today. Balance the next meal with greens and steamed/boiled lean protein.`,
    });
  } else if (fastOrInstantCount === 1) {
    warnings.push({
      id: 'daily-fast-food-note',
      level: 'caution',
      textVi: 'Hôm nay đã có 1 món thức ăn nhanh/chiên rán hoặc mì gói - nên bù thêm rau củ tươi và uống đủ nước.',
      textEn: '1 fast-food, fried, or instant-noodle item today - add fresh greens and plenty of water.',
    });
  }

  if (highSugarCount >= 2) {
    warnings.push({
      id: 'daily-high-sugar',
      level: 'limit',
      textVi: `Hôm nay có ${highSugarCount} món nhiều đường/đồ ngọt. Nên dừng bánh kẹo và đồ tráng miệng ngọt cho phần còn lại của ngày.`,
      textEn: `${highSugarCount} high-sugar items logged today. Skip extra sweets and desserts for the rest of the day.`,
    });
  }

  if (caffeineCount >= 3 || caffeineMl > 500) {
    warnings.push({
      id: 'daily-caffeine',
      level: 'caution',
      textVi: `Lượng cà phê/caffeine hôm nay khá cao (${caffeineCount} lần). Tránh uống thêm vào buổi chiều tối để giữ giấc ngủ.`,
      textEn: `Caffeine intake is getting high today (${caffeineCount} drinks). Avoid more later in the day to protect sleep.`,
    });
  }

  if (macroTargets.fat > 0 && summary.fat > macroTargets.fat * 1.2) {
    warnings.push({
      id: 'daily-fat-over',
      level: 'caution',
      textVi: `Chất béo hôm nay đã đạt ${summary.fat}g / ${macroTargets.fat}g mục tiêu. Hạn chế món chiên xào, sốt béo ở bữa tiếp theo.`,
      textEn: `Fat intake reached ${summary.fat}g / ${macroTargets.fat}g target. Go lighter on fried foods and rich sauces next.`,
    });
  }

  if (summary.calories >= 1200 && macroTargets.fiber > 0 && summary.fiber < Math.min(10, macroTargets.fiber * 0.4)) {
    warnings.push({
      id: 'daily-low-fiber',
      level: 'caution',
      textVi: `Đã nạp ${summary.calories} kcal nhưng chất xơ còn thấp (${summary.fiber}g). Nên bổ sung thêm rau xanh, canh rau hoặc trái cây tươi.`,
      textEn: `${summary.calories} kcal logged with low fiber (${summary.fiber}g). Add leafy vegetables, soup, or whole fruit.`,
    });
  }

  return warnings;
}
