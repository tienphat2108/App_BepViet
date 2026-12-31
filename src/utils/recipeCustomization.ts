import type { AisleType, Ingredient, Language, Region } from '../types';
import { scaleAmount } from './servings';
import { formatQuantityValue, normalizeIngredientName, parseQuantityPart } from './shopping';

export type TastePresetId = 'less_oil' | 'less_sugar' | 'less_salt' | 'no_spicy' | 'plant_swap';

export interface TastePresetMeta {
  id: TastePresetId;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

export const TASTE_CUSTOMIZATION_PRESETS: TastePresetMeta[] = [
  {
    id: 'less_oil',
    labelVi: 'Giảm 30% dầu mỡ',
    labelEn: '30% less oil',
    descVi: 'Giảm lượng dầu ăn, bơ, mỡ và ước tính giảm ~10% calo.',
    descEn: 'Reduces oil/butter by 30% and trims ~10% calories.',
  },
  {
    id: 'less_sugar',
    labelVi: 'Giảm đường / ít ngọt',
    labelEn: 'Less sugar',
    descVi: 'Giảm nửa lượng đường, mật ong hoặc sữa đặc.',
    descEn: 'Halves sugar, honey, or sweetened condensed milk.',
  },
  {
    id: 'less_salt',
    labelVi: 'Ăn nhạt hơn (giảm mặn)',
    labelEn: 'Less sodium',
    descVi: 'Giảm 25% nước mắm, nước tương, muối và hạt nêm.',
    descEn: 'Cuts fish sauce, soy sauce, salt, and seasoning by 25%.',
  },
  {
    id: 'no_spicy',
    labelVi: 'Bỏ cay (hợp trẻ nhỏ)',
    labelEn: 'Mild / no chili',
    descVi: 'Gỡ bỏ ớt tươi, ớt bột, sa tế và tương ớt.',
    descEn: 'Removes fresh chili, chili flakes, and hot sauces.',
  },
  {
    id: 'plant_swap',
    labelVi: 'Đổi sang bản chay',
    labelEn: 'Plant-based swap',
    descVi: 'Đổi nước mắm sang mắm chay và thịt/cá sang đậu phụ hoặc nấm.',
    descEn: 'Swaps fish sauce to vegan sauce and meat/seafood to tofu/mushrooms.',
  },
];

function scaleAmountString(rawAmount: string, factor: number): string {
  const parsed = parseQuantityPart(rawAmount);
  if (!parsed || parsed.value <= 0) return rawAmount;
  const scaled = Math.max(0.25, Math.round(parsed.value * factor * 4) / 4);
  return `${formatQuantityValue(scaled)}${parsed.unit ? ` ${parsed.unit}` : ''}`.trim();
}

function isOilOrFat(norm: string): boolean {
  return ['dau an', 'dau thuc vat', 'dau o liu', 'dau oliu', 'dau me', 'bo lat', 'bo thuc vat', 'mo heo', 'olive oil', 'vegetable oil', 'cooking oil', 'butter', 'lard', 'oil'].some((kw) =>
    norm.includes(kw)
  );
}

function isSweetener(norm: string): boolean {
  return ['duong', 'mat ong', 'sua dac', 'siro', 'syrup', 'sugar', 'honey'].some((kw) => norm.includes(kw));
}

function isSaltyCondiment(norm: string): boolean {
  return ['nuoc mam', 'nuoc tuong', 'xi dau', 'muoi', 'hat nem', 'dau hao', 'bot canh', 'fish sauce', 'soy sauce', 'oyster sauce', 'salt'].some((kw) =>
    norm.includes(kw)
  );
}

function isSpicyIngredient(norm: string): boolean {
  if (norm.includes('ot chuong') || norm.includes('bell pepper')) return false;
  return ['ot hiem', 'ot tuoi', 'ot bot', 'ot sung', 'sa te', 'tuong ot', 'sriracha', 'chili', 'chilli', 'cayenne', 'paprika'].some((kw) =>
    norm.includes(kw)
  ) || norm === 'ot';
}

function isAnimalProtein(norm: string, aisle: AisleType): boolean {
  if (norm.includes('trung') || norm.includes('egg')) return false;
  if (aisle === 'meat' || aisle === 'seafood') return true;
  return ['thit heo', 'thit ba chi', 'ba chi', 'suon', 'thit bo', 'uc ga', 'dui ga', 'thit ga', 'tom', 'muc', 'ca ', 'pork', 'beef', 'chicken', 'shrimp', 'fish'].some((kw) =>
    norm.includes(kw)
  );
}

// Gợi ý nêm từ lượng gốc, không quy định một khẩu vị chung cho cả vùng.
export function applyRegionalTaste(ingredients: readonly Ingredient[], region: Region): Ingredient[] {
  return ingredients.map(ingredient => {
    if (region === 'all') return { ...ingredient };
    const name = normalizeIngredientName(ingredient.name);
    const sweet = name.split(' hoac ').every(part =>
      /^(?:duong(?: trang| nau| cat| phen| thot not)?|(?:brown |white |palm )?sugar|mat ong|honey)$/.test(part)
    );
    const spicy = /^(?:ot(?: bot| tuoi| hiem| sung)?|bot ot|tuong ot|sa te|sriracha|chilli?(?: powder| flakes| sauce)?|cayenne)$/.test(name);
    if (!sweet && !spicy) return { ...ingredient };
    const factor = region === 'bac' ? 0.75 : (sweet && region === 'nam') || (spicy && region === 'trung') ? 1.25 : 1;
    const unit = normalizeIngredientName(ingredient.unit);
    if (!/^(?:g|kg|ml|l|(?:muong|thia) (?:canh|ca phe)|tbsp|tsp|tablespoons?|teaspoons?)$/.test(unit)) return { ...ingredient };
    if (/\/\s*0+$/.test(ingredient.amount.trim())) return { ...ingredient };
    return { ...ingredient, amount: scaleAmount(ingredient.amount, factor, ingredient.unit) };
  });
}

export interface CustomizedRecipeDraft {
  ingredients: Array<{ name: string; amount: string; unit: string; aisle: AisleType }>;
  calories: number;
  summaryLabels: string[];
}

/**
 * Áp dụng tổ hợp preset khẩu vị từ danh sách nguyên liệu gốc (không cộng dồn lỗi khi bật/tắt lại).
 */
export function applyTastePresetsToRecipe(
  baseIngredients: Array<Pick<Ingredient, 'name' | 'amount' | 'unit' | 'aisle'>>,
  baseCalories: number,
  activePresets: TastePresetId[],
  language: Language
): CustomizedRecipeDraft {
  const isEn = language === 'en';
  const presetSet = new Set(activePresets);
  let nextCalories = baseCalories;

  const nextIngredients: Array<{ name: string; amount: string; unit: string; aisle: AisleType }> = [];

  for (const ing of baseIngredients) {
    let name = ing.name;
    let amount = ing.amount;
    let unit = ing.unit;
    let aisle: AisleType = ing.aisle;
    const norm = normalizeIngredientName(name);

    if (presetSet.has('no_spicy') && isSpicyIngredient(norm)) {
      continue;
    }

    if (presetSet.has('plant_swap')) {
      if (norm.includes('nuoc mam') || norm.includes('fish sauce')) {
        name = isEn ? 'Mushroom vegan fish sauce' : 'Nước mắm chay nấm hương';
        aisle = 'spice';
      } else if (norm.includes('dau hao') || norm.includes('oyster sauce')) {
        name = isEn ? 'Vegetarian mushroom oyster sauce' : 'Dầu hào chay nấm đông cô';
        aisle = 'spice';
      } else if (isAnimalProtein(norm, aisle)) {
        name = isEn ? 'Firm tofu & king oyster mushrooms' : 'Đậu phụ & nấm đùi gà';
        aisle = 'pantry';
      }
    }

    const updatedNorm = normalizeIngredientName(name);
    if (presetSet.has('less_oil') && isOilOrFat(updatedNorm)) {
      amount = scaleAmountString(amount, 0.7);
    }
    if (presetSet.has('less_sugar') && isSweetener(updatedNorm)) {
      amount = scaleAmountString(amount, 0.5);
    }
    if (presetSet.has('less_salt') && isSaltyCondiment(updatedNorm)) {
      amount = scaleAmountString(amount, 0.75);
    }

    nextIngredients.push({ name, amount, unit, aisle });
  }

  if (presetSet.has('less_oil')) nextCalories = Math.round(nextCalories * 0.9);
  if (presetSet.has('less_sugar')) nextCalories = Math.round(nextCalories * 0.94);
  if (presetSet.has('plant_swap')) nextCalories = Math.round(nextCalories * 0.88);
  nextCalories = Math.max(60, nextCalories);

  const summaryLabels = TASTE_CUSTOMIZATION_PRESETS.filter((p) => presetSet.has(p.id)).map((p) =>
    isEn ? p.labelEn : p.labelVi
  );

  return {
    ingredients: nextIngredients.length > 0 ? nextIngredients : baseIngredients.map((i) => ({ ...i })),
    calories: nextCalories,
    summaryLabels,
  };
}
