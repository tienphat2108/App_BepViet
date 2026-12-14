import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  getRecipeFamilyNotices,
  recipeMatchesDietaryGuard,
} from '../src/utils/dietaryGuard';

test('recipeMatchesDietaryGuard filters spicy/honey for kids, cured/fermented for low-sodium, and low-GI dishes', () => {
  const base = INITIAL_RECIPES[0];

  const honeyDish = {
    ...base,
    title: 'Gà nướng mật ong ớt hiểm',
    ingredients: [
      { name: 'Thịt gà', amount: '500', unit: 'g', aisle: 'meat' as const },
      { name: 'Mật ong', amount: '2', unit: 'muỗng canh', aisle: 'spice' as const },
      { name: 'Ớt hiểm', amount: '2', unit: 'quả', aisle: 'vegetable' as const },
    ],
  };

  assert.equal(recipeMatchesDietaryGuard(honeyDish, 'kids_safe'), false);
  const notices = getRecipeFamilyNotices(honeyDish);
  assert.ok(notices.some((n) => n.textVi.includes('mật ong')));
  assert.ok(notices.some((n) => n.textVi.includes('cay')));

  const saltyDish = {
    ...base,
    title: 'Thịt luộc chấm mắm tôm',
    ingredients: [{ name: 'Mắm tôm', amount: '2', unit: 'muỗng canh', aisle: 'spice' as const }],
  };
  assert.equal(recipeMatchesDietaryGuard(saltyDish, 'low_sodium'), false);
  assert.ok(getRecipeFamilyNotices(saltyDish).some((n) => n.mode === 'low_sodium'));

  const lowGiMatches = INITIAL_RECIPES.filter((r) => recipeMatchesDietaryGuard(r, 'low_gi'));
  assert.ok(lowGiMatches.length > 20, 'Expected substantial low-GI dishes in catalog');
});
