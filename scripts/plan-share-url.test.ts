import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { generateDailyMealPlan } from '../src/utils/mealRandomizer';
import { buildFeastMenu } from '../src/utils/feastPlanner';
import {
  buildPlanShareUrl,
  decodeDailyPlanShareParam,
  decodeFeastShareParam,
  encodeDailyPlanShareParam,
  encodeFeastShareParam,
} from '../src/utils/planShareUrl';

test('daily plan share param round-trips cleanly and rejects malformed payloads', () => {
  const plan = generateDailyMealPlan(INITIAL_RECIPES, {
    targetCalories: 2000,
    cuisine: 'vietnam',
    diet: 'balanced',
  });
  const encoded = encodeDailyPlanShareParam(plan, 4);
  const url = buildPlanShareUrl('https://bepviet.example.com/', 'plan', encoded);
  const param = new URL(url).searchParams.get('plan');

  const decoded = decodeDailyPlanShareParam(param, INITIAL_RECIPES);
  assert.ok(decoded);
  assert.equal(decoded.householdSize, 4);
  assert.equal(decoded.slots.dinnerMan?.id, plan.dinner.man?.id);
  assert.ok(decoded.matchedCount >= 5);

  assert.equal(decodeDailyPlanShareParam('invalid<script>', INITIAL_RECIPES), null);
  assert.equal(decodeDailyPlanShareParam('v1.4.' + 'a,'.repeat(500), INITIAL_RECIPES), null);
});

test('feast share param round-trips guest count and all banquet dishes', () => {
  const feast = buildFeastMenu(INITIAL_RECIPES, {
    guestCount: 14,
    dishCount: 6,
    style: 'traditional_vn',
    seed: 2,
  });
  const encoded = encodeFeastShareParam(feast.slots, feast.guestCount);
  const decoded = decodeFeastShareParam(encoded, INITIAL_RECIPES);

  assert.ok(decoded);
  assert.equal(decoded.guestCount, 14);
  assert.equal(decoded.recipes.length, 6);
  assert.equal(decoded.recipes[0].id, feast.slots[0].recipe.id);
});
