import type { Recipe } from '../types';
import { isVietnameseRecipe } from './mealRandomizer';
import { normalizeIngredientName } from './shopping';

export interface CompanionDishPairing {
  slot: 'man' | 'canh' | 'xao';
  roleLabelVi: string;
  roleLabelEn: string;
  reasonVi: string;
  reasonEn: string;
  recipe: Recipe;
}

export interface DrinkPairing {
  nameVi: string;
  nameEn: string;
  reasonVi: string;
  reasonEn: string;
}

export interface DishPairingResult {
  companions: CompanionDishPairing[];
  trio: { man: Recipe; canh: Recipe; xao: Recipe } | null;
  trioCalories: number;
  drink: DrinkPairing;
}

function recipeBlob(recipe: Recipe): string {
  return normalizeIngredientName(
    `${recipe.title} ${recipe.titleEn || ''} ${recipe.description} ${(recipe.tags || []).join(' ')} ${recipe.ingredients.map((i) => i.name).join(' ')}`,
  );
}

function detectProteinFamily(blob: string): string | null {
  if (/(thit ba chi|thit heo|suon|gio heo|cha lua|pork)/.test(blob)) return 'pork';
  if (/(thit bo|bo luc lac|bo kho|beef)/.test(blob)) return 'beef';
  if (/(thit ga|uc ga|canh ga|dui ga|chicken)/.test(blob)) return 'chicken';
  if (/(ca hoi|ca thu|ca loc|ca basa|ca kho|tom|muc|ngao|hai san|fish|shrimp|salmon)/.test(blob)) return 'seafood';
  return null;
}

export function suggestDrinkPairing(recipe: Recipe): DrinkPairing {
  const blob = recipeBlob(recipe);
  const isVn = isVietnameseRecipe(recipe);

  if (recipe.category === 'chay') {
    return {
      nameVi: 'Trà hoa cúc mật ong ấm hoặc nước đậu đen rang',
      nameEn: 'Warm chamomile tea or roasted black bean infusion',
      reasonVi: 'Thanh nhẹ, giữ trọn hậu vị tự nhiên của món chay.',
      reasonEn: 'Light and gentle to preserve natural plant flavors.',
    };
  }
  if (/(hai san|tom|muc|ngao|cua|oc|ca kho|ca nuong|salmon|shrimp|fish)/.test(blob)) {
    return {
      nameVi: 'Trà gừng sả ấm hoặc nước chanh mật ong',
      nameEn: 'Warm ginger-lemongrass tea or honey lime water',
      reasonVi: 'Khử mùi tanh nhẹ, làm ấm bụng và cân bằng đạm hải sản.',
      reasonEn: 'Cuts richness and warms digestion alongside seafood.',
    };
  }
  if (/(kho|rim|chien|ran|nuong|ba chi|suon|quay|curry|ca ri|cay|fried|roast|braised)/.test(blob)) {
    return {
      nameVi: isVn ? 'Trà xanh đá hoặc nước sấu / tắc mát' : 'Chilled oolong tea or sparkling citrus water',
      nameEn: isVn ? 'Iced green tea or kumquat/dracontomelon cooler' : 'Chilled oolong tea or sparkling citrus water',
      reasonVi: 'Vị chát dịu hoặc chua thanh giúp giải ngấy cho món đậm vị, nhiều sốt.',
      reasonEn: 'Crisp acidity and light tannins cut through rich sauces.',
    };
  }
  if (recipe.category === 'trang_mieng') {
    return {
      nameVi: 'Trà sen nóng hoặc trà nhài không đường',
      nameEn: 'Hot lotus tea or unsweetened jasmine tea',
      reasonVi: 'Cân bằng vị ngọt và tạo hậu vị thơm dễ chịu.',
      reasonEn: 'Balances sweetness with a clean floral finish.',
    };
  }
  return {
    nameVi: isVn ? 'Trà vối nóng hoặc nước lọc chanh tươi' : 'Light sparkling water with lemon or herbal tea',
    nameEn: isVn ? 'Warm Cleistocalyx leaf tea or fresh lemon water' : 'Light sparkling water with lemon or herbal tea',
    reasonVi: 'Dễ uống, hỗ trợ tiêu hóa tốt cho bữa cơm hằng ngày.',
    reasonEn: 'Refreshing and digestive-friendly for everyday meals.',
  };
}

function pickBestCompanion(
  target: Recipe,
  catalog: Recipe[],
  desiredCategory: 'man' | 'canh' | 'xao',
  usedIds: Set<string>,
): Recipe | null {
  const targetIsVn = isVietnameseRecipe(target);
  const targetIsVeg = target.category === 'chay';
  const targetBlob = recipeBlob(target);
  const targetProtein = detectProteinFamily(targetBlob);
  const targetRich = /(kho|rim|chien|nuong|ba chi|suon|beo|sot|cay)/.test(targetBlob);

  const candidates = catalog.filter((r) => !usedIds.has(r.id));
  const categoryPool = candidates.filter((r) =>
    targetIsVeg && desiredCategory === 'man'
      ? r.category === 'chay'
      : r.category === desiredCategory,
  );
  const pool = categoryPool.length > 0 ? categoryPool : candidates;
  if (pool.length === 0) return null;

  let best = pool[0];
  let bestScore = -Infinity;

  for (const cand of pool) {
    let score = 0;
    const candBlob = recipeBlob(cand);
    const candIsVn = isVietnameseRecipe(cand);

    if (candIsVn === targetIsVn) score += 30;
    if (cand.country && target.country && cand.country === target.country) score += 12;
    if (targetIsVeg) {
      const hasAnimal = cand.ingredients.some((i) => i.aisle === 'meat' || i.aisle === 'seafood');
      score += hasAnimal ? -40 : 25;
    }

    const candProtein = detectProteinFamily(candBlob);
    if (targetProtein && candProtein && targetProtein === candProtein) {
      score -= 18;
    } else if (candProtein !== targetProtein) {
      score += 8;
    }

    if (desiredCategory === 'canh' && targetRich && /(chua|bi dao|rau ngot|cai|mong toi|bau|rong bien)/.test(candBlob)) {
      score += 14;
    }
    if (desiredCategory === 'xao' && /(rau|cai|muong|bong cai|su su|dau que|nam|dua)/.test(candBlob)) {
      score += 12;
    }
    if (cand.calories <= 320 && (desiredCategory === 'canh' || desiredCategory === 'xao')) {
      score += 6;
    }

    // Ổn định theo id món đích để cùng một món luôn ra cặp gợi ý nhất quán
    const tieHash = ((target.id.charCodeAt(0) || 1) + (cand.id.charCodeAt(cand.id.length - 1) || 1)) % 7;
    score += tieHash * 0.1;

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

/**
 * Gợi ý bộ ghép cặp mâm 3 món cân bằng (Mặn + Canh + Xào) và đồ uống hợp vị cho một công thức bất kỳ.
 */
export function buildDishPairings(recipe: Recipe, catalog: Recipe[]): DishPairingResult {
  const usedIds = new Set<string>([recipe.id]);
  const drink = suggestDrinkPairing(recipe);

  const desiredSlots: Array<'man' | 'canh' | 'xao'> =
    recipe.category === 'canh'
      ? ['man', 'xao']
      : recipe.category === 'xao'
        ? ['man', 'canh']
        : ['canh', 'xao'];

  const roleMeta: Record<
    'man' | 'canh' | 'xao',
    { labelVi: string; labelEn: string; reasonVi: string; reasonEn: string }
  > = {
    man: {
      labelVi: 'Món mặn ăn kèm',
      labelEn: 'Main pairing',
      reasonVi: 'Bổ sung đạm đậm đà để mâm cơm tròn vị và chắc bụng.',
      reasonEn: 'Adds savory protein to anchor the meal.',
    },
    canh: {
      labelVi: 'Món canh cân bằng',
      labelEn: 'Soup pairing',
      reasonVi: 'Giúp dịu vị đậm và bổ sung nước, chất xơ cho bữa ăn.',
      reasonEn: 'Lightens rich flavors and adds comforting broth.',
    },
    xao: {
      labelVi: 'Món rau / xào giòn',
      labelEn: 'Vegetable side',
      reasonVi: 'Tăng độ giòn tươi, chất xơ và giảm ngấy khi ăn kèm.',
      reasonEn: 'Adds crisp texture, fiber, and freshness.',
    },
  };

  const companions: CompanionDishPairing[] = [];
  for (const slot of desiredSlots) {
    const picked = pickBestCompanion(recipe, catalog, slot, usedIds);
    if (!picked) continue;
    usedIds.add(picked.id);
    const meta = roleMeta[slot];
    companions.push({
      slot,
      roleLabelVi: meta.labelVi,
      roleLabelEn: meta.labelEn,
      reasonVi: meta.reasonVi,
      reasonEn: meta.reasonEn,
      recipe: picked,
    });
  }

  const man =
    recipe.category === 'canh' || recipe.category === 'xao'
      ? companions.find((c) => c.slot === 'man')?.recipe ?? null
      : recipe;
  const canh =
    recipe.category === 'canh'
      ? recipe
      : companions.find((c) => c.slot === 'canh')?.recipe ?? null;
  const xao =
    recipe.category === 'xao'
      ? recipe
      : companions.find((c) => c.slot === 'xao')?.recipe ?? null;

  const trio = man && canh && xao ? { man, canh, xao } : null;
  const trioCalories = trio
    ? (trio.man.calories || 0) + (trio.canh.calories || 0) + (trio.xao.calories || 0)
    : recipe.calories || 0;

  return { companions, trio, trioCalories, drink };
}
