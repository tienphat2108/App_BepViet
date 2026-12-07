import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COOKSNAP_REWARD_XP,
  createRecipeCollection,
  deleteRecipeCollection,
  getCollectionsForRecipe,
  isRewardableCooksnap,
  toggleRecipeInCollection,
} from '../src/utils/collections';
import type { RecipeComment } from '../src/types';

test('tạo, thêm/gỡ món và xóa thư mục sưu tập cá nhân không trùng lặp', () => {
  const step1 = createRecipeCollection([], 'Mâm cơm đãi khách', 'thit-kho-tau');
  assert.equal(step1.collections.length, 1);
  assert.deepEqual(step1.collections[0].recipeIds, ['thit-kho-tau']);

  // Tạo trùng tên (không phân biệt hoa thường/dấu) sẽ gộp vào thư mục cũ thay vì tạo bản sao
  const step2 = createRecipeCollection(step1.collections, 'mam com dai khach', 'canh-chua-ca-loc');
  assert.equal(step2.collections.length, 1);
  assert.deepEqual(step2.collections[0].recipeIds, ['thit-kho-tau', 'canh-chua-ca-loc']);

  const colId = step2.collections[0].id;
  const toggledOff = toggleRecipeInCollection(step2.collections, colId, 'thit-kho-tau');
  assert.deepEqual(toggledOff[0].recipeIds, ['canh-chua-ca-loc']);
  assert.equal(getCollectionsForRecipe(toggledOff, 'canh-chua-ca-loc').length, 1);
  assert.equal(getCollectionsForRecipe(toggledOff, 'thit-kho-tau').length, 0);

  const afterDelete = deleteRecipeCollection(toggledOff, colId);
  assert.equal(afterDelete.length, 0);
});

test('Cooksnap chỉ cộng XP khi đính kèm ảnh thành phẩm thật', () => {
  const plainComment: RecipeComment = {
    id: 'c1',
    userName: 'Người Dùng',
    userAvatar: '',
    content: 'Món ngon quá',
    createdAt: 'Vừa xong',
    rating: 5,
  };
  assert.equal(isRewardableCooksnap(plainComment), false);

  const cooksnap: RecipeComment = {
    ...plainComment,
    id: 'c2',
    isCooksnap: true,
    cooksnapPhotoUrl: 'data:image/jpeg;base64,AAAA',
    variationNote: 'Giảm 1 muỗng đường',
  };
  assert.equal(isRewardableCooksnap(cooksnap), true);
  assert.equal(COOKSNAP_REWARD_XP, 25);
});
