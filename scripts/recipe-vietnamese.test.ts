import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { buildRecipeFromMeal, buildRecipeFromDummyJson, buildRecipeFromGithubBbc } from '../src/services/dishSync';
import { reviewIngredient } from '../src/utils/mealDbReview';
import { formatKitchenMeasure } from '../src/utils/shopping';
import { scaleAmount, scaleInstructionText } from '../src/utils/servings';
import { formatScaledMeasure, hasVietnameseRecipeContent, localizeRecipe } from '../src/utils/recipeLocalization';

test('serving counts and mass scale independently of cooking times and temperatures', () => {
  assert.equal(scaleInstructionText('4 quả, 4 ly, 15-20 phút, 160°C', 0.5), '2 quả, 2 ly, 15-20 phút, 160°C');
  assert.equal(scaleInstructionText('reserving four for decoration', 0.5), 'reserving 2 for decoration');
  assert.equal(scaleInstructionText('into four cold wine glasses', 0.5), 'into 2 cold wine glasses');
  assert.equal(scaleInstructionText('into four cold wine glasses', 0.25), 'into 1 cold wine glass');
  assert.equal(formatScaledMeasure('1', 'lb', 0.5, 'vi'), '≈226,8 g');
  assert.equal(formatScaledMeasure('1/2', 'lb', 0.5, 'en'), '≈113.4 g');
  assert.equal(formatScaledMeasure('8', 'oz', 1, 'en'), '≈226.8 g');
  assert.equal(formatScaledMeasure('250', 'ml', 0.5, 'vi'), '125 ml');
  assert.equal(formatKitchenMeasure('113.4', 'g', 'Đậu Hà Lan dẹp', 'vi').text, '~1 lạng');
  assert.equal(formatKitchenMeasure('30', 'g', 'Dầu đậu phộng', 'vi').text, '~2 muỗng canh');
});

test('new imports preserve missing quantities and distinguish cuisine from publisher', () => {
  const image = 'https://www.themealdb.com/images/media/meals/test-qa.jpg';
  const salad = buildRecipeFromDummyJson({
    id: 39, name: 'Moroccan Couscous Salad', ingredients: ['Cherry tomatoes, halved', '250 g Feta'],
    instructions: ['Mix well.'], image, servings: 6,
  })!;
  assert.equal(salad.ingredients[0].amount, 'chưa ghi lượng');
  assert.equal(salad.ingredients[1].amount, '250');
  const cake = buildRecipeFromGithubBbc({
    Name: 'Piernik (Polish gingerbread)', Ingredients: ['Honey', 'Flour', 'Butter'],
    Method: ['Mix well.', 'Bake.'], image,
  }, 1480)!;
  assert.equal(cake.countryCode, 'PL');
  assert.equal(cake.servings, 10);
});

test('Eton Mess scales meringue count without scaling diameter', () => {
  const nest = reviewIngredient({
    name: 'Bánh trứng đường', nameEn: 'Meringue nests', amount: '3 x 7.5cm', unit: '', aisle: 'pantry',
  }, '3 x 7.5cm');
  assert.equal(nest.amount, '3');
  assert.equal(nest.unit, 'cái (7.5 cm)');
  assert.equal(scaleAmount(nest.amount, 0.5), '1.5');
});

test('bundled recipes have Vietnamese steps and retain the English source', () => {
  for (const recipe of INITIAL_RECIPES) {
    const dish = localizeRecipe(recipe);
    assert.ok(hasVietnameseRecipeContent(dish), dish.id);
    assert.ok(dish.steps.every(step => step.instructionEn?.trim()), dish.id);
  }
  const salad = INITIAL_RECIPES.find(r => r.id === 'gh-dummy-39')!;
  assert.ok(salad.ingredients.every(i => i.amount === 'chưa ghi lượng' && !i.unit));
  assert.equal(salad.ingredients[2].name, 'Cà chua bi bổ đôi');
  assert.equal(salad.ingredients[6].nameEn, 'Feta cheese, crumbled');
  assert.match(salad.steps[0].instruction, /đậu gà/);
  assert.match(salad.steps[2].instruction, /Để lạnh/);
  const cake = INITIAL_RECIPES.find(r => r.id.includes('piernik'))!;
  assert.equal(cake.countryCode, 'PL');
  assert.doesNotMatch(cake.descriptionEn, /British/);
  assert.deepEqual(cake.ingredients.filter(i => i.name === 'Mật ong trong').map(i => [i.amount, i.unit]),
    [['300', 'g'], ['3', 'muỗng canh']]);
});

test('new imports preserve quantities, skip list markers and hold incomplete translations', () => {
  const input = {
    idMeal: '99991', strMeal: 'Tomato Salad', strCategory: 'Side', strArea: 'British',
    strMealThumb: 'https://www.themealdb.com/images/media/meals/qa-salad.jpg',
    strIngredient1: 'Cherry tomatoes, halved', strMeasure1: '250g',
    strIngredient2: 'Feta cheese, crumbled', strMeasure2: '50g',
    strInstructions: '1\nMix well.\n▢\nChill before serving.',
  };
  const dish = buildRecipeFromMeal(input)!;
  assert.deepEqual(dish.ingredients.map(i => [i.amount, i.unit]), [['250', 'g'], ['50', 'g']]);
  assert.match(dish.ingredients[0].name, /bổ đôi/);
  assert.match(dish.ingredients[1].name, /bóp vụn/);
  assert.equal(dish.steps.length, 2);
  assert.equal(dish.steps[1].instructionEn, 'Chill before serving.');
  assert.equal(dish.steps[1].instruction, 'Để lạnh trước khi dùng.');
  assert.ok(hasVietnameseRecipeContent(dish), JSON.stringify(dish));
  assert.equal(hasVietnameseRecipeContent({ ...dish, steps: [
    { ...dish.steps[0], instruction: 'Khuấy until smooth.' },
  ] }), false);
});
