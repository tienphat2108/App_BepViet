import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';
import { CORE_VIETNAMESE_RECIPES } from '../src/data/coreRecipes';

const DISH_A = CORE_VIETNAMESE_RECIPES[0];
const DISH_B = CORE_VIETNAMESE_RECIPES[1];
const DISH_C = CORE_VIETNAMESE_RECIPES[2];

test('offline saved filter and card states separate all 4 scenarios across accounts A and B', async ({ page }) => {
  const userA = {
    ...INITIAL_USER,
    id: 'qa-offline-a',
    name: 'Tài khoản A',
    email: 'offline-a@example.test',
    provider: 'email' as const,
  };
  const userB = {
    ...INITIAL_USER,
    id: 'qa-offline-b',
    name: 'Tài khoản B',
    email: 'offline-b@example.test',
    provider: 'email' as const,
  };

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Seed User A (no saved offline recipes yet) + put DISH_A image into shared Cache Storage (simulating browse-only).
  await page.evaluate(
    async ({ a, b, dishImage }) => {
      localStorage.setItem(
        'bepviet_system_users_v1',
        JSON.stringify([
          { ...a, status: 'active' },
          { ...b, status: 'active' },
        ])
      );
      localStorage.setItem('bepviet_user_v1', JSON.stringify(a));
      localStorage.setItem('bepviet_auth_session_v1', '1');
      localStorage.removeItem('bepviet_downloaded_recipes');

      const cache = await caches.open('bepviet-recipe-images');
      const fullUrl = new URL(dishImage, window.location.origin).href;
      await cache.put(fullUrl, new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { 'Content-Type': 'image/png' } }));
    },
    { a: userA, b: userB, dishImage: DISH_A.image }
  );

  await page.reload();

  // Scenario (a): User A only browsed (image in browser cache, NOT in downloadedRecipeIds).
  const search = page.locator('#discover-recipe-search');
  await search.fill(DISH_A.title);
  const cardA = page.locator('article').filter({ hasText: DISH_A.title }).first();
  await expect(cardA).toBeVisible();
  await expect(cardA.getByRole('button', { name: 'Tải xuống ngoại tuyến' })).toBeVisible();
  await expect(cardA.getByRole('button', { name: 'Đã lưu ngoại tuyến' })).toHaveCount(0);

  // Clear search so quick filter bar is expanded on all viewports, then enable Offline Saved filter.
  await search.fill('');
  const offlineFilterBtn = page.getByRole('button', { name: 'Đã Tải Ngoại Tuyến' });
  await offlineFilterBtn.click();
  await expect(page.locator('article')).toHaveCount(0);

  // Scenario (b): User A explicitly downloads DISH_A -> green check + visible in Offline Saved filter.
  await offlineFilterBtn.click();
  await search.fill(DISH_A.title);
  await cardA.getByRole('button', { name: 'Tải xuống ngoại tuyến' }).click();
  await expect(cardA.getByRole('button', { name: 'Đã lưu ngoại tuyến' })).toBeVisible();

  await search.fill('');
  await offlineFilterBtn.click();
  await expect(page.locator('article').filter({ hasText: DISH_A.title }).first()).toBeVisible();

  // Scenario (c): User B signs in on the same browser (cache still holds User A's image, User B has 0 saved dishes).
  await page.evaluate((b) => {
    localStorage.setItem('bepviet_user_v1', JSON.stringify(b));
  }, userB);
  await page.reload();

  await page.locator('#discover-recipe-search').fill(DISH_A.title);
  const cardForB = page.locator('article').filter({ hasText: DISH_A.title }).first();
  await expect(cardForB.getByRole('button', { name: 'Tải xuống ngoại tuyến' })).toBeVisible();
  await expect(cardForB.getByRole('button', { name: 'Đã lưu ngoại tuyến' })).toHaveCount(0);

  await page.locator('#discover-recipe-search').fill('');
  await page.getByRole('button', { name: 'Đã Tải Ngoại Tuyến' }).click();
  await expect(page.locator('article')).toHaveCount(0);

  // Scenario (d): User A returns after Cache Storage was evicted -> dish STILL stays in Offline Saved with amber retry state.
  await page.evaluate(async (a) => {
    localStorage.setItem('bepviet_user_v1', JSON.stringify(a));
    await caches.delete('bepviet-recipe-images');
  }, userA);
  await page.reload();

  await page.getByRole('button', { name: 'Đã Tải Ngoại Tuyến' }).click();
  const missingCacheCard = page.locator('article').filter({ hasText: DISH_A.title }).first();
  await expect(missingCacheCard).toBeVisible();
  const retryBtn = missingCacheCard.getByRole('button', { name: 'Thiếu ảnh ngoại tuyến - bấm để tải lại' });
  await expect(retryBtn).toBeVisible();

  // Tapping the amber retry button re-downloads instead of removing.
  await retryBtn.click();
  await expect(missingCacheCard.getByRole('button', { name: 'Đã lưu ngoại tuyến' })).toBeVisible();
});

for (const ext of ['js', 'bin']) test('extended catalog recovers after initial offline chunk load failure: ' + ext, async ({ page }) => {
  let blockExtendedChunk = true;
  await page.route('**/extendedRecipes*.' + ext, async (route) => {
    if (blockExtendedChunk) {
      await route.abort('internetdisconnected');
    } else {
      await route.continue();
    }
  });

  await page.goto('/');
  const retryBanner = page.getByRole('status').filter({
    hasText: 'Chưa tải được danh mục món mở rộng khi ngoại tuyến',
  });
  await expect(retryBanner).toBeVisible({ timeout: 10_000 });

  const retryBtn = retryBanner.getByRole('button', { name: 'Thử tải lại danh mục' });
  await expect(retryBtn).toBeVisible();
  const box = await retryBtn.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

  // Restore network and trigger recovery.
  blockExtendedChunk = false;
  await retryBtn.click();
  await expect(retryBanner).toHaveCount(0, { timeout: 10_000 });

  // Verify extended catalog recipes loaded (total count grows well beyond core 25 dishes).
  await expect
    .poll(async () => {
      const text = await page.getByText(/Tìm thấy\s+\d+\s+món ăn/).first().textContent();
      const match = text?.match(/\d+/);
      return match ? Number(match[0]) : 0;
    })
    .toBeGreaterThan(100);
});

test('personal quick filters (Favorites, Cooked, Uncooked, Collection) work on desktop and 320px mobile without overflow', async ({ page }) => {
  const user = {
    ...INITIAL_USER,
    id: 'qa-personal-filters',
    name: 'Đầu bếp cá nhân',
    email: 'personal@example.test',
    provider: 'email' as const,
    favoriteRecipeIds: [DISH_A.id],
    cookingHistory: [
      {
        recipeId: DISH_B.id,
        title: DISH_B.title,
        cookedAt: '2026-12-27T10:00:00.000Z',
        servings: 2,
      },
    ],
    recipeCollections: [
      {
        id: 'col-weekend',
        name: 'Mâm cơm cuối tuần',
        recipeIds: [DISH_C.id],
        createdAt: '2026-12-27T10:00:00.000Z',
      },
    ],
  };

  await page.goto('/');
  await page.evaluate((u) => {
    localStorage.setItem('bepviet_system_users_v1', JSON.stringify([{ ...u, status: 'active' }]));
    localStorage.setItem('bepviet_user_v1', JSON.stringify(u));
    localStorage.setItem('bepviet_auth_session_v1', '1');
  }, user);
  await page.reload();

  const personalGroup = page.getByRole('group', { name: 'Bộ lọc cá nhân' });
  await expect(personalGroup).toBeVisible();

  // Favorites filter -> only DISH_A.
  const favBtn = personalGroup.getByRole('button', { name: /Yêu thích/ });
  await favBtn.click();
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.locator('article').first()).toContainText(DISH_A.title);
  await favBtn.click();

  // Cooked filter -> only DISH_B.
  const cookedBtn = personalGroup.getByRole('button', { name: /Đã nấu/ });
  await cookedBtn.click();
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.locator('article').first()).toContainText(DISH_B.title);
  await cookedBtn.click();

  // Uncooked filter -> excludes DISH_B.
  const uncookedBtn = personalGroup.getByRole('button', { name: 'Chưa thử' });
  await uncookedBtn.click();
  await page.locator('#discover-recipe-search').fill(DISH_B.title);
  await expect(page.locator('article')).toHaveCount(0);
  await page.locator('#discover-recipe-search').fill('');
  await uncookedBtn.click();

  // Collection filter -> only DISH_C.
  await personalGroup.getByRole('combobox', { name: 'Bộ sưu tập' }).click();
  await page.getByRole('option', { name: /Mâm cơm cuối tuần/ }).click();
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.locator('article').first()).toContainText(DISH_C.title);

  // Mobile 320px viewport: no horizontal overflow and >= 44px touch targets.
  await page.setViewportSize({ width: 320, height: 720 });
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);

  const favBox = await favBtn.boundingBox();
  expect(favBox?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test('deep link ?recipe=<id> waits for IndexedDB world archive hydration before opening', async ({ page }) => {
  const archivedDish = {
    ...DISH_A,
    id: 'world-idb-deeplink-v12',
    title: 'Mì Udon Cá Hồi IndexedDB V12',
    titleEn: 'Salmon Udon IndexedDB V12',
    description: 'Món đồng bộ lưu ở kho IndexedDB để kiểm thử liên kết trực tiếp.',
    descriptionEn: 'Archived dish stored in IndexedDB for deep-link test.',
    isCustom: false,
    isPrivate: false,
    isApproved: true,
    isCommunityShared: true,
    source: {
      provider: 'themealdb' as const,
      id: '991201',
      url: 'https://www.themealdb.com/meal/991201',
      addedAt: '2026-12-29T03:00:00.000Z',
    },
  };

  // Seed via large payload so App automatically moves it into IndexedDB and leaves a compact marker in localStorage.
  await page.addInitScript((dish) => {
    if (!localStorage.getItem('bepviet_v12_idb_seeded')) {
      localStorage.setItem('bepviet_world_recipes_v1', JSON.stringify([{ ...dish, descriptionEn: 'x'.repeat(2_000_001) }]));
      localStorage.setItem('bepviet_v12_idb_seeded', '1');
    }
  }, archivedDish);

  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('bepviet_world_recipes_v1')?.length ?? 999))
    .toBeLessThan(30);

  // Navigate directly to the archived dish deep link: must hydrate IndexedDB and open modal instead of failing.
  await page.goto('/?recipe=world-idb-deeplink-v12');
  const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog).toContainText('Mì Udon Cá Hồi IndexedDB V12');
  await expect(page).not.toHaveURL(/recipe=/);
});
