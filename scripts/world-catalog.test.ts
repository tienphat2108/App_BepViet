import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchPublishedWorldRecipes,
  fetchPublishedWorldRecipesPage,
  fetchPublishedWorldRecipesSince,
  fetchWorldDishQueue,
  mergePublishedRecipesById,
  mergeWorldCatalog,
  publishedWorldDish,
  recipeSourceUrl,
  reviewWorldDish,
  sanitizeCatalogSearchTerm,
  validWorldDishReview,
  type WorldDishRow,
  type WorldDishStatus,
} from '../src/services/worldCatalog';

const row: WorldDishRow = {
  source_id: '52772', title_key: 'test dish', status: 'approved',
  meal: {
    idMeal: '52772', strMeal: 'Test dish', strCategory: 'Chicken', strArea: 'Vietnamese',
    strMealThumb: 'https://www.themealdb.com/images/media/meals/test.jpg',
    strIngredient1: 'Chicken', strMeasure1: '500g',
    strInstructions: Array.from({ length: 18 }, (_, i) => `Step ${i + 1}: Cook ingredient carefully.`).join('\n'),
  },
  review: {
    calories: 321, protein: 25, carbs: 30, fat: 12, servings: 2,
    prepTimeMinutes: 10, cookTimeMinutes: 30, nutritionReference: 'Calculated from weighed ingredients (test)',
  },
  imported_at: '2026-11-10T23:00:00Z', reviewed_at: '2026-11-11T01:00:00Z',
};

test('only approved dishes with reviewed nutrition enter the public catalog', () => {
  for (const status of ['pending', 'rejected'] as const) assert.equal(publishedWorldDish({ ...row, status }), null);
  assert.equal(publishedWorldDish({ ...row, review: null }), null);
  const recipe = publishedWorldDish(row)!;
  assert.equal(recipe.calories, 321);
  assert.equal(recipe.protein, 25);
  assert.equal(recipe.servings, 2);
  assert.equal(recipe.prepTimeMinutes + recipe.cookTimeMinutes, 40);
  assert.equal(recipe.likesCount, 0);
  assert.equal(recipe.author.isVerified, undefined);
  assert.equal(recipe.source?.nutritionReference, row.review!.nutritionReference);
  assert.equal(recipe.source?.catalog, 'shared');
  assert.equal(recipe.steps.length, 18);
});

test('invalid and forged nutrition values do not become public', () => {
  assert.equal(validWorldDishReview(row.review), true);
  for (const patch of [
    { calories: 0 }, { calories: null }, { calories: '321' }, { calories: Infinity },
    { protein: -1 }, { fat: NaN }, { carbs: 1001 }, { servings: 1.5 },
    { servings: 0 }, { cookTimeMinutes: -1 }, { cookTimeMinutes: 0, prepTimeMinutes: 0 },
    { nutritionReference: '' }, { nutritionReference: '   ' }, { nutritionReference: 'a'.repeat(1001) },
  ]) {
    assert.equal(validWorldDishReview({ ...row.review, ...patch }), false, JSON.stringify(patch));
  }
});

test('source links reject executable, relative and credential-bearing URLs', () => {
  assert.equal(recipeSourceUrl('https://www.themealdb.com/meal/52772'), 'https://www.themealdb.com/meal/52772');
  for (const url of [undefined, '', 'javascript:alert(1)', 'data:text/html,test', '/local', 'https://user:pass@example.test', `https://example.test/${'x'.repeat(2048)}`]) {
    assert.equal(recipeSourceUrl(url), undefined);
  }
});

test('provider identities must be consistent', () => {
  assert.equal(publishedWorldDish({ ...row, source_id: 'javascript:alert(1)' }), null);
  assert.equal(publishedWorldDish({ ...row, source_id: '12345' }), null);
});

test('cloud recipes deduplicate against existing titles and provider IDs', () => {
  const recipe = publishedWorldDish(row)!;
  const builtIn = { ...recipe, id: 'local-1', title: 'Gà Kho', titleEn: 'Braised chicken' };
  const duplicateName = { ...recipe, id: 'world-2', title: 'ga kho' };
  const duplicateId = { ...recipe, title: 'Other name' };
  const custom = { ...recipe, id: 'personal-recipe', isPrivate: true };
  assert.deepEqual(mergeWorldCatalog([builtIn], [duplicateName, recipe, duplicateId], [custom]).map(r => r.id),
    ['local-1', recipe.id, 'personal-recipe']);
});

test('runtime query guards reject non-whitelisted statuses and malformed source IDs before contacting Supabase', async () => {
  await assert.rejects(
    fetchWorldDishQueue('unexpected-status' as unknown as WorldDishStatus),
    /INVALID_STATUS/,
  );
  await assert.rejects(
    reviewWorldDish('abc-52772', 'rejected'),
    /INVALID_SOURCE_ID/,
  );
  await assert.rejects(
    reviewWorldDish('52772', 'pending' as unknown as 'approved' | 'rejected'),
    /INVALID_STATUS/,
  );
});

test('keyset pagination and incremental sync reject malformed cursors, page sizes, and timestamps', async () => {
  await assert.rejects(
    fetchPublishedWorldRecipesPage({ pageSize: 0 }),
    /INVALID_PAGE_SIZE/,
  );
  await assert.rejects(
    fetchPublishedWorldRecipesPage({ pageSize: 500 }),
    /INVALID_PAGE_SIZE/,
  );
  await assert.rejects(
    fetchPublishedWorldRecipesPage({
      cursor: { importedAt: 'not-a-date', sourceId: '52772' },
    }),
    /INVALID_PAGINATION_CURSOR/,
  );
  await assert.rejects(
    fetchPublishedWorldRecipesPage({
      cursor: { importedAt: '2026-11-10T23:00:00Z', sourceId: '52772,or(status.eq.pending)' },
    }),
    /INVALID_PAGINATION_CURSOR/,
  );
  await assert.rejects(
    fetchPublishedWorldRecipesSince('2026-11-10'),
    /INVALID_SINCE_TIMESTAMP/,
  );
});

test('catalog search sanitizer strips PostgREST filter operators and merges paginated pages cleanly', () => {
  assert.equal(sanitizeCatalogSearchTerm('  Phở%_*,() Bò  '), 'phở bò');
  assert.equal(sanitizeCatalogSearchTerm(''), '');

  const older = publishedWorldDish({ ...row, source_id: '52771', meal: { ...row.meal, idMeal: '52771', strMeal: 'Older' }, imported_at: '2026-11-01T10:00:00Z' })!;
  const newer = publishedWorldDish({ ...row, source_id: '52772', meal: { ...row.meal, idMeal: '52772', strMeal: 'Newer' }, imported_at: '2026-11-10T10:00:00Z' })!;
  const updatedNewer = { ...newer, calories: 450 };

  const merged = mergePublishedRecipesById([older, newer], [updatedNewer]);
  assert.deepEqual(merged.map((r) => r.id), [newer.id, older.id]);
  assert.equal(merged[0].calories, 450);
});

test('explicit catalog limits must be positive whole pages', async () => {
  for (const maxPages of [0, -1, 1.5, NaN]) {
    await assert.rejects(fetchPublishedWorldRecipes({ maxPages }), /INVALID_MAX_PAGES/);
  }
});

test('approved recipes remain repairable without a trusted photo', () => {
  for (const strMealThumb of ['', 'https://untrusted.invalid/photo.jpg']) {
    const recipe = publishedWorldDish({ ...row, meal: { ...row.meal, strMealThumb } });
    assert.equal(recipe?.image, '');
    assert.equal(recipe?.steps.length, 18);
  }
});
