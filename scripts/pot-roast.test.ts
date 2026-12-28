import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRecipeFromRssItem } from '../src/services/liveRecipeFeed';
import { translateRecipeToVietnamese } from '../src/services/recipeTranslator';
import { localizeRecipe } from '../src/utils/recipeLocalization';
import { scaleAmount, scaleInstructionText } from '../src/utils/servings';

test('Đổi khẩu phần giữ cả hai đầu khoảng và nhiệt độ lò', () => {
  assert.equal(scaleAmount('1,36-1,59', 1 / 3), '0,45-0,53');
  assert.equal(scaleAmount('4-4,5', 2), '8-9');
  assert.equal(scaleInstructionText('325°F (163°C), 4 thìa cà phê cho 1,36 kg', 1 / 3),
    '325°F (163°C), 1,33 thìa cà phê cho 0,45 kg');
  assert.equal(scaleInstructionText('4.5 tsp for 1.59 kg', 2), '9 tsp for 3.18 kg');
});

test('Dinner Party Pot Roast dùng công thức đã đối chiếu cả khi dịch lại bản RSS cũ', async () => {
  const item = {
    title: 'dinner party pot roast',
    link: 'https://smittenkitchen.com/2026/12/dinner-party-pot-roast/?ref=rss',
    thumbnail: 'https://smittenkitchen.com/wp-content/uploads/dinner-party-pot-roast.jpg',
    description: 'My two most deeply-held views on having people over for dinner',
  };
  const dish = buildRecipeFromRssItem(item, 'Smitten Kitchen');
  assert.ok(dish);
  assert.equal(dish.ingredients.length, 17);
  assert.equal(dish.ingredients[0].amount, '1,36-1,59');
  assert.equal(dish.steps.length, 8);
  assert.match(dish.steps[1].instruction, /áp chảo thịt khoảng 10 phút/);
  const old = { ...dish, title: 'Bữa Tiệc Tối Nồi Nướng', ingredients: [], steps: [] };
  assert.deepEqual(await translateRecipeToVietnamese(old, { forceStepsFromEn: true }), dish);
  assert.equal(localizeRecipe({ ...old, isCustom: true }).title, old.title);
  const other = buildRecipeFromRssItem({ ...item, link: 'https://example.org/roast' }, 'Other');
  assert.ok(other);
  assert.ok(!other.steps.some(step => step.instructionEn.includes(item.description)));
  assert.notDeepEqual(other.ingredients, dish.ingredients);
});
