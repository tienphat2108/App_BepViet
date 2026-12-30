import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G55 - Mobile always requires LoginView while Desktop Web keeps guest browse', () => {
  test('Unauthenticated mobile viewports lock onto LoginView with no guest back button across routes', async ({ page }) => {
    for (const vp of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/#community');

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chào mừng trở lại');
      await expect(page.getByRole('button', { name: /Quay lại|Xem như khách/i })).toHaveCount(0);
      await expect(page.locator('[data-mobile-bottom-nav="true"]')).toHaveCount(0);
      await expect(page.locator('#discover-recipe-search')).toHaveCount(0);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    }
  });

  test('Desktop web still lets guests browse Discover, while authenticated mobile enters the app cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.locator('img.hero-settle')).toBeVisible();
    await expect(page.locator('header').getByRole('button', { name: /Đăng nhập/i })).toBeVisible();

    await seedMemberSession(page, { id: 'mobile-member', email: 'mobile-member@example.test', name: 'Linh' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('[data-mobile-bottom-nav="true"]')).toBeVisible();
    await expect(page.locator('img.hero-settle')).toBeVisible();
  });
});
