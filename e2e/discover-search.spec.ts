import { test, expect } from '@playwright/test';

test('Discover distinguishes phở dishes from ingredients with similar spellings', async ({ page }) => {
  await page.goto('/');
  const search = page.locator('#discover-recipe-search');
  const titles = page.locator('article h3');
  for (const term of ['phở', 'pho']) {
    await search.fill(term);
    await expect(titles.filter({ hasText: /Phở Xào Xì Dầu/i })).toBeVisible();
    await expect(titles.filter({ hasNotText: /phở/i })).toHaveCount(0);
  }
  await search.fill('dau phong');
  await expect(titles.filter({ hasText: /Canh Bí Đỏ Thịt Bằm Đậu Phộng/i })).toBeVisible();
  await search.fill('pho mai');
  await expect(titles.filter({ hasText: /^Mì Ý Sốt Bò Bằm Bolognese Cổ Điển$/i })).toBeVisible();
});
