import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COOKING_APPLIANCES,
  DISH_RESCUE_GUIDES,
  convertApplianceCooking,
  filterDishRescues,
} from '../src/utils/dishRescue';

test('filterDishRescues matches Vietnamese and English queries with diacritic insensitivity', () => {
  const salty = filterDishRescues({ query: 'qua man' });
  assert.ok(salty.some((g) => g.id === 'too-salty'));

  const split = filterDishRescues({ query: 'curdled' });
  assert.ok(split.some((g) => g.id === 'split-sauce'));

  const tasteOnly = filterDishRescues({ category: 'taste' });
  assert.ok(tasteOnly.length >= 4);
  assert.ok(tasteOnly.every((g) => g.category === 'taste'));
});

test('filterDishRescues prioritizes guides relevant to the active recipe category', () => {
  const breakfast = filterDishRescues({ recipeCategory: 'sang' });
  const lastRelevant = breakfast.findLastIndex(g => g.appliesTo.includes('all') || g.appliesTo.includes('sang'));
  assert.ok(breakfast.slice(0, lastRelevant).every(g => g.appliesTo.includes('all') || g.appliesTo.includes('sang')));
  const canhGuides = filterDishRescues({ recipeCategory: 'canh' });
  assert.equal(canhGuides.length, DISH_RESCUE_GUIDES.length);
  assert.ok(canhGuides[0].appliesTo.includes('canh'));

  const xaoGuides = filterDishRescues({ recipeCategory: 'xao' });
  assert.ok(xaoGuides[0].appliesTo.includes('xao'));
});

test('convertApplianceCooking accurately converts oven to air fryer and back', () => {
  const toAirFryer = convertApplianceCooking({
    from: 'oven',
    to: 'air_fryer',
    minutes: 30,
    tempC: 200,
  });
  assert.equal(toAirFryer.sameAppliance, false);
  assert.equal(toAirFryer.targetTempC, 180);
  assert.equal(toAirFryer.targetMinutes, 24);

  const toOven = convertApplianceCooking({
    from: 'air_fryer',
    to: 'oven',
    minutes: 20,
    tempC: 180,
  });
  assert.equal(toOven.targetTempC, 200);
  assert.equal(toOven.targetMinutes, 25);
});

test('convertApplianceCooking shortens time for pressure cooker and clamps invalid inputs', () => {
  const toPressure = convertApplianceCooking({
    from: 'oven',
    to: 'pressure_cooker',
    minutes: 60,
    tempC: 180,
  });
  assert.equal(toPressure.targetTempC, null);
  assert.ok(toPressure.targetMinutes >= 15 && toPressure.targetMinutes <= 30);

  const same = convertApplianceCooking({
    from: 'pan',
    to: 'pan',
    minutes: -10,
    tempC: 999,
  });
  assert.equal(same.sameAppliance, true);
  assert.equal(same.targetMinutes, 1);
  assert.equal(same.targetTempC, null);

  assert.equal(COOKING_APPLIANCES.length, 5);
});
