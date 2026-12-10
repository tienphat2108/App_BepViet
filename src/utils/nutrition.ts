import type {
  MacroTargets,
  UserHealthProfile,
  WeightChangePace,
  ExerciseAdvice,
  MealCombo,
  Recipe,
} from '../types';

export const CURATED_WEIGHT_LOSS_COMBOS: MealCombo[] = [
  {
    id: 'combo-1-eat-clean',
    titleVi: 'Combo 1: Thanh Lọc Đốt Mỡ - Eat Clean Chuẩn Việt',
    titleEn: 'Combo 1: Clean Eating Detox & Fat Loss',
    descriptionVi: 'Kết hợp ức gà áp chảo giàu đạm và canh bí đao tôm thịt giúp tiêu nước thừa, mỡ bụng giảm rõ rệt.',
    descriptionEn: 'High-protein lean chicken and detoxifying winter melon shrimp soup to accelerate fat loss.',
    totalCalories: 1065,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'uc-ga-ap-chao-tieu-chanh',
    lunchCanhDishId: 'canh-bi-dao-tom-thit',
    lunchXaoDishId: 'rau-muong-xao-toi',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-nga-nau-chua',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Cả ngày 1065 kcal · Đạm nạc dồi dào · Giàu chất xơ no lâu',
    highlightEn: '1065 kcal for the day · Plenty of lean protein · High fiber keeps you full',
  },
  {
    id: 'combo-2-lean-muscle',
    titleVi: 'Combo 2: Đạm Nạc Giữ Cơ - Săn Chắc Vóc Dáng',
    titleEn: 'Combo 2: Lean Protein & Muscle Retention',
    descriptionVi: 'Cá phi lê hấp gừng kết hợp mực xào cần tây và canh khổ qua nhồi thịt nạc thanh mát, hạn chế mỡ tích tụ.',
    descriptionEn: 'Ginger steamed fish, celery squid, and cooling bitter melon soup for lean toning.',
    totalCalories: 1495,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'ca-hap-gung-hanh',
    lunchCanhDishId: 'canh-kho-qua-nhoi-thit',
    lunchXaoDishId: 'muc-xao-can-toi-tay',
    dinnerManDishId: 'uc-ga-ap-chao-tieu-chanh',
    dinnerCanhDishId: 'canh-chua-ca-loc',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Chất béo xấu < 15g · Giàu Omega-3 từ cá tươi · Tối ưu cho người tập luyện',
    highlightEn: 'Bad fat under 15 g · Omega-3 from fresh fish · Built for people who train',
  },
  {
    id: 'combo-3-fiber-rich',
    titleVi: 'Combo 3: Giàu Chất Xơ - Dễ Tiêu Hóa & Nhẹ Bụng',
    titleEn: 'Combo 3: High-Fiber Gentle Digestion',
    descriptionVi: 'Đĩa rau luộc chấm trứng lòng đào kèm canh ngao chua dịu và đậu hũ cà chua thanh đạm, tốt cho hệ tiêu hóa.',
    descriptionEn: 'Abundant steamed greens, soft-boiled eggs, light clam broth, and braised tofu.',
    totalCalories: 1245,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'bo-luc-lac-xao-khoai',
    lunchCanhDishId: 'canh-nga-nau-chua',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-bi-dao-tom-thit',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Nhiều rau xanh giòn ngọt · Nhẹ bụng · Thải độc nhẹ nhàng',
    highlightEn: 'Lots of crisp sweet greens · Easy on the stomach · Gentle detox',
  },
  {
    id: 'combo-4-metabolic-burn',
    titleVi: 'Combo 4: Siêu Thanh Đạm - Đốt Mỡ Nhanh & Lành Mạnh',
    titleEn: 'Combo 4: Ultra Light Detox & Rapid Burn',
    descriptionVi: 'Canh bí đao nấu tôm kết hợp cá hấp gừng hành và salad rau củ, tối ưu hóa việc giảm mỡ bụng dưới và giữ da sáng mịn.',
    descriptionEn: 'Winter melon broth, steamed fish, and antioxidant-rich salad for flat tummy and radiant skin.',
    totalCalories: 1105,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'uc-ga-ap-chao-tieu-chanh',
    lunchCanhDishId: 'canh-bi-dao-tom-thit',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-kho-qua-nhoi-thit',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Calo thấp nhất 1105 kcal · Tối đa đạm nạc và vitamin · Rất dễ thực hiện',
    highlightEn: 'Lowest at 1105 kcal · Maximum lean protein and vitamins · Very easy to follow',
  },
];

export const CURATED_WEIGHT_GAIN_COMBOS: MealCombo[] = [
  {
    id: 'gain-1-lean-bulk',
    titleVi: 'Combo 1: Tăng Cơ Bền Bỉ - Đạm Dày Ba Bữa',
    titleEn: 'Combo 1: Sustainable Lean Bulk',
    descriptionVi: 'Phở bò buổi sáng, thịt kho nước dừa và bò lúc lắc cho hai bữa chính, kèm canh rau để tiêu hóa tốt phần đạm cao.',
    descriptionEn: 'Beef pho in the morning, coconut braised pork and shaking beef across the main meals, with soup and greens to digest the extra protein.',
    totalCalories: 1905,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'thit-kho-tau',
    lunchCanhDishId: 'canh-kho-qua-nhoi-thit',
    lunchXaoDishId: 'rau-muong-xao-toi',
    dinnerManDishId: 'bo-luc-lac-xao-khoai',
    dinnerCanhDishId: 'canh-chua-ca-loc',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Đạm từ bò, heo và cá · Tinh bột dày cho buổi tập · Canh rau chống đầy bụng',
    highlightEn: 'Protein from beef, pork and fish · Generous carbs for training · Vegetable soup prevents bloating',
  },
  {
    id: 'gain-2-recovery',
    titleVi: 'Combo 2: Phục Hồi Sau Tập - Calo Dày & Mặn Ngọt',
    titleEn: 'Combo 2: Post-Workout Recovery',
    descriptionVi: 'Sườn xào chua ngọt và thịt kho tàu cung cấp phần thặng dư, mực xào cần tỏi tây đổi vị, canh ngao nhẹ cho buổi tối.',
    descriptionEn: 'Sweet and sour ribs plus braised pork supply the surplus, celery squid adds variety, and a light clam broth closes the day.',
    totalCalories: 1850,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'suon-xao-chua-ngot',
    lunchCanhDishId: 'canh-bi-dao-tom-thit',
    lunchXaoDishId: 'muc-xao-can-toi-tay',
    dinnerManDishId: 'thit-kho-tau',
    dinnerCanhDishId: 'canh-nga-nau-chua',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Thặng dư rõ rệt · Nhiều đạm động vật · Phù hợp ngày tập nặng',
    highlightEn: 'Clear surplus · Plenty of animal protein · Suited to heavy training days',
  },
  {
    id: 'gain-3-energy-load',
    titleVi: 'Combo 3: Nạp Năng Lượng - Ngày Tập Chân Hoặc Cardio Dài',
    titleEn: 'Combo 3: Energy Loading Day',
    descriptionVi: 'Hai món mặn cỡ lớn thịt kho và sườn xào, thêm mực ống và canh chua cá lóc để bữa nào cũng đủ chất.',
    descriptionEn: 'Two large mains of braised pork and sweet-sour ribs, plus squid and snakehead sour soup so every meal is substantial.',
    totalCalories: 2005,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'thit-kho-tau',
    lunchCanhDishId: 'canh-chua-ca-loc',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'suon-xao-chua-ngot',
    dinnerCanhDishId: 'canh-kho-qua-nhoi-thit',
    dinnerXaoDishId: 'muc-xao-can-toi-tay',
    highlightVi: 'Calo cao nhất bộ · Đạm và tinh bột cân đối · Dùng cho ngày vận động nhiều',
    highlightEn: 'Highest calories in the set · Balanced protein and carbs · For very active days',
  },
  {
    id: 'gain-4-gentle-surplus',
    titleVi: 'Combo 4: Thặng Dư Nhẹ - Tăng Cân Không Đầy Bụng',
    titleEn: 'Combo 4: Gentle Surplus',
    descriptionVi: 'Bữa sáng đậu hũ sốt cà nhẹ nhàng, bò lúc lắc và thịt kho tàu lo phần calo chính, canh khổ qua giúp dễ tiêu.',
    descriptionEn: 'A light tomato tofu breakfast, shaking beef and braised pork carry the calories, bitter melon soup keeps digestion easy.',
    totalCalories: 1720,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'bo-luc-lac-xao-khoai',
    lunchCanhDishId: 'canh-kho-qua-nhoi-thit',
    lunchXaoDishId: 'muc-xao-can-toi-tay',
    dinnerManDishId: 'thit-kho-tau',
    dinnerCanhDishId: 'canh-chua-ca-loc',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Dễ ăn cho người hay đầy bụng · Tăng chậm mà chắc · Thêm bữa phụ nếu còn thiếu calo',
    highlightEn: 'Easy to eat if you bloat often · Slow but steady gain · Add snacks if calories fall short',
  },
];

export const CURATED_MAINTENANCE_COMBOS: MealCombo[] = [
  {
    id: 'maint-1-balanced',
    titleVi: 'Combo 1: Cân Bằng Giữ Dáng - Đủ Chất Không Dư Calo',
    titleEn: 'Combo 1: Balanced Maintenance',
    descriptionVi: 'Phở bò buổi sáng, ức gà áp chảo và cá hấp gừng cho hai bữa chính, nhiều canh rau để giữ cân ổn định.',
    descriptionEn: 'Morning beef pho, pan-seared chicken breast and steamed fish for the main meals, plenty of soup and greens to hold weight steady.',
    totalCalories: 1425,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'uc-ga-ap-chao-tieu-chanh',
    lunchCanhDishId: 'canh-kho-qua-nhoi-thit',
    lunchXaoDishId: 'rau-muong-xao-toi',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-chua-ca-loc',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Đạm nạc giữ khối cơ · Ít dầu mỡ · Ăn quanh mức tiêu hao',
    highlightEn: 'Lean protein holds muscle · Little added fat · Eating around expenditure',
  },
  {
    id: 'maint-2-active',
    titleVi: 'Combo 2: Ngày Vận Động Nhiều - Giữ Cân Chắc Khỏe',
    titleEn: 'Combo 2: Active Day Maintenance',
    descriptionVi: 'Bò lúc lắc xào khoai và mực xào cần tỏi tây cho ngày tập luyện, canh bí đao và canh ngao thanh nhẹ.',
    descriptionEn: 'Shaking beef with potato and celery squid for training days, light winter melon and clam broths.',
    totalCalories: 1520,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'bo-luc-lac-xao-khoai',
    lunchCanhDishId: 'canh-bi-dao-tom-thit',
    lunchXaoDishId: 'muc-xao-can-toi-tay',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-nga-nau-chua',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Đủ tinh bột cho buổi tập · Đạm cao · Không thâm hụt cũng không thặng dư',
    highlightEn: 'Enough carbs for training · High protein · Neither deficit nor surplus',
  },
  {
    id: 'maint-3-comfort',
    titleVi: 'Combo 3: Cơm Nhà Ấm Bụng - Giữ Cân Không Kiêng Khổ',
    titleEn: 'Combo 3: Comforting Home Meals',
    descriptionVi: 'Thịt kho tàu nước dừa và ức gà áp chảo, đậu hũ sốt cà buổi sáng, canh khổ qua và canh chua giải ngấy.',
    descriptionEn: 'Coconut braised pork and seared chicken, tomato tofu for breakfast, bitter melon and sour soups to cut the richness.',
    totalCalories: 1470,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'thit-kho-tau',
    lunchCanhDishId: 'canh-kho-qua-nhoi-thit',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'uc-ga-ap-chao-tieu-chanh',
    dinnerCanhDishId: 'canh-chua-ca-loc',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Món cơm nhà quen thuộc · Dễ duy trì lâu dài · Thêm bữa phụ để chạm mức tiêu hao',
    highlightEn: 'Familiar home cooking · Easy to sustain long term · Add a snack to reach expenditure',
  },
  {
    id: 'maint-4-full',
    titleVi: 'Combo 4: Đầy Đặn Nhất - Sát Mức Tiêu Hao Trong Ngày',
    titleEn: 'Combo 4: Closest To Expenditure',
    descriptionVi: 'Phở bò, cá hấp gừng, sườn xào chua ngọt và mực xào, gần chạm mức tiêu hao mà không cần ăn thêm.',
    descriptionEn: 'Beef pho, steamed fish, sweet-sour ribs and squid come closest to daily expenditure without extra snacking.',
    totalCalories: 1600,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'ca-hap-gung-hanh',
    lunchCanhDishId: 'canh-nga-nau-chua',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'suon-xao-chua-ngot',
    dinnerCanhDishId: 'canh-bi-dao-tom-thit',
    dinnerXaoDishId: 'muc-xao-can-toi-tay',
    highlightVi: 'Calo cao nhất bộ giữ cân · Đa dạng đạm · Hợp người vận động nhiều',
    highlightEn: 'Highest calories in the maintenance set · Varied protein · For active people',
  },
];

export function getMealCombos(goal: UserHealthProfile['goal']): MealCombo[] {
  if (goal === 'gain') return CURATED_WEIGHT_GAIN_COMBOS;
  if (goal === 'maintain') return CURATED_MAINTENANCE_COMBOS;
  return CURATED_WEIGHT_LOSS_COMBOS;
}

const COMBO_DISH_KEYS = [
  'breakfastDishId',
  'lunchManDishId',
  'lunchCanhDishId',
  'lunchXaoDishId',
  'dinnerManDishId',
  'dinnerCanhDishId',
  'dinnerXaoDishId',
] as const;

/** Cộng calo từ chính các món trong combo để không lệch với số ghi sẵn. */
export function comboTotalCalories(combo: MealCombo, recipes: { id: string; calories: number }[]): number {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe.calories]));
  const total = COMBO_DISH_KEYS.reduce((sum, key) => sum + (byId.get(combo[key]) ?? 0), 0);
  return total > 0 ? total : combo.totalCalories;
}

const WEEK_DAYS: [string, string, string][] = [
  ['Thứ Hai', 'T2', 'Monday'],
  ['Thứ Ba', 'T3', 'Tuesday'],
  ['Thứ Tư', 'T4', 'Wednesday'],
  ['Thứ Năm', 'T5', 'Thursday'],
  ['Thứ Sáu', 'T6', 'Friday'],
  ['Thứ Bảy', 'T7', 'Saturday'],
  ['Chủ Nhật', 'CN', 'Sunday'],
];

type Workout = {
  activityVi: string;
  activityEn: string;
  durationVi: string;
  durationEn: string;
  type: 'cardio' | 'strength' | 'recovery';
};

const FAT_LOSS_WEEK: Workout[] = [
  { activityVi: 'Đi bộ nhanh ngoài trời hoặc trên máy (Brisk Walk) tốc độ 5.5 - 6.0 km/h', activityEn: 'Brisk walking at 5.5-6.0 km/h', durationVi: '40 phút (~220 kcal)', durationEn: '40 min (~220 kcal)', type: 'cardio' },
  { activityVi: 'Thể lực không tạ: squat tựa tường, plank 3 hiệp, chống đẩy vào tường/ghế để giữ khối cơ', activityEn: 'Bodyweight strength: wall squats, planks, incline push-ups', durationVi: '30 phút (~180 kcal)', durationEn: '30 min (~180 kcal)', type: 'strength' },
  { activityVi: 'Đạp xe thư giãn hoặc bơi lội nhẹ nhàng, giảm tải khớp gối mà vẫn tăng nhịp tim', activityEn: 'Easy cycling or swimming, joint-friendly cardio', durationVi: '40 phút (~250 kcal)', durationEn: '40 min (~250 kcal)', type: 'cardio' },
  { activityVi: 'Nghỉ tích cực: tản bộ nhẹ, giãn cơ và tập thở sâu Yoga', activityEn: 'Active recovery: gentle stroll, mobility and breathing', durationVi: '25 phút (~100 kcal)', durationEn: '25 min (~100 kcal)', type: 'recovery' },
  { activityVi: 'Cardio ngắt quãng nhẹ: 1 phút đi nhanh xen kẽ 1 phút đi chậm, lặp 15 chu kỳ', activityEn: 'Low-impact intervals: 1 min fast / 1 min easy x 15', durationVi: '35 phút (~260 kcal)', durationEn: '35 min (~260 kcal)', type: 'cardio' },
  { activityVi: 'Vận động cuối tuần: đi công viên, leo cầu thang bộ, chơi thể thao cùng gia đình', activityEn: 'Weekend activity: park walk, stairs, family sport', durationVi: '45 phút (~280 kcal)', durationEn: '45 min (~280 kcal)', type: 'cardio' },
  { activityVi: 'Nghỉ hoàn toàn, ngâm chân nước ấm, ngủ đủ 7-8 tiếng để cơ thể tái tạo', activityEn: 'Full rest, warm foot soak, 7-8 hours of sleep', durationVi: 'Nghỉ ngơi', durationEn: 'Rest', type: 'recovery' },
];

const MUSCLE_GAIN_WEEK: Workout[] = [
  { activityVi: 'Thân trên: chống đẩy, kéo xà hoặc chèo dây kháng lực, đẩy vai với tạ/chai nước', activityEn: 'Upper body: push-ups, rows or pull-ups, overhead press', durationVi: '45 phút (~200 kcal)', durationEn: '45 min (~200 kcal)', type: 'strength' },
  { activityVi: 'Thân dưới: squat, lunge, nâng hông (hip thrust), nhón bắp chuối', activityEn: 'Lower body: squats, lunges, hip thrusts, calf raises', durationVi: '45 phút (~230 kcal)', durationEn: '45 min (~230 kcal)', type: 'strength' },
  { activityVi: 'Nghỉ tích cực: đi bộ chậm và giãn cơ toàn thân để phục hồi', activityEn: 'Active recovery: easy walk and full-body stretching', durationVi: '25 phút (~90 kcal)', durationEn: '25 min (~90 kcal)', type: 'recovery' },
  { activityVi: 'Toàn thân: deadlift nhẹ, chèo tạ, plank, xách tạ đi bộ (farmer carry)', activityEn: 'Full body: light deadlift, rows, plank, farmer carry', durationVi: '45 phút (~240 kcal)', durationEn: '45 min (~240 kcal)', type: 'strength' },
  { activityVi: 'Cardio nhẹ giữ sức bền tim mạch: đạp xe hoặc đi bộ nhanh, không đốt quá nhiều calo', activityEn: 'Light cardio for heart health without burning the surplus', durationVi: '25 phút (~150 kcal)', durationEn: '25 min (~150 kcal)', type: 'cardio' },
  { activityVi: 'Cải thiện nhóm cơ còn yếu (tay, vai, bụng) và chỉnh kỹ thuật động tác', activityEn: 'Weak-point work (arms, shoulders, core) and technique', durationVi: '40 phút (~200 kcal)', durationEn: '40 min (~200 kcal)', type: 'strength' },
  { activityVi: 'Nghỉ hoàn toàn, ăn đủ bữa và ngủ 8 tiếng để cơ bắp phục hồi và phát triển', activityEn: 'Full rest, eat enough and sleep 8 hours for muscle repair', durationVi: 'Nghỉ ngơi', durationEn: 'Rest', type: 'recovery' },
];

const MAINTENANCE_WEEK: Workout[] = [
  { activityVi: 'Cardio vừa: đi bộ nhanh hoặc chạy nhẹ ở tốc độ nói chuyện được', activityEn: 'Moderate cardio: brisk walk or easy conversational jog', durationVi: '35 phút (~230 kcal)', durationEn: '35 min (~230 kcal)', type: 'cardio' },
  { activityVi: 'Thể lực toàn thân: squat, chống đẩy, plank, chèo tạ', activityEn: 'Full-body strength: squats, push-ups, plank, rows', durationVi: '35 phút (~200 kcal)', durationEn: '35 min (~200 kcal)', type: 'strength' },
  { activityVi: 'Bơi, đạp xe nhẹ hoặc Yoga để giữ độ linh hoạt', activityEn: 'Swimming, easy cycling or yoga for mobility', durationVi: '35 phút (~200 kcal)', durationEn: '35 min (~200 kcal)', type: 'cardio' },
  { activityVi: 'Nghỉ tích cực: tản bộ và giãn cơ', activityEn: 'Active recovery: stroll and stretching', durationVi: '25 phút (~90 kcal)', durationEn: '25 min (~90 kcal)', type: 'recovery' },
  { activityVi: 'Thể lực và thăng bằng: lunge, nâng hông, side plank', activityEn: 'Strength and balance: lunges, hip thrusts, side plank', durationVi: '35 phút (~200 kcal)', durationEn: '35 min (~200 kcal)', type: 'strength' },
  { activityVi: 'Thể thao cuối tuần: cầu lông, bóng đá, đạp xe hoặc leo núi nhẹ', activityEn: 'Weekend sport: badminton, football, cycling or easy hike', durationVi: '50 phút (~320 kcal)', durationEn: '50 min (~320 kcal)', type: 'cardio' },
  { activityVi: 'Nghỉ hoàn toàn, ngủ đủ giấc để giữ cân nặng ổn định', activityEn: 'Full rest and enough sleep to keep weight stable', durationVi: 'Nghỉ ngơi', durationEn: 'Rest', type: 'recovery' },
];

/** BMI ≥ 28: ưu tiên bài ít lực lên khớp gối/cột sống, dùng cho mọi mục tiêu. */
const LOW_IMPACT_WEEK: Workout[] = [
  { activityVi: 'Đi bộ nhanh trên mặt phẳng 30-35 phút, nhịp vừa đủ để vẫn nói chuyện được', activityEn: 'Brisk flat walking for 30-35 min at a conversational pace', durationVi: '30-35 phút (~170 kcal)', durationEn: '30-35 min (~170 kcal)', type: 'cardio' },
  { activityVi: 'Thể lực nhẹ với ghế và tường: đứng lên ngồi xuống ghế, chống đẩy tường, squat tựa tường, plank cao', activityEn: 'Chair-and-wall strength: sit-to-stand, wall push-ups, wall squats, high plank', durationVi: '25-30 phút (~130 kcal)', durationEn: '25-30 min (~130 kcal)', type: 'strength' },
  { activityVi: 'Đạp xe tại chỗ hoặc xe đạp ngoài trời, giữ nhịp tim ổn định, không gắng sức', activityEn: 'Stationary or outdoor cycling at a steady, comfortable pace', durationVi: '35-40 phút (~190 kcal)', durationEn: '35-40 min (~190 kcal)', type: 'cardio' },
  { activityVi: 'Nghỉ tích cực: tản bộ 15-20 phút, giãn cơ và thở sâu', activityEn: 'Active recovery: 15-20 min stroll, stretching and deep breathing', durationVi: '15-20 phút (~70 kcal)', durationEn: '15-20 min (~70 kcal)', type: 'recovery' },
  { activityVi: 'Bơi lội nhẹ hoặc bài tập dưới nước (nếu có hồ bơi) để giảm tải khớp gối và cột sống', activityEn: 'Easy swimming or water exercise (if available) to unload knees and spine', durationVi: '30-35 phút (~200 kcal)', durationEn: '30-35 min (~200 kcal)', type: 'cardio' },
  { activityVi: 'Thể lực toàn thân nhẹ: dây kháng lực, máy tập ngồi, nâng hông - tăng sức mạnh mà không nhảy', activityEn: 'Full-body light strength: resistance bands, seated machines, hip thrusts - no jumping', durationVi: '25-30 phút (~140 kcal)', durationEn: '25-30 min (~140 kcal)', type: 'strength' },
  { activityVi: 'Nghỉ hoàn toàn, ngủ đủ 7-8 tiếng; đo lại cân và vòng bụng vào sáng mai', activityEn: 'Full rest and 7-8 hours of sleep; re-measure weight and waist tomorrow morning', durationVi: 'Nghỉ ngơi', durationEn: 'Rest', type: 'recovery' },
];

type LifestyleTip = { titleVi: string; titleEn: string; bodyVi: string; bodyEn: string };

const TIPS: Record<UserHealthProfile['goal'], LifestyleTip[]> = {
  lose: [
    {
      titleVi: 'Uống Nước Đúng Thời Điểm',
      titleEn: 'Time Your Water',
      bodyVi: 'Uống 1 cốc nước ấm (300ml) trước bữa ăn 15-20 phút để tạo cảm giác no và hỗ trợ tiêu hóa.',
      bodyEn: 'Drink 300 ml of warm water 15-20 minutes before meals to aid satiety and digestion.',
    },
    {
      titleVi: 'Trình Tự Ăn Khoa Học',
      titleEn: 'Eat In The Right Order',
      bodyVi: 'Ăn theo thứ tự: canh rau trước, tới đạm (thịt, cá, trứng), rồi cơm tinh bột sau cùng để tránh tăng đường huyết đột ngột.',
      bodyEn: 'Eat soup and vegetables first, protein second, and carbs last to blunt sudden glucose spikes.',
    },
    {
      titleVi: 'Cắt Giảm Đồ Uống Ngọt',
      titleEn: 'Cut Sugary Drinks',
      bodyVi: 'Hạn chế nước ngọt có gas, trà sữa và đồ chiên ngập dầu; thay bằng nước lọc, nước dừa tươi hoặc trà xanh.',
      bodyEn: 'Limit soda, milk tea and deep-fried food; switch to water, fresh coconut water or green tea.',
    },
    {
      titleVi: 'Giấc Ngủ & Hormone Ghrelin',
      titleEn: 'Sleep And Ghrelin',
      bodyVi: 'Ngủ đủ 7-8 tiếng vì thiếu ngủ làm tăng Ghrelin gây thèm đồ ngọt và dầu mỡ.',
      bodyEn: 'Sleep 7-8 hours; short sleep raises ghrelin and drives cravings for sugar and fat.',
    },
  ],
  gain: [
    {
      titleVi: 'Ăn Cả Khi Không Đói',
      titleEn: 'Eat Even Without Hunger',
      bodyVi: 'Ăn thặng dư ngay cả khi không đói: thêm bữa phụ giàu đạm và tinh bột tốt như sữa chua, chuối, yến mạch, các loại hạt.',
      bodyEn: 'Eat the surplus even without hunger: add protein-rich snacks such as yogurt, banana, oats and nuts.',
    },
    {
      titleVi: 'Đạm Ngay Sau Buổi Tập',
      titleEn: 'Protein Right After Training',
      bodyVi: 'Ưu tiên đạm trong 1-2 giờ sau buổi tập để cơ bắp phục hồi và phát triển.',
      bodyEn: 'Prioritise protein within 1-2 hours after training so muscle can repair and grow.',
    },
    {
      titleVi: 'Tăng Dần Khối Lượng Tập',
      titleEn: 'Progressive Overload',
      bodyVi: 'Tăng dần khối lượng tập mỗi 1-2 tuần (progressive overload); đừng tăng cardio quá nhiều vì sẽ đốt hết phần calo thặng dư.',
      bodyEn: 'Add load or reps every 1-2 weeks; keep cardio modest so it does not burn the surplus.',
    },
    {
      titleVi: 'Cân Mỗi Sáng & Ngủ Đủ',
      titleEn: 'Weigh Daily And Sleep Well',
      bodyVi: 'Cân mỗi sáng cùng thời điểm và ngủ 8 tiếng; tăng 0,25-0,5 kg/tuần giúp phần tăng chủ yếu là cơ.',
      bodyEn: 'Weigh yourself at the same time each morning and sleep 8 hours; 0.25-0.5 kg per week favours muscle over fat.',
    },
  ],
  maintain: [
    {
      titleVi: 'Ba Bữa Đều Đặn',
      titleEn: 'Three Regular Meals',
      bodyVi: 'Ăn đúng mức tiêu hao và giữ ba bữa chính đều đặn, không bỏ bữa sáng.',
      bodyEn: 'Eat at expenditure and keep three regular main meals without skipping breakfast.',
    },
    {
      titleVi: 'Theo Dõi Cân Nặng Hàng Tuần',
      titleEn: 'Track Weight Weekly',
      bodyVi: 'Cân mỗi tuần một lần vào cùng thời điểm; dao động ±0,5 kg là bình thường.',
      bodyEn: 'Weigh yourself weekly at the same time; a swing of ±0.5 kg is normal.',
    },
    {
      titleVi: '150 Phút Vận Động Mỗi Tuần',
      titleEn: '150 Active Minutes A Week',
      bodyVi: 'Giữ ít nhất 150 phút vận động vừa mỗi tuần để bảo vệ tim mạch và khối cơ.',
      bodyEn: 'Keep at least 150 minutes of moderate activity per week to protect heart health and muscle mass.',
    },
    {
      titleVi: 'Giấc Ngủ & Hormone Thèm Ăn',
      titleEn: 'Sleep And Appetite Hormones',
      bodyVi: 'Ngủ đủ 7-8 tiếng; thiếu ngủ làm rối loạn hormone thèm ăn và dễ tăng cân ngoài ý muốn.',
      bodyEn: 'Sleep 7-8 hours; poor sleep disrupts appetite hormones and causes unintended weight gain.',
    },
  ],
};

export function getExerciseAdvice(bmi: number, goal: UserHealthProfile['goal']): ExerciseAdvice {
  const lowImpact = bmi >= 28;
  const week = lowImpact
    ? LOW_IMPACT_WEEK
    : goal === 'gain'
      ? MUSCLE_GAIN_WEEK
      : goal === 'maintain'
        ? MAINTENANCE_WEEK
        : FAT_LOSS_WEEK;

  let summaryVi: string;
  let summaryEn: string;
  if (lowImpact) {
    const jointVi = `BMI ${bmi.toFixed(1)} (≥ 28): ưu tiên bài ít áp lực lên khớp gối và cột sống như đi bộ mặt phẳng, đạp xe và bơi lội; tránh chạy bộ, nhảy dây và HIIT nhảy.`;
    const jointEn = `BMI ${bmi.toFixed(1)} (≥28): favour joint-friendly work - flat walking, cycling and swimming; avoid running, jump rope and jumping HIIT.`;
    if (goal === 'gain') {
      summaryVi = `${jointVi} Mục tiêu tăng cơ: 2 buổi thể lực nhẹ mỗi tuần, tăng tải rất chậm và giữ thặng dư nhỏ 5-10%.`;
      summaryEn = `${jointEn} For muscle gain: two light strength sessions weekly, very gradual loading and a small 5-10% surplus.`;
    } else if (goal === 'maintain') {
      summaryVi = `${jointVi} Giữ cân: duy trì 150-200 phút vận động mỗi tuần và 2 buổi thể lực nhẹ để bảo vệ khối cơ.`;
      summaryEn = `${jointEn} Maintenance: 150-200 active minutes weekly plus two light strength sessions to protect muscle.`;
    } else {
      summaryVi = `${jointVi} Giảm mỡ: bắt đầu 25-35 phút/ngày và tăng dần lên 45 phút, hướng tới 200 phút vận động mỗi tuần.`;
      summaryEn = `${jointEn} Fat loss: start at 25-35 min/day and build to 45 min, aiming for 200 active minutes per week.`;
    }
  } else if (goal === 'gain') {
    if (bmi < 18.5) {
      summaryVi = `BMI ${bmi.toFixed(1)} đang nhẹ cân: tập 4 buổi thể lực mỗi tuần với tạ hoặc dây kháng lực, ăn thặng dư 10-15% TDEE và chỉ thêm 1 buổi cardio nhẹ để không đốt hết phần calo.`;
      summaryEn = `BMI ${bmi.toFixed(1)} is underweight: train strength four times a week with weights or bands, eat a 10-15% surplus and keep only one light cardio session.`;
    } else {
      summaryVi = 'Mục tiêu tăng cân / tăng cơ: ưu tiên 4 buổi tập thể lực mỗi tuần và tăng dần tạ hoặc số lần lặp. Cardio chỉ ở mức nhẹ để không đốt hết phần calo thặng dư.';
      summaryEn = 'Gain phase: four strength sessions per week with progressive overload, and only light cardio so the surplus is not burned off.';
    }
  } else if (goal === 'maintain') {
    summaryVi = 'Giữ cân: kết hợp 3 buổi thể lực và 3 buổi cardio mỗi tuần để giữ khối cơ, sức bền và cân nặng ổn định quanh mức tiêu hao.';
    summaryEn = 'Maintenance: three strength and three cardio sessions weekly to hold muscle, endurance and a stable weight.';
  } else if (bmi >= 23) {
    summaryVi = `BMI ${bmi.toFixed(1)} thuộc diện thừa cân: kết hợp đi bộ nhanh, cardio và 2 buổi thể lực mỗi tuần để giảm mỡ mà vẫn giữ cơ.`;
    summaryEn = `BMI ${bmi.toFixed(1)} is in the overweight range: mix brisk walking and cardio with two weekly strength sessions to lose fat while keeping muscle.`;
  } else {
    summaryVi = `BMI ${bmi.toFixed(1)} đang trong ngưỡng khỏe mạnh: chỉ cần thâm hụt nhẹ và tập thể lực đều để giảm mỡ, không nên cắt calo sâu hay cardio quá sức.`;
    summaryEn = `BMI ${bmi.toFixed(1)} is already healthy: use a small deficit and steady strength work; avoid deep cuts or excessive cardio.`;
  }

  const weeklyMinutesGoal = goal === 'gain' ? 150 : goal === 'maintain' ? 200 : lowImpact ? 200 : 250;

  return {
    dailyStepGoal: goal === 'gain' ? 6000 : lowImpact ? 7000 : goal === 'maintain' ? 8000 : 9000,
    calorieBurnGoal: goal === 'gain' ? 200 : goal === 'maintain' ? 300 : lowImpact ? 300 : 450,
    weeklyMinutesGoal,
    isLowImpact: lowImpact,
    workoutSummaryVi: summaryVi,
    workoutSummaryEn: summaryEn,
    weeklySchedule: week.map((item, index) => ({
      dayVi: WEEK_DAYS[index][0],
      dayShortVi: WEEK_DAYS[index][1],
      dayEn: WEEK_DAYS[index][2],
      ...item,
    })),
    lifestyleTips: TIPS[goal],
  };
}

/** Lời khuyên tập luyện riêng cho mục tiêu tăng cân/tăng cơ. */
export const GAIN_TRAINING_FOCUS = {
  titleVi: 'Tăng Cân Nên Tập Gì Hợp Lý?',
  titleEn: 'What Training Is Right For Gaining Weight?',
  itemsVi: [
    'Bài đa khớp trước: squat, deadlift nhẹ, chống đẩy, kéo xà/chèo tạ, đẩy vai - mỗi nhóm cơ 2-3 bài.',
    'Tăng dần tải mỗi 1-2 tuần (thêm 1-2 lần lặp hoặc 2,5-5% tạ) để cơ có lý do phát triển.',
    'Tập lực 3-4 buổi/tuần, chia thân trên - thân dưới, mỗi buổi 45 phút; ngủ đủ 8 tiếng.',
    'Cardio chỉ 1-2 buổi nhẹ 20-25 phút để không đốt hết phần thặng dư calo.',
  ],
  itemsEn: [
    'Start with compound lifts: squats, light deadlifts, push-ups, pull-ups/rows, overhead press - 2-3 moves per muscle group.',
    'Add load every 1-2 weeks (1-2 extra reps or 2.5-5% more weight) so muscle has a reason to grow.',
    'Lift 3-4 times a week with an upper/lower split, 45 minutes per session; sleep a full 8 hours.',
    'Keep cardio to 1-2 easy sessions of 20-25 minutes so it does not burn off the surplus.',
  ],
};

export interface NutritionStrategy {
  labelVi: string;
  labelEn: string;
  tone: 'emerald' | 'amber' | 'rose' | 'sky';
  rulesVi: string[];
  rulesEn: string[];
}

const OBESE_LOSS_RULES = {
  vi: [
    'Đạm nạc 2,0 g/kg cân nặng hiệu chỉnh (ức gà, cá hấp, trứng, đậu hũ), chia đều 3-4 bữa để giữ cơ khi thâm hụt.',
    'Chất xơ 30-40 g/ngày: rau luộc, canh rau, gạo lứt, khoai lang thay cơm trắng - no lâu và giảm mỡ bụng.',
    'Cắt nước ngọt, trà sữa, bánh kẹo và món chiên; giữ thâm hụt 15-25% TDEE, không giảm quá 0,75 kg/tuần.',
    'Ăn canh rau và đạm trước, tinh bột sau cùng; uống 300 ml nước trước bữa 15-20 phút.',
  ],
  en: [
    'Lean protein at 2.0 g/kg of adjusted body weight (chicken breast, steamed fish, eggs, tofu), split across 3-4 meals to keep muscle in a deficit.',
    'Fibre 30-40 g/day: boiled greens, vegetable soup, brown rice and sweet potato instead of white rice - fuller for longer, less belly fat.',
    'Cut soda, milk tea, sweets and fried food; keep the deficit at 15-25% of TDEE and never lose more than 0.75 kg/week.',
    'Eat soup and protein first, carbs last; drink 300 ml of water 15-20 minutes before meals.',
  ],
};

const OVERWEIGHT_LOSS_RULES = {
  vi: [
    'Đạm 2,0 g/kg cân nặng hiệu chỉnh, rải đều các bữa để giảm mỡ mà không mất cơ.',
    'Một nửa đĩa là rau củ; chọn tinh bột chậm (gạo lứt, khoai lang, yến mạch) thay cơm trắng, bánh mì trắng.',
    'Thâm hụt 15-20% TDEE (khoảng 0,5 kg/tuần); tuyệt đối không bỏ bữa để giảm nhanh.',
    'Hạn chế nước ngọt, trà sữa, đồ chiên; thêm 10-15 phút đi bộ sau mỗi bữa chính.',
  ],
  en: [
    'Protein at 2.0 g/kg of adjusted body weight, spread across meals to lose fat without losing muscle.',
    'Half of every plate is vegetables; choose slow carbs (brown rice, sweet potato, oats) over white rice and white bread.',
    'Keep a 15-20% TDEE deficit (about 0.5 kg/week); never skip meals to lose faster.',
    'Limit soda, milk tea and fried food; add a 10-15 minute walk after each main meal.',
  ],
};

const UNDERWEIGHT_GAIN_RULES = {
  vi: [
    'Đạm 1,6-1,8 g/kg/ngày: thêm trứng, sữa, sữa chua Hy Lạp, cá, thịt nạc và đậu hũ vào mỗi bữa.',
    'Thặng dư 10-15% TDEE (khoảng 300 kcal/ngày); tăng 0,25-0,5 kg/tuần để phần lớn là cơ.',
    'Tinh bột tốt quanh buổi tập: cơm, khoai lang, yến mạch, chuối; chia 5-6 bữa nhỏ nếu chóng no.',
    'Không bỏ bữa sáng; thêm bữa phụ trước khi ngủ 1-2 giờ (sữa ấm, các loại hạt, chuối).',
  ],
  en: [
    'Protein at 1.6-1.8 g/kg/day: add eggs, milk, Greek yogurt, fish, lean meat and tofu to every meal.',
    'A 10-15% TDEE surplus (about 300 kcal/day); gain 0.25-0.5 kg/week so most of it is muscle.',
    'Good carbs around training: rice, sweet potato, oats, banana; split into 5-6 small meals if you fill up fast.',
    'Never skip breakfast; add a snack 1-2 hours before bed (warm milk, nuts, banana).',
  ],
};

const OVERWEIGHT_GAIN_RULES = {
  vi: [
    'Ưu tiên tăng cơ thay vì tăng cân: thặng dư nhỏ 5-10% TDEE, tuyệt đối không ăn thả ga.',
    'Đạm 1,8-2,0 g/kg cân nặng hiệu chỉnh; chọn đạm nạc và hạn chế mỡ động vật.',
    'Tập kháng lực 2-3 buổi/tuần + cardio ít lực 150-200 phút/tuần để tái phân bổ năng lượng.',
    'Đo vòng bụng mỗi 2 tuần; nếu bụng tăng nhanh hơn sức mạnh, giảm bớt calo và tăng cardio.',
  ],
  en: [
    'Prioritise muscle gain over weight gain: keep the surplus small at 5-10% of TDEE, never eat freely.',
    'Protein at 1.8-2.0 g/kg of adjusted body weight; choose lean sources and limit animal fat.',
    'Lift 2-3 times a week plus 150-200 minutes of low-impact cardio weekly to improve body composition.',
    'Measure your waist every 2 weeks; if it grows faster than your strength, cut calories and add cardio.',
  ],
};

const OVERWEIGHT_MAINTAIN_RULES = {
  vi: [
    'Giữ calo quanh TDEE nhưng chọn thực phẩm giàu đạm, nhiều xơ và ít đường thay vì ăn theo cảm giác.',
    'Đạm 1,6-1,8 g/kg; ưu tiên cá, ức gà, đậu hũ; giữ chất xơ khoảng 30 g/ngày.',
    'Vận động 200 phút/tuần và 2 buổi thể lực nhẹ; đi bộ nhanh 10-15 phút sau bữa chính.',
    'Ngủ 7-8 tiếng, hạn chế rượu bia và đồ uống có đường để cân nặng không trôi lên.',
  ],
  en: [
    'Eat around TDEE but choose high-protein, high-fibre, low-sugar foods instead of eating by feel.',
    'Protein at 1.6-1.8 g/kg; favour fish, chicken breast and tofu; keep fibre near 30 g/day.',
    'Move 200 minutes a week plus two light strength sessions; take a brisk 10-15 minute walk after main meals.',
    'Sleep 7-8 hours and limit alcohol and sugary drinks so weight does not drift upward.',
  ],
};

const BALANCED_RULES: Record<UserHealthProfile['goal'], { vi: string[]; en: string[] }> = {
  lose: {
    vi: [
      'Thâm hụt nhẹ 10-15% TDEE là đủ; không cắt calo sâu vì dễ mất cơ và mệt mỏi.',
      'Đạm 1,8-2,0 g/kg, rau củ mỗi bữa và tinh bột chậm quanh buổi tập.',
      'Tập thể lực 2-3 buổi/tuần để giữ cơ, cardio 200-250 phút/tuần để tăng tiêu hao.',
      'Theo dõi cân mỗi tuần; giảm 0,25-0,5 kg/tuần là nhịp an toàn.',
    ],
    en: [
      'A mild 10-15% TDEE deficit is enough; deep cuts cost muscle and energy.',
      'Protein at 1.8-2.0 g/kg, vegetables at every meal and slow carbs around training.',
      'Lift 2-3 times a week to keep muscle and do 200-250 minutes of cardio weekly.',
      'Track weight weekly; 0.25-0.5 kg per week is a safe pace.',
    ],
  },
  gain: {
    vi: [
      'Thặng dư nhỏ 10-15% TDEE; tăng 0,25-0,5 kg/tuần để hạn chế tích mỡ.',
      'Đạm 1,6-1,8 g/kg chia đều 4 bữa; đừng dồn hết đạm vào một bữa.',
      'Tập lực 3-4 buổi/tuần, ưu tiên bài đa khớp và tăng tải dần.',
      'Cardio 1-2 buổi nhẹ mỗi tuần; ngủ 8 tiếng để cơ phục hồi.',
    ],
    en: [
      'A small 10-15% TDEE surplus; gain 0.25-0.5 kg/week to limit fat storage.',
      'Protein at 1.6-1.8 g/kg across 4 meals; do not crowd it into one meal.',
      'Lift 3-4 times a week with compound movements and progressive overload.',
      'One or two light cardio sessions weekly; sleep 8 hours for recovery.',
    ],
  },
  maintain: {
    vi: [
      'Ba bữa đều đặn quanh mức TDEE, không bỏ bữa sáng.',
      'Mỗi bữa đủ 1 mặn, 1 canh, 1 xào; đạm 1,6 g/kg và chất xơ 25-30 g/ngày.',
      'Vận động 150-200 phút/tuần và 2 buổi thể lực để giữ khối cơ.',
      'Cân mỗi tuần một lần; dao động ±0,5 kg là bình thường.',
    ],
    en: [
      'Three regular meals around TDEE; never skip breakfast.',
      'Each meal with a main, a soup and a stir-fry; protein 1.6 g/kg and 25-30 g fibre daily.',
      'Move 150-200 minutes a week plus two strength sessions to hold muscle.',
      'Weigh yourself once a week; a ±0.5 kg swing is normal.',
    ],
  },
};

/** Phân bổ dinh dưỡng và nguyên tắc vàng theo thể trạng BMI × mục tiêu. */
export function getNutritionStrategy(bmi: number, goal: UserHealthProfile['goal']): NutritionStrategy {
  if (bmi < 18.5) {
    if (goal === 'gain') {
      return {
        labelVi: 'Nhẹ cân · Tăng cân lành mạnh',
        labelEn: 'Underweight · Healthy weight gain',
        tone: 'sky',
        rulesVi: UNDERWEIGHT_GAIN_RULES.vi,
        rulesEn: UNDERWEIGHT_GAIN_RULES.en,
      };
    }
    return {
      labelVi: goal === 'lose' ? 'Nhẹ cân · Không nên giảm cân' : 'Nhẹ cân · Duy trì & tăng nhẹ',
      labelEn: goal === 'lose' ? 'Underweight · Weight loss not advised' : 'Underweight · Maintain & gain gently',
      tone: 'amber',
      rulesVi: UNDERWEIGHT_GAIN_RULES.vi,
      rulesEn: UNDERWEIGHT_GAIN_RULES.en,
    };
  }
  if (bmi >= 25) {
    if (goal === 'gain') {
      return {
        labelVi: 'Béo phì · Tăng cơ, không tăng mỡ',
        labelEn: 'Obese · Build muscle, not fat',
        tone: 'amber',
        rulesVi: OVERWEIGHT_GAIN_RULES.vi,
        rulesEn: OVERWEIGHT_GAIN_RULES.en,
      };
    }
    if (goal === 'maintain') {
      return {
        labelVi: 'Béo phì · Giữ cân an toàn',
        labelEn: 'Obese · Safe maintenance',
        tone: 'amber',
        rulesVi: OVERWEIGHT_MAINTAIN_RULES.vi,
        rulesEn: OVERWEIGHT_MAINTAIN_RULES.en,
      };
    }
    return {
      labelVi: 'Béo phì · Giảm cân',
      labelEn: 'Obese · Weight loss',
      tone: 'rose',
      rulesVi: OBESE_LOSS_RULES.vi,
      rulesEn: OBESE_LOSS_RULES.en,
    };
  }
  if (bmi >= 23) {
    if (goal === 'gain') {
      return {
        labelVi: 'Thừa cân · Tăng cơ',
        labelEn: 'Overweight · Muscle gain',
        tone: 'amber',
        rulesVi: OVERWEIGHT_GAIN_RULES.vi,
        rulesEn: OVERWEIGHT_GAIN_RULES.en,
      };
    }
    if (goal === 'maintain') {
      return {
        labelVi: 'Thừa cân · Giữ cân',
        labelEn: 'Overweight · Maintenance',
        tone: 'amber',
        rulesVi: OVERWEIGHT_MAINTAIN_RULES.vi,
        rulesEn: OVERWEIGHT_MAINTAIN_RULES.en,
      };
    }
    return {
      labelVi: 'Thừa cân · Giảm cân',
      labelEn: 'Overweight · Weight loss',
      tone: 'amber',
      rulesVi: OVERWEIGHT_LOSS_RULES.vi,
      rulesEn: OVERWEIGHT_LOSS_RULES.en,
    };
  }
  return {
    labelVi: goal === 'gain' ? 'Cân đối · Tăng cân' : goal === 'lose' ? 'Cân đối · Giảm mỡ' : 'Cân đối · Giữ cân',
    labelEn: goal === 'gain' ? 'Healthy range · Gain' : goal === 'lose' ? 'Healthy range · Fat loss' : 'Healthy range · Maintain',
    tone: 'emerald',
    rulesVi: BALANCED_RULES[goal].vi,
    rulesEn: BALANCED_RULES[goal].en,
  };
}

export type BodyTypeBand = 'underweight' | 'healthy' | 'overweight' | 'obese';

export interface AutoMealDishSlot {
  dishId: string;
  calories: number;
}

export interface AutoMealMainMeal {
  main: AutoMealDishSlot;
  soup: AutoMealDishSlot;
  veg: AutoMealDishSlot;
  riceBowls: number;
  calories: number;
}

export interface AutoMealSnackItem {
  labelVi: string;
  labelEn: string;
  calories: number;
  dessertDishId?: string;
}

export interface BodyTypeMealSuggestion {
  band: BodyTypeBand;
  strategyLabelVi: string;
  strategyLabelEn: string;
  tone: NutritionStrategy['tone'];
  targetCalories: number;
  totalCalories: number;
  gapCalories: number;
  riceBowls: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
  breakfast: AutoMealDishSlot;
  lunch: AutoMealMainMeal;
  dinner: AutoMealMainMeal;
  snacks: AutoMealSnackItem[];
  reasonsVi: string[];
  reasonsEn: string[];
}

const RICE_BOWL_KCAL = 200;
const RICE_BOWL_MACROS = { protein: 4, carbs: 44, fat: 0.4 };
const YOGURT_SNACK = {
  key: 'yogurt',
  labelVi: '1 hộp sữa chua Hy Lạp không đường (~100 kcal)',
  labelEn: '1 plain Greek yogurt (~100 kcal)',
  calories: 100,
  protein: 10,
  carbs: 6,
  fat: 3,
};
const FRUIT_SNACK = {
  key: 'fruit',
  labelVi: '1 quả táo hoặc chuối (~90 kcal)',
  labelEn: '1 apple or banana (~90 kcal)',
  calories: 90,
  protein: 0,
  carbs: 23,
  fat: 0,
};
const GAIN_SNACK = {
  key: 'gain',
  labelVi: '1 ly sữa nguyên kem + 1 nắm hạt điều (~250 kcal)',
  labelEn: '1 glass of whole milk + a handful of cashews (~250 kcal)',
  calories: 250,
  protein: 12,
  carbs: 25,
  fat: 12,
};

type MealSearch = { main: Recipe; soup: Recipe; veg: Recipe; rice: number; calories: number; score: number };
type SnackCandidate = AutoMealSnackItem & { key: string; protein: number; carbs: number; fat: number };

function roundRiceBowls(value: number): number {
  return Math.round(value * 2) / 2;
}

/** Ghép 1 mâm cơm (mặn + canh + xào) + cơm trắng sao cho sát mục tiêu calo của bữa. */
function findMeal(
  mains: Recipe[],
  soups: Recipe[],
  vegs: Recipe[],
  target: number,
  riceMin: number,
  riceMax: number,
  leanMode: boolean,
  gainMode: boolean,
  excludeMainId?: string,
  lunchSoupId?: string,
  lunchVegId?: string,
): MealSearch | null {
  const mainPool = excludeMainId && mains.length > 1 ? mains.filter((dish) => dish.id !== excludeMainId) : mains;
  let best: MealSearch | null = null;
  for (const main of mainPool) {
    for (const soup of soups) {
      for (const veg of vegs) {
        const baseCalories = main.calories + soup.calories + veg.calories;
        const rice = Math.min(riceMax, Math.max(riceMin, roundRiceBowls((target - baseCalories) / RICE_BOWL_KCAL)));
        const calories = baseCalories + Math.round(rice * RICE_BOWL_KCAL);
        let score = Math.abs(calories - target);
        const fatShare = ((main.fat + soup.fat + veg.fat) * 9) / Math.max(1, calories);
        if (leanMode) {
          if (fatShare > 0.3) score += (fatShare - 0.3) * 500;
          if (main.calories > 430) score += 40;
          score -= Math.min(25, main.protein * 0.6);
        }
        if (gainMode) {
          score -= Math.min(20, main.protein * 0.5);
          if (main.calories < 240) score += 35;
        }
        if (lunchSoupId && soups.length > 1 && soup.id === lunchSoupId) score += 30;
        if (lunchVegId && vegs.length > 1 && veg.id === lunchVegId) score += 15;
        if (!best || score < best.score) best = { main, soup, veg, rice, calories, score };
      }
    }
  }
  return best;
}

/**
 * Tự động chọn thực đơn cả ngày cho đúng thể trạng: béo/thừa cân ưu tiên đạm nạc,
 * món hấp luộc và ít cơm; nhẹ cân tăng cân thêm cơm, bữa phụ và món đậm năng lượng.
 * Chỉ dùng món Việt có sẵn trong app để mâm cơm giữ đúng cấu trúc mặn - canh - xào.
 */
export function suggestBodyTypeMeals(
  metrics: Pick<HealthMetrics, 'bmi' | 'targetDailyCalories' | 'calorieDelta'>,
  goal: UserHealthProfile['goal'],
  recipes: Recipe[],
): BodyTypeMealSuggestion | null {
  const { bmi, targetDailyCalories: target, calorieDelta } = metrics;
  const localDishes = recipes.filter(
    (dish) => !dish.isCustom && !dish.source && (dish.countryCode === 'VN' || !dish.countryCode),
  );
  const mains = localDishes.filter(
    (dish) => dish.category === 'man' || dish.category === 'chay' || (dish.category === 'xao' && dish.protein >= 20),
  );
  const soups = localDishes.filter((dish) => dish.category === 'canh');
  const vegs = localDishes.filter((dish) => dish.category === 'xao' && dish.protein < 20);
  const desserts = localDishes.filter((dish) => dish.category === 'trang_mieng');
  const breakfastPool = localDishes.filter((dish) => dish.mealTime === 'sang');
  const lightBreakfast = localDishes.filter((dish) => dish.category === 'chay');
  const breakfastCandidates = [
    ...breakfastPool,
    ...lightBreakfast.filter((dish) => !breakfastPool.some((item) => item.id === dish.id)),
  ];
  if (!breakfastCandidates.length || !mains.length || !soups.length || !vegs.length) return null;

  const band: BodyTypeBand = bmi < 18.5 ? 'underweight' : bmi < 23 ? 'healthy' : bmi < 25 ? 'overweight' : 'obese';
  const strategy = getNutritionStrategy(bmi, goal);
  const leanMode = goal === 'lose' || bmi >= 23;
  const gainMode = goal === 'gain';
  const riceMin = goal === 'gain' ? 0.5 : 0;
  const riceMax = goal === 'gain' ? (bmi < 23 ? 2.5 : 2) : bmi >= 25 ? 1.5 : 2;

  const breakfastTarget = target * MEAL_KCAL_SPLIT.sang;
  const breakfastDish = breakfastCandidates.reduce((best, dish) =>
    Math.abs(dish.calories - breakfastTarget) < Math.abs(best.calories - breakfastTarget) ? dish : best,
  );
  const lunch = findMeal(
    mains,
    soups,
    vegs,
    target * MEAL_KCAL_SPLIT.trua,
    riceMin,
    riceMax,
    leanMode,
    gainMode,
    breakfastDish.id,
  );
  const dinner = lunch
    ? findMeal(
        mains,
        soups,
        vegs,
        target * MEAL_KCAL_SPLIT.toi,
        riceMin,
        riceMax,
        leanMode,
        gainMode,
        lunch.main.id,
        lunch.soup.id,
        lunch.veg.id,
      )
    : null;
  if (!lunch || !dinner) return null;

  const snackPool: SnackCandidate[] = [];
  if (goal === 'gain' && desserts.length) {
    const dessert = desserts[0];
    snackPool.push({
      key: `dessert-${dessert.id}`,
      labelVi: `${dessert.title} (~${dessert.calories} kcal)`,
      labelEn: `${dessert.titleEn} (~${dessert.calories} kcal)`,
      calories: dessert.calories,
      dessertDishId: dessert.id,
      protein: dessert.protein,
      carbs: dessert.carbs,
      fat: dessert.fat,
    });
  }
  if (goal === 'gain') snackPool.push(GAIN_SNACK);
  snackPool.push(YOGURT_SNACK, FRUIT_SNACK);

  let remaining = target - (breakfastDish.calories + lunch.calories + dinner.calories);
  const snacks: SnackCandidate[] = [];
  const usedSnackKeys = new Set<string>();
  for (let index = 0; index < 2; index += 1) {
    const eligible = snackPool.filter(
      (item) => !usedSnackKeys.has(item.key) && remaining >= item.calories * 0.55,
    );
    if (!eligible.length) break;
    eligible.sort((a, b) => Math.abs(a.calories - remaining) - Math.abs(b.calories - remaining));
    const picked = eligible[0];
    usedSnackKeys.add(picked.key);
    snacks.push(picked);
    remaining -= picked.calories;
  }

  const riceBowls = lunch.rice + dinner.rice;
  const totalCalories =
    breakfastDish.calories +
    lunch.calories +
    dinner.calories +
    snacks.reduce((sum, item) => sum + item.calories, 0);
  const gapCalories = totalCalories - target;

  const dishMacros = [
    breakfastDish,
    lunch.main,
    lunch.soup,
    lunch.veg,
    dinner.main,
    dinner.soup,
    dinner.veg,
  ].reduce(
    (sum, dish) => ({
      protein: sum.protein + dish.protein,
      carbs: sum.carbs + dish.carbs,
      fat: sum.fat + dish.fat,
    }),
    { protein: 0, carbs: 0, fat: 0 },
  );
  const snackMacros = snacks.reduce(
    (sum, item) => ({ protein: sum.protein + item.protein, carbs: sum.carbs + item.carbs, fat: sum.fat + item.fat }),
    { protein: 0, carbs: 0, fat: 0 },
  );
  const proteinGrams = Math.round(dishMacros.protein + snackMacros.protein + RICE_BOWL_MACROS.protein * riceBowls);
  const carbGrams = Math.round(dishMacros.carbs + snackMacros.carbs + RICE_BOWL_MACROS.carbs * riceBowls);
  const fatGrams = Math.round(dishMacros.fat + snackMacros.fat + RICE_BOWL_MACROS.fat * riceBowls);

  const riceTextVi = (value: number) => `${value.toString().replace('.', ',')} chén`;
  const riceRangeVi = `${Math.min(lunch.rice, dinner.rice).toString().replace('.', ',')}-${Math.max(lunch.rice, dinner.rice).toString().replace('.', ',')} chén`;
  const riceRangeEn = `${Math.min(lunch.rice, dinner.rice)}-${Math.max(lunch.rice, dinner.rice)} rice bowls`;
  const gapAbs = Math.abs(gapCalories);
  const gapPhraseVi =
    gapCalories > 0 ? `cao hơn mục tiêu ${gapAbs} kcal` : gapCalories < 0 ? `thấp hơn mục tiêu ${gapAbs} kcal` : 'sát mục tiêu';
  const gapPhraseEn =
    gapCalories > 0 ? `${gapAbs} kcal above target` : gapCalories < 0 ? `${gapAbs} kcal below target` : 'right on target';
  const deltaAbs = Math.abs(Math.round(calorieDelta));
  const reasonsVi: string[] = [];
  const reasonsEn: string[] = [];

  if (band === 'underweight') {
    reasonsVi.push(
      `Thêm ${riceTextVi(riceBowls)} cơm/ngày và ${snacks.length} bữa phụ để tạo thặng dư ${deltaAbs ? `${deltaAbs} kcal/ngày` : 'calo an toàn'}.`,
    );
    reasonsVi.push(`Tổng gợi ý ${totalCalories} kcal ${gapPhraseVi}; ưu tiên đạm động vật và tinh bột quanh buổi tập.`);
    reasonsVi.push('Tập kháng lực 3-4 buổi/tuần để phần calo thừa chuyển vào cơ thay vì mỡ.');
    reasonsEn.push(
      `Add ${riceBowls} rice bowls/day and ${snacks.length} snacks to build a ${deltaAbs ? `${deltaAbs} kcal/day` : 'safe'} surplus.`,
    );
    reasonsEn.push(`The plan totals ${totalCalories} kcal, ${gapPhraseEn}; favour animal protein and carbs around training.`);
    reasonsEn.push('Lift 3-4 times a week so the surplus becomes muscle instead of fat.');
  } else if (band === 'obese' || band === 'overweight') {
    if (goal === 'gain') {
      reasonsVi.push(`Giữ thặng dư nhỏ (${deltaAbs} kcal/ngày) và chọn đạm nạc để tăng cơ, không tăng mỡ.`);
      reasonsVi.push(`Tổng gợi ý ${totalCalories} kcal ${gapPhraseVi}; bữa chính ${riceRangeVi} cơm.`);
      reasonsVi.push('Ưu tiên món hấp, luộc; hạn chế kho, chiên và nước ngọt.');
      reasonsEn.push(`Keep a small ${deltaAbs} kcal/day surplus with lean protein so you gain muscle, not fat.`);
      reasonsEn.push(`The plan totals ${totalCalories} kcal, ${gapPhraseEn}; ${riceRangeEn} per main meal.`);
      reasonsEn.push('Choose steamed or boiled dishes; limit braised, fried food and sugary drinks.');
    } else {
      reasonsVi.push(
        goal === 'maintain'
          ? `Bữa chính ${riceRangeVi} cơm, tăng canh rau và đạm nạc để giữ cân quanh mức tiêu hao.`
          : `Bữa chính chỉ ${riceRangeVi} cơm, tăng canh rau và đạm nạc để giữ thâm hụt ${deltaAbs} kcal/ngày.`,
      );
      reasonsVi.push(`Tổng gợi ý ${totalCalories} kcal ${gapPhraseVi}; đủ đạm và xơ nên no lâu.`);
      reasonsVi.push('Chọn món hấp, luộc thay vì kho, chiên; bỏ nước ngọt và trà sữa.');
      reasonsEn.push(
        goal === 'maintain'
          ? `Main meals carry ${riceRangeEn} with extra soup and lean protein to hold weight around expenditure.`
          : `Main meals carry only ${riceRangeEn}, with extra soup and lean protein for a ${deltaAbs} kcal/day deficit.`,
      );
      reasonsEn.push(`The plan totals ${totalCalories} kcal, ${gapPhraseEn}; enough protein and fibre to stay full.`);
      reasonsEn.push('Choose steamed or boiled dishes over braised and fried food; skip soda and milk tea.');
    }
  } else {
    const healthyFirstVi =
      goal === 'gain'
        ? `Thêm ${riceTextVi(riceBowls)} cơm/ngày và bữa phụ giàu đạm để tăng cân từ từ.`
        : goal === 'lose'
          ? `Giảm nhẹ cơm còn ${riceTextVi(riceBowls)}/ngày, giữ đạm nạc và rau mỗi bữa.`
          : `Ba bữa cân đối quanh mức tiêu hao, mỗi bữa đủ mặn - canh - xào.`;
    const healthyFirstEn =
      goal === 'gain'
        ? `Add ${riceBowls} rice bowls/day plus protein-rich snacks for steady weight gain.`
        : goal === 'lose'
          ? `Trim rice to ${riceBowls} bowls/day while keeping lean protein and vegetables at every meal.`
          : 'Three balanced meals around expenditure, each with a main, a soup and a vegetable dish.';
    reasonsVi.push(healthyFirstVi);
    reasonsVi.push(`Tổng gợi ý ${totalCalories} kcal ${gapPhraseVi}; đạm ${proteinGrams} g và chất xơ từ rau, canh.`);
    reasonsVi.push(
      goal === 'gain'
        ? 'Tập kháng lực 3-4 buổi/tuần và chỉ thêm 1-2 buổi cardio nhẹ.'
        : goal === 'lose'
          ? 'Tập lực 2-3 buổi/tuần để giữ cơ, cardio 200-250 phút/tuần.'
          : 'Vận động 150-200 phút/tuần và 2 buổi thể lực để giữ khối cơ.',
    );
    reasonsEn.push(healthyFirstEn);
    reasonsEn.push(`The plan totals ${totalCalories} kcal, ${gapPhraseEn}; ${proteinGrams} g protein plus fibre from greens and soup.`);
    reasonsEn.push(
      goal === 'gain'
        ? 'Lift 3-4 times a week and keep only 1-2 easy cardio sessions.'
        : goal === 'lose'
          ? 'Lift 2-3 times a week to keep muscle and do 200-250 minutes of cardio weekly.'
          : 'Move 150-200 minutes a week plus two strength sessions to hold muscle.',
    );
  }

  return {
    band,
    strategyLabelVi: strategy.labelVi,
    strategyLabelEn: strategy.labelEn,
    tone: strategy.tone,
    targetCalories: target,
    totalCalories,
    gapCalories,
    riceBowls,
    proteinGrams,
    carbGrams,
    fatGrams,
    breakfast: { dishId: breakfastDish.id, calories: breakfastDish.calories },
    lunch: {
      main: { dishId: lunch.main.id, calories: lunch.main.calories },
      soup: { dishId: lunch.soup.id, calories: lunch.soup.calories },
      veg: { dishId: lunch.veg.id, calories: lunch.veg.calories },
      riceBowls: lunch.rice,
      calories: lunch.calories,
    },
    dinner: {
      main: { dishId: dinner.main.id, calories: dinner.main.calories },
      soup: { dishId: dinner.soup.id, calories: dinner.soup.calories },
      veg: { dishId: dinner.veg.id, calories: dinner.veg.calories },
      riceBowls: dinner.rice,
      calories: dinner.calories,
    },
    snacks: snacks.map((item) => ({
      labelVi: item.labelVi,
      labelEn: item.labelEn,
      calories: item.calories,
      dessertDishId: item.dessertDishId,
    })),
    reasonsVi,
    reasonsEn,
  };
}

/** 1 kg mô mỡ ≈ 7700 kcal, quy đổi nhịp độ kg/tuần sang kcal/ngày. */
export const KCAL_PER_KG = 7700;

export const PACE_OPTIONS: Record<
  WeightChangePace,
  { kgPerWeek: number; labelVi: string; labelEn: string; descVi: string; descEn: string }
> = {
  slow: {
    kgPerWeek: 0.25,
    labelVi: 'Nhẹ nhàng',
    labelEn: 'Gentle',
    descVi: '0,25 kg/tuần · ít đói, dễ giữ lâu dài',
    descEn: '0.25 kg/week · minimal hunger, easy to keep',
  },
  steady: {
    kgPerWeek: 0.5,
    labelVi: 'Vừa phải',
    labelEn: 'Steady',
    descVi: '0,5 kg/tuần · mức khuyến nghị cho hầu hết mọi người',
    descEn: '0.5 kg/week · recommended for most people',
  },
  fast: {
    kgPerWeek: 0.75,
    labelVi: 'Nhanh',
    labelEn: 'Fast',
    descVi: '0,75 kg/tuần · chỉ nên dùng khi có theo dõi',
    descEn: '0.75 kg/week · use with monitoring',
  },
};

export const ACTIVITY_MULTIPLIERS: Record<UserHealthProfile['activityLevel'], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABELS: Record<UserHealthProfile['activityLevel'], { vi: string; en: string }> = {
  sedentary: { vi: 'Ít vận động (ngồi nhiều)', en: 'Sedentary (desk job)' },
  light: { vi: 'Nhẹ (tập 1-3 buổi/tuần)', en: 'Light (1-3 sessions/week)' },
  moderate: { vi: 'Vừa (tập 3-5 buổi/tuần)', en: 'Moderate (3-5 sessions/week)' },
  active: { vi: 'Nhiều (tập 6-7 buổi/tuần)', en: 'Active (6-7 sessions/week)' },
  very_active: { vi: 'Rất nhiều (lao động nặng / VĐV)', en: 'Very active (athlete / heavy labor)' },
};

export const GOAL_LABELS: Record<
  UserHealthProfile['goal'],
  { vi: string; en: string; descVi: string; descEn: string }
> = {
  lose: { vi: 'Giảm cân', en: 'Lose weight', descVi: 'Thâm hụt calo, giữ cơ bắp', descEn: 'Calorie deficit, preserve muscle' },
  maintain: { vi: 'Giữ cân', en: 'Maintain', descVi: 'Ăn bằng mức tiêu hao', descEn: 'Eat at maintenance' },
  gain: { vi: 'Tăng cân', en: 'Gain weight', descVi: 'Thặng dư calo, ưu tiên tăng cơ', descEn: 'Calorie surplus, lean gains' },
};

export const MEAL_KCAL_SPLIT = { sang: 0.25, trua: 0.4, toi: 0.3, phu: 0.05 } as const;

/**
 * Đề xuất mục tiêu cân nặng theo chuẩn BMI WHO Châu Á (18.5 - 22.9):
 * - BMI >= 23 (thừa cân / béo phì) -> giảm cân
 * - BMI < 18.5 (nhẹ cân / gầy) -> tăng cân
 * - 18.5 <= BMI < 23 (bình thường) -> giữ cân
 */
export function getRecommendedGoalForBmi(bmi: number): UserHealthProfile['goal'] {
  if (!Number.isFinite(bmi) || bmi <= 0) return 'maintain';
  if (bmi >= 23) return 'lose';
  if (bmi < 18.5) return 'gain';
  return 'maintain';
}

export function getRecommendedTargetWeightForHeight(
  weight: number,
  heightCm: number,
  goal: UserHealthProfile['goal'],
): number {
  if (!Number.isFinite(heightCm) || heightCm <= 0) return weight;
  const hM = heightCm / 100;
  const minHealthy = Math.round(18.5 * hM * hM * 10) / 10;
  const maxHealthy = Math.round(22.9 * hM * hM * 10) / 10;
  if (goal === 'lose') return Math.min(weight, maxHealthy);
  if (goal === 'gain') return Math.max(weight, minHealthy);
  return weight;
}

export interface SafetyNote {
  vi: string;
  en: string;
  tone: 'info' | 'warning' | 'danger';
}

export interface HealthMetrics {
  bmi: number;
  bmr: number;
  tdee: number;
  targetDailyCalories: number;
  isOverweightOrObese: boolean;
  bmiClassification: {
    statusVi: string;
    statusEn: string;
    color: string;
    adviceVi: string;
    adviceEn: string;
  };
  exerciseAdvice: ExerciseAdvice;
  mealCombos: MealCombo[];
  pace: WeightChangePace;
  /** Âm = thâm hụt, dương = thặng dư, 0 = giữ cân. */
  calorieDelta: number;
  deltaPercent: number;
  expectedKgPerWeek: number;
  macroTargets: MacroTargets;
  macroCalories: { protein: number; carbs: number; fat: number };
  safeFloor: number;
  isClamped: boolean;
  healthyWeightRange: { min: number; max: number };
  weeksToTarget: number | null;
  targetDate: string | null;
  waterTargetMl: number;
  safetyNotes: SafetyNote[];
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function localDateKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * BMR Mifflin-St Jeor, TDEE theo hệ số vận động, mục tiêu calo theo nhịp độ
 * kg/tuần của chính người dùng (không ép giảm cân chỉ vì BMI cao).
 */
export function calculateHealthMetrics(
  gender: UserHealthProfile['gender'],
  age: number,
  weight: number,
  height: number,
  activityLevel: UserHealthProfile['activityLevel'],
  goal: UserHealthProfile['goal'],
  options: { pace?: WeightChangePace; targetWeight?: number } = {},
): HealthMetrics {
  const pace: WeightChangePace = options.pace || 'steady';
  const hM = height / 100;
  const bmi = round1(weight / (hM * hM));
  const bmr = Math.round(10 * weight + 6.25 * height - 5 * age + (gender === 'male' ? 5 : -161));
  const tdee = Math.round(bmr * (ACTIVITY_MULTIPLIERS[activityLevel] || 1.375));
  const isOverweightOrObese = bmi >= 23;
  const safeFloor = gender === 'male' ? 1500 : 1200;
  const safetyNotes: SafetyNote[] = [];

  const paceDelta = Math.round((PACE_OPTIONS[pace].kgPerWeek * KCAL_PER_KG) / 7);
  let requestedDelta = goal === 'lose' ? -paceDelta : goal === 'gain' ? paceDelta : 0;

  if (goal === 'lose' && bmi < 18.5) {
    requestedDelta = 0;
    safetyNotes.push({
      vi: 'BMI dưới 18,5: giảm cân không được khuyến khích. App giữ mức calo bằng tiêu hao và khuyên bạn tăng cân lành mạnh.',
      en: 'BMI below 18.5: weight loss is not advised. Calories are set at maintenance instead.',
      tone: 'danger',
    });
  }

  if (age < 18 && requestedDelta !== 0) {
    requestedDelta = Math.sign(requestedDelta) * Math.min(Math.abs(requestedDelta), 275);
    safetyNotes.push({
      vi: 'Người dưới 18 tuổi đang phát triển: app giới hạn thay đổi ở mức 0,25 kg/tuần. Nên hỏi thêm bác sĩ dinh dưỡng.',
      en: 'Under 18 and still growing: change is capped at 0.25 kg/week. Consult a dietitian.',
      tone: 'warning',
    });
  }

  let isClamped = false;
  let deficitClamped = false;
  let surplusClamped = false;
  let floorRaised = false;
  const maxDeficit = Math.round(tdee * 0.25);
  const maxSurplus = Math.round(tdee * 0.2);
  if (requestedDelta < -maxDeficit) {
    requestedDelta = -maxDeficit;
    isClamped = true;
    deficitClamped = true;
  } else if (requestedDelta > maxSurplus) {
    requestedDelta = maxSurplus;
    isClamped = true;
    surplusClamped = true;
  }

  let target = requestedDelta === 0 ? tdee : Math.round((tdee + requestedDelta) / 10) * 10;
  if (goal === 'lose' && target < safeFloor) {
    target = safeFloor;
    isClamped = true;
    floorRaised = true;
  }

  const calorieDelta = target - tdee;
  // Ghi chú phải trích đúng con số cuối cùng sau khi làm tròn, không dùng mức chặn thô.
  const appliedChange = Math.abs(calorieDelta);
  if (deficitClamped && calorieDelta < 0) {
    safetyNotes.push({
      vi: `Nhịp độ này vượt quá 25% mức tiêu hao (${tdee} kcal). App hạ thâm hụt còn ${appliedChange} kcal/ngày để không mất cơ và rối loạn chuyển hóa.`,
      en: `That pace exceeds 25% of your ${tdee} kcal expenditure, so the deficit is reduced to ${appliedChange} kcal/day.`,
      tone: 'warning',
    });
  }
  if (surplusClamped && calorieDelta > 0) {
    safetyNotes.push({
      vi: `Thặng dư được giới hạn ở 20% mức tiêu hao (${appliedChange} kcal/ngày) để tăng cân không bị tích mỡ quá nhanh.`,
      en: `Surplus is capped at 20% of expenditure (${appliedChange} kcal/day) to limit fat gain.`,
      tone: 'info',
    });
  }
  if (floorRaised) {
    safetyNotes.push({
      vi: `Đã nâng mục tiêu lên ngưỡng an toàn ${safeFloor} kcal/ngày cho ${gender === 'male' ? 'nam' : 'nữ'}. Muốn giảm nhanh hơn hãy tăng vận động thay vì ăn ít hơn.`,
      en: `Raised to the safe floor of ${safeFloor} kcal/day for ${gender === 'male' ? 'men' : 'women'}. Add activity instead of eating less.`,
      tone: 'warning',
    });
  }

  const deltaPercent = tdee > 0 ? Math.round((calorieDelta / tdee) * 100) : 0;
  const expectedKgPerWeek =
    Math.round(((Math.abs(calorieDelta) * 7) / KCAL_PER_KG) * 100) / 100 * (calorieDelta < 0 ? -1 : calorieDelta > 0 ? 1 : 0);

  // Người BMI cao tính đạm theo cân nặng hiệu chỉnh để không cộng quá nhiều calo.
  const idealWeight = round1(22 * hM * hM);
  const referenceWeight = bmi >= 25 ? round1(idealWeight + 0.25 * (weight - idealWeight)) : weight;
  const proteinFactor = goal === 'lose' ? 2 : goal === 'gain' ? 1.8 : 1.6;
  let protein = Math.round(referenceWeight * proteinFactor);
  if (protein * 4 > target * 0.35) protein = Math.floor((target * 0.35) / 4);
  let fat = Math.round((target * (goal === 'gain' ? 0.27 : 0.25)) / 9);
  if (fat * 9 > target * 0.35) fat = Math.floor((target * 0.35) / 9);
  const carbs = Math.max(0, Math.round((target - protein * 4 - fat * 9) / 4));
  const fiber = Math.min(45, Math.max(25, Math.round((target / 1000) * 14)));
  const macroTargets: MacroTargets = { protein, carbs, fat, fiber };
  const macroCalories = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 };

  const waterTargetMl =
    Math.round((weight * 35 + (activityLevel === 'active' || activityLevel === 'very_active' ? 500 : 0)) / 50) * 50;

  const healthyWeightRange = { min: round1(18.5 * hM * hM), max: round1(22.9 * hM * hM) };
  let weeksToTarget: number | null = null;
  let targetDate: string | null = null;
  const targetWeight = options.targetWeight;
  if (targetWeight && targetWeight > 0) {
    const diff = targetWeight - weight;
    const directionMatches = (goal === 'lose' && diff < 0) || (goal === 'gain' && diff > 0);
    if (directionMatches && calorieDelta !== 0) {
      const weeklyKg = (Math.abs(calorieDelta) * 7) / KCAL_PER_KG;
      weeksToTarget = Math.ceil((Math.abs(diff) / weeklyKg) * 10) / 10;
      targetDate = localDateKey(new Date(Date.now() + weeksToTarget * 7 * 86400000));
    } else if (!directionMatches && diff !== 0) {
      safetyNotes.push({
        vi: `Cân nặng mục tiêu (${targetWeight} kg) đang ngược hướng với mục tiêu ${GOAL_LABELS[goal].vi.toLowerCase()}. Đổi mục tiêu hoặc chỉnh lại cân nặng mong muốn.`,
        en: `Target weight (${targetWeight} kg) conflicts with the "${GOAL_LABELS[goal].en.toLowerCase()}" goal. Adjust one of them.`,
        tone: 'warning',
      });
    }
    if (targetWeight < healthyWeightRange.min || targetWeight > healthyWeightRange.max) {
      safetyNotes.push({
        vi: `Với chiều cao ${height} cm, khoảng cân nặng khỏe mạnh theo chuẩn Châu Á là ${healthyWeightRange.min}-${healthyWeightRange.max} kg.`,
        en: `At ${height} cm, the healthy Asian BMI range is ${healthyWeightRange.min}-${healthyWeightRange.max} kg.`,
        tone: 'info',
      });
    }
  }

  if (goal === 'gain' && isOverweightOrObese) {
    safetyNotes.push({
      vi: 'BMI đang từ 23 trở lên: nếu muốn tăng cơ hãy tập kháng lực và giữ thặng dư nhỏ, đừng tăng nhanh.',
      en: 'BMI is 23+: for muscle gain keep the surplus small and lift weights rather than gaining fast.',
      tone: 'info',
    });
  }

  let bmiClassification = {
    statusVi: 'Bình thường',
    statusEn: 'Normal weight',
    color: 'emerald',
    adviceVi: 'Chỉ số cơ thể lý tưởng! Hãy duy trì chế độ ăn cân đối 1 mặn, 1 canh, 1 xào giàu chất xơ.',
    adviceEn: 'Healthy weight! Maintain a balanced diet rich in clean protein and fresh vegetables.',
  };

  if (bmi < 18.5) {
    bmiClassification = {
      statusVi: 'Nhẹ cân',
      statusEn: 'Underweight',
      color: 'amber',
      adviceVi: 'Bạn hơi nhẹ cân. Nên bổ sung thêm các món giàu đạm như thịt kho, cá béo và canh dinh dưỡng.',
      adviceEn: 'Slightly underweight. Boost healthy protein intake with savory braised dishes and hearty soups.',
    };
  } else if (bmi >= 23 && bmi < 25) {
    bmiClassification = {
      statusVi: 'Thừa cân / Tiền béo phì',
      statusEn: 'Overweight',
      color: 'amber',
      adviceVi: 'Chỉ số BMI ở mức Thừa Cân theo chuẩn Châu Á. Chọn mục tiêu Giảm Cân, hạn chế đồ chiên nhiều dầu và vận động 30-45 phút mỗi ngày.',
      adviceEn: 'Above the Asian healthy range. Pick the weight-loss goal, cut fried food and move 30-45 minutes daily.',
    };
  } else if (bmi >= 25) {
    bmiClassification = {
      statusVi: 'Béo phì',
      statusEn: 'Obese',
      color: 'rose',
      adviceVi: 'Chỉ số BMI ở mức Béo Phì (≥ 25). Nên chọn Giảm Cân nhịp độ vừa phải, ưu tiên ức gà, cá hấp, canh bí đao, rau luộc và cardio nhẹ để bảo vệ tim mạch, khớp gối.',
      adviceEn: 'BMI indicates obesity (≥ 25). Choose a steady deficit with lean protein, soups and low-impact cardio.',
    };
  }

  return {
    bmi,
    bmr,
    tdee,
    targetDailyCalories: target,
    isOverweightOrObese,
    bmiClassification,
    exerciseAdvice: getExerciseAdvice(bmi, goal),
    mealCombos: getMealCombos(goal),
    pace,
    calorieDelta,
    deltaPercent,
    expectedKgPerWeek,
    macroTargets,
    macroCalories,
    safeFloor,
    isClamped,
    healthyWeightRange,
    weeksToTarget,
    targetDate,
    waterTargetMl,
    safetyNotes,
  };
}

export const DEFAULT_HEALTH_PROFILE: UserHealthProfile = {
  gender: 'female',
  age: 28,
  weight: 52,
  height: 160,
  activityLevel: 'light',
  goal: 'maintain',
  pace: 'steady',
  bmi: 20.3,
  bmr: 1219,
  tdee: 1676,
  targetDailyCalories: 1676,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'string' ? Number.parseFloat(value) : (value as number);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** Hồ sơ lưu từ bản cũ chưa có nhịp độ/cân nặng đích: bổ sung rồi tính lại cho khớp engine mới. */
export function normalizeHealthProfile(raw?: Partial<UserHealthProfile> | null): UserHealthProfile {
  const base = { ...DEFAULT_HEALTH_PROFILE, ...(raw || {}) };
  const gender = base.gender === 'male' ? 'male' : 'female';
  const age = clampNumber(base.age, 10, 100, DEFAULT_HEALTH_PROFILE.age);
  const weight = clampNumber(base.weight, 25, 300, DEFAULT_HEALTH_PROFILE.weight);
  const height = clampNumber(base.height, 100, 230, DEFAULT_HEALTH_PROFILE.height);
  const activityLevel = ACTIVITY_MULTIPLIERS[base.activityLevel] ? base.activityLevel : 'light';
  const goal = base.goal === 'lose' || base.goal === 'gain' ? base.goal : 'maintain';
  const pace = base.pace && PACE_OPTIONS[base.pace] ? base.pace : 'steady';
  const targetWeight =
    base.targetWeight === undefined || base.targetWeight === null
      ? undefined
      : clampNumber(base.targetWeight, 25, 300, weight);

  const metrics = calculateHealthMetrics(gender, age, weight, height, activityLevel, goal, { pace, targetWeight });
  return {
    gender,
    age,
    weight,
    height,
    activityLevel,
    goal,
    pace,
    targetWeight,
    bmi: metrics.bmi,
    bmr: metrics.bmr,
    tdee: metrics.tdee,
    targetDailyCalories: metrics.targetDailyCalories,
    macroTargets: metrics.macroTargets,
  };
}
