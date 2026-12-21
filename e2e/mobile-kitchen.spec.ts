import { expect, test } from '@playwright/test';
import { EXTENDED_RECIPES } from '../src/data/extendedRecipes';

const catalogLinks = 'link[rel="modulepreload"][href*="/extendedRecipes-"]';

test('the assistant stays accessible in the phone header without covering page actions', async ({ page }) => {
  await page.goto('/');
  const launcher = page.locator('header').getByRole('button', { name: 'Mở Trợ lý Bếp Việt' });
  const panel = page.getByRole('dialog', { name: 'Trợ lý Bếp Việt' });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 664 });
    await expect(launcher).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await launcher.tap();
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Thu gọn trợ lý' }).tap();
    await expect(panel).toBeHidden();
    await expect(page.getByRole('button', { name: /Mở Trợ lý Bếp Việt/ })).toHaveCount(1);
  }
});

test('the installed PWA restores the complete extended catalog offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // Lượt đầu có thể tải danh mục trước khi service worker kiểm soát trang.
  await page.reload();
  const urls = await page.locator(catalogLinks).evaluateAll((links: HTMLLinkElement[]) => links.map(link => link.href));
  expect(urls.length).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(async () => {
    const cache = await caches.open('bepviet-extended-recipes');
    return (await cache.keys()).map(request => request.url);
  })).toEqual(expect.arrayContaining(urls));
  await context.setOffline(true);
  await page.reload();
  const url = urls.find(href => !href.includes('/extendedRecipes-part'))!;
  const recipes = await page.evaluate(async href => (await import(href)).EXTENDED_RECIPES, url);
  expect(recipes).toEqual(EXTENDED_RECIPES);
  await page.getByRole('button', { name: 'Tìm món hoặc nguyên liệu', exact: true }).click();
  for (const query of ['Tonkatsu', 'Bigos', 'Gà Hầm Rau Củ Sốt Kem Tỏi']) {
    await page.locator('#discover-recipe-search').fill(query);
    await expect(page.locator('article h3').first()).toContainText(query, { ignoreCase: true });
  }
});

test('Guest kitchen setup keeps actions visible, preserves choices and restores the allergy on reload', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Thiết lập bếp', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  await press('4 người');
  await press('Tiếp tục');
  await press('Hải sản (tôm, cua, cá)');
  await dialog.locator('.kitchen-step').evaluate(e => e.scrollTop = e.scrollHeight);
  await expect(dialog.getByText('Tiếp tục')).toBeInViewport({ ratio: 1 });
  await press('Tiếp tục');
  await expect(dialog.getByText(/Cần tránh Hải sản/)).toBeInViewport();
  await press('Quay lại');
  await expect(dialog.getByText('Hải sản (tôm, cua, cá)')).toHaveAttribute('aria-pressed', 'true');
  await press('Tiếp tục');
  await press('Lưu hồ sơ bếp');
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByText('Sửa hồ sơ bếp', { exact: true }).click();
  await expect(dialog.getByText('4 người')).toHaveAttribute('aria-pressed', 'true');
  await press('Tiếp tục');
  await expect(dialog.getByText('Hải sản (tôm, cua, cá)')).toHaveAttribute('aria-pressed', 'true');
});

test('the phone loads one compact hero and reversing scroll keeps the cards stable', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('img.hero-settle');
  await hero.evaluate((image: HTMLImageElement) => image.decode());
  expect(await hero.evaluate((image: HTMLImageElement) => image.currentSrc)).toMatch(/hero-feast-768w\.webp$/);
  expect(await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => entry.name.includes('/hero-feast-')).length)).toBe(1);

  const card = page.locator('article').first();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeInViewport();
  const motion = await card.evaluate(async el => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame();
    await frame();
    const before = getComputedStyle(el).animationName;
    window.scrollBy({ top: -80, behavior: 'instant' });
    await frame();
    await frame();
    return [before, getComputedStyle(el).animationName];
  });
  expect(motion[1]).toBe(motion[0]);
});

test('Compact header fits and recipe search exposes filters without losing the query', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(page.locator('header').getByText('Đăng nhập', { exact: true })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Tìm món hoặc nguyên liệu', exact: true }).click();
  const input = page.locator('#discover-recipe-search');
  await expect(input).toBeFocused();
  await input.fill('Tonkatsu');
  await expect(page.locator('article h3').first()).toContainText('Tonkatsu');
  const catalog = page.locator(catalogLinks);
  expect(await catalog.count()).toBeGreaterThan(1);
  let transferred = 0;
  for (const link of await catalog.all()) {
    await expect(link).toHaveAttribute('fetchpriority', 'low');
    const sizes = await link.evaluate((el: HTMLLinkElement) =>
      (performance.getEntriesByName(el.href, 'resource') as PerformanceResourceTiming[])
        .map(({ decodedBodySize, encodedBodySize }) => ({ decodedBodySize, encodedBodySize }))
    );
    expect(sizes).toHaveLength(1);
    expect(sizes[0].encodedBodySize).toBeGreaterThan(0);
    expect(sizes[0].decodedBodySize).toBeLessThan(500_000);
    transferred += sizes[0].encodedBodySize;
  }
  expect(transferred).toBeLessThan(343_000);
  await page.getByText('Lọc nhanh', { exact: true }).click();
  await expect(page.locator('#quick-recipe-filters')).toBeVisible();
  await page.getByText('Thu gọn bộ lọc').click();
  await expect(input).toHaveValue('Tonkatsu');
});
