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

  test('G60 - Regional 3-region seasoning toggle adjusts from original and resets cleanly; shopping list shows fresh produce tips only on fresh items', async ({ page }) => {
    const user = await seedMemberSession(page, { id: 'region-tips-user', email: 'region.tips@example.test', name: 'Huy' });

    // Seed 1 công thức có đúng "Đường" 4 g và "Ớt bột" 4 g để kiểm chứng đủ 3 miền + đặt lại Gốc
    await page.addInitScript((u) => {
      const now = new Date().toISOString();
      const custom = [{
        id: 'custom-g60-region-test',
        title: 'Sườn Rim Ba Miền Thử Nghiệm',
        titleEn: 'Regional Glazed Ribs Test',
        description: 'Công thức kiểm thử điều chỉnh khẩu vị Bắc Trung Nam.',
        descriptionEn: 'Test recipe for regional seasoning.',
        category: 'man',
        mealTime: 'dinner',
        prepTimeMinutes: 10,
        cookTimeMinutes: 20,
        servings: 2,
        calories: 320,
        protein: 24,
        carbs: 12,
        fat: 18,
        difficulty: 'easy',
        region: 'all',
        image: '',
        ingredients: [
          { name: 'Đường', amount: '4', unit: 'g', aisle: 'spice' },
          { name: 'Ớt bột', amount: '4', unit: 'g', aisle: 'spice' },
          { name: 'Muối', amount: '4', unit: 'g', aisle: 'spice' },
        ],
        steps: [{ stepNumber: 1, instruction: 'Ướp sườn rồi rim lửa nhỏ.', instructionEn: 'Marinate and simmer.' }],
        author: { id: u.id, email: u.email, name: u.name, avatar: '', isVerified: false, badgeTitle: 'Thành Viên' },
        likesCount: 0,
        createdAt: now,
        isPrivate: true,
        isCommunityShared: false,
        comments: [],
        isCustom: true,
        tags: ['Riêng tư'],
      }];
      localStorage.setItem('bepviet_custom_recipes_v1', JSON.stringify(custom));
    }, user);

    // 1. Khẩu vị 3 miền trong RecipeDetailModal (mở từ Sổ tay)
    await page.goto('/#my-recipes');
    await page.getByRole('button', { name: 'Chi Tiết', exact: true }).first().click();

    const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(dialog).toBeVisible();

    const regionGroup = dialog.getByRole('group', { name: 'Điều chỉnh khẩu vị 3 miền' });
    await expect(regionGroup).toBeVisible();
    const sugarCard = dialog.locator('.recipe-detail-ingredients > div.grid > div').nth(0);
    const chiliCard = dialog.locator('.recipe-detail-ingredients > div.grid > div').nth(1);
    const saltCard = dialog.locator('.recipe-detail-ingredients > div.grid > div').nth(2);

    await expect(sugarCard).toContainText('4 g');
    await expect(chiliCard).toContainText('4 g');
    await expect(saltCard).toContainText('4 g');

    // Miền Nam: đường +25% (5 g), ớt & muối giữ nguyên (4 g)
    await regionGroup.getByRole('button', { name: 'Miền Nam', exact: true }).click();
    await expect(regionGroup.getByRole('button', { name: 'Miền Nam', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(sugarCard).toContainText('5 g');
    await expect(chiliCard).toContainText('4 g');
    await expect(saltCard).toContainText('4 g');

    // Miền Trung: ớt +25% (5 g), đường & muối về gốc (4 g)
    await regionGroup.getByRole('button', { name: 'Miền Trung', exact: true }).click();
    await expect(sugarCard).toContainText('4 g');
    await expect(chiliCard).toContainText('5 g');
    await expect(saltCard).toContainText('4 g');

    // Miền Bắc: đường & ớt -25% (3 g), muối giữ nguyên (4 g)
    await regionGroup.getByRole('button', { name: 'Miền Bắc', exact: true }).click();
    await expect(sugarCard).toContainText('3 g');
    await expect(chiliCard).toContainText('3 g');
    await expect(saltCard).toContainText('4 g');

    // Đặt lại Gốc: khôi phục chính xác 4 g
    await regionGroup.getByRole('button', { name: 'Gốc', exact: true }).click();
    await expect(sugarCard).toContainText('4 g');
    await expect(chiliCard).toContainText('4 g');
    await expect(saltCard).toContainText('4 g');

    // 2. Mẹo chọn đồ tươi ở ShoppingListView: hiện cho Cà chua (đồ tươi), KHÔNG hiện cho Gạo tẻ (hàng khô)
    await page.keyboard.press('Escape');
    await page.goto('/#shopping');

    await page.getByLabel('Tên nguyên liệu').fill('Cà chua');
    await page.getByLabel('Số lượng').fill('500g');
    await page.locator('#main-content').getByRole('button', { name: 'Thêm', exact: true }).click();

    await page.getByLabel('Tên nguyên liệu').fill('Gạo tẻ');
    await page.getByLabel('Số lượng').fill('2kg');
    await page.locator('#main-content').getByRole('button', { name: 'Thêm', exact: true }).click();

    const tomatoRow = page.locator('#main-content div.group').filter({ hasText: 'Cà chua' }).first();
    await expect(tomatoRow.locator('[data-fresh-tip="true"]')).toBeVisible();
    await expect(tomatoRow).toContainText('Mẹo chọn:');

    const riceRow = page.locator('#main-content div.group').filter({ hasText: 'Gạo tẻ' }).first();
    await expect(riceRow).toBeVisible();
    await expect(riceRow.locator('[data-fresh-tip="true"]')).toHaveCount(0);
  });
});
