import type { Language, Recipe } from '../types';
import { normalizeIngredientName } from './shopping';

export type RecipeSortOption = 'default' | 'fastest' | 'popular' | 'pantry' | 'budget';

export type AllergenKey = 'seafood' | 'dairy' | 'nuts' | 'eggs';

export type BudgetTier = 'all' | 'under_50k' | '50k_100k' | 'over_100k';

export const ALLERGEN_OPTIONS: { id: AllergenKey; labelVi: string; labelEn: string }[] = [
  { id: 'seafood', labelVi: 'Hải sản', labelEn: 'Seafood' },
  { id: 'dairy', labelVi: 'Sữa & Phô mai', labelEn: 'Dairy' },
  { id: 'nuts', labelVi: 'Đậu phộng / Hạt', labelEn: 'Peanuts & Nuts' },
  { id: 'eggs', labelVi: 'Trứng', labelEn: 'Eggs' },
];

export const BUDGET_OPTIONS: { id: BudgetTier; labelVi: string; labelEn: string }[] = [
  { id: 'all', labelVi: 'Mọi mức giá', labelEn: 'Any budget' },
  { id: 'under_50k', labelVi: 'Dưới 50k', labelEn: 'Under 50k' },
  { id: '50k_100k', labelVi: '50k - 100k', labelEn: '50k - 100k' },
  { id: 'over_100k', labelVi: 'Trên 100k', labelEn: 'Over 100k' },
];

export function recipeHasAllergen(recipe: Recipe, allergen: AllergenKey): boolean {
  const ingList = recipe.ingredients.map((i) => ({
    aisle: i.aisle,
    raw: i.name.toLowerCase(),
    norm: normalizeIngredientName(i.name),
  }));

  if (allergen === 'seafood') {
    return ingList.some((ing) => {
      if (ing.norm.includes('nuoc mam') || ing.norm.includes('dau hao')) return false;
      if (ing.aisle === 'seafood') return true;
      return (
        ing.raw.includes('cá ') ||
        ['tom', 'muc', 'ngao', 'ngheu', 'cua', 'ghe', 'hai san', 'shrimp', 'squid', 'fish', 'clam'].some((kw) =>
          ing.norm.includes(kw)
        )
      );
    });
  }

  if (allergen === 'dairy') {
    return ingList.some((ing) =>
      ['sua tuoi', 'sua dac', 'sua chua', 'whipping', 'cream', 'pho mai', 'cheese', 'bo lat', 'milk', 'butter'].some(
        (kw) => ing.norm.includes(kw)
      )
    );
  }

  if (allergen === 'nuts') {
    return ingList.some((ing) =>
      ['dau phong', 'lac rang', 'hanh nhan', 'hat dieu', 'oc cho', 'peanut', 'almond', 'cashew', 'walnut'].some(
        (kw) => ing.norm.includes(kw)
      )
    );
  }

  if (allergen === 'eggs') {
    return ingList.some((ing) => ing.norm.includes('trung') || ing.norm.includes('egg'));
  }

  return false;
}

export function matchesBudgetTier(costVnd: number, tier: BudgetTier): boolean {
  if (tier === 'all') return true;
  if (tier === 'under_50k') return costVnd < 50000;
  if (tier === '50k_100k') return costVnd >= 50000 && costVnd <= 100000;
  return costVnd > 100000;
}

interface SubstitutionRule {
  keywords: string[];
  vi: string;
  en: string;
}

const SUBSTITUTION_RULES: SubstitutionRule[] = [
  {
    keywords: ['nuoc dua'],
    vi: 'Thay bằng nước lọc pha 1-2 muỗng đường phèn (thêm 1 muỗng nước cốt dừa nếu muốn béo).',
    en: 'Use water with 1-2 tbsp rock sugar (add 1 tbsp coconut milk for richness).',
  },
  {
    keywords: ['nuoc mam'],
    vi: 'Thay bằng nước tương (xì dầu) + chút muối, hoặc nước mắm chay nấm hương.',
    en: 'Swap with soy sauce + a pinch of salt, or mushroom vegan fish sauce.',
  },
  {
    keywords: ['dau hao'],
    vi: 'Trộn nước tương với mật ong hoặc đường nâu theo tỉ lệ 2:1.',
    en: 'Mix soy sauce with honey or brown sugar in a 2:1 ratio.',
  },
  {
    keywords: ['doc mung', 'bac ha'],
    vi: 'Thay bằng bắp chuối bào, giá đỗ hoặc thân cần tây cắt vát.',
    en: 'Substitute with banana blossom, bean sprouts, or sliced celery stalks.',
  },
  {
    keywords: ['me chua', 'cot me'],
    vi: 'Thay bằng nước cốt chanh tươi, sấu, khế chua hoặc cà chua chín.',
    en: 'Replace with fresh lime juice, sour starfruit, or extra ripe tomatoes.',
  },
  {
    keywords: ['whipping', 'kem tuoi'],
    vi: 'Thay bằng sữa tươi không đường đánh cùng chút bơ lạt hoặc sữa chua Hy Lạp.',
    en: 'Use whole milk with melted butter or Greek yogurt.',
  },
  {
    keywords: ['ruou vang'],
    vi: 'Thay bằng nước ép nho không đường + 1 muỗng canh giấm táo hoặc nước dùng bò.',
    en: 'Swap with unsweetened grape juice + 1 tbsp apple cider vinegar or beef broth.',
  },
  {
    keywords: ['bo lat', 'butter'],
    vi: 'Thay bằng dầu ô liu hoặc dầu thực vật (giảm còn 3/4 định lượng).',
    en: 'Replace with olive oil or neutral vegetable oil (use 3/4 the amount).',
  },
  {
    keywords: ['mat ong', 'honey'],
    vi: 'Thay bằng đường nâu, đường thốt nốt hoặc siro mạch nha.',
    en: 'Substitute with brown sugar, palm sugar, or maple syrup.',
  },
  {
    keywords: ['ba chi', 'ba roi'],
    vi: 'Thay bằng thịt nạc vai (ít mỡ hơn) hoặc đậu phụ chiên vàng nếu muốn ăn chay.',
    en: 'Use pork shoulder (leaner) or crispy fried tofu for a plant-based option.',
  },
  {
    keywords: ['ca loc'],
    vi: 'Thay bằng cá basa phi lê, cá điêu hồng hoặc cá bông lau đều hợp.',
    en: 'Swap with basa fillet, red tilapia, or catfish steaks.',
  },
  {
    keywords: ['hanh tim'],
    vi: 'Thay bằng hành tây cắt hạt lựu hoặc phần đầu trắng hành lá.',
    en: 'Use finely diced yellow onion or the white parts of scallions.',
  },
  {
    keywords: ['hoa hoi', 'thao qua'],
    vi: 'Thay bằng 1/2 muỗng cà phê ngũ vị hương hoặc gói gia vị nấu phở đóng sẵn.',
    en: 'Use 1/2 tsp five-spice powder or a pre-mixed pho spice packet.',
  },
  {
    keywords: ['bot nang', 'bot bap'],
    vi: 'Thay bằng bột mì đa dụng hoặc bột gạo (tăng thêm khoảng 20% lượng).',
    en: 'Substitute with all-purpose flour or rice flour (add ~20% more).',
  },
  {
    keywords: ['dau phu', 'dau hu'],
    vi: 'Thay bằng tàu hũ ky, đậu hũ non hoặc nấm đùi gà áp chảo.',
    en: 'Swap with tofu skin, silken tofu, or seared king oyster mushrooms.',
  },
  {
    keywords: ['sua tuoi', 'milk'],
    vi: 'Thay bằng sữa đậu nành không đường, sữa yến mạch hoặc sữa hạt.',
    en: 'Replace with unsweetened soy milk, oat milk, or almond milk.',
  },
  {
    keywords: ['pho mai', 'cheese'],
    vi: 'Có thể thay bằng bơ thực vật hoặc bỏ qua nếu ăn thanh đạm ít béo.',
    en: 'Use plant butter or omit for a lighter dairy-free version.',
  },
];

export function getIngredientSubstitution(
  ingredientName: string,
  language: Language
): string | null {
  const norm = normalizeIngredientName(ingredientName);
  if (!norm) return null;
  for (const rule of SUBSTITUTION_RULES) {
    if (rule.keywords.some((kw) => norm.includes(kw))) {
      return language === 'en' ? rule.en : rule.vi;
    }
  }
  return null;
}

export type VoiceCookingCommand = 'next' | 'prev' | 'read' | 'timer_toggle' | 'ingredients';

export function parseVoiceCookingCommand(transcript: string): VoiceCookingCommand | null {
  const norm = normalizeIngredientName(transcript);
  if (!norm) return null;

  if (['tiep theo', 'buoc tiep', 'buoc sau', 'next', 'forward'].some((kw) => norm.includes(kw)) || norm === 'tiep') {
    return 'next';
  }
  if (['quay lai', 'buoc truoc', 'lui lai', 'previous', 'back'].some((kw) => norm.includes(kw))) {
    return 'prev';
  }
  if (['doc lai', 'doc buoc', 'nghe lai', 'repeat', 'read', 'speak'].some((kw) => norm.includes(kw)) || norm === 'doc') {
    return 'read';
  }
  if (
    ['hen gio', 'dem gio', 'bat dau', 'tam dung', 'dung gio', 'timer', 'start', 'pause', 'stop'].some((kw) =>
      norm.includes(kw)
    )
  ) {
    return 'timer_toggle';
  }
  if (['nguyen lieu', 'thanh phan', 'ingredients'].some((kw) => norm.includes(kw))) {
    return 'ingredients';
  }
  return null;
}
