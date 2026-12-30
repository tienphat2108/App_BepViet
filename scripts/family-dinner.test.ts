import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { INITIAL_USER } from '../src/services/storage';
import { dinnerNeeds, rankDinners, type DinnerMood } from '../src/utils/familyDinner';
import { buildPantryMatchMap, evaluateRecipePantryMatch } from '../src/utils/pantry';
import type { Recipe, PantryItem } from '../src/types';

const day = '2026-12-30';
const now = new Date(day + 'T12:00:00');
const rice: Recipe = { ...INITIAL_RECIPES[0], id: 'rice', title: 'Cơm', category: 'man', servings: 4,
  difficulty: 'easy', cuisineZone: 'vietnam', prepTimeMinutes: 5, cookTimeMinutes: 10,
  ingredients: [{ name: 'Gạo', amount: '200', unit: 'g', aisle: 'pantry' }] };
const lot: PantryItem = { id: '1', name: 'Gạo', quantity: '0,1 kg', aisle: 'pantry', zone: 'pantry', addedAt: day, expiresAt: day };
const soup: Recipe = { ...rice, id: 'soup', category: 'canh', servings: 2, difficulty: 'hard',
  cookTimeMinutes: 11, ingredients: [{ name: 'Thịt bò', amount: '500', unit: 'g', aisle: 'meat' }] };

test('Dinner uses scaled shortages, multiple lots, expiry and unknown units without changing stock', () => {
  const check = (stock: PantryItem[], factor = 1, dish = rice) =>
    dinnerNeeds(evaluateRecipePantryMatch(dish, stock, { now, assumeBasicStaples: false }), stock, factor, now);
  const both = [lot, { ...lot, id: '2' }];
  assert.equal(check([lot]).missing[0].quantity, '100 g');
  assert.equal(check([lot], 0.5).cost, 0);
  assert.equal(check(both).missing.length, 0);
  assert.equal(check(both, 1, { ...rice, ingredients: [...rice.ingredients, ...rice.ingredients] }).missing.length, 1);
  assert.equal(check([{ ...lot, expiresAt: '2026-12-29' }]).missing[0].quantity, '200 g');
  assert.equal(check([{ ...lot, quantity: '1 túi' }]).uncertain, true);
  assert.equal(lot.quantity, '0,1 kg');
});

test('All seven moods respect the candidate pool, time, effort and available quantities', () => {
  const pool = [soup, rice];
  const first = (mood: DinnerMood, stock: PantryItem[] = []) => rankDinners(pool, mood, INITIAL_USER,
    buildPantryMatchMap(pool, stock, { now }), stock, day)[0]?.recipe.id;
  for (const mood of ['quick', 'tired', 'guests', 'save'] as const) assert.equal(first(mood), 'rice');
  assert.equal(first('rain'), 'soup');
  assert.equal(first('pantry', [lot]), undefined);
  assert.equal(first('pantry', [{ ...lot, quantity: '200 g' }]), 'rice');
  assert.equal(first('pantry', [{ ...lot, quantity: '1 túi' }]), undefined);
  assert.equal(rankDinners([{ ...rice, cuisineZone: 'western' }], 'home', null, new Map(), [], day).length, 0);
  assert.equal(rankDinners([{ ...rice, cookTimeMinutes: 0, prepTimeMinutes: 0 }], 'quick', null, new Map(), [], day).length, 0);
});

test('Favorites, recent cooking, remaining budget and expiry influence the ranking only for members', () => {
  const user = { ...INITIAL_USER, favoriteRecipeIds: ['soup'] };
  const pool = [rice, soup];
  const matches = buildPantryMatchMap(pool, [lot], { now });
  assert.equal(rankDinners(pool, null, user, new Map(), [], day)[0].recipe.id, 'soup');
  assert.equal(rankDinners(pool, null, user, matches, [lot], day)[0].recipe.id, 'rice');
  assert.equal(rankDinners(pool, null, user, new Map(), [], day, 50000)[0].recipe.id, 'rice');
  user.cookingHistory = [{ id: '1', recipeId: 'soup', recipeTitle: 'Canh', category: 'canh', cookedAt: day, servings: 2, caloriesLogged: false }];
  assert.equal(rankDinners(pool, null, user, new Map(), [], day)[0].recipe.id, 'rice');
  assert.ok(rankDinners(pool, null, null, matches, [lot], day).every(c => c.score === 0));
});
