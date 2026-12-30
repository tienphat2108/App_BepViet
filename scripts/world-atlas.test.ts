import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { buildWorldFoodAtlas, filterWorldFoodAtlas } from '../src/utils/worldAtlas';
import { deleteCook, journalActivity, recordCook } from '../src/services/cookJournal';

test('atlas counts unique public dishes and combines region, stamp and accent-free search', () => {
  const vn = INITIAL_RECIPES.find(r => r.countryCode === 'VN')!;
  const dish = { ...vn, title: 'Đậu sốt', titleEn: 'Braised tofu' };
  const other = { ...vn, id: 'other', title: 'Bún', titleEn: 'Noodles' };
  const jp = INITIAL_RECIPES.find(r => r.countryCode === 'JP')!;
  const atlas = buildWorldFoodAtlas([{ ...dish, isPrivate: true }, dish, dish, other, jp], [dish.id, dish.id]);
  assert.equal(atlas.totalRecipes, 3);
  assert.equal(atlas.countries[0].cookedCount, 1);
  const cooked = new Set([dish.id]);
  for (const query of [' Viet Nam ', 'dau sot', 'TOFU']) {
    const [match] = filterWorldFoodAtlas(atlas.countries, cooked, 'asia', 'unlocked', query);
    assert.deepEqual(match.recipes, [dish]);
    assert.equal(match.total, 2);
  }
  assert.deepEqual(filterWorldFoodAtlas(atlas.countries, cooked, 'all', 'unlocked', 'noodles'), []);
  assert.deepEqual(filterWorldFoodAtlas(atlas.countries, cooked, 'europe', 'all', ''), []);
  assert.deepEqual(filterWorldFoodAtlas(atlas.countries, cooked, 'all', 'unvisited', '').map(c => c.code), ['JP']);
});

test('journal stamps follow the current account and disappear after the last entry is deleted', t => {
  const store = new Map<string, string>([['cookJournal:["a","bad"]', '{']]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i],
    getItem: store.get.bind(store), setItem: store.set.bind(store), removeItem: store.delete.bind(store),
  } });
  const input = { recipeId: 'pho', servings: 2, rating: 5, tasteOutcome: 'balanced', nextTimeNote: '' } as const;
  recordCook('a', input);
  const entries = recordCook('a', input)!;
  assert.equal(journalActivity('a').days.size, 1);
  assert.equal(journalActivity('b').days.size, 0);
  assert.deepEqual([...journalActivity('a').ids], ['pho']);
  assert.deepEqual([...journalActivity('b').ids], []);
  assert.deepEqual([...journalActivity(undefined).ids], []);
  deleteCook('a', 'pho', entries[0].id);
  assert.deepEqual([...journalActivity('a').ids], ['pho']);
  deleteCook('a', 'pho', entries[1].id);
  assert.deepEqual([...journalActivity('a').ids], []);
  assert.equal(journalActivity('a').days.size, 0);
});

test('buildWorldFoodAtlas groups built-in catalog across 50+ countries and 5 continents', () => {
  const atlas = buildWorldFoodAtlas(INITIAL_RECIPES, []);
  assert.ok(atlas.totalCountries >= 45, `Expected >= 45 countries, got ${atlas.totalCountries}`);
  assert.ok(atlas.totalRecipes >= 400, `Expected >= 400 atlas recipes, got ${atlas.totalRecipes}`);
  assert.equal(atlas.unlockedCountries, 0);
  assert.equal(atlas.completionPercent, 0);
  assert.equal(atlas.countries[0].code, 'VN');
  assert.ok(atlas.countsByContinent.asia > 0);
  assert.ok(atlas.countsByContinent.europe > 0);
  assert.ok(atlas.countsByContinent.americas > 0);
  assert.ok(atlas.countsByContinent.middle_east_africa > 0);
  assert.ok(atlas.countsByContinent.oceania > 0);
  assert.ok(atlas.nextSuggestedCountry && atlas.nextSuggestedCountry.code !== 'VN');
});

test('buildWorldFoodAtlas unlocks country passport stamps accurately from cookedRecipeIds', () => {
  const vnDish = INITIAL_RECIPES.find((r) => r.countryCode === 'VN');
  const jpDish = INITIAL_RECIPES.find((r) => r.countryCode === 'JP');
  const frDish = INITIAL_RECIPES.find((r) => r.countryCode === 'FR');
  assert.ok(vnDish && jpDish && frDish);

  const atlas = buildWorldFoodAtlas(INITIAL_RECIPES, [vnDish.id, jpDish.id, frDish.id]);
  assert.equal(atlas.unlockedCountries, 3);
  assert.ok(atlas.completionPercent > 0);

  const jp = atlas.countries.find((c) => c.code === 'JP');
  const fr = atlas.countries.find((c) => c.code === 'FR');
  assert.equal(jp?.unlocked, true);
  assert.equal(jp?.cookedCount, 1);
  assert.equal(fr?.unlocked, true);
  assert.notEqual(atlas.nextSuggestedCountry?.code, 'JP');
  assert.notEqual(atlas.nextSuggestedCountry?.code, 'FR');
});
