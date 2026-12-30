import type { RecipeCategory } from '../types';
import { normalizeIngredientName } from './shopping';

export type RescueCategory = 'taste' | 'texture';

export type RescueDishContext = RecipeCategory | 'all';

export interface DishRescueGuide {
  id: string;
  category: RescueCategory;
  appliesTo: RescueDishContext[];
  symptomVi: string;
  symptomEn: string;
  quickFixesVi: string[];
  quickFixesEn: string[];
  avoidVi: string;
  avoidEn: string;
  keywords: string[];
}

export const DISH_RESCUE_GUIDES: DishRescueGuide[] = [
  {
    id: 'too-salty',
    category: 'taste',
    appliesTo: ['canh', 'man', 'xao', 'chay', 'all'],
    symptomVi: 'Món bị quá mặn',
    symptomEn: 'Dish is too salty',
    quickFixesVi: [
      'Với canh/kho: thêm nước lọc hoặc nước dừa tươi, hoặc thả 3-4 lát khoai tây/cà rốt sống đun 5-7 phút rồi vớt ra để hút bớt muối.',
      'Thêm vài giọt nước cốt chanh hoặc chút đường phèn để làm dịu vị mặn gắt (tỉ lệ rất nhỏ, nếm lại sau mỗi nửa muỗng).',
      'Với món xào/kho cạn: tăng thêm rau củ không nêm (đậu hũ trắng, cà chua, nấm) hoặc ăn kèm cơm trắng/rau luộc.',
    ],
    quickFixesEn: [
      'For soups/braises: dilute with water or unsalted broth, or simmer 3-4 raw potato slices for 5-7 mins then discard.',
      'Balance sharp saltiness with a few drops of lime juice or a tiny pinch of sugar, tasting after each half spoon.',
      'For stir-fries: bulk up with unsalted tofu, tomatoes, or blanched greens.',
    ],
    avoidVi: 'Tránh cho quá nhiều đường một lúc vì sẽ làm món vừa mặn chát vừa ngọt lợ.',
    avoidEn: 'Avoid dumping in lots of sugar at once, which turns the dish cloying without removing salt.',
    keywords: ['man', 'muoi', 'nuoc mam', 'salty', 'salt', 'oversalted'],
  },
  {
    id: 'too-spicy',
    category: 'taste',
    appliesTo: ['canh', 'man', 'xao', 'chay', 'all'],
    symptomVi: 'Món bị quá cay',
    symptomEn: 'Dish is too spicy',
    quickFixesVi: [
      'Vớt bỏ ngay hạt ớt và lát ớt nổi trên mặt để không tiết thêm capsaicin khi đun tiếp.',
      'Thêm chất béo dịu cay: nước cốt dừa, sữa tươi không đường, bơ, sữa chua hoặc đậu phộng rang giã dập tùy món.',
      'Cân bằng bằng một ít vị chua nhẹ (chanh/cà chua) và chút đường hoặc mật ong.',
    ],
    quickFixesEn: [
      'Skim out visible chili seeds and slices immediately so heat stops infusing.',
      'Add dairy or fat to neutralize capsaicin: coconut milk, plain yogurt, butter, or crushed peanuts.',
      'Soften heat with a splash of lime/tomato plus a touch of sweetness.',
    ],
    avoidVi: 'Không chỉ đổ thêm nước lọc vào món kho/sốt vì capsaicin tan trong dầu chứ không tan tốt trong nước.',
    avoidEn: 'Do not rely on plain water alone for oily sauces; capsaicin binds to fat, not water.',
    keywords: ['cay', 'ot', 'tieu', 'sa te', 'spicy', 'hot', 'chili'],
  },
  {
    id: 'too-sour',
    category: 'taste',
    appliesTo: ['canh', 'man', 'xao', 'trang_mieng', 'all'],
    symptomVi: 'Món bị quá chua',
    symptomEn: 'Dish is too sour',
    quickFixesVi: [
      'Cân vị từ từ bằng đường phèn/đường cát (mỗi lần 1/2 muỗng cà phê) kèm một nhúm muối nhỏ để vị tròn hơn.',
      'Với canh chua/sốt cà chua: thêm ít nước hầm xương hoặc cà rốt/bắp ngọt để tạo ngọt tự nhiên.',
      'Mẹo cấp tốc cho sốt cà chua quá gắt: thêm đúng 1 nhúm cực nhỏ baking soda (1/8 muỗng cà phê), khuấy tan hết bọt rồi nêm lại.',
    ],
    quickFixesEn: [
      'Round out acidity with 1/2 tsp sugar at a time and a pinch of salt.',
      'For sour soups or tomato sauces: add unsalted stock, diced carrot, or sweet corn.',
      'Emergency trick for harsh tomato sauce: stir in a tiny pinch (1/8 tsp) of baking soda, let fizz subside, then taste.',
    ],
    avoidVi: 'Không cho quá tay baking soda vì sẽ làm món có mùi xà phòng và vị ngang.',
    avoidEn: 'Never overuse baking soda, or the dish will taste flat and soapy.',
    keywords: ['chua', 'chanh', 'giam', 'me', 'ca chua', 'sour', 'acidic', 'vinegar'],
  },
  {
    id: 'too-sweet',
    category: 'taste',
    appliesTo: ['man', 'canh', 'xao', 'trang_mieng', 'all'],
    symptomVi: 'Món bị quá ngọt',
    symptomEn: 'Dish is too sweet',
    quickFixesVi: [
      'Thêm vị chua thanh (vài giọt chanh, giấm gạo hoặc cà chua) để cắt cảm giác ngấy ngay lập tức.',
      'Với món mặn/kho: thêm chút nước mắm/nước tương, tiêu xay hoặc gừng/ớt để kéo vị đậm trở lại.',
      'Với món tráng miệng/chè: thêm 1 nhúm muối tinh cực nhỏ và tăng nước cốt dừa nhạt hoặc đá viên.',
    ],
    quickFixesEn: [
      'Cut sweetness immediately with a few drops of lime juice or rice vinegar.',
      'For savory braises: add a splash of fish/soy sauce plus cracked black pepper or ginger.',
      'For desserts: add a tiny pinch of salt and dilute with unsweetened coconut milk or ice.',
    ],
    avoidVi: 'Tránh đun cạn thêm khi món đã ngọt vì nước bay hơi sẽ làm vị ngọt cô đặc hơn nữa.',
    avoidEn: 'Do not keep reducing a sweet sauce; evaporation concentrates sugar even more.',
    keywords: ['ngot', 'duong', 'mat ong', 'sweet', 'sugary'],
  },
  {
    id: 'bitter-astringent',
    category: 'taste',
    appliesTo: ['canh', 'xao', 'chay', 'man'],
    symptomVi: 'Món bị đắng hoặc chát',
    symptomEn: 'Dish tastes bitter or astringent',
    quickFixesVi: [
      'Nếu do tỏi/hành phi cháy ở đáy chảo: tắt bếp ngay, gắp phần nguyên liệu sang nồi sạch mới, tuyệt đối không cạo lớp cháy đáy nồi.',
      'Nếu do rau củ (mướp đắng, măng, rau cải): chần sơ qua nước sôi có chút muối, sau đó cân vị bằng 1 nhúm muối + chút đường + chất béo (dầu mè/bơ).',
      'Thêm vài giọt chanh ở bước cuối giúp đánh lừa vị giác, giảm cảm nhận vị đắng.',
    ],
    quickFixesEn: [
      'If caused by scorched garlic/bottom: stop heat and transfer food to a clean pan without scraping the burnt layer.',
      'For bitter veggies: balance with a pinch of salt, touch of sweetness, and a drizzle of sesame oil or butter.',
      'A tiny squeeze of citrus at the end helps mask mild bitterness.',
    ],
    avoidVi: 'Không cố khuấy phần cháy khét ở đáy nồi lên vì mùi khét sẽ ám toàn bộ món ăn.',
    avoidEn: 'Never scrape scorched bits from the pan bottom into the dish.',
    keywords: ['dang', 'chat', 'khet', 'chay', 'bitter', 'burnt', 'scorched'],
  },
  {
    id: 'watery-sauce',
    category: 'texture',
    appliesTo: ['man', 'xao', 'canh', 'chay'],
    symptomVi: 'Nước sốt / nước kho bị loãng',
    symptomEn: 'Sauce or braise is too watery',
    quickFixesVi: [
      'Hòa 1 muỗng cà phê bột năng (hoặc bột bắp) với 2 muỗng canh nước lạnh, đổ từ từ vào nồi đang sôi nhẹ và khuấy đều 30 giây.',
      'Hoặc mở nắp, tăng lửa vừa-lớn trong 3-5 phút để nước bay hơi tự nhiên (gắp thịt/rau dễ nát ra đĩa trước khi cô sốt).',
      'Với súp/cà ri: nghiền nát vài miếng khoai tây/bí đỏ có sẵn trong nồi để tạo độ sánh tự nhiên.',
    ],
    quickFixesEn: [
      'Whisk 1 tsp cornstarch or tapioca starch with 2 tbsp cold water, stream into a simmering sauce, and stir 30 seconds.',
      'Or remove delicate ingredients and boil uncovered for 3-5 mins to reduce naturally.',
      'For stews/curries: mash a few cooked potato or pumpkin cubes back into the broth.',
    ],
    avoidVi: 'Không rắc bột năng trực tiếp vào nồi nước nóng vì bột sẽ vón cục ngay lập tức.',
    avoidEn: 'Never dump dry starch directly into hot liquid or it will clump instantly.',
    keywords: ['loang', 'sot', 'nuoc nhieu', 'watery', 'thin', 'runny', 'sauce'],
  },
  {
    id: 'split-sauce',
    category: 'texture',
    appliesTo: ['man', 'xao', 'sang', 'trang_mieng'],
    symptomVi: 'Nước sốt kem / bơ / trứng bị tách dầu',
    symptomEn: 'Cream, butter, or egg sauce split/curdled',
    quickFixesVi: [
      'Nhấc chảo ra khỏi bếp ngay để hạ nhiệt.',
      'Cho 1-2 muỗng canh nước ấm (hoặc kem tươi lạnh) vào tô riêng, đánh tan rồi rót sốt bị tách vào từng chút một, vừa rót vừa khuấy mạnh liên tục.',
      'Nếu có máy xay cầm tay, xay 10-15 giây với 1 muỗng nước ấm sẽ nhũ hóa mịn trở lại.',
    ],
    quickFixesEn: [
      'Remove the pan from heat immediately to stop overheating.',
      'Whisk 1-2 tbsp warm water (or cold cream) in a bowl, then slowly whisk the broken sauce back into it.',
      'An immersion blender with 1 tbsp warm water re-emulsifies most sauces in 10-15 seconds.',
    ],
    avoidVi: 'Không tiếp tục đun sôi mạnh sốt có kem, sữa hoặc lòng đỏ trứng.',
    avoidEn: 'Do not boil cream, dairy, or egg-yolk sauces at high heat.',
    keywords: ['tach dau', 'von cuc', 'kem', 'bo', 'split', 'broken', 'curdled', 'emulsion'],
  },
  {
    id: 'tough-meat',
    category: 'texture',
    appliesTo: ['man'],
    symptomVi: 'Thịt kho / hầm bị khô hoặc dai',
    symptomEn: 'Braised or stewed meat turned dry or tough',
    quickFixesVi: [
      'Thịt còn dai thường là do chưa đủ thời gian phân giải collagen: thêm nước nóng (hoặc nước dừa) ngập 2/3 thịt, hạ lửa thật nhỏ, đậy nắp om thêm 20-30 phút.',
      'Nếu thịt đã chín quá khô: xé sợi hoặc thái lát mỏng ngang thớ, rưới nước sốt bóng (mỡ hành/nước kho sánh) để ăn mềm hơn.',
      'Thêm 2-3 lát dứa (thơm) tươi khi hầm giúp enzyme bromelain làm mềm thịt nhanh hơn (chỉ 10-15 phút).',
    ],
    quickFixesEn: [
      'Tough braises usually need more low-heat time: add hot water/broth, cover tightly, and simmer gently 20-30 more mins.',
      'If lean meat dried out: slice thinly against the grain or shred, then toss in glossy reduced sauce.',
      'Simmering with 2-3 fresh pineapple slices for 10-15 mins helps tenderize tough cuts.',
    ],
    avoidVi: 'Không đổ nước lạnh vào nồi thịt đang nóng vì sốc nhiệt làm thớ thịt co cứng lại.',
    avoidEn: 'Avoid pouring cold water onto hot meat; thermal shock tightens muscle fibers.',
    keywords: ['dai', 'kho', 'cung', 'thit', 'bo', 'heo', 'tough', 'dry', 'chewy', 'meat'],
  },
  {
    id: 'soggy-stirfry',
    category: 'texture',
    appliesTo: ['xao', 'chay'],
    symptomVi: 'Rau xào bị ra nước, mềm nhũn hoặc thâm',
    symptomEn: 'Stir-fried vegetables turned watery or soggy',
    quickFixesVi: [
      'Chắt bỏ phần nước dư trong chảo ngay, bật lửa lớn tối đa và đảo nhanh 30-45 giây với 1 chút dầu mè/tỏi phi.',
      'Nếu cần sốt bám rau: hòa 1/2 muỗng cà phê bột năng với 1 muỗng nước, rưới vòng quanh thành chảo để gom nước thành lớp áo bóng.',
      'Lần sau nhớ để chảo thật nóng, chia làm 2 mẻ nếu rau nhiều và chỉ nêm muối/nước mắm ở 30 giây cuối.',
    ],
    quickFixesEn: [
      'Drain excess liquid from the wok, crank heat to high, and toss briskly for 30-45 seconds.',
      'Bind remaining moisture with a 1/2 tsp starch slurry drizzled around the hot pan edge.',
      'Next time: cook in smaller batches over high heat and salt only in the final 30 seconds.',
    ],
    avoidVi: 'Không đậy nắp khi xào rau xanh và không nêm muối quá sớm lúc rau mới vào chảo.',
    avoidEn: 'Do not cover green vegetables while stir-frying or salt too early.',
    keywords: ['xao', 'ra nuoc', 'nhun', 'tham', 'rau', 'soggy', 'watery', 'stir fry', 'veggies'],
  },
  {
    id: 'sticky-pan',
    category: 'texture',
    appliesTo: ['man', 'sang', 'chay'],
    symptomVi: 'Chiên cá / đậu / trứng bị dính chảo, nát',
    symptomEn: 'Fish, tofu, or eggs sticking and tearing in pan',
    quickFixesVi: [
      'Đừng cố cạy ngay khi thấy dính: hạ lửa xuống vừa-nhỏ, nghiêng chảo cho dầu chảy xuống mép và chờ thêm 45-60 giây để lớp vỏ tự se lại rồi lật.',
      'Tắt bếp nhấc chảo khỏi nguồn nhiệt 1 phút rồi đặt lên khăn ẩm trong 5 giây giúp mặt chảo co giãn nhẹ, dễ tách cá/đậu hơn.',
      'Nếu cá đã vỡ: chuyển hướng sang món cá sốt cà chua, chả cá băm hành thì là hoặc cơm chiên cá mặn.',
    ],
    quickFixesEn: [
      'Stop forcing the spatula: lower heat to medium-low, tilt oil under the edge, and wait 45-60 seconds for a crust to release naturally.',
      'Take pan off heat for 1 minute to let proteins relax before sliding a thin spatula underneath.',
      'If already broken: pivot cleanly into tomato-braised fish, fish patties, or fried rice.',
    ],
    avoidVi: 'Không lật liên tục khi bề mặt chưa vàng giòn và không thả nguyên liệu còn ướt nước vào dầu.',
    avoidEn: 'Avoid flipping before a golden crust forms, and always pat ingredients dry first.',
    keywords: ['dinh chao', 'chien', 'ran', 'ca', 'dau hu', 'nat', 'stick', 'sticking', 'pan', 'fry'],
  },
  {
    id: 'mushy-rice',
    category: 'texture',
    appliesTo: ['sang', 'man', 'all'],
    symptomVi: 'Cơm nấu bị nhão hoặc sượng',
    symptomEn: 'Rice turned mushy or undercooked',
    quickFixesVi: [
      'Cơm nhão: mở nắp cho bay hơi 3 phút, đặt 1 lát bánh mì gối (hoặc khăn giấy sạch gấp đôi) lên mặt cơm, đậy nắp bật chế độ Warm 10 phút để hút ẩm.',
      'Cơm sống/sượng: chọc vài lỗ xuống đáy nồi, rưới đều 3-4 muỗng canh nước sôi (hoặc 1 muỗng rượu trắng khử mùi sống), đậy nắp bấm Cook lại 1 lần.',
      'Cơm quá nhão khó cứu: để nguội hoàn toàn trong tủ lạnh qua đêm để nấu cháo sườn hoặc bánh gạo chiên giòn.',
    ],
    quickFixesEn: [
      'Mushy rice: vent steam for 3 mins, lay a slice of bread or clean paper towel on top, cover on Warm for 10 mins to absorb moisture.',
      'Undercooked rice: poke steam holes, sprinkle 3-4 tbsp boiling water evenly, cover, and run one more Cook cycle.',
      'Very mushy rice: chill and repurpose into savory congee or crispy rice cakes.',
    ],
    avoidVi: 'Không xới đảo mạnh lúc cơm đang nhão vì hạt gạo sẽ vỡ thành hồ dính bết.',
    avoidEn: 'Do not stir mushy rice vigorously while hot, or it turns into paste.',
    keywords: ['com', 'nhao', 'suong', 'song', 'rice', 'mushy', 'undercooked'],
  },
  {
    id: 'cloudy-broth',
    category: 'texture',
    appliesTo: ['canh'],
    symptomVi: 'Nước dùng phở / canh xương bị đục',
    symptomEn: 'Bone broth or soup stock turned cloudy',
    quickFixesVi: [
      'Hạ lửa thật nhỏ (chỉ sôi lăn tăn, không sôi bùng) và hớt sạch bọt cùng váng mỡ nổi trên mặt.',
      'Mẹo làm trong cấp tốc: đánh nhẹ 1 lòng trắng trứng gà, đổ từ từ vào nồi đang sôi lăn tăn, để 2 phút cho lòng trắng kéo cặn nổi lên rồi vớt sạch qua rây.',
      'Thêm 1 củ hành tây nướng hoặc 2 lát gừng đập dập giúp nước trong và thơm thanh hơn.',
    ],
    quickFixesEn: [
      'Drop immediately to a bare simmer (never a rolling boil) and skim foam thoroughly.',
      'Quick raft clarification: stir 1 lightly beaten egg white into gently simmering stock, wait 2 mins for impurities to bind, then strain out.',
      'Add charred onion or ginger slices to freshen aroma.',
    ],
    avoidVi: 'Không đậy kín nắp và để nước hầm xương sôi ùng ục ở lửa lớn.',
    avoidEn: 'Do not keep bone stock covered at a vigorous rolling boil.',
    keywords: ['duc', 'nuoc dung', 'xuong', 'pho', 'canh', 'cloudy', 'broth', 'stock'],
  },
];

const searchText = DISH_RESCUE_GUIDES.map(item => normalizeIngredientName(
  [item.symptomVi, item.symptomEn, ...item.quickFixesVi, ...item.quickFixesEn, ...item.keywords].join(' ')
));

const rescueContext: Record<string, RegExp> = {
  'cloudy-broth': /\b(nuoc dung|nuoc leo|ham xuong|hot bot|broth|stock)\b/,
  'tough-meat': /\b(kho|ham|om|braise|stew|simmer meat)\b/,
  'mushy-rice': /\b(vo gao|nau com|noi com|gao|rice cooker|cook rice)\b/,
  'watery-sauce': /\b(sot|nuoc xot|sanh|sauce|thicken)\b/,
  'split-sauce': /\b(danh bong|nhu hoa|kem tuoi|emulsify|cream|whisk)\b/,
  'soggy-stirfry': /\b(xao|stir[ -]fry)\b/,
  'sticky-pan': /\b(ap chao|lam nong chao|chien|ran|pan|sear|fry)\b/,
  'too-salty': /\b(muoi|nuoc mam|hat nem|salt|soy sauce|fish sauce)\b/,
  'too-spicy': /\b(ot|sa te|chili|chilli)\b/,
  'too-sour': /\b(giam|chanh|vinegar|lemon|lime)\b/,
  'too-sweet': /\b(duong|mat ong|sugar|honey)\b/,
};

export function filterDishRescues(options?: {
  query?: string;
  category?: RescueCategory | 'all';
  recipeCategory?: RecipeCategory;
  stepText?: string;
  recipeTitle?: string;
}): DishRescueGuide[] {
  const query = normalizeIngredientName(options?.query ?? '');
  const category = options?.category ?? 'all';
  const recipeCategory = options?.recipeCategory;

  const filtered = DISH_RESCUE_GUIDES.filter((item, index) =>
    (category === 'all' || item.category === category) && (!query || searchText[index].includes(query))
  );

  if (!recipeCategory && !options?.stepText && !options?.recipeTitle) return filtered;
  const step = normalizeIngredientName(options?.stepText ?? '');
  const title = normalizeIngredientName(options?.recipeTitle ?? '');
  const rank = (item: DishRescueGuide) => {
    const context = rescueContext[item.id];
    return (context?.test(step) ? 8 : 0) + (context?.test(title) ? 4 : 0)
      + (recipeCategory && item.appliesTo.includes(recipeCategory) ? 2 : item.appliesTo.includes('all') ? 1 : 0);
  };
  return filtered.sort((a, b) => rank(b) - rank(a));
}

export type CookingAppliance =
  | 'oven'
  | 'air_fryer'
  | 'pan'
  | 'pressure_cooker'
  | 'rice_cooker';

export interface ApplianceMeta {
  id: CookingAppliance;
  labelVi: string;
  labelEn: string;
  usesTempC: boolean;
}

export const COOKING_APPLIANCES: ApplianceMeta[] = [
  { id: 'oven', labelVi: 'Lò nướng', labelEn: 'Conventional Oven', usesTempC: true },
  { id: 'air_fryer', labelVi: 'Nồi chiên không dầu', labelEn: 'Air Fryer', usesTempC: true },
  { id: 'pan', labelVi: 'Chảo / Nồi bếp ga - từ', labelEn: 'Stovetop Pan / Pot', usesTempC: false },
  { id: 'pressure_cooker', labelVi: 'Nồi áp suất', labelEn: 'Pressure Cooker', usesTempC: false },
  { id: 'rice_cooker', labelVi: 'Nồi cơm điện', labelEn: 'Rice Cooker', usesTempC: false },
];

export interface ApplianceConversionInput {
  from: CookingAppliance;
  to: CookingAppliance;
  minutes: number;
  tempC?: number;
}

export interface ApplianceConversionResult {
  from: CookingAppliance;
  to: CookingAppliance;
  targetMinutes: number;
  targetTempC: number | null;
  heatLevelVi: string;
  heatLevelEn: string;
  noteVi: string;
  noteEn: string;
  sameAppliance: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const roundTo5 = (value: number) => Math.round(value / 5) * 5;

/**
 * Quy đổi thời gian, nhiệt độ và mức lửa ước lượng giữa các thiết bị bếp phổ biến.
 * Giá trị đầu vào được chuẩn hóa an toàn (1-600 phút, 60-260°C) để tránh kết quả vô lý.
 */
export function convertApplianceCooking(input: ApplianceConversionInput): ApplianceConversionResult {
  const safeMinutes = Number.isFinite(input.minutes) ? clamp(Math.round(input.minutes), 1, 600) : 20;
  const baseTemp = Number.isFinite(input.tempC ?? NaN)
    ? clamp(Math.round(input.tempC as number), 60, 260)
    : 180;

  if (input.from === input.to) {
    const usesTemp = COOKING_APPLIANCES.find((a) => a.id === input.to)?.usesTempC ?? false;
    return {
      from: input.from,
      to: input.to,
      targetMinutes: safeMinutes,
      targetTempC: usesTemp ? baseTemp : null,
      heatLevelVi: usesTemp ? `${baseTemp}°C` : 'Giữ nguyên mức lửa công thức',
      heatLevelEn: usesTemp ? `${baseTemp}°C` : 'Keep recipe heat setting',
      noteVi: 'Bạn đang dùng đúng thiết bị trong công thức gốc.',
      noteEn: 'You are already using the exact appliance from the recipe.',
      sameAppliance: true,
    };
  }

  // Đưa thời gian về mốc tương đương lò nướng (ovenEquivalentMinutes) để tính chéo nhất quán.
  const toOvenFactor: Record<CookingAppliance, number> = {
    oven: 1,
    air_fryer: 1.25,
    pan: 1.35,
    pressure_cooker: 2.6,
    rice_cooker: 1.1,
  };
  const ovenMinutes = safeMinutes * toOvenFactor[input.from];
  const ovenTemp =
    input.from === 'air_fryer'
      ? clamp(roundTo5(baseTemp + 20), 100, 250)
      : baseTemp;

  switch (input.to) {
    case 'air_fryer': {
      const targetTempC = clamp(roundTo5(ovenTemp - 20), 110, 210);
      const targetMinutes = clamp(Math.round(ovenMinutes * 0.8), 3, 180);
      return {
        from: input.from,
        to: input.to,
        targetMinutes,
        targetTempC,
        heatLevelVi: `${targetTempC}°C (Nồi chiên không dầu)`,
        heatLevelEn: `${targetTempC}°C (Air Fryer)`,
        noteVi:
          'Làm nóng nồi 3 phút, xịt nhẹ 1 lớp dầu mỏng và lật mặt hoặc lắc rổ ở giữa thời gian để chín vàng đều.',
        noteEn:
          'Preheat 3 mins, lightly oil food, and flip or shake the basket halfway through for even browning.',
        sameAppliance: false,
      };
    }

    case 'oven': {
      const targetTempC = clamp(roundTo5(ovenTemp), 110, 240);
      const targetMinutes = clamp(Math.round(ovenMinutes), 5, 360);
      return {
        from: input.from,
        to: input.to,
        targetMinutes,
        targetTempC,
        heatLevelVi: `${targetTempC}°C (Lò nướng 2 lửa)`,
        heatLevelEn: `${targetTempC}°C (Top & bottom heat)`,
        noteVi:
          'Làm nóng lò trước 10 phút, đặt khay ở rãnh giữa. Nếu dùng chế độ quạt đối lưu, giảm thêm 10-15°C.',
        noteEn:
          'Preheat oven for 10 mins and use the center rack. Reduce by 10-15°C if using convection fan.',
        sameAppliance: false,
      };
    }

    case 'pan': {
      const targetMinutes = clamp(Math.round(ovenMinutes * 0.72), 3, 180);
      const isSlowDish = ovenMinutes >= 45 || input.from === 'pressure_cooker';
      return {
        from: input.from,
        to: input.to,
        targetMinutes,
        targetTempC: null,
        heatLevelVi: isSlowDish ? 'Lửa nhỏ liu riu, đậy nắp' : 'Lửa vừa, áp chảo có nắp đậy',
        heatLevelEn: isSlowDish ? 'Low gentle simmer, covered' : 'Medium heat, cover partway',
        noteVi: isSlowDish
          ? 'Đun sôi rồi hạ lửa nhỏ nhất, đậy nắp kín và kiểm tra mực nước mỗi 15 phút để không cháy đáy.'
          : 'Áp chảo vàng hai mặt rồi đậy nắp 2-3 phút ở lửa nhỏ để chín kỹ phần lõi mà không cháy vỏ.',
        noteEn: isSlowDish
          ? 'Bring to a boil then reduce to low, cover tightly, and check liquid every 15 mins.'
          : 'Sear both sides golden, then cover on low heat for 2-3 mins so the center cooks evenly.',
        sameAppliance: false,
      };
    }

    case 'pressure_cooker': {
      const targetMinutes = clamp(Math.round(ovenMinutes * 0.36), 5, 90);
      return {
        from: input.from,
        to: input.to,
        targetMinutes,
        targetTempC: null,
        heatLevelVi: 'Áp suất cao (High Pressure)',
        heatLevelEn: 'High Pressure mode',
        noteVi:
          'Bắt buộc có ít nhất 150-200 ml nước/nước dùng trong nồi. Sau khi hết giờ, để xả áp tự nhiên 5-10 phút với món thịt để thịt mềm mọng.',
        noteEn:
          'Ensure at least 150-200 ml liquid in the pot. Allow 5-10 mins natural pressure release for tender meat.',
        sameAppliance: false,
      };
    }

    case 'rice_cooker': {
      const targetMinutes = clamp(Math.round(ovenMinutes * 0.9), 10, 120);
      return {
        from: input.from,
        to: input.to,
        targetMinutes,
        targetTempC: null,
        heatLevelVi: 'Chế độ Cook (có thể nhấn lại 1 lần)',
        heatLevelEn: 'Cook mode (may need 1 extra cycle)',
        noteVi:
          'Thêm lượng nước xăm xắp để nồi không tự nhảy sớm sang Warm. Nếu nút nhảy sớm khi món chưa mềm, đợi 3 phút rồi nhấn Cook thêm lần nữa.',
        noteEn:
          'Add enough liquid so the thermostat does not trip early. If it switches to Warm early, wait 3 mins and press Cook once more.',
        sameAppliance: false,
      };
    }
  }
}
