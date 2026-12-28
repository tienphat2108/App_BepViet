import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { indexRecipe, matchesRecipe, searchWords } from '../src/utils/recipeSearch';

test('phở matches dish titles, not cheese, peanuts, street names or noodles alone', () => {
  const catalog = INITIAL_RECIPES.map(r => ({ title: r.title, entry: indexRecipe(r) }));
  const find = (query: string) => catalog.filter(r => matchesRecipe(r.entry, searchWords(query))).map(r => r.title);
  const expected = INITIAL_RECIPES.filter(r => /phở/i.test(r.title)).map(r => r.title);
  assert.ok(expected.length >= 4);
  for (const query of ['phở', ' PHO ', 'PHỞ'.normalize('NFD')]) assert.deepEqual(find(query), expected);
  assert.ok(find('pho bo').includes('Phở Bò Gia Truyền Hà Nội'));
  assert.ok(find('dau phong').includes('Canh Bí Đỏ Thịt Bằm Đậu Phộng'));
  assert.deepEqual(find('phô mai'), find('pho mai'));
  assert.ok(find('pho mai').some(t => /Bolognese/.test(t)));
  const other = indexRecipe({ ...INITIAL_RECIPES[0], title: 'Gỏi đường phố', titleEn: 'Street salad',
    ingredients: [{ name: 'Bánh phở', amount: '100', unit: 'g', aisle: 'pantry' }] });
  assert.equal(matchesRecipe(other, 'pho'), false);
  assert.equal(matchesRecipe(other, searchWords('banh pho')), true);
});
