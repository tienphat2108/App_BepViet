import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G54 - 1-hand Market Mode & Family Seasoning Notes', () => {
  test('Shopping list 1-hand Market Mode enlarges targets, adds quick spend increments, and keeps zero overflow on 390px mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedMemberSession(page, { id: 'market-user', email: 'market@example.test', name: 'Lan' });

    await page.goto('/#shopping');
    // Thêm 1 nguyên liệu thật qua form rồi bật chế độ Đang ở chợ
    await page.getByLabel('Tên nguyên liệu').fill('Thịt ba chỉ');
    await page.getByLabel('Số lượng').fill('500g');
    await page.locator('#main-content').getByRole('button', { name: 'Thêm', exact: true }).click();

    const priceInput = page.getByLabel('Giá thực trả Thịt ba chỉ');
    await expect(priceInput).toBeVisible();
    const initialPrice = Number(await priceInput.inputValue());

    const marketBtn = page.locator('[data-market-mode]');
    await expect(marketBtn).toBeVisible();
    await expect(marketBtn).toHaveAttribute('data-market-mode', 'off');

    await marketBtn.click();
    await expect(marketBtn).toHaveAttribute('data-market-mode', 'on');
    // Form thêm món ẩn gọn khi ở chế độ chợ 1 tay
    await expect(page.getByLabel('Tên nguyên liệu')).toBeHidden();

    // Bấm nút +10k -> giá thực trả tăng đúng 10.000đ
    const plus10k = page.getByRole('button', { name: /Cộng 10 nghìn cho Thịt ba chỉ/i });
    await expect(plus10k).toBeVisible();
    expect((await plus10k.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await plus10k.click();

    await expect(priceInput).toHaveValue(String(initialPrice + 10000));

    // Không tràn ngang ở 390px
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    // Thoát chế độ chợ -> hiện lại form thêm món
    await marketBtn.click();
    await expect(marketBtn).toHaveAttribute('data-market-mode', 'off');
    await expect(page.getByLabel('Tên nguyên liệu')).toBeVisible();
  });

  test('Family seasoning note chips save cleanly to user.recipeNotes and appear in MyRecipeVault Family notes tab', async ({ page }) => {
    await seedMemberSession(page, { id: 'notes-user', email: 'notes@example.test', name: 'Mai' });
    await page.goto('/');

    await page.locator('#discover-recipe-search').fill('Thịt Kho Tàu');
    await page.locator('article h3 button[type="button"]').first().click();

    const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(dialog).toBeVisible();

    const momChip = dialog.getByRole('button', { name: 'Công thức Mẹ làm' });
    await momChip.scrollIntoViewIfNeeded();
    await momChip.click();
    await expect(momChip).toHaveAttribute('aria-pressed', 'true');

    const noteInput = dialog.locator('input[placeholder*="Nhà ăn nhạt"]');
    await noteInput.fill('[Công thức Mẹ làm] Bớt nửa đường, thêm 1 muỗng mắm nhĩ');
    await dialog.getByRole('button', { name: 'Lưu bản nêm' }).click();
    await expect(dialog.getByText('Đã lưu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Tải lại và mở Sổ tay công thức -> lọc ngăn "Bản nêm nhà mình"
    await page.goto('/#my-recipes');
    await page.reload();
    const notesTab = page.getByRole('button', { name: /Bản nêm nhà mình \(1\)/i });
    await expect(notesTab).toBeVisible();
    await notesTab.click();
    await expect(page.getByText('[Công thức Mẹ làm] Bớt nửa đường, thêm 1 muỗng mắm nhĩ')).toBeVisible();
  });
});
