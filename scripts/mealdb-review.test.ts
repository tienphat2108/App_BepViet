import assert from 'node:assert/strict';
import test from 'node:test';
import type { Recipe } from '../src/types';
import catalog from '../src/data/githubRecipes.json';
import { reviewIngredient, reviewMealDb, timeLabel, unverifiedDuration } from '../src/utils/mealDbReview';
import { scaleAmount, scaleInstructionText } from '../src/utils/servings';
import { buildRecipeFromMeal } from '../src/services/dishSync';

const meals = (catalog as Recipe[]).filter(r => r.source?.provider === 'themealdb');
const meal = (id: string) => meals.find(r => r.source?.id === id)!;

test('TheMealDB separates counts, package sizes and preparation notes after translation', () => {
  for (const [raw, amount, unit] of [
    ['5 cắt mỏng', '5', ''], ['4 qt', '4', 'qt'], ['3 400g lon', '3', 'lon (400 g/lon)'],
    ['2 tubs', '2', 'hộp'], ['3 tubs', '3', 'hộp'], ['2 nhúm', '2', 'nhúm'],
  ]) {
    const i = reviewIngredient({ name: 'Khoai tây', amount: raw, unit: '', aisle: 'vegetable' }, raw);
    assert.deepEqual([i.amount, i.unit], [amount, unit]);
    if (raw === '5 cắt mỏng') assert.equal(i.name, 'Khoai tây, thái lát mỏng');
  }
});

test('TheMealDB import keeps mixed measures scalable without altering temperature or minutes', () => {
  const r = buildRecipeFromMeal({
    idMeal: '99991', strMeal: 'Lime test', strCategory: 'Dessert', strArea: 'British',
    strMealThumb: 'https://www.themealdb.com/images/media/meals/lime-test.jpg', strIngredient1: 'Lime', strMeasure1: '1 sliced',
    strIngredient2: 'Flour', strMeasure2: '1 ½ cups',
    strInstructions: 'Preheat oven to 180C. Bake for 25 minutes.',
  });
  assert.ok(r);
  assert.equal(r.ingredients[0].name, 'Chanh xanh, thái lát');
  assert.equal(r.ingredients[0].amount, '1');
  assert.equal(r.ingredients[1].amount, '1 1/2');
  assert.equal(scaleAmount(r.ingredients[1].amount, 0.25), '3/8');
  assert.equal(scaleAmount('1/8', 0.1), '1/80');
  assert.equal(scaleInstructionText('1 1/2 cốc nước, 180°C, 25 phút', 0.5), '3/4 cốc nước, 180°C, 25 phút');
  assert.ok(unverifiedDuration(r));
  assert.doesNotMatch(r.description, /0 phút|hoàn thành trong/);
});

test('publisher corrections for time, yield, missing ingredients and measures', () => {
  for (const [id, total, serves] of [['53018', 225, 10], ['53342', 100, 8], ['52904', 215, 4],
    ['53032', 26, 4], ['52914', 80, 8], ['53093', 75, 8], ['52920', 60, 4]] as const) {
    assert.equal(timeLabel(meal(id), false), total + ' phút');
    assert.equal(meal(id).servings, serves);
  }
  assert.equal(meal('53032').ingredients.find(i => i.nameEn === 'Caster Sugar')?.unit, 'muỗng cà phê');
  assert.equal(meal('52914').ingredients.find(i => i.nameEn === 'Vegetable Stock')?.unit, 'ml');
  assert.ok(meal('53018').ingredients.some(i => i.nameEn === 'Dried mushrooms'));
  assert.ok(meal('53018').ingredients.some(i => i.nameEn === 'Diced carrots'));
  assert.doesNotMatch(JSON.stringify(meal('53450')), /hạt sạn|kiều mạch/i);
  assert.doesNotMatch(JSON.stringify(meal('52920')), /chân gà/i);
});

test('no silently inferred oven units, invented times or numeric quantities from bad records', () => {
  for (const id of ['52951','53221','52928','53216']) {
    assert.ok(meal(id).steps.some(s => s.instruction.includes('chưa ghi đơn vị') && s.instructionEn.includes('unit unspecified')));
  }
  assert.ok(meal('52914').steps[0].instruction.includes('200°C'));
  assert.equal(meal('52971').ingredients.find(i => i.nameEn === 'Eggs')?.amount, 'chưa xác minh');
  assert.equal(timeLabel(meal('53359'), false), 'Chưa rõ thời gian');
  for (const r of meals) {
    assert.deepEqual(reviewMealDb(r), r, r.titleEn);
    if (unverifiedDuration(r)) assert.doesNotMatch(r.description, /hoàn thành trong khoảng/);
    assert.ok(r.ingredients.every(i => i.amount && !/\d.*\p{L}/u.test(i.amount)), r.titleEn);
  }
  const own = { ...meal('53032'), isCustom: true, servings: 12 };
  assert.equal(reviewMealDb(own), own);
});
