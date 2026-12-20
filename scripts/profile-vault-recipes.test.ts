import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { loadGuestProfile, saveGuestProfile } from '../src/utils/guestProfile';
import { countAvailableRecipes, removeRecipeFromCollections } from '../src/utils/collections';
import { localizeRecipe } from '../src/utils/recipeLocalization';
import { scaleAmount } from '../src/utils/servings';
import { CORE_VIETNAMESE_RECIPES } from '../src/data/coreRecipes';
import imported from '../src/data/githubRecipes.json';
import type { Recipe, UserDietaryProfile } from '../src/types';

test('guest kitchen survives reload, clears on sign-in and handles unavailable storage', t => {
  const profile: UserDietaryProfile = {
    householdSize: 3, monthlyBudgetVnd: 4500000, regionPreference: 'all',
    excludedAllergens: ['seafood'], kitchenAppliances: [], dietGoal: 'balanced', onboardingCompleted: true,
  };
  let raw: string | null = null;
  const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'sessionStorage', old);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: () => raw, setItem: (_: string, v: string) => { raw = v; }, removeItem: () => { raw = null; },
  } });
  assert.equal(saveGuestProfile(profile), true);
  assert.deepEqual(loadGuestProfile(), profile);
  saveGuestProfile();
  assert.equal(loadGuestProfile(), undefined);
  raw = '{';
  assert.equal(loadGuestProfile(), undefined);
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw Error('blocked'); } });
  assert.equal(saveGuestProfile(profile), false);
  assert.equal(loadGuestProfile(), undefined);
});

test('folder counts ignore stale or duplicate ids and deletion preserves other links', () => {
  const folders = ['a', 'b'].map(id => ({ id, name: id, recipeIds: ['gone', 'gone', 'offline'], createdAt: '' }));
  assert.equal(countAvailableRecipes(folders[0], new Set(['gone'])), 1);
  assert.equal(countAvailableRecipes(folders[0], new Set()), 0);
  const next = removeRecipeFromCollections(folders, 'gone');
  assert.deepEqual(next.map(f => f.recipeIds), [['offline'], ['offline']]);
  assert.equal(countAvailableRecipes(next[1], new Set(['offline'])), 1);
});

test('TheMealDB 52810 keeps verified quantities, units and oven settings after import', () => {
  const dish = imported.find(r => r.id === 'world-52810') as Recipe;
  const fixed = localizeRecipe({ ...dish, cookTimeMinutes: 36, ingredients: [], steps: [] });
  assert.deepEqual(fixed, dish);
  assert.equal(fixed.prepTimeMinutes + fixed.cookTimeMinutes, 200);
  const steps = fixed.steps.map(s => s.instruction).join(' ');
  assert.match(steps, /150°C .*300°F/);
  assert.match(steps, /giảm nhiệt lò đi khoảng 6-8°C/);
  assert.match(steps, /2 giờ/);
  assert.doesNotMatch(steps, /chân gà|chân vịt|thân bánh/);
  assert.deepEqual([4, 2, 1].map(n => fixed.ingredients.slice(0, 4).map(i => scaleAmount(i.amount, n / fixed.servings))),
    [['4', '1/2', '2', '3'], ['2', '1/4', '1', '1.5'], ['1', '1/8', '1/2', '3/4']]);
});

test('steamed fillet has dedicated responsive images', () => {
  const fish = CORE_VIETNAMESE_RECIPES.find(r => r.id === 'ca-hap-gung-hanh')!;
  assert.match(fish.image, /ca-phi-le-hap-960w/);
  for (const size of [480, 960]) assert.ok(existsSync('public' + fish.image.replace('960w', size + 'w')));
});
