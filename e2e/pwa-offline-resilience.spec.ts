import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('opening an uncached lazy tab while offline shows calm recovery UI and returns to Discover without reload loop', async ({ page }) => {
  await seedMemberSession(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Simulate an excluded secondary lazy chunk failing while the browser is offline.
  await page.route('**/assets/HealthCalculator-*.js', (route) => route.abort('internetdisconnected'));
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    window.dispatchEvent(new Event('offline'));
  });

  // Trigger the lazy Nutrition tab while offline.
  await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Dinh Dưỡng/i }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible({ timeout: 10_000 });
  await expect(alert).toContainText('Mục này cần kết nối mạng ở lần mở đầu');

  const backBtn = alert.getByRole('button', { name: 'Quay về Khám phá' });
  const retryBtn = alert.getByRole('button', { name: 'Thử tải lại' });
  await expect(backBtn).toBeVisible();
  await expect(retryBtn).toBeVisible();
  expect((await backBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect((await retryBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  // Returning to Discover recovers in-place without needing network.
  await backBtn.click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#discover-recipe-search')).toBeVisible();
});

test('core offline cooking flow (search, detail modal, cooking mode) works after PWA service worker install', async ({ page, context }) => {
  await seedMemberSession(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Search a recipe, open detail modal, and enter Cooking Mode completely offline.
  const search = page.locator('#discover-recipe-search');
  await search.fill('Thịt Kho Tàu');
  const card = page.locator('article').filter({ hasText: 'Thịt Kho Tàu' }).first();
  await expect(card).toBeVisible();
  await card.locator('h3').click();

  const detailDialog = page.getByRole('dialog').filter({ hasText: 'Thịt Kho Tàu' });
  await expect(detailDialog).toBeVisible();
  await detailDialog.getByRole('button', { name: /Bắt đầu nấu/i }).click();

  await expect(page.getByRole('dialog').filter({ hasText: /Bước 1/i })).toBeVisible();
});

test('automatic image cache pauses at the storage budget without removing saved photos', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  const worker = context.serviceWorkers()[0];
  const load = async (usage: number) => {
    await worker.evaluate(bytes => {
      Object.defineProperty(navigator.storage, 'estimate', {
        configurable: true, value: async () => ({ usage: bytes, quota: 1024 ** 3 }),
      });
    }, usage);
    return page.evaluate(async n => {
      const img = new Image();
      img.src = '/images/dishes/beef-bourguignon-france-480w.webp?budget=' + n;
      await img.decode();
      return img.src;
    }, usage);
  };
  const cached = (url: string) => page.evaluate(async key =>
    Boolean(await (await caches.open('bepviet-recipe-images')).match(key)), url);
  const first = await load(1024);
  await expect.poll(() => cached(first)).toBe(true);
  const over = await load(96 * 1024 ** 2);
  const last = await load(2048);
  await expect.poll(() => cached(last)).toBe(true);
  expect(await cached(over)).toBe(false);
  expect(await cached(first)).toBe(true);
});
