import { DailyMealPlan, Recipe } from '../types';

export function getRandomRecipe(
  recipes: Recipe[],
  categoryFilter?: string,
  excludeIds: string[] = []
): Recipe | null {
  let pool = recipes.filter((r) => !excludeIds.includes(r.id));
  if (categoryFilter) {
    const matched = pool.filter((r) => r.category === categoryFilter);
    if (matched.length > 0) pool = matched;
  }
  if (pool.length === 0) {
    // fallback without exclude
    pool = categoryFilter ? recipes.filter((r) => r.category === categoryFilter) : recipes;
  }
  if (pool.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * pool.length);
  return pool[randomIndex];
}

export function generateDailyMealPlan(recipes: Recipe[], dateStr?: string): DailyMealPlan {
  const today = dateStr || new Date().toISOString().split('T')[0];

  // Pool by category
  const manRecipes = recipes.filter((r) => r.category === 'man');
  const canhRecipes = recipes.filter((r) => r.category === 'canh');
  const xaoRecipes = recipes.filter((r) => r.category === 'xao');
  const sangRecipes = recipes.filter((r) => r.category === 'sang' || r.mealTime === 'sang');

  const breakfast = sangRecipes.length > 0 
    ? sangRecipes[Math.floor(Math.random() * sangRecipes.length)]
    : recipes[0];

  // Lunch trio
  const lunchMan = manRecipes.length > 0 
    ? manRecipes[Math.floor(Math.random() * manRecipes.length)] 
    : recipes[0];

  const lunchCanh = canhRecipes.length > 0
    ? canhRecipes[Math.floor(Math.random() * canhRecipes.length)]
    : recipes[1];

  const lunchXao = xaoRecipes.length > 0
    ? xaoRecipes[Math.floor(Math.random() * xaoRecipes.length)]
    : recipes[2];

  // Dinner trio (prefer distinct from lunch if possible)
  const dinnerManPool = manRecipes.filter((r) => r.id !== lunchMan?.id);
  const dinnerMan = dinnerManPool.length > 0
    ? dinnerManPool[Math.floor(Math.random() * dinnerManPool.length)]
    : lunchMan;

  const dinnerCanhPool = canhRecipes.filter((r) => r.id !== lunchCanh?.id);
  const dinnerCanh = dinnerCanhPool.length > 0
    ? dinnerCanhPool[Math.floor(Math.random() * dinnerCanhPool.length)]
    : lunchCanh;

  const dinnerXaoPool = xaoRecipes.filter((r) => r.id !== lunchXao?.id);
  const dinnerXao = dinnerXaoPool.length > 0
    ? dinnerXaoPool[Math.floor(Math.random() * dinnerXaoPool.length)]
    : lunchXao;

  return {
    date: today,
    breakfast: breakfast || null,
    lunch: {
      man: lunchMan || null,
      canh: lunchCanh || null,
      xao: lunchXao || null,
    },
    dinner: {
      man: dinnerMan || null,
      canh: dinnerCanh || null,
      xao: dinnerXao || null,
    },
  };
}

export function calculateDailyMealPlanCalories(plan: DailyMealPlan): {
  total: number;
  breakfast: number;
  lunch: number;
  dinner: number;
} {
  const b = plan.breakfast?.calories || 0;
  const l = (plan.lunch.man?.calories || 0) + (plan.lunch.canh?.calories || 0) + (plan.lunch.xao?.calories || 0);
  const d = (plan.dinner.man?.calories || 0) + (plan.dinner.canh?.calories || 0) + (plan.dinner.xao?.calories || 0);
  return {
    breakfast: b,
    lunch: l,
    dinner: d,
    total: b + l + d,
  };
}
