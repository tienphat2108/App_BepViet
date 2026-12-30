import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_RECIPES } from '../src/data/recipes';
import { scaleAmount, scaleInstructionText } from '../src/utils/servings';
import {
  getIngredientSubstitution,
  incompleteIngredients,
  matchesBudgetTier,
  matchesDietaryExclusions,
  parseVoiceCookingCommand,
  recipeHasAllergen,
} from '../src/utils/cookingHelpers';

test('tự động co giãn định lượng trong văn bản bước nấu mà không chạm vào phút hay nhiệt độ', () => {
  const step =
    'Ướp 500g thịt ba chỉ với 2 muỗng canh nước mắm, 1/2 muỗng cà phê tiêu và 2-4 tép tỏi trong 20 phút ở 180 độ C.';
  const half = scaleInstructionText(step, 0.5);
  assert.equal(
    half,
    'Ướp 250g thịt ba chỉ với 1 muỗng canh nước mắm, 1/4 muỗng cà phê tiêu và 1-2 tép tỏi trong 20 phút ở 180 độ C.'
  );

  const same = scaleInstructionText(step, 1);
  assert.equal(same, step);
});

test('lọc dị ứng tính cả gia vị có nguồn gốc hải sản', () => {
  const canhChua = INITIAL_RECIPES.find((r) => r.id === 'canh-chua-ca-loc');
  const rauMuong = INITIAL_RECIPES.find((r) => r.id === 'rau-muong-xao-toi');
  const thitKho = INITIAL_RECIPES.find((r) => r.id === 'thit-kho-tau');
  assert.ok(canhChua && rauMuong && thitKho);

  assert.equal(recipeHasAllergen(canhChua, 'seafood'), true);
  assert.equal(recipeHasAllergen(thitKho, 'seafood'), true);
  assert.equal(recipeHasAllergen(thitKho, 'eggs'), true);
});

test('lọc ngân sách, gợi ý thay thế nguyên liệu và nhận diện lệnh giọng nói', () => {
  assert.equal(matchesBudgetTier(45000, 'under_50k'), true);
  assert.equal(matchesBudgetTier(75000, '50k_100k'), true);
  assert.equal(matchesBudgetTier(140000, 'over_100k'), true);

  const coconutSub = getIngredientSubstitution('Nước dừa tươi', 'vi');
  assert.ok(coconutSub && coconutSub.includes('đường phèn'));
  const oysterSub = getIngredientSubstitution('Dầu hào', 'vi');
  assert.ok(oysterSub && oysterSub.includes('nước tương'));

  assert.equal(parseVoiceCookingCommand('Tiếp theo'), 'next');
  assert.equal(parseVoiceCookingCommand('Quay lại bước trước'), 'prev');
  assert.equal(parseVoiceCookingCommand('Đọc lại'), 'read');
  assert.equal(parseVoiceCookingCommand('Bắt đầu hẹn giờ'), 'timer_toggle');
  assert.equal(parseVoiceCookingCommand('Mở nguyên liệu'), 'ingredients');
});

test('món tóm tắt Catalog API dùng ingredientKeys để lọc dị ứng thay vì bị ẩn sạch', () => {
  const base = INITIAL_RECIPES[0];
  const safeSummary = {
    ...base,
    id: 'open:canh-bi',
    title: 'Canh bí đao thịt bằm',
    titleEn: 'Winter melon pork soup',
    description: 'Món canh thanh mát',
    descriptionEn: 'Light soup',
    ingredients: [],
    steps: [],
    tags: ['Canh'],
    detailLoaded: false,
    ingredientKeys: ['bi dao', 'thit heo bam', 'hanh la'],
  };
  const shrimpSummary = {
    ...safeSummary,
    id: 'open:canh-tom',
    ingredientKeys: ['bi dao', 'tom tuoi', 'hanh la'],
  };
  const emptySummary = {
    ...safeSummary,
    id: 'open:unknown',
    ingredientKeys: [],
  };

  assert.equal(incompleteIngredients(safeSummary), false);
  assert.equal(matchesDietaryExclusions(safeSummary, ['seafood']), false);
  assert.equal(matchesDietaryExclusions(shrimpSummary, ['seafood']), true);
  assert.equal(incompleteIngredients(emptySummary), true);
  assert.equal(matchesDietaryExclusions(emptySummary, ['seafood']), true);
});

test('whole eggs round once, never to zero, while fractional measures retain precision', () => {
  assert.equal(scaleAmount('10', 2 / 3, 'quả'), '7');
  assert.equal(scaleAmount('5', 2 / 3, 'quả'), '3');
  assert.equal(scaleAmount('1', 0.2, 'quả'), '1');
  assert.equal(scaleAmount('1/2', 0.5, 'trái'), '1/4');
  assert.equal(scaleAmount('10', 2 / 3, 'g'), '6.67');
  assert.equal(scaleInstructionText('Đánh 10 quả trứng trong 2 phút.', 2 / 3), 'Đánh 7 quả trứng trong 2 phút.');
  assert.equal(scaleInstructionText('Beat 2 eggs', 0.5), 'Beat 1 egg');
});
