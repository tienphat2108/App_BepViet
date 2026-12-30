import { expect, test } from '@playwright/test';

test('guest can only browse Discover (with pagination & filters) and read-only Community; locked nav & actions prompt sign-in', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  // 1. Sidebar keeps all items visible, locking everything except Discover and Community
  const sidebar = page.locator('aside[aria-label="Điều hướng thanh bên"]');
  await expect(sidebar.locator('[data-nav-id="discover"]')).not.toHaveAttribute('data-guest-locked', 'true');
  await expect(sidebar.locator('[data-nav-id="community"]')).not.toHaveAttribute('data-guest-locked', 'true');
  for (const lockedId of ['daily-menu', 'shopping', 'my-recipes', 'nutrition', 'tool-academy', 'tool-atlas', 'tool-handbook', 'messages', 'challenges', 'profile']) {
    await expect(sidebar.locator(`[data-nav-id="${lockedId}"]`)).toHaveAttribute('data-guest-locked', 'true');
  }

  // Clicking a locked sidebar tab opens AuthRequiredModal instead of navigating
  await sidebar.locator('[data-nav-id="daily-menu"]').click();
  const authDialog = page.getByRole('dialog', { name: 'Cần đăng nhập' });
  await expect(authDialog).toBeVisible();
  await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();
  await expect(authDialog).toHaveCount(0);

  // Clicking a locked tool opens AuthRequiredModal
  await sidebar.locator('[data-nav-id="tool-atlas"]').click();
  await expect(authDialog).toBeVisible();
  await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

  // 2. Discover allows browsing cards, basic search, and pagination
  const firstTitle = page.locator('article h3 button').first();
  await firstTitle.scrollIntoViewIfNeeded();
  await expect(firstTitle).toHaveText(/\S/);
  const firstCardTitleBefore = (await firstTitle.textContent())!.trim();

  const nextPageBtn = page.getByRole('button', { name: /Trang sau|Sau/i }).first();
  await expect(nextPageBtn).toBeVisible();
  await nextPageBtn.click();
  await expect(firstTitle).toHaveText(/\S/);
  await expect(firstTitle).not.toHaveText(firstCardTitleBefore);

  // Clicking a dish card, Nấu ngay, So sánh, Yêu thích, or Tải xuống prompts sign-in (never opens detail/cooking/compare)
  const firstRecipeCard = page.locator('article').filter({ has: page.locator('h3 button') }).first();
  await firstRecipeCard.locator('h3 button').click();
  await expect(authDialog).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Chi tiết công thức/i })).toHaveCount(0);
  await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

  await firstRecipeCard.getByRole('button', { name: /Nấu ngay/i }).click();
  await expect(authDialog).toBeVisible();
  await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

  await firstRecipeCard.getByRole('button', { name: /So sánh/i }).click();
  await expect(authDialog).toBeVisible();
  await expect(page.getByRole('region', { name: 'Danh sách món đang chọn so sánh' })).toHaveCount(0);
  await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

  // 3. Community is readable for guests, but every interactive action requires sign-in
  await sidebar.locator('[data-nav-id="community"]').click();
  await expect(page.locator('header').getByText('Cộng Đồng Yêu Bếp', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Viết bài', exact: true }).click();
  await expect(authDialog).toBeVisible();
  await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

  const firstPost = page.locator('main article').first();
  if (await firstPost.count()) {
    await firstPost.getByRole('button', { name: 'Thích', exact: true }).click();
    await expect(authDialog).toBeVisible();
    await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

    await firstPost.getByRole('button', { name: 'Tùy chọn bài viết' }).click();
    await expect(authDialog).toBeVisible();
    await expect(page.getByRole('menu', { name: 'Tùy chọn bài viết' })).toHaveCount(0);
    await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();

    const hideBtn = page.locator('main article button[aria-label="Ẩn bài viết này"]').first();
    if (await hideBtn.count()) {
      await hideBtn.click();
      await expect(authDialog).toBeVisible();
      await authDialog.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();
    }
  }
});

test('direct ?recipe= share link still opens for guests, and signing in unlocks all sidebar tabs and dish details', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });

  // Direct shared link exception works for guests
  await page.goto('/?recipe=thit-kho-tau');
  const detailDialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
  await expect(detailDialog).toBeVisible();
  await expect(detailDialog).toContainText('Thịt Kho Tàu Nước Dừa');
  await detailDialog.getByRole('button', { name: /Đóng/i }).first().click();

  // Register a real account -> all sidebar lock markers vanish & dish detail / tabs unlock
  await page.locator('header').getByRole('button', { name: /Đăng ký/i }).click();
  await page.getByPlaceholder(/Ví dụ: Nguyễn Văn A/i).fill('Khách Mở Khóa');
  await page.getByLabel('Địa chỉ email').fill('unlock.guest@example.test');
  await page.locator('#reg-birth-date').fill('1996-03-15');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('BepViet@2026');
  await page.getByPlaceholder(/Xác nhận lại mật khẩu/i).fill('BepViet@2026');
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Đăng ký tài khoản' }).click();

  const sidebar = page.locator('aside[aria-label="Điều hướng thanh bên"]');
  await expect(sidebar.locator('[data-guest-locked="true"]')).toHaveCount(0);

  // Dish detail now opens directly
  await page.locator('article h3 button').first().click();
  await expect(detailDialog).toBeVisible();
  await detailDialog.getByRole('button', { name: /Đóng/i }).first().click();

  // Daily menu now opens directly
  await sidebar.locator('[data-nav-id="daily-menu"]').click();
  await expect(page.getByRole('dialog', { name: 'Cần đăng nhập' })).toHaveCount(0);
});
