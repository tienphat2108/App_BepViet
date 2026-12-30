import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitizeExternalDishImageUrl } from '../src/assets/images';
import {
  clearDishImageCache,
  findBestDishImage,
  searchDishImages,
} from '../src/services/dishImageResolver';
import {
  buildRecipeFromRssItem,
  LIVE_WORLD_RECIPE_SOURCES,
  pollLiveWorldNewRecipes,
} from '../src/services/liveRecipeFeed';
import { loadWorldRecipes } from '../src/services/storage';
import { buildConsumerDescriptionVi } from '../src/utils/recipeLocalization';

test('sanitizeExternalDishImageUrl chap nhan host anh moi (Wikimedia thumb & 3 RSS blog) va chan domain la', () => {
  assert.equal(
    sanitizeExternalDishImageUrl('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Bowl_of_Meatball_pho.jpg/960px-Bowl_of_Meatball_pho.jpg'),
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Bowl_of_Meatball_pho.jpg/960px-Bowl_of_Meatball_pho.jpg'
  );
  assert.equal(
    sanitizeExternalDishImageUrl('https://www.justonecookbook.com/wp-content/uploads/2026/12/ramen.jpg'),
    'https://www.justonecookbook.com/wp-content/uploads/2026/12/ramen.jpg'
  );
  assert.equal(
    sanitizeExternalDishImageUrl('https://thewoksoflife.com/wp-content/uploads/2026/11/dumplings.jpg'),
    'https://thewoksoflife.com/wp-content/uploads/2026/11/dumplings.jpg'
  );
  assert.equal(
    sanitizeExternalDishImageUrl('https://www.recipetineats.com/tachyon/2026/12/crispy-chicken.jpg'),
    'https://www.recipetineats.com/tachyon/2026/12/crispy-chicken.jpg'
  );
  assert.equal(sanitizeExternalDishImageUrl('https://untrusted-site.invalid/dish.jpg'), '');
});

test('searchDishImages uu tien TheMealDB khi khop chinh xac va ton trong excludeUrls', async () => {
  clearDishImageCache();
  const called: string[] = [];
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    called.push(url);
    if (url.includes('themealdb.com/api/json/v1/1/search.php')) {
      return Response.json({
        meals: [
          {
            strMeal: 'Spaghetti alla Carbonara',
            strMealThumb: 'https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg',
          },
        ],
      });
    }
    return Response.json({ query: { pages: {} } });
  };

  const hits = await searchDishImages('Spaghetti Carbonara', {
    limit: 1,
    fetchImpl: fakeFetch,
  });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].source, 'themealdb');
  assert.equal(hits[0].url, 'https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg');
  // limit=1 + match cao -> tra ngay tu TheMealDB, khong goi thua Wikipedia/Commons.
  assert.equal(called.length, 1);

  const excluded = await searchDishImages('Spaghetti Carbonara', {
    limit: 1,
    fetchImpl: fakeFetch,
    excludeUrls: new Set(['https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg']),
  });
  assert.equal(excluded.length, 0);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = fakeFetch;
    called.length = 0;
    await searchDishImages('Spaghetti Carbonara', { limit: 1 });
    await assert.rejects(searchDishImages('Spaghetti Carbonara', {
      limit: 1, signal: AbortSignal.abort(),
    }), { name: 'AbortError' });
    await searchDishImages('Spaghetti Carbonara', { limit: 4 });
    assert.ok(called.some(url => url.includes('wikipedia.org')));
  } finally {
    globalThis.fetch = original;
    clearDishImageCache();
  }
  await assert.rejects(pollLiveWorldNewRecipes([], 1, AbortSignal.abort()), { name: 'AbortError' });
});

test('searchDishImages lay anh Wikipedia/Wikimedia, xoa utm query va loc bo co/ban do/anh nho', async () => {
  clearDishImageCache();
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('vi.wikipedia.org')) {
      return Response.json({
        query: {
          pages: {
            '1': {
              title: 'Bún chả',
              thumbnail: {
                source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Bun_cha.jpg/960px-Bun_cha.jpg?utm_source=vi.wikipedia.org',
                width: 960,
                height: 640,
              },
            },
            '2': {
              title: 'Bản đồ Bún chả',
              thumbnail: {
                source: 'https://upload.wikimedia.org/wikipedia/commons/Flag_of_Vietnam.svg',
                width: 800,
                height: 500,
              },
            },
            '3': {
              title: 'Bún chả Hà Nội',
              thumbnail: {
                source: 'https://upload.wikimedia.org/wikipedia/commons/tiny.jpg',
                width: 120,
                height: 90,
              },
            },
          },
        },
      });
    }
    if (url.includes('commons.wikimedia.org')) {
      return Response.json({
        query: {
          pages: {
            '10': {
              title: 'File:Bun cha Hanoi dish.jpg',
              imageinfo: [
                {
                  thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Bun_cha_Hanoi.jpg/960px-Bun_cha_Hanoi.jpg?utm_campaign=test',
                  width: 1200,
                  height: 800,
                  mime: 'image/jpeg',
                },
              ],
            },
            '11': {
              title: 'File:City map Bun cha.png',
              imageinfo: [
                {
                  thumburl: 'https://upload.wikimedia.org/wikipedia/commons/map.png',
                  width: 1200,
                  height: 800,
                  mime: 'image/png',
                },
              ],
            },
          },
        },
      });
    }
    return Response.json({ query: { pages: {} } });
  };

  const results = await searchDishImages('Bún chả', { limit: 4, fetchImpl: fakeFetch });
  assert.equal(results.length, 2);
  assert.equal(
    results[0].url,
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Bun_cha.jpg/960px-Bun_cha.jpg'
  );
  assert.equal(results[0].source, 'wikipedia');
  assert.equal(
    results[1].url,
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Bun_cha_Hanoi.jpg/960px-Bun_cha_Hanoi.jpg'
  );
  assert.equal(results[1].source, 'wikimedia');
});

test('findBestDishImage tra null khi khong co ket qua khop ten mon va ton trong AbortSignal', async () => {
  clearDishImageCache();
  const unrelatedFetch: typeof fetch = async () =>
    Response.json({
      query: {
        pages: {
          '1': {
            title: 'Quantum Mechanics',
            thumbnail: {
              source: 'https://upload.wikimedia.org/wikipedia/commons/atom.jpg',
              width: 800,
              height: 600,
            },
          },
        },
      },
    });

  const none = await findBestDishImage('Cá kho tộ miền Tây', { fetchImpl: unrelatedFetch });
  assert.equal(none, null);

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    findBestDishImage('Pho Bo', { signal: controller.signal, fetchImpl: unrelatedFetch }),
    { name: 'AbortError' }
  );
});

test('liveRecipeFeed bao gom 6 nguon RSS co anh, uu tien anh goc do phan giai cao, loc bai roundup va tu tim anh khi bai thieu the img', async (t) => {
  clearDishImageCache();
  const rssIds = LIVE_WORLD_RECIPE_SOURCES.filter((s) => s.kind === 'rss2json').map((s) => s.id);
  assert.ok(rssIds.includes('rss-justonecookbook'));
  assert.ok(rssIds.includes('rss-thewoksoflife'));
  assert.ok(rssIds.includes('rss-recipetineats'));

  // Uu tien enclosure.link (anh lon) thay vi thumbnail 160x160
  const highRes = buildRecipeFromRssItem(
    {
      title: 'Dutch Baby Pancake',
      link: 'https://www.budgetbytes.com/dutch-baby/',
      thumbnail: 'https://www.budgetbytes.com/wp-content/uploads/dutch-baby-160x160.jpg',
      enclosure: { link: 'https://www.budgetbytes.com/wp-content/uploads/dutch-baby-full.jpg' },
      description: '<p>Fluffy skillet pancake.</p>',
    },
    'Budget Bytes'
  );
  assert.ok(highRes);
  assert.equal(highRes.image, 'https://www.budgetbytes.com/wp-content/uploads/dutch-baby-full.jpg');

  // Loc bai tong hop / huong dan mua sam khong phai 1 mon an
  assert.equal(
    buildRecipeFromRssItem(
      {
        title: '34 Christmas Breakfast Ideas',
        link: 'https://www.recipetineats.com/christmas-ideas/',
        thumbnail: 'https://www.recipetineats.com/tachyon/ideas.jpg',
      },
      'RecipeTin Eats'
    ),
    null
  );
  assert.equal(
    buildRecipeFromRssItem(
      {
        title: 'Matcha Souvenir Guide: Where to Buy Matcha',
        link: 'https://www.justonecookbook.com/matcha-guide/',
        thumbnail: 'https://www.justonecookbook.com/wp-content/uploads/matcha.jpg',
      },
      'Just One Cookbook'
    ),
    null
  );

  // Khi bai RSS thieu anh, pollLiveWorldNewRecipes tu dong goi dishImageResolver de lay anh mon that
  t.mock.method(globalThis, 'fetch', async (input: unknown) => {
    const url = String(input);
    if (url.includes('api.rss2json.com')) {
      return Response.json({
        status: 'ok',
        items: [
          {
            title: 'Pad Thai',
            link: 'https://thewoksoflife.com/pad-thai-no-img/',
            description: '<p>Classic stir-fried rice noodles with tamarind sauce.</p>',
          },
        ],
      });
    }
    if (url.includes('themealdb.com/api/json/v1/1/search.php')) {
      return Response.json({
        meals: [
          {
            strMeal: 'Pad Thai',
            strMealThumb: 'https://www.themealdb.com/images/media/meals/uuuspp1511297945.jpg',
          },
        ],
      });
    }
    return Response.json({ query: { pages: {} } });
  });

  const polled = await pollLiveWorldNewRecipes([], 2, undefined, [
    {
      id: 'rss-test',
      name: 'Test Feed',
      homepageUrl: 'https://thewoksoflife.com',
      feedUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fthewoksoflife.com%2Ffeed%2F',
      kind: 'rss2json',
    },
  ]);

  assert.equal(polled.added.length, 1);
  assert.equal(polled.added[0].image, 'https://www.themealdb.com/images/media/meals/uuuspp1511297945.jpg');
});

test('mon ngot RSS khong bi gan hanh toi/tieu/dau an va mo ta dung loai mon, uu tien tach WPRM HTML that', () => {
  const almonds = buildRecipeFromRssItem(
    {
      title: '3-Ingredient Cocoa Dusted Almonds',
      link: 'https://minimalistbaker.com/3-ingredient-cocoa-dusted-almonds/',
      thumbnail: 'https://minimalistbaker.com/wp-content/uploads/2026/12/cocoa-almonds.jpg',
      description: 'Meet our EASY, 3-ingredient, healthier homemade chocolate covered almonds.',
    },
    'Minimalist Baker'
  );
  assert.ok(almonds);
  const ingText = almonds.ingredients.map((i) => `${i.name} ${i.nameEn || ''}`).join(' ').toLowerCase();
  assert.doesNotMatch(ingText, /hành|tỏi|rau thơm|tiêu|dầu ăn|garlic|herbs|pepper/);
  assert.match(ingText, /hạnh nhân/);
  assert.match(ingText, /ca cao|sô cô la/);
  assert.doesNotMatch(almonds.description, /bữa cơm nhà|hành tỏi|rau thơm/);
  assert.match(almonds.description, /ngọt|ăn vặt|trà|cà phê/i);
  assert.doesNotMatch(almonds.steps.map((s) => s.instruction).join(' '), /rau thơm|lửa vừa/);

  // Tach nguyen lieu & buoc nau that tu the WP Recipe Maker trong RSS HTML (Budget Bytes / RecipeTin Eats)
  const wprmItem = buildRecipeFromRssItem(
    {
      title: 'Dutch Baby',
      link: 'https://www.budgetbytes.com/dutch-baby/',
      enclosure: { link: 'https://www.budgetbytes.com/wp-content/uploads/dutch-baby-full.jpg' },
      content: `
        <div class="wprm-recipe-container" data-servings="4">
          <div class="wprm-recipe-summary"><span>Fluffy oven-baked breakfast pancake with powdered sugar.</span></div>
          <span class="wprm-recipe-prep_time-minutes">10</span>
          <span class="wprm-recipe-cook_time-minutes">20</span>
          <ul>
            <li class="wprm-recipe-ingredient"><span class="wprm-recipe-ingredient-amount">3</span> <span class="wprm-recipe-ingredient-unit">large</span> <span class="wprm-recipe-ingredient-name">eggs</span></li>
            <li class="wprm-recipe-ingredient"><span class="wprm-recipe-ingredient-amount">1/2</span> <span class="wprm-recipe-ingredient-unit">cup</span> <span class="wprm-recipe-ingredient-name">milk</span></li>
            <li class="wprm-recipe-ingredient"><span class="wprm-recipe-ingredient-amount">1/2</span> <span class="wprm-recipe-ingredient-unit">cup</span> <span class="wprm-recipe-ingredient-name">all-purpose flour</span></li>
          </ul>
          <ul>
            <li class="wprm-recipe-instruction"><span>Blend eggs, milk, and flour until smooth.</span></li>
            <li class="wprm-recipe-instruction"><span>Bake in a hot buttered skillet for 20 minutes until puffed and golden.</span></li>
          </ul>
        </div>
      `,
    },
    'Budget Bytes'
  );
  assert.ok(wprmItem);
  assert.equal(wprmItem.ingredients.length, 3);
  assert.equal(wprmItem.steps.length, 2);
  assert.equal(wprmItem.prepTimeMinutes, 10);
  assert.equal(wprmItem.cookTimeMinutes, 20);
  assert.equal(wprmItem.servings, 4);
  assert.equal(wprmItem.steps[1].timerSeconds, 1200);

  // Mo ta cac nhom mon khac nhau phai rieng biet theo tung loai mon
  const drinkDesc = buildConsumerDescriptionVi('Sinh Tố Xoài Sữa Chua', 'trang_mieng', 'Ấn Độ', [
    { name: 'Xoài chín', amount: '1', unit: 'quả', aisle: 'vegetable' },
    { name: 'Sữa chua', amount: '150', unit: 'g', aisle: 'pantry' },
  ], 10, 2);
  const curryDesc = buildConsumerDescriptionVi('Cà Ri Xanh Thái Lan', 'man', 'Thái Lan', [
    { name: 'Ức gà', amount: '400', unit: 'g', aisle: 'meat' },
    { name: 'Nước cốt dừa', amount: '250', unit: 'ml', aisle: 'pantry' },
  ], 35, 4);
  assert.match(drinkDesc, /thức uống/i);
  assert.match(curryDesc, /nấu mềm|đẫm gia vị|cơm trắng/i);
  assert.notEqual(drinkDesc, curryDesc);
});

test('loadWorldRecipes tu loai bo mon RSS cu tung luu nguyen lieu gia hanh toi/rau thom', () => {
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
    const cleanRss = buildRecipeFromRssItem(
      {
        title: '3-Ingredient Cocoa Dusted Almonds',
        link: 'https://minimalistbaker.com/3-ingredient-cocoa-dusted-almonds/',
        thumbnail: 'https://minimalistbaker.com/wp-content/uploads/2026/12/cocoa-almonds.jpg',
        description: 'Easy homemade chocolate almonds.',
      },
      'Minimalist Baker'
    )!;
    const staleBrokenRss = {
      ...cleanRss,
      id: 'world-rss-stale-bad',
      ingredients: [
        { name: 'Bột làm bánh & đường', amount: '250', unit: 'g', aisle: 'pantry' },
        { name: 'Hành tỏi & rau thơm tươi', amount: '1', unit: 'phần', aisle: 'vegetable' },
      ],
    };
    store.set('bepviet_world_recipes_v1', JSON.stringify([staleBrokenRss, cleanRss]));
    const loaded = loadWorldRecipes();
    assert.deepEqual(
      loaded.map((r) => r.id),
      [cleanRss.id]
    );
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});

test('Food search matches BBC and embedded WordPress images, decodes entities, short-circuits limit=1, rejects unrelated posts', async () => {
  const called: string[] = [];
  const fetchImpl: typeof fetch = async input => {
    const url = String(input);
    called.push(url);
    if (url.includes('bbcgoodfood')) return Response.json({ searchResults: { items: [
      { title: 'Fish &amp; Chips Pie', image: { url: 'https://images.production.immediate.co.uk/fish.jpg' } },
    ] } });
    if (url.includes('beptruong')) return Response.json(['Bún bò &#8211; chuẩn vị', 'Bánh mì'].map((title, i) => ({
      title: { rendered: title }, _embedded: { 'wp:featuredmedia': [{ source_url: 'https://beptruong.edu.vn/' + i + '.jpg' }] },
    })));
    return Response.json({});
  };
  assert.equal(await findBestDishImage('Fish Chips Pie', { fetchImpl }), 'https://images.production.immediate.co.uk/fish.jpg');
  assert.equal(called.some(u => u.includes('wikipedia.org')), false);
  const vnHits = await searchDishImages('Bún bò', { fetchImpl });
  assert.deepEqual(vnHits.map(hit => hit.url), ['https://beptruong.edu.vn/0.jpg']);
  assert.equal(vnHits[0].title, 'Bún bò - chuẩn vị');
});

test('canonical WordPress host survives malformed providers and avoids extra requests for exact matches', async () => {
  const hosts: string[] = [];
  const fetchImpl: typeof fetch = async input => {
    const { hostname } = new URL(String(input));
    hosts.push(hostname);
    if (hostname === 'www.themealdb.com') return Response.json({ meals: [null, { strMeal: 2 }] });
    if (hostname === 'vickypham.com') return Response.json([1, 2].map(id => ({
      title: { rendered: 'Fried rice' },
      _embedded: { 'wp:featuredmedia': [{ source_url: 'https://vickypham.com/' + id + '.jpg' }] },
    })));
    if (hostname.endsWith('wikipedia.org')) return Response.json({ query: { pages: { bad: null } } });
    if (hostname === 'commons.wikimedia.org') return Response.json({ query: { pages: { bad: { title: {} } } } });
    throw new TypeError('Source unavailable');
  };
  const hits = await searchDishImages('Fried rice', { fetchImpl, limit: 2 });
  assert.equal(hits.length, 2);
  assert.ok(!hosts.includes('www.vickypham.com'));
  assert.ok(!hosts.includes('en.wikipedia.org'));
  const remaining = await searchDishImages('Fried rice', { fetchImpl, limit: 2, excludeUrls: new Set([hits[0].url]) });
  assert.deepEqual(remaining, hits.slice(1));
  assert.ok(hosts.includes('commons.wikimedia.org'));
});
