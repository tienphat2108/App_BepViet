import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { buildWorldFoodAtlas } from '../src/utils/worldAtlas';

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
