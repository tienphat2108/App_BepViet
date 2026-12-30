import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G16 - Weekly budget optimization & reload persistence', () => {
  test.beforeEach(async ({ page }) => {
    await seedMemberSession(page);
  });
  test('Reports honest over-budget overage and persists chosen weekly budget across reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Thực Đơn/i }).first().click();
    await page.getByRole('tab', { name: /Cả tuần/i }).click();

    const budget600Btn = page.getByRole('button', { name: '600k', exact: true });
    await budget600Btn.click();
    await expect(budget600Btn).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: /Tối ưu ngân sách & BMI/i }).click();

    const statusBanner = page.locator('section[aria-label="Tổng hợp thực đơn tuần và đi chợ 1 lần"]').getByRole('status');
    await expect(statusBanner).toBeVisible();
    const statusText = await statusBanner.innerText();
    const isOverBudgetVisible = await page.getByText(/Vượt [\d.]+ đ/).first().isVisible().catch(() => false);
    if (isOverBudgetVisible) {
      expect(statusText).toMatch(/vẫn vượt hạn mức \+/i);
    } else {
      expect(statusText).toMatch(/trong hạn mức/i);
    }

    // Tải lại trang vẫn giữ mốc 600k đã chọn (không reset về 1,2tr)
    await page.getByRole('button', { name: /Đổi cả tuần/i }).click();
    await expect(statusBanner).toHaveCount(0);
    await page.reload();
    await page.getByRole('button', { name: /Thực Đơn/i }).first().click();
    await page.getByRole('tab', { name: /Cả tuần/i }).click();
    await expect(page.getByRole('button', { name: '600k', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });
});
