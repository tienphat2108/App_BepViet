import type { Recipe } from '../types';
import { estimateRecipeGlycemicIndex } from './recipeNutritionInsights';
import { normalizeIngredientName } from './shopping';

export type DietaryGuardMode = 'kids_safe' | 'low_sodium' | 'low_gi';

export interface DietaryGuardOption {
  id: DietaryGuardMode;
  labelVi: string;
  labelEn: string;
  hintVi: string;
  hintEn: string;
}

export const DIETARY_GUARD_OPTIONS: DietaryGuardOption[] = [
  {
    id: 'kids_safe',
    labelVi: 'Trẻ nhỏ an toàn',
    labelEn: 'Kid-safe',
    hintVi: 'Tránh đồ cay nóng, mật ong và món sống',
    hintEn: 'Avoids chili spice, honey, and raw dishes',
  },
  {
    id: 'low_sodium',
    labelVi: 'Ít muối / Huyết áp',
    labelEn: 'Low-sodium',
    hintVi: 'Hạn chế mắm đậm, đồ muối chua và thịt chế biến sẵn',
    hintEn: 'Limits fermented pastes, pickles, and cured meats',
  },
  {
    id: 'low_gi',
    labelVi: 'Đường huyết GI thấp',
    labelEn: 'Low GI',
    hintVi: 'Ưu tiên món chỉ số đường huyết thấp, ổn định năng lượng',
    hintEn: 'Prioritizes low glycemic index dishes',
  },
];

const SPICY_PATTERN = /\b(ot hiem|ot bot|sa te|cay nong|tieu xanh|la cay|chili|jalapeno|cay|spicy|kim chi|kimchi)\b/;
const HONEY_PATTERN = /\b(mat ong|honey)\b/;
const RAW_PATTERN = /\b(song|tai chanh|gỏi ca song|sashimi|sushi|raw|tartare)\b/;
const HIGH_SODIUM_PATTERN = /\b(mam tom|mam ruoc|mam nem|ca muoi|dua muoi|cai chua|xuc xich|lap xuong|thit xong khoi|bacon|ba roi xong khoi|mi goi|kho quet)\b/;

export interface RecipeFamilyNotice {
  mode: DietaryGuardMode;
  severity: 'caution' | 'tip';
  textVi: string;
  textEn: string;
}

function recipeText(recipe: Recipe): string {
  return normalizeIngredientName(
    `${recipe.title} ${recipe.titleEn || ''} ${recipe.description} ${(recipe.tags || []).join(' ')} ${recipe.ingredients.map((i) => i.name).join(' ')}`,
  );
}

/** Kiểm tra một món có phù hợp với chế độ bảo vệ dinh dưỡng gia đình đang bật hay không. */
export function recipeMatchesDietaryGuard(recipe: Recipe, mode: DietaryGuardMode): boolean {
  const blob = recipeText(recipe);
  if (mode === 'kids_safe') {
    if (SPICY_PATTERN.test(blob) || HONEY_PATTERN.test(blob) || RAW_PATTERN.test(blob)) return false;
    return true;
  }
  if (mode === 'low_sodium') {
    if (HIGH_SODIUM_PATTERN.test(blob)) return false;
    return true;
  }
  if (mode === 'low_gi') {
    return estimateRecipeGlycemicIndex(recipe).level === 'low';
  }
  return true;
}

/** Tạo lưu ý thực tế cho gia đình (trẻ nhỏ, người cần giảm muối) trong màn chi tiết công thức. */
export function getRecipeFamilyNotices(recipe: Recipe): RecipeFamilyNotice[] {
  const blob = recipeText(recipe);
  const notices: RecipeFamilyNotice[] = [];

  if (HONEY_PATTERN.test(blob)) {
    notices.push({
      mode: 'kids_safe',
      severity: 'caution',
      textVi: 'Món có mật ong: không dùng cho trẻ dưới 12 tháng tuổi.',
      textEn: 'Contains honey: do not serve to infants under 12 months.',
    });
  }
  if (SPICY_PATTERN.test(blob)) {
    notices.push({
      mode: 'kids_safe',
      severity: 'tip',
      textVi: 'Món có vị cay: tách riêng phần ăn cho trẻ nhỏ trước khi thêm ớt/sa tế.',
      textEn: 'Spicy dish: set aside a mild portion for kids before adding chili.',
    });
  }
  if (HIGH_SODIUM_PATTERN.test(blob)) {
    notices.push({
      mode: 'low_sodium',
      severity: 'caution',
      textVi: 'Có nguyên liệu đậm muối (mắm/đồ muối/thịt chế biến): người tăng huyết áp nên giảm 1/3 lượng mắm muối.',
      textEn: 'Higher sodium ingredients detected: reduce salt/fish sauce by one-third for blood pressure care.',
    });
  }
  return notices;
}
