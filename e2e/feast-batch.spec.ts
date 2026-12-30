import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G15 - Feast mode & Batch prep units', () => {
  test.beforeEach(async ({ page }) => {
    await seedMemberSession(page);
  });
  test('Vegetarian feast hides savory wording, excludes meat/fish, and explains shortfall if needed', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Thực Đơn/i }).first().click();
    await page.getByRole('tab', { name: /Nấu tiệc/i }).click();

    await page.getByRole('button', { name: '20 người', exact: true }).click();
    await page.getByRole('button', { name: '8 món', exact: true }).click();
    await page.getByRole('button', { name: 'Mâm cỗ chay', exact: true }).click();

    const feastSection = page.locator('section[aria-label="Danh sách món trên mâm tiệc"]');
    await expect(feastSection).toBeVisible();

    const cards = feastSection.locator('article');
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThan(0);

    // Không còn chữ "mặn" trong nhãn vai trò của mâm cỗ chay
    for (let i = 0; i < cardCount; i += 1) {
      const roleLabel = await cards.nth(i).locator('span').first().innerText();
      expect(roleLabel.toLowerCase()).not.toContain('mặn');
      const dishTitle = await cards.nth(i).locator('h3').innerText();
      expect(dishTitle).not.toMatch(/cá muối|thịt kho|sườn|gà rán|tôm rim/i);
    }

    if (cardCount < 8) {
      await expect(feastSection.getByRole('status')).toContainText(`${cardCount}/8`);
    }
  });

  test('Batch prep distinguishes cost per box from calories per serving when toggling 1 -> 2 portions', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Thực Đơn/i }).first().click();
    await page.getByRole('tab', { name: /Cơm hộp/i }).click();

    await page.getByRole('button', { name: '3 ngày', exact: true }).click();
    await expect(page.getByText('Chi phí / hộp (1 khẩu phần)')).toBeVisible();
    await expect(page.getByText('Năng lượng TB / khẩu phần')).toBeVisible();

    const kcalBefore = await page.getByText(/~\d+\s*kcal/).first().innerText();
    const costBefore = await page.getByText(/~[\d.]+\s*đ/).first().innerText();

    await page.getByRole('button', { name: '2 người', exact: true }).click();
    await expect(page.getByText('Chi phí / hộp (2 khẩu phần)')).toBeVisible();
    await expect(page.getByText('Năng lượng TB / khẩu phần')).toBeVisible();

    const kcalAfter = await page.getByText(/~\d+\s*kcal/).first().innerText();
    const costAfter = await page.getByText(/~[\d.]+\s*đ/).first().innerText();

    expect(kcalAfter).toBe(kcalBefore);
    expect(costAfter).not.toBe(costBefore);
  });

  test('Daily menu and Feast share links show inline selectable fallback when clipboard is blocked', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async () => {
          if (sessionStorage.delayCopy) {
            delete sessionStorage.delayCopy;
            await new Promise<void>(resolve => window.addEventListener('finish-copy', () => resolve(), { once: true }));
          }
          throw new Error('blocked');
        } },
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Thực Đơn/i }).first().click();

    // 1. Daily menu share fallback (?plan=).
    await page.getByRole('button', { name: 'Chia sẻ link' }).click();
    const fallbackInput = page.getByRole('textbox', { name: 'Liên kết chia sẻ thực đơn' });
    await expect(fallbackInput).toBeVisible();
    await expect(fallbackInput).toHaveValue(/\?plan=/);
    const closeBtn = page.getByRole('status').getByRole('button', { name: 'Đóng' });
    await expect.poll(async () => (await closeBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await closeBtn.click();
    await expect(fallbackInput).toHaveCount(0);

    // 2. Feast share fallback (?feast=).
    await page.getByRole('button', { name: 'Chia sẻ link' }).click();
    await expect(fallbackInput).toBeVisible();
    await page.getByRole('tab', { name: /Nấu tiệc/i }).click();
    await expect(fallbackInput).toHaveCount(0);
    const shareFeast = page.getByRole('button', { name: 'Sao chép link tiệc' });
    await shareFeast.click();
    await expect(fallbackInput).toBeVisible();
    await expect(fallbackInput).toHaveValue(/\?feast=/);
    await page.getByRole('button', { name: 'Tăng số khách' }).click();
    await expect(fallbackInput).toHaveCount(0);
    await page.evaluate(() => { sessionStorage.delayCopy = 'yes'; });
    await shareFeast.click();
    await page.getByRole('button', { name: '12 người', exact: true }).click();
    await shareFeast.click();
    await expect(fallbackInput).toHaveValue(/\?feast=v1\.12\./);
    await page.evaluate(() => window.dispatchEvent(new Event('finish-copy')));
    await expect(fallbackInput).toHaveValue(/\?feast=v1\.12\./);
    await page.getByRole('status').getByRole('button', { name: 'Đóng' }).click();
    await expect(fallbackInput).toHaveCount(0);

    // 3. Parallel prep timeline modal meets >= 44px touch targets and toggles aria-pressed.
    await page.getByRole('button', { name: 'Lịch sơ chế song song' }).click();
    const timelineDialog = page.getByRole('dialog', { name: 'Lộ trình nấu song song cả mâm cơm' });
    await expect(timelineDialog).toBeVisible();
    const checkBtn = timelineDialog.getByRole('button', { name: 'Đánh dấu hoàn thành bước' }).first();
    const closeTimelineBtn = timelineDialog.getByRole('button', { name: 'Đóng' });
    await expect.poll(async () => (await checkBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await checkBtn.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await closeTimelineBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await checkBtn.click();
    await expect(checkBtn).toHaveAttribute('aria-pressed', 'true');
    await closeTimelineBtn.click();
    await expect(timelineDialog).toBeHidden();
  });
});
