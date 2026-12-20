import { expect, test } from '@playwright/test';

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

test('Compact header fits and recipe search exposes filters without losing the query', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(page.locator('header').getByText('Đăng nhập', { exact: true })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Tìm món hoặc nguyên liệu', exact: true }).click();
  const input = page.locator('#discover-recipe-search');
  await expect(input).toBeFocused();
  await input.fill('Tonkatsu');
  await expect(page.locator('article h3').first()).toContainText('Tonkatsu');
  await page.getByText('Lọc nhanh', { exact: true }).click();
  await expect(page.locator('#quick-recipe-filters')).toBeVisible();
  await page.getByText('Thu gọn bộ lọc').click();
  await expect(input).toHaveValue('Tonkatsu');
});
