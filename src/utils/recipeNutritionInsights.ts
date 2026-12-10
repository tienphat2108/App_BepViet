import type { Recipe, UserHealthProfile } from '../types';
import { estimateRecipeFiberGrams } from '../services/foodApi';
import { normalizeIngredientName } from './shopping';

export type GlycemicLevel = 'low' | 'medium' | 'high';

export interface GlycemicInsight {
  level: GlycemicLevel;
  estimatedGi: number;
  glycemicLoad: number;
  labelVi: string;
  labelEn: string;
  hintVi: string;
  hintEn: string;
}

export interface GoalMatchInsight {
  percent: number;
  goal: UserHealthProfile['goal'];
  labelVi: string;
  labelEn: string;
  reasonVi: string;
  reasonEn: string;
}

const HIGH_GI_KEYWORDS = [
  'gao te', 'com trang', 'xoi', 'nep', 'banh pho', 'pho ', 'bun tuoi', 'bun ', 'hu tieu',
  'banh mi', 'khoai tay', 'duong trang', 'duong phen', 'duong ', 'sua dac', 'mat ong',
  'che ', 'banh ngot', 'banh quy', 'banh kep', 'kem ', 'rice', 'noodle', 'bread', 'sugar', 'potato',
];

const LOW_GI_KEYWORDS = [
  'gao lut', 'yen mach', 'hat diem mach', 'quinoa', 'dau lang', 'dau ga', 'dau phu', 'dau hu',
  'bong cai', 'rau muong', 'xa lach', 'bi dao', 'kho qua', 'nam ', 'ca hoi', 'uc ga', 'trung',
  'oats', 'lentil', 'chickpea', 'tofu', 'broccoli', 'spinach', 'avocado',
];

/**
 * Ước tính chỉ số đường huyết (GI) và tải lượng đường huyết (GL) tham khảo cho một khẩu phần món ăn
 * dựa trên lượng tinh bột ròng, chất xơ, đạm, chất béo và nhóm nguyên liệu chính.
 */
export function estimateRecipeGlycemicIndex(recipe: Recipe): GlycemicInsight {
  const blob = normalizeIngredientName(
    `${recipe.title} ${recipe.titleEn ?? ''} ${recipe.ingredients.map((i) => i.name).join(' ')}`
  );
  const carbs = Math.max(0, recipe.carbs || 0);
  const protein = Math.max(0, recipe.protein || 0);
  const fat = Math.max(0, recipe.fat || 0);
  const fiber = estimateRecipeFiberGrams(recipe);
  const netCarbs = Math.max(0, carbs - fiber);

  let baseGi = 52;
  const highHits = HIGH_GI_KEYWORDS.filter((kw) => blob.includes(kw)).length;
  const lowHits = LOW_GI_KEYWORDS.filter((kw) => blob.includes(kw)).length;

  baseGi += Math.min(24, highHits * 9);
  baseGi -= Math.min(18, lowHits * 5);

  if (recipe.category === 'trang_mieng') baseGi += 12;
  if (recipe.category === 'canh' || recipe.category === 'xao') baseGi -= 6;
  // Đạm, chất béo và chất xơ giúp làm chậm tốc độ hấp thu đường huyết
  if (protein >= 20) baseGi -= 6;
  if (fat >= 12) baseGi -= 4;
  if (fiber >= 5) baseGi -= 5;
  if (netCarbs <= 12) baseGi = Math.min(baseGi, 48);

  const estimatedGi = Math.max(25, Math.min(88, Math.round(baseGi)));
  const glycemicLoad = Math.round(((estimatedGi * netCarbs) / 100) * 10) / 10;

  let level: GlycemicLevel;
  if (netCarbs <= 14 || glycemicLoad <= 10 || (estimatedGi <= 55 && glycemicLoad <= 14)) {
    level = 'low';
  } else if (glycemicLoad >= 20 || (estimatedGi >= 68 && glycemicLoad >= 15)) {
    level = 'high';
  } else {
    level = 'medium';
  }

  if (level === 'low') {
    return {
      level,
      estimatedGi,
      glycemicLoad,
      labelVi: 'GI thấp',
      labelEn: 'Low GI',
      hintVi: 'Ổn định đường huyết, giúp no lâu.',
      hintEn: 'Steady blood sugar and longer satiety.',
    };
  }
  if (level === 'medium') {
    return {
      level,
      estimatedGi,
      glycemicLoad,
      labelVi: 'GI vừa',
      labelEn: 'Medium GI',
      hintVi: 'Cân bằng tốt hơn khi ăn kèm thêm rau xanh.',
      hintEn: 'Balances best when paired with extra greens.',
    };
  }
  return {
    level,
    estimatedGi,
    glycemicLoad,
    labelVi: 'GI cao',
    labelEn: 'High GI',
    hintVi: 'Nên ăn sau canh rau và đạm, tiết chế khẩu phần tinh bột.',
    hintEn: 'Best eaten after soup and protein with a moderate starch portion.',
  };
}

/**
 * Chấm điểm mức độ phù hợp (%) của món ăn với mục tiêu dinh dưỡng hiện tại của người dùng.
 */
export function computeRecipeGoalMatch(
  recipe: Recipe,
  profile?: Pick<UserHealthProfile, 'goal' | 'targetDailyCalories' | 'bmi'>
): GoalMatchInsight {
  const goal: UserHealthProfile['goal'] = profile?.goal ?? 'maintain';
  const targetDaily = profile?.targetDailyCalories && profile.targetDailyCalories > 0 ? profile.targetDailyCalories : 1800;
  const calories = Math.max(40, recipe.calories || 300);
  const protein = Math.max(0, recipe.protein || 0);
  const carbs = Math.max(0, recipe.carbs || 0);
  const fat = Math.max(0, recipe.fat || 0);
  const proteinRatio = (protein * 4) / calories;
  const gi = estimateRecipeGlycemicIndex(recipe);

  // Tỉ trọng hợp lý cho 1 món đơn lẻ (~18% - 34% calo ngày)
  const idealDishKcal = targetDaily * (recipe.category === 'canh' || recipe.category === 'xao' ? 0.14 : 0.28);

  let score = 76;

  if (goal === 'lose') {
    if (proteinRatio >= 0.28) score += 14;
    else if (proteinRatio >= 0.2) score += 8;
    else if (proteinRatio < 0.12) score -= 10;

    if (calories <= idealDishKcal * 1.05) score += 8;
    else if (calories > idealDishKcal * 1.45) score -= 14;

    if (fat <= 14) score += 5;
    else if (fat > 24) score -= 10;

    if (gi.level === 'low') score += 6;
    else if (gi.level === 'high') score -= 9;

    const percent = Math.max(45, Math.min(98, Math.round(score)));
    return {
      percent,
      goal,
      labelVi: 'Hợp mục tiêu giảm cân',
      labelEn: 'Fat-loss fit',
      reasonVi:
        percent >= 85
          ? 'Giàu đạm, mức calo và đường huyết phù hợp giảm mỡ.'
          : percent >= 70
            ? 'Phù hợp ăn kiểm soát khẩu phần kèm nhiều rau xanh.'
            : 'Năng lượng hoặc tinh bột hơi cao, nên ăn phần nhỏ.',
      reasonEn:
        percent >= 85
          ? 'High protein with calories and GI well suited for fat loss.'
          : percent >= 70
            ? 'Fits well with portion control and extra greens.'
            : 'Higher energy or starch load; keep portion moderate.',
    };
  }

  if (goal === 'gain') {
    if (calories >= idealDishKcal * 0.9) score += 10;
    else if (calories < idealDishKcal * 0.5) score -= 10;

    if (protein >= 22) score += 12;
    else if (protein >= 14) score += 6;
    else score -= 6;

    if (carbs >= 25) score += 5;
    if (fat >= 8 && fat <= 26) score += 4;

    const percent = Math.max(45, Math.min(98, Math.round(score)));
    return {
      percent,
      goal,
      labelVi: 'Hợp mục tiêu tăng cân',
      labelEn: 'Weight-gain fit',
      reasonVi:
        percent >= 85
          ? 'Đủ đạm và năng lượng hỗ trợ tăng cân, tăng cơ lành mạnh.'
          : percent >= 70
            ? 'Tốt cho bữa chính, nên ăn kèm thêm cơm hoặc bữa phụ.'
            : 'Món nhẹ calo, nên kết hợp thêm món mặn giàu đạm.',
      reasonEn:
        percent >= 85
          ? 'Strong protein and energy density for lean weight gain.'
          : percent >= 70
            ? 'Works well alongside extra rice or a protein snack.'
            : 'Light on calories; pair with a denser main course.',
    };
  }

  // goal === 'maintain'
  const kcalDeltaRatio = Math.abs(calories - idealDishKcal) / Math.max(120, idealDishKcal);
  if (kcalDeltaRatio <= 0.3) score += 10;
  else if (kcalDeltaRatio > 0.75) score -= 8;

  if (proteinRatio >= 0.18 && proteinRatio <= 0.42) score += 8;
  if (fat <= 22) score += 4;
  if (gi.level !== 'high') score += 4;

  const percent = Math.max(45, Math.min(98, Math.round(score)));
  return {
    percent,
    goal,
    labelVi: 'Hợp mục tiêu giữ cân',
    labelEn: 'Maintenance fit',
    reasonVi:
      percent >= 85
        ? 'Cân đối đạm, tinh bột và năng lượng cho bữa cơm hằng ngày.'
        : percent >= 70
          ? 'Hài hòa khi kết hợp đủ 3 món mặn - canh - rau.'
          : 'Nên cân bằng thêm canh rau hoặc đạm nạc trong cùng bữa.',
    reasonEn:
      percent >= 85
        ? 'Well-balanced protein, carbs, and calories for daily meals.'
        : percent >= 70
          ? 'Balances smoothly in a full main-soup-greens meal.'
          : 'Pair with greens or lean protein to round out the meal.',
  };
}
