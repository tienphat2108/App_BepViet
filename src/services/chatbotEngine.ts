import { timeLabel } from '../utils/mealDbReview';
import {
  APP_GUIDES, CHATBOT_KNOWLEDGE,
  type ChatbotAction,
  type ChatbotKnowledgeEntry,
} from '../data/chatbotKnowledge';
import { LOCAL_FOODS } from '../data/foods';
import type {
  DailyMealPlan,
  Language,
  PantryItem,
  Recipe,
  RecipePantryMatch,
  UserDietaryProfile,
  UserHealthProfile,
} from '../types';
import { getIngredientSubstitution, recipeHasAllergen } from '../utils/cookingHelpers';
import { getRescueRecipesForExpiringItems, sortRecipesByPantryMatch } from '../utils/pantry';

export interface ChatbotReply {
  text: string;
  action?: ChatbotAction;
  matchedId?: string;
}

export interface ChatbotContext {
  language: Language;
  recipes: Recipe[];
  userName?: string;
  /** Cho phép nạp thêm bộ dữ liệu dạy trợ lý mới về sau mà không cần sửa lõi xử lý. */
  extraKnowledge?: ChatbotKnowledgeEntry[];
  /** Công thức người dùng đang mở xem hoặc đang nấu. */
  activeRecipe?: Recipe | null;
  /** Danh sách nguyên liệu hiện có trong tủ lạnh ảo. */
  pantryItems?: PantryItem[];
  /** Bảng đối chiếu độ khớp tủ lạnh với từng công thức. */
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  /** Ngữ cảnh dinh dưỡng & thực đơn trực tiếp trong ngày (AI Sous-Chef). */
  healthProfile?: UserHealthProfile;
  todayCaloriesConsumed?: number;
  todayWaterMl?: number;
  waterTargetMl?: number;
  mealPlan?: DailyMealPlan;
  dietaryProfile?: UserDietaryProfile;
}

export function foldForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const GREETING_RE = /^(xin chao|chao|chao ban|chao bot|hello|hi|hey|alo|helo)(\s+bep viet|\s+tro ly|\s+ban)?$/;
const THANKS_RE = /^(cam on|cam on ban|cam on nhieu|thanks|thank you|tks|ok cam on|tot qua|tuyet voi|tam biet|bye)$/;
const CALORIE_INTENT_RE = /\b(calo|kcal|calorie|calories|dam|protein|carbs|bot duong|chat beo|dinh duong|bao nhieu)\b/;
const RECIPE_INTENT_RE = /\b(cach nau|cong thuc|lam mon|nau mon|che bien|recipe|cook|mon)\b/;
const SUBSTITUTE_INTENT_RE = /\b(thay the|thay bang|khong co|thieu|thay|substitute|replace|swap)\b/;
const ACTIVE_RECIPE_REF_RE = /\b(mon nay|mon dang xem|cong thuc nay|this dish|this recipe)\b/;
const PANTRY_QUERY_RE = /\b(tu lanh|sap het han|trong tu|do san co|toi nay nau gi|nau gi tu|trong bep con|fridge|pantry|expiring)\b/;

function scoreKnowledgeEntry(foldedQuery: string, queryTokens: Set<string>, entry: ChatbotKnowledgeEntry): number {
  let score = 0;
  for (const rawKeyword of entry.keywords) {
    const kw = foldForMatch(rawKeyword);
    if (!kw) continue;
    if (foldedQuery === kw) {
      score += 30;
      continue;
    }
    if (foldedQuery.includes(kw)) {
      const words = kw.split(' ').length;
      score += 8 + words * 4;
      continue;
    }
    const kwTokens = kw.split(' ').filter((token) => token.length >= 2);
    if (kwTokens.length > 0) {
      const hits = kwTokens.filter((token) => queryTokens.has(token)).length;
      if (hits === kwTokens.length) {
        score += 6 + kwTokens.length * 2;
      } else if (hits >= 2 && hits / kwTokens.length >= 0.6) {
        score += hits * 2;
      }
    }
  }
  return score;
}

function findLocalFoodMatch(foldedQuery: string) {
  let best: (typeof LOCAL_FOODS)[number] | null = null;
  let bestLen = 0;
  for (const food of LOCAL_FOODS) {
    const vi = foldForMatch(food.name);
    const en = foldForMatch(food.nameEn || '');
    for (const candidate of [vi, en]) {
      if (candidate.length >= 3 && foldedQuery.includes(candidate) && candidate.length > bestLen) {
        best = food;
        bestLen = candidate.length;
      }
    }
  }
  return best;
}

const DISH_STOP_PHRASES = new Set([
  'cua toi',
  'moi',
  'ngon',
  'de nau',
  'hom nay',
  'ngau nhien',
  'an gi',
  'gia dinh',
  'viet nam',
]);

function extractDishPhrase(foldedQuery: string): string {
  return foldedQuery
    .replace(
      /\b(huong dan nau|huong dan lam|cach nau|cach lam|cong thuc|lam mon|nau mon|che bien|cho minh xin|cho toi xin|xin|how to cook|how to make|recipe for|recipe|cook|mon|nhu the nao|the nao|ra sao|ngon|tai nha|don gian|nhe|nha|di)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function findRecipeMatch(foldedQuery: string, recipes: Recipe[], hasRecipeIntent: boolean): Recipe | null {
  let best: Recipe | null = null;
  let bestScore = 0;

  const dishPhrase = extractDishPhrase(foldedQuery);
  const dishTokens = dishPhrase.split(' ').filter((token) => token.length >= 2);
  const canPartialMatch =
    hasRecipeIntent && dishPhrase.length >= 4 && !DISH_STOP_PHRASES.has(dishPhrase);

  for (const recipe of recipes) {
    const vi = foldForMatch(recipe.title);
    const en = foldForMatch(recipe.titleEn || '');
    for (const candidate of [vi, en]) {
      if (!candidate || candidate.length < 4) continue;
      if (foldedQuery.includes(candidate)) {
        const score = 100 + candidate.length;
        if (score > bestScore) {
          best = recipe;
          bestScore = score;
        }
        continue;
      }
      if (!canPartialMatch) continue;

      if (candidate.includes(dishPhrase)) {
        const score = 60 + dishPhrase.length * 2 - (candidate.length - dishPhrase.length) * 0.15;
        if (score > bestScore) {
          best = recipe;
          bestScore = score;
        }
        continue;
      }

      if (dishTokens.length >= 2) {
        const titleTokens = new Set(candidate.split(' '));
        const hits = dishTokens.filter((token) => titleTokens.has(token)).length;
        if (hits === dishTokens.length) {
          const score = 45 + hits * 6 - (titleTokens.size - hits) * 0.5;
          if (score > bestScore) {
            best = recipe;
            bestScore = score;
          }
        }
      }
    }
  }
  return best;
}

function tryActiveRecipeContextReply(folded: string, ctx: ChatbotContext): ChatbotReply | null {
  const recipe = ctx.activeRecipe;
  if (!recipe) return null;
  const isEn = ctx.language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const mentionsThisDish = ACTIVE_RECIPE_REF_RE.test(folded);

  // Hỏi thay thế nguyên liệu cho món đang xem
  if (SUBSTITUTE_INTENT_RE.test(folded)) {
    const matchedIng = recipe.ingredients.find((ing) => {
      const fVi = foldForMatch(ing.name);
      const fEn = foldForMatch(ing.nameEn || '');
      if ((fVi.length >= 3 && folded.includes(fVi)) || (fEn.length >= 3 && folded.includes(fEn))) {
        return true;
      }
      const ingTokens = fVi.split(' ').filter((tok) => tok.length >= 2);
      if (ingTokens.length >= 2) {
        const hits = ingTokens.filter((tok) => folded.includes(tok)).length;
        return hits >= 2;
      }
      return false;
    });

    if (matchedIng) {
      const tip = getIngredientSubstitution(matchedIng.name, ctx.language);
      if (tip) {
        return {
          matchedId: `ctx-sub:${recipe.id}`,
          text: isEn
            ? `For "${title}", if you are out of ${matchedIng.nameEn || matchedIng.name}: ${tip}`
            : `Với món "${title}", nếu không có ${matchedIng.name}: ${tip}`,
        };
      }
    }

    if (mentionsThisDish || folded.includes('thay the') || folded.includes('substitute')) {
      const tips = recipe.ingredients
        .map((ing) => ({
          name: isEn && ing.nameEn ? ing.nameEn : ing.name,
          tip: getIngredientSubstitution(ing.name, ctx.language),
        }))
        .filter((item): item is { name: string; tip: string } => Boolean(item.tip))
        .slice(0, 4);

      if (tips.length > 0) {
        const lines = tips.map((t) => `• ${t.name}: ${t.tip}`).join('\n');
        return {
          matchedId: `ctx-subs:${recipe.id}`,
          text: isEn
            ? `Quick ingredient substitutions for "${title}":\n${lines}`
            : `Gợi ý thay thế nguyên liệu cho món "${title}":\n${lines}`,
        };
      }
    }
  }

  // Hỏi còn thiếu nguyên liệu gì / khớp tủ lạnh cho món đang xem
  if (mentionsThisDish && /\b(thieu|co san|tu lanh|can mua|missing|fridge|pantry)\b/.test(folded)) {
    const match = ctx.pantryMatchMap?.get(recipe.id);
    if (!match || !ctx.pantryItems?.length) {
      return {
        matchedId: `ctx-pantry-empty:${recipe.id}`,
        text: isEn
          ? `Your Virtual Fridge is empty, so I cannot check missing items for "${title}" yet. Add your ingredients in Grocery -> Fridge first!`
          : `Tủ lạnh ảo của bạn chưa có nguyên liệu nên mình chưa đối chiếu phần thiếu cho món "${title}" được. Bạn hãy thêm đồ sẵn có vào mục Tủ lạnh nhé!`,
        action: { type: 'navigate', tab: 'shopping', labelVi: 'Mở Tủ lạnh ảo', labelEn: 'Open Virtual Fridge' },
      };
    }

    const missingList = match.missingIngredients.map((i) => (isEn && i.nameEn ? i.nameEn : i.name));
    return {
      matchedId: `ctx-pantry:${recipe.id}`,
      text:
        missingList.length === 0
          ? isEn
            ? `Great news! Your fridge matches 100% of "${title}". You can cook it right away!`
            : `Tuyệt vời! Tủ lạnh nhà bạn đang khớp 100% nguyên liệu cho món "${title}", có thể vào bếp nấu ngay!`
          : isEn
            ? `Your fridge matches ${match.matchPercent}% of "${title}". Still missing (${missingList.length}): ${missingList.join(', ')}.`
            : `Tủ lạnh nhà bạn đang khớp ${match.matchPercent}% cho món "${title}". Còn thiếu ${missingList.length} món: ${missingList.join(', ')}.`,
      action: { type: 'navigate', tab: 'shopping', labelVi: 'Mở Đi chợ', labelEn: 'Open Grocery List' },
    };
  }

  // Hỏi calo / thời gian / nguyên liệu của món đang xem
  if (mentionsThisDish) {
    const duration = timeLabel(recipe, isEn);
    const ingNames = recipe.ingredients
      .slice(0, 6)
      .map((i) => (isEn && i.nameEn ? i.nameEn : i.name))
      .join(', ');
    return {
      matchedId: `ctx-info:${recipe.id}`,
      text: isEn
        ? `"${title}": ${recipe.calories} kcal/serving (Protein ${recipe.protein}g · Carbs ${recipe.carbs}g · Fat ${recipe.fat}g), ${duration} (${recipe.servings} reference servings). Key ingredients: ${ingNames}.`
        : `Món "${title}" có ${recipe.calories} kcal/phần (Đạm ${recipe.protein}g · Tinh bột ${recipe.carbs}g · Béo ${recipe.fat}g), ${duration} (mốc ${recipe.servings} người). Nguyên liệu chính: ${ingNames}.`,
    };
  }

  return null;
}

function tryPantryContextReply(folded: string, ctx: ChatbotContext): ChatbotReply | null {
  if (!PANTRY_QUERY_RE.test(folded)) return null;
  const isEn = ctx.language === 'en';
  const pantry = ctx.pantryItems ?? [];

  if (pantry.length === 0) {
    return {
      matchedId: 'ctx-fridge-empty',
      text: isEn
        ? 'Your Virtual Fridge does not have any ingredients yet. Add what you currently have at home and I will suggest the best dishes to cook tonight!'
        : 'Tủ lạnh ảo nhà bạn hiện chưa có nguyên liệu nào. Hãy thêm vài nguyên liệu đang có sẵn vào mục Tủ lạnh, mình sẽ gợi ý ngay món phù hợp nhất cho bữa tối nhé!',
      action: { type: 'navigate', tab: 'shopping', labelVi: 'Thêm đồ vào Tủ lạnh', labelEn: 'Open Virtual Fridge' },
    };
  }

  const matchMap = ctx.pantryMatchMap;
  if (matchMap && ctx.recipes.length > 0) {
    const rescue = getRescueRecipesForExpiringItems(ctx.recipes, pantry, matchMap, { maxDays: 3, limit: 3 });
    if (rescue.expiringItems.length > 0 && rescue.suggestions.length > 0) {
      const urgentText = rescue.expiringItems
        .slice(0, 4)
        .map((e) => `${isEn && e.item.nameEn ? e.item.nameEn : e.item.name} (${e.daysLeft === 0 ? (isEn ? 'today' : 'hôm nay') : `${e.daysLeft}${isEn ? 'd' : ' ngày'}`})`)
        .join(', ');
      const topLines = rescue.suggestions
        .map((s) => `• ${isEn && s.recipe.titleEn ? s.recipe.titleEn : s.recipe.title} (${s.match.matchPercent}% ${isEn ? 'match' : 'khớp'})`)
        .join('\n');
      const firstRecipe = rescue.suggestions[0].recipe;
      return {
        matchedId: 'ctx-fridge-rescue',
        text: isEn
          ? `Expiring soon in your fridge (≤ 3 days): ${urgentText}.\nTop dishes to rescue them tonight:\n${topLines}`
          : `Tủ lạnh nhà bạn có đồ sắp hết hạn (≤ 3 ngày): ${urgentText}.\nGợi ý ưu tiên nấu tối nay để giải cứu:\n${topLines}`,
        action: {
          type: 'open_recipe',
          recipeId: firstRecipe.id,
          labelVi: `Xem món ${firstRecipe.title}`,
          labelEn: `Open ${firstRecipe.titleEn || firstRecipe.title}`,
        },
      };
    }

    const matchedRecipes = sortRecipesByPantryMatch(
      ctx.recipes.filter((r) => (matchMap.get(r.id)?.pantryMatchedCount || 0) > 0),
      matchMap
    ).slice(0, 3);

    if (matchedRecipes.length > 0) {
      const topLines = matchedRecipes
        .map((r) => `• ${isEn && r.titleEn ? r.titleEn : r.title} (${matchMap.get(r.id)?.matchPercent || 0}% ${isEn ? 'match' : 'khớp'})`)
        .join('\n');
      const firstRecipe = matchedRecipes[0];
      return {
        matchedId: 'ctx-fridge-suggest',
        text: isEn
          ? `Based on the ${pantry.length} ingredients in your fridge, here are the best matches for tonight:\n${topLines}`
          : `Dựa trên ${pantry.length} nguyên liệu đang có trong tủ lạnh, tối nay bạn có thể nấu ngay:\n${topLines}`,
        action: {
          type: 'open_recipe',
          recipeId: firstRecipe.id,
          labelVi: `Xem món ${firstRecipe.title}`,
          labelEn: `Open ${firstRecipe.titleEn || firstRecipe.title}`,
        },
      };
    }
  }

  const listPreview = pantry
    .slice(0, 6)
    .map((p) => `${isEn && p.nameEn ? p.nameEn : p.name} (${p.quantity})`)
    .join(', ');
  return {
    matchedId: 'ctx-fridge-list',
    text: isEn
      ? `Your fridge currently has ${pantry.length} items: ${listPreview}. Open Discover with the Fridge filter to explore matching recipes.`
      : `Tủ lạnh nhà bạn đang có ${pantry.length} nguyên liệu: ${listPreview}. Bạn có thể mở bộ lọc Tủ lạnh ở trang Khám phá để xem thêm gợi ý nhé.`,
    action: { type: 'navigate', tab: 'shopping', labelVi: 'Mở Tủ lạnh ảo', labelEn: 'Open Virtual Fridge' },
  };
}

const LIVE_CALORIE_RE = /\b(con bao nhieu calo|hom nay con|calo con lai|an gi du dam|remaining calories|calories left|toi nay an gi it calo)\b/;
const LIVE_WATER_RE = /\b(uong du nuoc chua|hom nay uong|bao nhieu nuoc|water today|hydration)\b/;
const LIVE_MENU_RE = /\b(thuc don hom nay co gi|toi nay an gi theo thuc don|today menu|tonight dinner plan)\b/;

function tryLiveContextReply(folded: string, ctx: ChatbotContext): ChatbotReply | null {
  const isEn = ctx.language === 'en';
  const targetKcal = ctx.healthProfile?.targetDailyCalories;

  if (LIVE_WATER_RE.test(folded) && typeof ctx.todayWaterMl === 'number') {
    const target = ctx.waterTargetMl || 2000;
    const remaining = Math.max(0, target - ctx.todayWaterMl);
    return {
      matchedId: 'ctx-live-water',
      text: isEn
        ? `Today you have logged ${ctx.todayWaterMl} ml / ${target} ml of water.${remaining > 0 ? ` About ${remaining} ml left to reach your target.` : ' You have reached your daily hydration goal.'}`
        : `Hôm nay bạn đã ghi nhận ${ctx.todayWaterMl} ml / ${target} ml nước.${remaining > 0 ? ` Còn thiếu khoảng ${remaining} ml để đạt mục tiêu ngày.` : ' Bạn đã hoàn thành mục tiêu uống nước hôm nay.'}`,
      action:
        remaining > 0
          ? { type: 'add_water', amountMl: 250, labelVi: 'Ghi nhanh +250 ml nước', labelEn: 'Log +250 ml water' }
          : { type: 'navigate', tab: 'nutrition', labelVi: 'Xem xu hướng sức khỏe', labelEn: 'View health trends' },
    };
  }

  if (LIVE_CALORIE_RE.test(folded) && typeof targetKcal === 'number' && typeof ctx.todayCaloriesConsumed === 'number') {
    const remaining = Math.max(0, targetKcal - ctx.todayCaloriesConsumed);
    const allergens = ctx.dietaryProfile?.excludedAllergens ?? [];
    const safePool = ctx.recipes.filter(
      (r) =>
        r.calories > 0 &&
        r.calories <= Math.max(300, remaining) &&
        !allergens.some((a) => recipeHasAllergen(r, a as 'seafood' | 'dairy' | 'nuts' | 'eggs'))
    );
    const suggestion = safePool.sort((a, b) => b.protein - a.protein)[0];
    if (suggestion) {
      return {
        matchedId: 'ctx-live-calories',
        text: isEn
          ? `You have ${remaining} kcal remaining today (${ctx.todayCaloriesConsumed}/${targetKcal} kcal). A high-protein fit is ${suggestion.titleEn || suggestion.title} (${suggestion.calories} kcal, ${suggestion.protein}g protein).`
          : `Hôm nay bạn còn khoảng ${remaining} kcal (${ctx.todayCaloriesConsumed}/${targetKcal} kcal). Gợi ý hợp mục tiêu và giàu đạm: ${suggestion.title} (${suggestion.calories} kcal, ${suggestion.protein}g đạm).`,
        action: {
          type: 'open_recipe',
          recipeId: suggestion.id,
          labelVi: `Xem món ${suggestion.title}`,
          labelEn: `Open ${suggestion.titleEn || suggestion.title}`,
        },
      };
    }
    return {
      matchedId: 'ctx-live-calories',
      text: isEn
        ? `Today you have logged ${ctx.todayCaloriesConsumed} / ${targetKcal} kcal (${remaining} kcal remaining).`
        : `Hôm nay bạn đã nạp ${ctx.todayCaloriesConsumed} / ${targetKcal} kcal (còn khoảng ${remaining} kcal).`,
      action: { type: 'navigate', tab: 'nutrition', labelVi: 'Mở Nhật ký calo', labelEn: 'Open Calorie Log' },
    };
  }

  if (LIVE_MENU_RE.test(folded) && ctx.mealPlan) {
    const dinnerNames = [ctx.mealPlan.dinner.man, ctx.mealPlan.dinner.canh, ctx.mealPlan.dinner.xao]
      .filter(Boolean)
      .map((r) => (isEn ? r!.titleEn || r!.title : r!.title));
    if (dinnerNames.length > 0) {
      return {
        matchedId: 'ctx-live-menu',
        text: isEn
          ? `Tonight's planned dinner menu: ${dinnerNames.join(', ')}. Open Daily Menu to swap dishes or start parallel cooking.`
          : `Mâm cơm tối nay trong Thực đơn của bạn gồm: ${dinnerNames.join(', ')}. Bạn có thể mở tab Thực đơn để đổi món hoặc bật lộ trình nấu song song.`,
        action: { type: 'navigate', tab: 'daily-menu', labelVi: 'Mở Thực đơn hôm nay', labelEn: 'Open Today Menu' },
      };
    }
  }

  return null;
}

export function generateChatbotReply(rawInput: string, ctx: ChatbotContext): ChatbotReply {
  const isEn = ctx.language === 'en';
  const folded = foldForMatch(rawInput);

  if (!folded) {
    return {
      matchedId: 'empty',
      text: isEn
        ? 'Type a question about recipes, calories, your fridge, or Bếp Việt settings and I will help right away.'
        : 'Bạn cứ nhập câu hỏi về món ăn, calo, tủ lạnh hoặc cách dùng Bếp Việt, mình sẽ hỗ trợ ngay nhé.',
    };
  }

  // 0. Ưu tiên cao nhất cho kiến thức người dùng tự dạy (Custom Knowledge)
  const queryTokens = new Set(folded.split(' ').filter((token) => token.length >= 2));
  if (ctx.extraKnowledge && ctx.extraKnowledge.length > 0) {
    let bestCustom: ChatbotKnowledgeEntry | null = null;
    let bestCustomScore = 0;
    for (const entry of ctx.extraKnowledge) {
      const score = scoreKnowledgeEntry(folded, queryTokens, entry);
      if (score > bestCustomScore) {
        bestCustomScore = score;
        bestCustom = entry;
      }
    }
    if (bestCustom && bestCustomScore >= 8) {
      return {
        matchedId: bestCustom.id,
        text: isEn ? bestCustom.answerEn : bestCustom.answerVi,
        action: bestCustom.action,
      };
    }
  }

  if (GREETING_RE.test(folded)) {
    const who = ctx.userName && ctx.userName !== 'Khách Ghé Thăm' ? ` ${ctx.userName}` : '';
    return {
      matchedId: 'greeting',
      text: isEn
        ? `Hello${who}! I am the Bếp Việt assistant. Ask me about recipes, what to cook from your fridge, ingredient substitutions, calories, or teach me custom Q&A in the Train tab!`
        : `Chào${who}! Mình là Trợ lý Bếp Việt. Bạn có thể hỏi về công thức món ăn, tủ lạnh tối nay nấu gì, thay thế nguyên liệu, tính calo hoặc nhấn "Dạy thêm" để bổ sung kiến thức riêng cho mình nhé!`,
    };
  }

  if (THANKS_RE.test(folded)) {
    return {
      matchedId: 'thanks',
      text: isEn
        ? 'You are welcome! Wishing you delicious, warm home-cooked meals.'
        : 'Không có gì đâu! Chúc bạn có những bữa cơm nhà thật ngon miệng và ấm cúng.',
    };
  }

  const guide = APP_GUIDES.find(entry =>
    entry.keywords.some(keyword => (' ' + folded + ' ').includes(' ' + foldForMatch(keyword) + ' '))
  );
  if (guide) return { matchedId: guide.id, text: isEn ? guide.answerEn : guide.answerVi, action: guide.action };

  // 0a. Ngữ cảnh trực tiếp: calo còn lại, lượng nước hôm nay, mâm tối đã lên lịch
  const liveReply = tryLiveContextReply(folded, ctx);
  if (liveReply) return liveReply;

  // 0b. Ngữ cảnh món đang mở xem / đang nấu
  const activeRecipeReply = tryActiveRecipeContextReply(folded, ctx);
  if (activeRecipeReply) return activeRecipeReply;

  // 0c. Ngữ cảnh tủ lạnh ảo & đồ sắp hết hạn
  const pantryReply = tryPantryContextReply(folded, ctx);
  if (pantryReply) return pantryReply;

  // 0d. Hỏi thay thế 1 nguyên liệu chung ngay cả khi không mở công thức
  if (SUBSTITUTE_INTENT_RE.test(folded)) {
    const generalSub = getIngredientSubstitution(rawInput, ctx.language);
    if (generalSub) {
      return {
        matchedId: 'ctx-sub-general',
        text: isEn ? `Kitchen substitution tip: ${generalSub}` : `Mẹo thay thế nguyên liệu: ${generalSub}`,
      };
    }
  }

  // 1. Ưu tiên tra cứu thực phẩm thật khi người dùng hỏi trực tiếp về calo/dinh dưỡng của một món cụ thể.
  const matchedFood = findLocalFoodMatch(folded);
  if (matchedFood && CALORIE_INTENT_RE.test(folded)) {
    const unit = matchedFood.category === 'do-uong' ? '100 ml' : '100 g';
    const servingKcal = Math.round((matchedFood.calories * matchedFood.servingGrams) / 100);
    return {
      matchedId: `food:${matchedFood.id}`,
      text: isEn
        ? `${matchedFood.nameEn || matchedFood.name} provides ${matchedFood.calories} kcal per ${unit} (Protein ${matchedFood.protein}g · Carbs ${matchedFood.carbs}g · Fat ${matchedFood.fat}g). One serving (${matchedFood.servingLabelEn || matchedFood.servingLabelVi}, ${matchedFood.servingGrams}g) is about ${servingKcal} kcal.`
        : `${matchedFood.name} có khoảng ${matchedFood.calories} kcal/${unit} (Đạm ${matchedFood.protein}g · Tinh bột ${matchedFood.carbs}g · Béo ${matchedFood.fat}g). Một khẩu phần (${matchedFood.servingLabelVi}, khoảng ${matchedFood.servingGrams}g) tương đương ${servingKcal} kcal.`,
      action: { type: 'navigate', tab: 'nutrition', labelVi: 'Ghi vào Nhật ký calo', labelEn: 'Log in Nutrition' },
    };
  }

  // 2. Tra cứu trực tiếp công thức có sẵn trong hệ thống.
  const hasRecipeIntent = RECIPE_INTENT_RE.test(folded);
  const matchedRecipe = findRecipeMatch(folded, ctx.recipes, hasRecipeIntent);
  if (matchedRecipe && (hasRecipeIntent || matchedRecipe.title.length >= 5)) {
    const duration = timeLabel(matchedRecipe, isEn);
    return {
      matchedId: `recipe:${matchedRecipe.id}`,
      text: isEn
        ? `${matchedRecipe.titleEn || matchedRecipe.title}: ${duration} (${matchedRecipe.calories} kcal/serving, ${matchedRecipe.servings} servings). ${matchedRecipe.descriptionEn || matchedRecipe.description}`
        : `${matchedRecipe.title}: ${duration} (${matchedRecipe.calories} kcal/phần, khẩu phần ${matchedRecipe.servings} người). ${matchedRecipe.description}`,
      action: {
        type: 'open_recipe',
        recipeId: matchedRecipe.id,
        labelVi: `Xem món ${matchedRecipe.title}`,
        labelEn: `Open ${matchedRecipe.titleEn || matchedRecipe.title}`,
      },
    };
  }

  // 3. Đối chiếu kho tri thức hệ thống.
  let bestEntry: ChatbotKnowledgeEntry | null = null;
  let bestScore = 0;
  for (const entry of CHATBOT_KNOWLEDGE) {
    const score = scoreKnowledgeEntry(folded, queryTokens, entry);
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (bestEntry && bestScore >= 6) {
    return {
      matchedId: bestEntry.id,
      text: isEn ? bestEntry.answerEn : bestEntry.answerVi,
      action: bestEntry.action,
    };
  }

  // 4. Nếu vẫn khớp tên thực phẩm dù không hỏi chữ "calo", trả về thông tin dinh dưỡng nhanh.
  if (matchedFood) {
    const unit = matchedFood.category === 'do-uong' ? '100 ml' : '100 g';
    return {
      matchedId: `food:${matchedFood.id}`,
      text: isEn
        ? `In Bếp Việt's food table, ${matchedFood.nameEn || matchedFood.name} has ${matchedFood.calories} kcal per ${unit} (P ${matchedFood.protein}g · C ${matchedFood.carbs}g · F ${matchedFood.fat}g).`
        : `Trong bảng thực phẩm Bếp Việt, ${matchedFood.name} có ${matchedFood.calories} kcal/${unit} (Đạm ${matchedFood.protein}g · Bột đường ${matchedFood.carbs}g · Béo ${matchedFood.fat}g).`,
      action: { type: 'navigate', tab: 'nutrition', labelVi: 'Mở tra cứu thực phẩm', labelEn: 'Open Food Lookup' },
    };
  }

  // 5. Fallback thân thiện + gợi ý tự dạy thêm
  return {
    matchedId: 'fallback',
    text: isEn
      ? 'I do not have an exact answer for that yet. You can teach me custom Q&A using the "Train" button in the top bar! Meanwhile, I can help with:\n• Recipes, substitutions & active dish details\n• What to cook from your Virtual Fridge\n• Daily/weekly menus & calorie tracking\n• Account settings & 2-hour water reminders.'
      : 'Mình chưa có câu trả lời sẵn cho chủ đề này. Bạn có thể bấm nút "Dạy thêm" trên thanh tiêu đề để dạy mình ghi nhớ ngay! Trước mắt mình hỗ trợ tốt về:\n• Công thức món ăn, thay thế nguyên liệu & món bạn đang mở xem\n• Gợi ý "Tủ lạnh tối nay nấu gì?" & giải cứu đồ sắp hết hạn\n• Thực đơn ngày/tuần, tính BMI/calo & tra cứu thực phẩm\n• Cài đặt tài khoản & nhắc uống nước mỗi 2 giờ.',
  };
}
