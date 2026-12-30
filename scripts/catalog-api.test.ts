import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  buildCatalogRecord,
  buildNormalizedSearchRpcArgs,
  clearCatalogApiCaches,
  detailRowToRecipe,
  summaryRowToRecipe,
  type CatalogRecipeDetailRow,
  type CatalogRecipeSummaryRow,
} from '../src/services/recipeCatalogApi';
import { indexRecipe, matchesRecipe, searchWords } from '../src/utils/recipeSearch';
import { getRecipeKeyIngredientsPreview } from '../src/utils/cookingHelpers';
import { deduplicateCatalogRecords } from './ingest-open-catalog';

test('buildCatalogRecord validates required fields, sanitizes URLs, and builds search/ingredient indexes', () => {
  const base = INITIAL_RECIPES[0];
  const valid = buildCatalogRecord(base);
  assert.ok(valid);
  assert.ok(valid.search_text.length > 5);
  assert.ok(valid.ingredient_keys.length > 0);
  assert.equal(valid.status, 'published');

  assert.equal(buildCatalogRecord({ ...base, title: '   ' }), null);
  assert.equal(buildCatalogRecord({ ...base, image: 'javascript:alert(1)' }), null);
  assert.equal(buildCatalogRecord({ ...base, image: 'http://insecure.example/a.jpg' }), null);
  assert.equal(buildCatalogRecord({ ...base, ingredients: [] }), null);
  assert.equal(buildCatalogRecord({ ...base, steps: [] }), null);
});

test('deduplicateCatalogRecords removes duplicate IDs, title_keys and provider pairs across catalog', () => {
  const first = INITIAL_RECIPES[0];
  const dupTitle = { ...INITIAL_RECIPES[1], id: 'dup-title-dish', title: first.title, titleEn: first.titleEn };
  const result = deduplicateCatalogRecords([first, first, dupTitle, INITIAL_RECIPES[2]], 100);
  assert.equal(result.records.length, 2);
  assert.equal(result.droppedDuplicate, 2);
  assert.equal(result.droppedInvalid, 0);

  const fullLocal = deduplicateCatalogRecords(INITIAL_RECIPES, 10_000);
  assert.ok(fullLocal.records.length >= 450, `Expected >= 450 clean built-in dishes, got ${fullLocal.records.length}`);
  assert.equal(fullLocal.droppedInvalid, 0);
});

test('buildNormalizedSearchRpcArgs rejects malformed limits, cursors and filter injection', () => {
  assert.throws(() => buildNormalizedSearchRpcArgs({ limit: 0 }), /INVALID_CATALOG_LIMIT/);
  assert.throws(() => buildNormalizedSearchRpcArgs({ limit: 100 }), /INVALID_CATALOG_LIMIT/);
  assert.throws(
    () => buildNormalizedSearchRpcArgs({ cursor: { publishedAt: 'bad-date', id: 'pho-bo' } }),
    /INVALID_CATALOG_CURSOR/,
  );
  assert.throws(
    () => buildNormalizedSearchRpcArgs({ cursor: { publishedAt: '2026-12-01T00:00:00Z', id: 'a;drop table' } }),
    /INVALID_CATALOG_CURSOR/,
  );
  assert.throws(() => buildNormalizedSearchRpcArgs({ countryCode: 'VNM' }), /INVALID_CATALOG_COUNTRY/);

  const ok = buildNormalizedSearchRpcArgs({
    query: '  Phở Bò  ',
    category: 'sang',
    countryCode: 'vn',
    maxCalories: 600,
    ingredients: ['Thịt bò', 'Bánh phở', 'thit bo'],
    limit: 24,
  });
  assert.equal(ok.rpcArgs.p_country_code, 'VN');
  assert.equal(ok.rpcArgs.p_limit, 24);
  assert.deepEqual(ok.rpcArgs.p_ingredients, ['thit bo', 'banh pho']);
});

test('summaryRowToRecipe keeps payload light yet searchable and previewable before detail loads', () => {
  clearCatalogApiCaches();
  const summaryRow: CatalogRecipeSummaryRow = {
    id: 'cat-pho-bo-ha-noi',
    title: 'Phở Bò Hà Nội',
    title_en: 'Hanoi Beef Pho',
    description: 'Nước dùng xương bò trong ngọt thơm quế hồi.',
    description_en: 'Clear aromatic beef noodle soup.',
    category: 'sang',
    meal_time: 'sang',
    difficulty: 'medium',
    region: 'bac',
    cuisine_zone: 'vietnam',
    country: 'Việt Nam',
    country_code: 'VN',
    prep_time_minutes: 20,
    cook_time_minutes: 90,
    servings: 4,
    calories: 460,
    protein: 28,
    carbs: 54,
    fat: 12,
    image: '/images/dishes/pho-bo.webp',
    tags: ['món nước', 'bữa sáng'],
    ingredient_keys: ['thit bo', 'banh pho', 'que hoi'],
    source_provider: 'bepviet',
    source_id: 'cat-pho-bo-ha-noi',
    source_url: null,
    nutrition_reference: null,
    published_at: '2026-12-20T00:00:00.000Z',
  };

  const summary = summaryRowToRecipe(summaryRow);
  assert.equal(summary.detailLoaded, false);
  assert.equal(summary.ingredients.length, 0);
  assert.equal(summary.steps.length, 0);
  assert.deepEqual(getRecipeKeyIngredientsPreview(summary, 'vi', 3), ['thit bo', 'banh pho', 'que hoi']);

  const indexed = indexRecipe(summary);
  assert.equal(matchesRecipe(indexed, searchWords('phở')), true);
  assert.equal(matchesRecipe(indexed, searchWords('bánh phở')), true);

  const detailRow: CatalogRecipeDetailRow = {
    ...summaryRow,
    ingredients: [{ name: 'Thịt bò tái', amount: '300', unit: 'g', aisle: 'meat' }],
    steps: [{ stepNumber: 1, instruction: 'Ninh xương bò 90 phút.', instructionEn: 'Simmer beef bones.' }],
    author: { name: 'Bếp Việt', avatar: '' },
  };
  const detailed = detailRowToRecipe(detailRow);
  assert.equal(detailed.detailLoaded, true);
  assert.equal(detailed.ingredients.length, 1);
  assert.equal(detailed.steps.length, 1);
});
