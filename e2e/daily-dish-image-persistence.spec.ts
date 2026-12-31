import { expect, test } from '@playwright/test';
import type { Recipe } from '../src/types';
import { seedMemberSession } from './helpers/memberSession';

// 1x1 PNG hop le de kiem thu hien thi anh ngoai tuyen trong E2E khong phu thuoc mang.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function makeWorldDish(overrides: Partial<Recipe>): Recipe {
  return {
    id: 'world-e2e-default',
    title: 'Bò Hầm Rượu Vang Kiểu Pháp',
    titleEn: 'Beef Bourguignon',
    description: 'Món bò hầm mềm đậm đà hương rượu vang đỏ và rau củ thơm ngọt.',
    descriptionEn: 'Rich French beef stew braised in red wine with vegetables.',
    category: 'man',
    mealTime: 'toi',
    prepTimeMinutes: 20,
    cookTimeMinutes: 90,
    servings: 4,
    calories: 520,
    protein: 38,
    carbs: 18,
    fat: 28,
    difficulty: 'medium',
    region: 'all',
    country: 'Pháp (France)',
    countryCode: 'FR',
    cuisineZone: 'western',
    image: 'https://www.themealdb.com/images/media/meals/broken-404-e2e.jpg',
    ingredients: [
      { name: 'Thịt bò bắp', nameEn: 'Beef chuck', amount: '600', unit: 'g', aisle: 'meat' },
      { name: 'Cà rốt', nameEn: 'Carrot', amount: '2', unit: 'củ', aisle: 'vegetable' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Áp chảo thịt bò cho xém cạnh rồi hầm mềm cùng rau củ trong 90 phút.',
        instructionEn: 'Sear beef and braise with vegetables for 90 minutes.',
      },
    ],
    author: {
      id: 'user-admin',
      email: 'admin@bepviet.vn',
      name: 'Bếp Việt',
      avatar: '/images/dishes/pho-bo-ha-noi-960w.webp',
      isVerified: true,
      badgeTitle: 'Quản Trị Viên',
    },
    likesCount: 0,
    createdAt: '2026-12-27T08:00:00.000Z',
    isCommunityShared: true,
    isPrivate: false,
    comments: [],
    isCustom: false,
    isApproved: true,
    tags: ['Quốc tế', 'Pháp (France)'],
    source: {
      provider: 'themealdb',
      id: '999001',
      url: 'https://www.themealdb.com/meal/999001',
      addedAt: '2026-12-27T08:00:00.000Z',
    },
    ...overrides,
  };
}

test('daily synced dishes persist across reload and broken dish photos auto-repair with new allowed hosts', async ({ page }) => {
  await seedMemberSession(page);
  const brokenUrl = 'https://www.themealdb.com/images/media/meals/broken-404-e2e.jpg';
  const deadCandidate = 'https://beptruong.edu.vn/another-404.jpg';
  const repairedUrl = 'https://images.production.immediate.co.uk/volatile/sites/30/2010/10/beef-bourguignon-f3bd4cb.jpg';
  const keptUrl = 'https://beptruong.edu.vn/wp-content/uploads/2021/01/ca-kho-to.jpg';

  const brokenDish = makeWorldDish({
    id: 'world-e2e-broken-999001',
    title: 'Bò Hầm Rượu Vang E2E',
    titleEn: 'Beef Bourguignon',
    image: brokenUrl,
  });
  const keptDish = makeWorldDish({
    id: 'world-e2e-kept-999002',
    title: 'Cá Kho Tộ Đập Nồi E2E',
    titleEn: 'Vietnamese Caramelized Fish',
    country: 'Việt Nam',
    countryCode: 'VN',
    cuisineZone: 'vietnam',
    image: keptUrl,
    source: {
      provider: 'themealdb',
      id: '999002',
      url: 'https://www.themealdb.com/meal/999002',
      addedAt: '2026-12-26T08:00:00.000Z',
    },
  });

  let failedProbes = 0;
  await page.route(deadCandidate, route => {
    failedProbes++;
    return route.fulfill({ status: 404 });
  });
  await page.route(brokenUrl, (route) => route.fulfill({ status: 404, body: 'not found' }));
  await page.route(repairedUrl, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG })
  );
  await page.route(keptUrl, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG })
  );
  await page.route('https://www.themealdb.com/api/json/v1/1/search.php*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        meals: [deadCandidate, repairedUrl].map(strMealThumb => ({ strMeal: 'Beef Bourguignon', strMealThumb })),
      }),
    })
  );
  // Chan dong bo mang nen khong lien quan de test on dinh, khong phu thuoc mang ngoai.
  await page.route('https://api.rss2json.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok', items: [] }) })
  );
  await page.route('https://raw.githubusercontent.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.addInitScript(({ dishes, today }) => {
    if (!localStorage.getItem('bepviet_e2e_seeded_v9')) {
      localStorage.setItem('bepviet_world_recipes_v1', JSON.stringify(dishes));
      localStorage.setItem(
        'bepviet_dish_sync_v1',
        JSON.stringify({ lastRunDate: today, lastRunAt: new Date().toISOString(), lastStatus: 'up-to-date', lastAddedCount: 0 })
      );
      localStorage.setItem('bepviet_e2e_seeded_v9', '1');
    }
  }, {
    dishes: [brokenDish, keptDish],
    today: new Date().toISOString().slice(0, 10),
  });

  await page.goto('/');
  const search = page.locator('#discover-recipe-search');

  // 1. Mon co anh tu host moi (beptruong.edu.vn) duoc giu nguyen va hien thi.
  await search.fill('Cá Kho Tộ Đập Nồi E2E');
  const keptCard = page.locator('article').filter({ hasText: 'Cá Kho Tộ Đập Nồi E2E' }).first();
  await keptCard.scrollIntoViewIfNeeded();
  const keptCardImg = keptCard.locator('img.w-full');
  await expect(keptCardImg).toHaveAttribute('src', keptUrl);

  // 2. Mon bi anh 404 tu dong sua sang anh hop le tu host moi (images.production.immediate.co.uk) va luu ben.
  await search.fill('Bò Hầm Rượu Vang E2E');
  const repairedCard = page.locator('article').filter({ hasText: 'Bò Hầm Rượu Vang E2E' }).first();
  await repairedCard.scrollIntoViewIfNeeded();
  const repairedCardImg = repairedCard.locator('img.w-full');
  await expect(repairedCardImg).toHaveAttribute('src', repairedUrl, { timeout: 10_000 });

  expect(failedProbes).toBe(1);
  const persistedAfterRepair = await page.evaluate(() => ({
    repairedMap: JSON.parse(localStorage.getItem('bepviet_repaired_dish_images_v1') || '{}'),
    world: JSON.parse(localStorage.getItem('bepviet_world_recipes_v1') || '[]'),
  }));
  expect(persistedAfterRepair.repairedMap['world-e2e-broken-999001']).toBe(repairedUrl);
  expect(persistedAfterRepair.world).toHaveLength(2);
  expect(
    persistedAfterRepair.world.find((r: { id: string }) => r.id === 'world-e2e-broken-999001')?.image
  ).toBe(repairedUrl);

  // 3. Reload trang: ca hai mon hang ngay van ton tai vinh vien va giu dung anh da sua.
  await page.reload();
  await page.locator('#discover-recipe-search').fill('Bò Hầm Rượu Vang E2E');
  const cardAfterReload = page.locator('article').filter({ hasText: 'Bò Hầm Rượu Vang E2E' }).first();
  await cardAfterReload.scrollIntoViewIfNeeded();
  await expect(cardAfterReload.locator('img.w-full')).toHaveAttribute('src', repairedUrl);

  await cardAfterReload.locator('h3').click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Bò Hầm Rượu Vang E2E' });
  await expect(dialog.locator('img').first()).toHaveAttribute('src', repairedUrl);
  await dialog.getByRole('button', { name: 'Đóng công thức' }).click();

  await page.locator('#discover-recipe-search').fill('Cá Kho Tộ Đập Nồi E2E');
  await expect(page.locator('article').filter({ hasText: 'Cá Kho Tộ Đập Nồi E2E' }).first().locator('img').first()).toHaveAttribute('src', keptUrl);
});

for (const mode of ['large', 'quota']) {
  test('daily catalog survives reload via IndexedDB: ' + mode, async ({ page }) => {
    const dish = makeWorldDish({ title: 'Bò Hầm Lưu Trữ E2E' });
    await page.addInitScript(({ recipe, mode }) => {
      const key = 'bepviet_world_recipes_v1';
      if (!localStorage.getItem(key)) {
        const item = mode === 'large' ? { ...recipe, descriptionEn: 'x'.repeat(2_000_001) } : recipe;
        localStorage.setItem(key, JSON.stringify([item], null, 2));
      }
      if (mode === 'quota') {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === key && v.length > 30) throw new DOMException('Full', 'QuotaExceededError');
          set.call(this, k, v);
        };
      }
    }, { recipe: dish, mode });
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('bepviet_world_recipes_v1')?.length)).toBeLessThan(30);
    await page.reload();
    await page.locator('#discover-recipe-search').fill(dish.title);
    await expect(page.locator('article').filter({ hasText: dish.title }).first()).toBeVisible();
  });
}
