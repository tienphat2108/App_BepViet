import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_RECIPES } from '../src/data/recipes';
import { scaleInstructionText } from '../src/utils/servings';
import {
  getIngredientSubstitution,
  matchesBudgetTier,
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

test('bộ lọc dị ứng phân biệt đúng hải sản, trứng và không báo nhầm nước mắm là hải sản tươi', () => {
  const canhChua = INITIAL_RECIPES.find((r) => r.id === 'canh-chua-ca-loc');
  const rauMuong = INITIAL_RECIPES.find((r) => r.id === 'rau-muong-xao-toi');
  const thitKho = INITIAL_RECIPES.find((r) => r.id === 'thit-kho-tau');
  assert.ok(canhChua && rauMuong && thitKho);

  assert.equal(recipeHasAllergen(canhChua, 'seafood'), true);
  assert.equal(recipeHasAllergen(rauMuong, 'seafood'), false);
  // Thịt kho có nước mắm nhưng không chứa cá/tôm/mực nguyên con
  assert.equal(recipeHasAllergen(thitKho, 'seafood'), false);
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
