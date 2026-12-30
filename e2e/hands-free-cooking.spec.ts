import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G53 - Hands-free Cooking Mode & Live Parallel Kitchen Conductor', () => {
  test('1-tap Hands-free mode switches to cook phase, enables large text & auto-read, and toggles off cleanly', async ({ page }) => {
    await seedMemberSession(page);
    await page.goto('/');

    // Mở chế độ nấu từ thẻ món đầu tiên
    await page.locator('#discover-recipe-search').fill('Thịt Kho Tàu');
    await page.locator('article h3 button[type="button"]').first().click();
    const detail = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(detail).toBeVisible();
    await detail.getByRole('button', { name: /Bắt đầu nấu/i }).first().click();

    const cookDialog = page.getByRole('dialog', { name: /Chế độ nấu ăn/i });
    await expect(cookDialog).toBeVisible();
    await expect(cookDialog.getByText(/Chuẩn bị trước khi nấu/i)).toBeVisible();

    const handsFreeBtn = cookDialog.locator('[data-hands-free]');
    await expect(handsFreeBtn).toHaveAttribute('data-hands-free', 'off');
    await handsFreeBtn.click();

    await expect(handsFreeBtn).toHaveAttribute('data-hands-free', 'on');
    await expect(cookDialog.getByText(/Bước 1 \//i)).toBeVisible();
    await expect(cookDialog.getByRole('button', { name: 'Chữ lớn' })).toHaveAttribute('aria-pressed', 'true');

    // Tắt Bếp rảnh tay -> quay về trạng thái thường sạch sẽ
    await handsFreeBtn.click();
    await expect(handsFreeBtn).toHaveAttribute('data-hands-free', 'off');
    await expect(cookDialog.getByRole('button', { name: 'Chữ lớn' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('MealPrepTimelineModal runs live parallel cooking clock, highlights active step, advances on done, and resets', async ({ page }) => {
    await seedMemberSession(page);
    await page.goto('/#daily-menu');

    const parallelBtn = page.getByRole('button', { name: /Nấu song song cả mâm/i }).first();
    await expect(parallelBtn).toBeVisible();
    await parallelBtn.click();

    const modal = page.getByRole('dialog', { name: /Lộ trình nấu song song cả mâm cơm/i });
    await expect(modal).toBeVisible();
    await expect(modal.locator('[data-parallel-live]')).toHaveAttribute('data-parallel-live', 'idle');

    // Bắt đầu nấu cả mâm -> đồng hồ chạy, hiện bước Đang làm ngay lúc này
    await modal.getByRole('button', { name: /Bắt đầu nấu cả mâm/i }).click();
    await expect(modal.locator('[data-parallel-live]')).toHaveAttribute('data-parallel-live', 'running');
    await expect(modal.getByText(/Đang làm ngay lúc này/i)).toBeVisible();
    await expect(modal.locator('li[data-phase-active="true"]')).toHaveCount(1);

    await expect.poll(async () => (await modal.locator('[data-parallel-clock]').textContent())?.trim()).not.toBe('00:00');

    // Đánh dấu xong bước hiện tại -> chuyển nổi bật sang bước tiếp theo
    await modal.getByRole('button', { name: /Xong bước này/i }).click();
    await expect(modal.locator('li button[aria-pressed="true"]')).toHaveCount(1);

    // Tạm dừng & đặt lại đồng hồ về 00:00
    await modal.getByRole('button', { name: /Tạm dừng mâm/i }).click();
    await expect(modal.locator('[data-parallel-live]')).toHaveAttribute('data-parallel-live', 'idle');
    await modal.getByRole('button', { name: /Đặt lại/i }).click();
    await expect(modal.locator('[data-parallel-clock]')).toHaveText('00:00');
  });
});
