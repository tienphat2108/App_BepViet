import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { buildDishPairings, suggestDrinkPairing } from '../src/utils/dishPairings';

test('buildDishPairings composes a balanced 3-dish trio with unique dishes and matching cuisine', () => {
  const mainDish = INITIAL_RECIPES.find((r) => r.category === 'man')!;
  const result = buildDishPairings(mainDish, INITIAL_RECIPES);

  assert.equal(result.companions.length, 2);
  assert.ok(result.trio);
  assert.equal(result.trio.man.id, mainDish.id);
  assert.equal(result.trio.canh.category, 'canh');
  assert.equal(result.trio.xao.category, 'xao');
  assert.equal(new Set([result.trio.man.id, result.trio.canh.id, result.trio.xao.id]).size, 3);
  assert.ok(result.trioCalories > mainDish.calories);
  assert.ok(result.drink.nameVi.length > 5);
});

test('buildDishPairings pairs soup dishes with a main and stir-fry and picks tailored drinks', () => {
  const soupDish = INITIAL_RECIPES.find((r) => r.category === 'canh')!;
  const result = buildDishPairings(soupDish, INITIAL_RECIPES);

  assert.ok(result.trio);
  assert.equal(result.trio.canh.id, soupDish.id);
  assert.equal(result.trio.man.category, 'man');
  assert.equal(result.trio.xao.category, 'xao');

  const vegDish = INITIAL_RECIPES.find((r) => r.category === 'chay');
  if (vegDish) {
    const vegDrink = suggestDrinkPairing(vegDish);
    assert.ok(vegDrink.nameVi.toLowerCase().includes('trà') || vegDrink.nameVi.toLowerCase().includes('đậu'));
  }
});
