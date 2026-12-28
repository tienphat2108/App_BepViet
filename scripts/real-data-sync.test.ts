import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { LOCAL_FOODS, resolveFoodFallbackImage } from '../src/data/foods';
import { INITIAL_LEADERBOARD } from '../src/data/gamification';
import { INITIAL_RECIPES, SYSTEM_ADMIN_AUTHOR } from '../src/data/recipes';
import { DISH_PLACEHOLDER_IMAGE, localImageSrcSet, resolveLocalImage } from '../src/assets/images';
import {
  INITIAL_CUSTOM_RECIPES,
  INITIAL_POST_COMMENTS,
  INITIAL_SUBMISSIONS,
  INITIAL_SYSTEM_USERS,
  loadWorldRecipes,
  ROOT_ADMIN_EMAIL,
} from '../src/services/storage';
import {
  buildRecipeFromDummyJson,
  buildRecipeFromGithubBbc,
  buildRecipeFromKodeco,
  GITHUB_RECIPE_SOURCES,
  fetchNewWorldDishes,
} from '../src/services/dishSync';

test('cancelling an area request stops the daily batch without random fallback', async t => {
  const controller = new AbortController();
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    urls.push(url);
    if (url.includes('filter.php')) {
      assert.equal(init.signal, controller.signal);
      controller.abort();
      throw controller.signal.reason;
    }
    return Response.json(url.includes('list.php') ? { meals: [{ strArea: 'Hungarian' }] } : []);
  });
  await assert.rejects(fetchNewWorldDishes([], 1, controller.signal), { name: 'AbortError' });
  assert.match(urls.at(-1)!, /filter\.php\?a=Hungarian/);
  const count = urls.length;
  await assert.rejects(fetchNewWorldDishes([], 1, controller.signal), { name: 'AbortError' });
  assert.equal(urls.length, count);
});

test('hệ thống dữ liệu thật chỉ còn đúng 2 tài khoản (admin và user) và không còn dữ liệu ảo cũ', () => {
  assert.equal(INITIAL_SYSTEM_USERS.length, 2);
  const emails = INITIAL_SYSTEM_USERS.map((u) => u.email.toLowerCase()).sort();
  assert.deepEqual(emails, ['admin@bepviet.vn', 'user@bepviet.vn']);

  assert.equal(INITIAL_CUSTOM_RECIPES.length, 0);
  assert.equal(INITIAL_SUBMISSIONS.length, 0);
  assert.equal(INITIAL_LEADERBOARD.length, 0);
  assert.equal(Object.keys(INITIAL_POST_COMMENTS).length, 0);
});

test('toàn bộ công thức hệ thống thuộc quyền Admin, không còn tác giả/bình luận ảo và có kho món dồi dào', () => {
  assert.ok(INITIAL_RECIPES.length >= 150, `Expected >= 150 recipes, got ${INITIAL_RECIPES.length}`);
  for (const recipe of INITIAL_RECIPES) {
    assert.equal(recipe.author.email, ROOT_ADMIN_EMAIL);
    assert.equal(recipe.author.name, SYSTEM_ADMIN_AUTHOR.name);
    assert.equal(recipe.comments.length, 0);
    assert.equal(recipe.likesCount, 0);
    assert.ok(recipe.ingredients.length > 0, `Recipe ${recipe.id} missing ingredients`);
    assert.ok(recipe.steps.length > 0, `Recipe ${recipe.id} missing steps`);
  }
});

test('bộ đồng bộ nguồn mở GitHub & TheMealDB chuyển đổi chuẩn sang Recipe của Admin', () => {
  assert.ok(GITHUB_RECIPE_SOURCES.some((s) => s.rawUrl.includes('raw.githubusercontent.com')));

  const dummy = buildRecipeFromDummyJson({
    id: 999,
    name: 'Vietnamese Lemongrass Chicken',
    ingredients: ['500g chicken thigh', '2 stalks lemongrass', '2 tbsp fish sauce'],
    instructions: ['Marinate chicken with lemongrass and fish sauce.', 'Pan-fry until golden brown.'],
    prepTimeMinutes: 15,
    cookTimeMinutes: 20,
    servings: 4,
    difficulty: 'Easy',
    cuisine: 'Vietnamese',
    caloriesPerServing: 380,
    image: 'https://cdn.dummyjson.com/recipe-images/1.webp',
    mealType: ['Dinner'],
  });
  assert.ok(dummy);
  assert.equal(dummy.author.email, ROOT_ADMIN_EMAIL);
  assert.equal(dummy.source?.provider, 'github-dummyjson');
  assert.equal(dummy.calories, 380);
  assert.equal(dummy.countryCode, 'VN');

  // Món từ BBC hoặc Kodeco không có ảnh thật hợp lệ phải bị loại thay vì gán ảnh món khác.
  const bbcNoImage = buildRecipeFromGithubBbc(
    {
      Name: 'Classic Roast Chicken',
      Description: 'Tender roasted chicken with herbs',
      Ingredients: ['1 whole chicken', '2 tbsp olive oil', '1 lemon'],
      Method: ['Preheat oven to 200C.', 'Roast chicken for 70 minutes until crisp.'],
    },
    12
  );
  assert.equal(bbcNoImage, null);

  const bbc = buildRecipeFromGithubBbc(
    {
      Name: 'Classic Roast Chicken',
      Description: 'Tender roasted chicken with herbs',
      Ingredients: ['1 whole chicken', '2 tbsp olive oil', '1 lemon'],
      Method: ['Preheat oven to 200C.', 'Roast chicken for 70 minutes until crisp.'],
      image: 'https://www.themealdb.com/images/media/meals/roast-chicken.jpg',
    },
    12
  );
  assert.ok(bbc);
  assert.equal(bbc.author.email, ROOT_ADMIN_EMAIL);
  assert.equal(bbc.source?.provider, 'github-bbc');

  const kodecoNoImage = buildRecipeFromKodeco(
    {
      name: 'Garlic Butter Salmon',
      ingredients: [
        { quantity: '400g', name: 'salmon fillet', type: 'Seafood' },
        { quantity: '2 tbsp', name: 'butter', type: 'Dairy' },
      ],
      steps: ['Season salmon.', 'Sear in garlic butter for 8 minutes.'],
      timers: [0, 8],
    },
    3
  );
  assert.equal(kodecoNoImage, null);

  const kodeco = buildRecipeFromKodeco(
    {
      name: 'Garlic Butter Salmon',
      ingredients: [
        { quantity: '400g', name: 'salmon fillet', type: 'Seafood' },
        { quantity: '2 tbsp', name: 'butter', type: 'Dairy' },
      ],
      steps: ['Season salmon.', 'Sear in garlic butter for 8 minutes.'],
      timers: [0, 8],
      imageURL: 'https://www.themealdb.com/images/media/meals/garlic-salmon.jpg',
    },
    3
  );
  assert.ok(kodeco);
  assert.equal(kodeco.author.email, ROOT_ADMIN_EMAIL);
  assert.equal(kodeco.source?.provider, 'github-kodeco');
  assert.equal(kodeco.steps[1].timerSeconds, 480);
});

test('mọi công thức đều có ảnh riêng không trùng lặp (kể cả nội dung ảnh) và toàn bộ ảnh WebP cục bộ tồn tại trên đĩa', () => {
  const seenImages = new Map<string, string>();
  const seenHashes = new Map<string, string>();
  const publicDir = path.resolve(process.cwd(), 'public');

  for (const recipe of INITIAL_RECIPES) {
    const resolved = resolveLocalImage(recipe.image);
    assert.ok(resolved.length > 0, `Recipe ${recipe.id} is missing an image`);
    assert.notEqual(resolved, '/images/dishes/dish-placeholder.svg', `Built-in recipe ${recipe.id} must have a real dish photo`);

    const duplicateOf = seenImages.get(resolved);
    assert.equal(
      duplicateOf,
      undefined,
      `Recipe ${recipe.id} shares duplicate image "${resolved}" with ${duplicateOf}`,
    );
    seenImages.set(resolved, recipe.id);

    if (resolved.startsWith('/')) {
      const fullPath = path.join(publicDir, resolved);
      assert.ok(fs.existsSync(fullPath), `Missing local image file: ${resolved} (${recipe.id})`);
      const digest = crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex');
      const dupHashOf = seenHashes.get(digest);
      assert.equal(
        dupHashOf,
        undefined,
        `Recipe ${recipe.id} has byte-identical image content to ${dupHashOf} (${resolved})`,
      );
      seenHashes.set(digest, recipe.id);
      const srcSet = localImageSrcSet(recipe.image);
      assert.ok(srcSet, `Expected responsive srcSet for local image ${resolved}`);
      for (const candidate of srcSet.split(',')) {
        const relUrl = candidate.trim().split(/\s+/)[0];
        const variantPath = path.join(publicDir, relUrl);
        assert.ok(fs.existsSync(variantPath), `Missing WebP srcSet variant: ${relUrl} (${recipe.id})`);
      }
    }
  }
});

test('mọi thực phẩm Việt trong tra cứu đều có ảnh thật cục bộ duy nhất và không mượn ảnh món khác cho sản phẩm lạ', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const seen = new Set<string>();
  const seenHashes = new Map<string, string>();

  for (const food of LOCAL_FOODS) {
    assert.ok(food.image && food.image.startsWith('/images/foods/'), `Food ${food.id} missing local image`);
    assert.ok(!seen.has(food.image), `Duplicate food image ${food.image} (${food.id})`);
    seen.add(food.image);

    const filePath = path.join(publicDir, food.image);
    assert.ok(fs.existsSync(filePath), `Missing food image file: ${food.image}`);
    const bytes = fs.readFileSync(filePath);
    assert.ok(bytes.length > 500, `Food image too small: ${food.image}`);
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    const dupHashOf = seenHashes.get(digest);
    assert.equal(dupHashOf, undefined, `Food ${food.id} has byte-identical image to ${dupHashOf}`);
    seenHashes.set(digest, food.id);
    assert.equal(resolveFoodFallbackImage({ foodId: food.id }), food.image);
  }

  assert.equal(
    resolveFoodFallbackImage({ name: 'Sữa Yến Mạch Socola', category: 'sua-trung' }),
    DISH_PLACEHOLDER_IMAGE,
  );
  assert.equal(
    resolveFoodFallbackImage({ name: 'Sản phẩm đóng gói mẫu', category: 'an-vat' }),
    DISH_PLACEHOLDER_IMAGE,
  );
});

test('loadWorldRecipes giữ món và bỏ ảnh hỏng để tìm lại', () => {
  const store = new Map<string, string>();
  const prevStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  });
  try {
    const sample = INITIAL_RECIPES[0];
    store.set(
      'bepviet_world_recipes_v1',
      JSON.stringify([
        { ...sample, id: 'legacy-borrowed', image: '/images/dishes/beef-bourguignon-france-960w.webp' },
        { ...sample, id: 'legacy-empty', image: '' },
        { ...sample, id: 'valid-world', image: 'https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg' },
      ]),
    );
    const loaded = loadWorldRecipes();
    assert.deepEqual(loaded.slice(0, 2).map(r => r.image), ['', '']);
    assert.deepEqual(
      loaded.map((r) => r.id),
      ['legacy-borrowed', 'legacy-empty', 'valid-world'],
    );
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});
