import { UserHealthProfile, WeightLossExerciseAdvice, WeightLossMealCombo } from '../types';

export const CURATED_WEIGHT_LOSS_COMBOS: WeightLossMealCombo[] = [
  {
    id: 'combo-1-eat-clean',
    titleVi: 'Combo 1: Thanh Lọc Đốt Mỡ - Eat Clean Chuẩn Việt',
    titleEn: 'Combo 1: Clean Eating Detox & Fat Loss',
    descriptionVi: 'Kết hợp ức gà áp chảo giàu đạm và canh bí đao tôm thịt giúp tiêu nước thừa, mỡ bụng giảm rõ rệt.',
    descriptionEn: 'High-protein lean chicken and detoxifying winter melon shrimp soup to accelerate fat loss.',
    totalCalories: 1245,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'uc-ga-ap-chao-tieu-chanh',
    lunchCanhDishId: 'canh-bi-dao-tom-thit',
    lunchXaoDishId: 'rau-muong-xao-toi',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-nga-nau-chua',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Thâm hụt 450 kcal lành mạnh · Đạm cao ~90g · Giàu chất xơ no lâu',
  },
  {
    id: 'combo-2-lean-muscle',
    titleVi: 'Combo 2: Đạm Nạc Giữ Cơ - Săn Chắc Vóc Dáng',
    titleEn: 'Combo 2: Lean Protein & Muscle Retention',
    descriptionVi: 'Cá phi lê hấp gừng kết hợp mực xào cần tây và canh khổ qua nhồi thịt nạc thanh mát, hạn chế mỡ tích tụ.',
    descriptionEn: 'Ginger steamed fish, celery squid, and cooling bitter melon soup for lean toning.',
    totalCalories: 1315,
    breakfastDishId: 'pho-bo-ha-noi',
    lunchManDishId: 'ca-hap-gung-hanh',
    lunchCanhDishId: 'canh-kho-qua-nhoi-thit',
    lunchXaoDishId: 'muc-xao-can-toi-tay',
    dinnerManDishId: 'uc-ga-ap-chao-tieu-chanh',
    dinnerCanhDishId: 'canh-chua-ca-loc',
    dinnerXaoDishId: 'salad-rau-mam-trung',
    highlightVi: 'Chất béo xấu < 15g · Giàu Omega-3 từ cá tươi · Tối ưu cho người tập luyện',
  },
  {
    id: 'combo-3-fiber-rich',
    titleVi: 'Combo 3: Giàu Chất Xơ - Dễ Tiêu Hóa & Nhẹ Bụng',
    titleEn: 'Combo 3: High-Fiber Gentle Digestion',
    descriptionVi: 'Đĩa rau luộc chấm trứng lòng đào kèm canh ngao chua dịu và đậu hũ cà chua thanh đạm, tốt cho hệ tiêu hóa.',
    descriptionEn: 'Abundant steamed greens, soft-boiled eggs, light clam broth, and braised tofu.',
    totalCalories: 1195,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'bo-luc-lac-xao-khoai',
    lunchCanhDishId: 'canh-nga-nau-chua',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-bi-dao-tom-thit',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Nhiều rau xanh giòn ngọt · Nhẹ bụng · Thải độc nhẹ nhàng',
  },
  {
    id: 'combo-4-metabolic-burn',
    titleVi: 'Combo 4: Siêu Thanh Đạm - Đốt Mỡ Nhanh & Lành Mạnh',
    titleEn: 'Combo 4: Ultra Light Detox & Rapid Burn',
    descriptionVi: 'Canh bí đao nấu tôm kết hợp cá hấp gừng hành và salad rau củ, tối ưu hóa việc giảm mỡ bụng dưới và giữ da sáng mịn.',
    descriptionEn: 'Winter melon broth, steamed fish, and antioxidant-rich salad for flat tummy and radiant skin.',
    totalCalories: 1140,
    breakfastDishId: 'dau-phu-sot-ca-chua',
    lunchManDishId: 'uc-ga-ap-chao-tieu-chanh',
    lunchCanhDishId: 'canh-bi-dao-tom-thit',
    lunchXaoDishId: 'salad-rau-mam-trung',
    dinnerManDishId: 'ca-hap-gung-hanh',
    dinnerCanhDishId: 'canh-kho-qua-nhoi-thit',
    dinnerXaoDishId: 'rau-muong-xao-toi',
    highlightVi: 'Calo thấp nhất 1140 kcal · Tối đa đạm nạc và vitamin · Rất dễ thực hiện',
  },
];

export function getWeightLossExerciseAdvice(bmi: number, gender: 'male' | 'female'): WeightLossExerciseAdvice {
  const isSeverelyObese = bmi >= 28;
  return {
    dailyStepGoal: isSeverelyObese ? 7000 : 9000,
    calorieBurnGoal: isSeverelyObese ? 300 : 450,
    workoutSummaryVi: isSeverelyObese
      ? 'Chỉ số BMI cao (≥ 28), ưu tiên các bài tập ít áp lực lên khớp gối như đi bộ bằng phẳng, đạp xe tại chỗ và bơi lội 35-40 phút/ngày.'
      : 'Chỉ số thuộc diện thừa cân/béo phì, hãy kết hợp đi bộ nhanh (Brisk Walking), Cardio đốt mỡ và bài tập thể lực 4-5 ngày/tuần để thon gọn cơ thể.',
    workoutSummaryEn: 'Moderate daily cardio combined with low-impact bodyweight strength training for safe and sustainable fat loss.',
    weeklySchedule: [
      {
        dayVi: 'Thứ Hai',
        dayEn: 'Monday',
        activityVi: 'Đi bộ nhanh ngoài trời hoặc trên máy (Brisk Walk) với tốc độ 5.5 - 6.0 km/h',
        activityEn: 'Brisk walking at 5.5-6.0 km/h',
        duration: '40 phút (~220 kcal)',
        type: 'cardio',
      },
      {
        dayVi: 'Thứ Ba',
        dayEn: 'Tuesday',
        activityVi: 'Bài tập thể lực không tạ (Bodyweight): Squat tựa tường, Plank 3 hiệp, Chống đẩy vào tường/ghế',
        activityEn: 'Bodyweight conditioning: Wall squats, planks, push-ups',
        duration: '30 phút (~180 kcal)',
        type: 'strength',
      },
      {
        dayVi: 'Thứ Tư',
        dayEn: 'Wednesday',
        activityVi: 'Đạp xe thư giãn hoặc bơi lội nhẹ nhàng (giảm tải khớp gối, tăng nhịp tim đốt mỡ)',
        activityEn: 'Cycling or swimming for joint-friendly cardio',
        duration: '40 phút (~250 kcal)',
        type: 'cardio',
      },
      {
        dayVi: 'Thứ Năm',
        dayEn: 'Thursday',
        activityVi: 'Nghỉ ngơi tích cực: Đi bộ tản bộ nhẹ nhàng, giãn cơ và tập thở sâu Yoga',
        activityEn: 'Active recovery: Gentle stroll and mobility stretches',
        duration: '25 phút (~100 kcal)',
        type: 'recovery',
      },
      {
        dayVi: 'Thứ Sáu',
        dayEn: 'Friday',
        activityVi: 'Cardio ngắt quãng (HIIT nhẹ): 1 phút đi nhanh xen kẽ 1 phút đi chậm, lặp lại 15 chu kỳ',
        activityEn: 'Low-impact interval cardio walking',
        duration: '35 phút (~260 kcal)',
        type: 'cardio',
      },
      {
        dayVi: 'Thứ Bảy',
        dayEn: 'Saturday',
        activityVi: 'Hoạt động dã ngoại cuối tuần: Đi công viên, leo cầu thang bộ nhẹ, chơi thể thao cùng gia đình',
        activityEn: 'Outdoor weekend activity, stairs climbing, park walking',
        duration: '45 phút (~280 kcal)',
        type: 'cardio',
      },
      {
        dayVi: 'Chủ Nhật',
        dayEn: 'Sunday',
        activityVi: 'Ngày nghỉ ngơi hoàn toàn, ngâm chân nước ấm, ngủ đủ 7-8 tiếng để cơ thể tái tạo mô cơ',
        activityEn: 'Full rest and recovery day, 8 hours restorative sleep',
        duration: 'Nghỉ ngơi',
        type: 'recovery',
      },
    ],
    lifestyleTipsVi: [
      'Uống 1 cốc nước ấm (300ml) trước mỗi bữa ăn 15-20 phút để tạo cảm giác no và hỗ trợ tiêu hóa.',
      'Ăn theo thứ tự: Canh rau trước -> Đạm (thịt, cá, trứng) -> Cơm tinh bột sau cùng để tránh tăng đường huyết đột ngột.',
      'Hạn chế nước ngọt có gas, trà sữa và đồ chiên ngập dầu; thay bằng nước lọc, nước dừa tươi hoặc trà xanh.',
      'Ngủ đủ 7-8 tiếng mỗi đêm vì thiếu ngủ làm tăng hormone Ghrelin gây thèm ăn đồ ngọt và dầu mỡ.',
    ],
    lifestyleTipsEn: [
      'Drink 300ml water 15 minutes before meals to aid satiety.',
      'Eat vegetables and soup first, lean protein second, and carbs last to control insulin spikes.',
      'Replace sugary drinks with pure water or unsweetened green tea.',
      'Sleep 7-8 hours consistently to regulate appetite hormones.',
    ],
  };
}

export function calculateHealthMetrics(
  gender: 'male' | 'female',
  age: number,
  weight: number,
  height: number,
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active',
  goal: 'lose' | 'maintain' | 'gain'
): {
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
  exerciseAdvice: WeightLossExerciseAdvice;
  weightLossCombos: WeightLossMealCombo[];
} {
  // Height in meters
  const hM = height / 100;
  const bmi = Number((weight / (hM * hM)).toFixed(1));

  // Mifflin-St Jeor formula for BMR
  let bmr = 0;
  if (gender === 'male') {
    bmr = Math.round(10 * weight + 6.25 * height - 5 * age + 5);
  } else {
    bmr = Math.round(10 * weight + 6.25 * height - 5 * age - 161);
  }

  // Activity multipliers for TDEE
  const multipliers: Record<string, number> = {
    sedentary: 1.2,      // Ít vận động, ngồi nhiều
    light: 1.375,        // Vận động nhẹ (1-3 ngày/tuần)
    moderate: 1.55,      // Vừa phải (3-5 ngày/tuần)
    active: 1.725,       // Vận động nhiều (6-7 ngày/tuần)
    very_active: 1.9,    // Vận động viên / lao động nặng
  };

  const tdee = Math.round(bmr * (multipliers[activityLevel] || 1.375));

  // If user is overweight/obese (BMI >= 23), default or adjust target to a healthy deficit
  const isOverweightOrObese = bmi >= 23;

  let targetDailyCalories = tdee;
  if (goal === 'lose' || isOverweightOrObese) {
    targetDailyCalories = Math.max(1200, Math.round(tdee - 450)); // Thâm hụt vừa phải an toàn
  } else if (goal === 'gain') {
    targetDailyCalories = Math.round(tdee + 350); // Thặng dư lành mạnh
  }

  // WHO Asian Pacific BMI Standards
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
      adviceVi: 'Chỉ số BMI ở mức Thừa Cân theo chuẩn Châu Á. Cần áp dụng thực đơn giảm calo, hạn chế đồ chiên xào nhiều dầu và tập thể dục 30-45 phút mỗi ngày để giảm mỡ an toàn.',
      adviceEn: 'Above Asian healthy weight range. We recommend a calorie-controlled meal plan and 30-45 mins of daily exercise to reduce body fat.',
    };
  } else if (bmi >= 25) {
    bmiClassification = {
      statusVi: 'Béo phì',
      statusEn: 'Obese',
      color: 'rose',
      adviceVi: 'Chỉ số BMI ở mức Béo Phì (≥ 25). Rất khuyến khích bạn chuyển sang Thực Đơn Giảm Cân (ưu tiên ức gà, cá hấp, canh bí đao, rau củ luộc) và kiên trì vận động cardio nhẹ nhàng để bảo vệ tim mạch và khớp gối.',
      adviceEn: 'BMI indicates Obesity (≥ 25). Highly recommended to follow our dedicated Weight Loss Meal Plan and low-impact daily exercise.',
    };
  }

  const exerciseAdvice = getWeightLossExerciseAdvice(bmi, gender);

  return {
    bmi,
    bmr,
    tdee,
    targetDailyCalories,
    isOverweightOrObese,
    bmiClassification,
    exerciseAdvice,
    weightLossCombos: CURATED_WEIGHT_LOSS_COMBOS,
  };
}

export const DEFAULT_HEALTH_PROFILE: UserHealthProfile = {
  gender: 'female',
  age: 28,
  weight: 52,
  height: 160,
  activityLevel: 'light',
  goal: 'maintain',
  bmi: 20.3,
  bmr: 1269,
  tdee: 1745,
  targetDailyCalories: 1750,
};
