import { expect, test } from '@playwright/test';

test.describe('G15 - Feast mode & Batch prep units', () => {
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
});
