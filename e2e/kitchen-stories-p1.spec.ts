import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G51 - Contextual Dish Rescue, Leftover Ideas, Kitchen Recap & Private Memories', () => {
  test('CookingMode contextual rescue displays active step & servings context', async ({ page }) => {
    await seedMemberSession(page);
    await page.goto('/');

    await page.locator('#discover-recipe-search').fill('Thịt Kho Tàu');
    await page.locator('article h3 button[type="button"]').first().click();
    const detail = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(detail).toBeVisible();
    await detail.getByRole('button', { name: /Bắt đầu nấu/i }).first().click();

    const cookDialog = page.getByRole('dialog', { name: /Chế độ nấu ăn/i });
    await expect(cookDialog).toBeVisible();
    await cookDialog.getByRole('button', { name: /Bắt đầu Bước 1/i }).click();
    await cookDialog.getByRole('button', { name: /^Cứu món$/i }).click();

    await expect(cookDialog.getByText(/Ưu tiên theo Bước 1 · \d+ người/i)).toBeVisible();
    await expect(cookDialog.getByText(/Tránh làm:/i)).toBeVisible();
  });

  test('PantrySection displays leftover transformation recipes for saved leftovers', async ({ page }) => {
    const user = await seedMemberSession(page, { id: 'leftover-user', email: 'leftover@example.test', name: 'Huy' });
    await page.addInitScript((u) => {
      const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem(
        'bepviet_pantry_v1',
        JSON.stringify({
          [u.email.toLowerCase()]: {
            assumeBasicStaples: true,
            items: [
              {
                id: 'leftover-rice-1',
                name: 'Cơm nguội (đồ dư)',
                quantity: '2 chén',
                aisle: 'pantry',
                zone: 'fridge',
                expiresAt: tomorrow,
                isLeftover: true,
                addedAt: new Date().toISOString(),
              },
              {
                id: 'leftover-unmatched-1',
                name: 'Canh bí đao (đồ dư)',
                quantity: '1 tô',
                aisle: 'vegetable',
                zone: 'fridge',
                expiresAt: tomorrow,
                isLeftover: true,
                addedAt: new Date().toISOString(),
              },
            ],
          },
        }),
      );
    }, user);

    await page.goto('/#shopping');
    await page.getByRole('tab', { name: /Tủ lạnh/i }).first().click();

    const section = page.getByRole('region', { name: /Biến tấu đồ dư tối qua/i });
    await expect(section).toBeVisible();
    await expect(section.getByText('Cơm nguội (đồ dư)')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Nấu ngay' }).first()).toBeVisible();
    await expect(section.getByText('Canh bí đao (đồ dư)')).toBeVisible();
    await expect(section.getByText(/Chưa có món biến tấu khớp hồ sơ bếp/i)).toBeVisible();
  });

  test('Profile shows Week/Month/Year kitchen recap and saves/persists/deletes private family memories cleanly on 390px mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const user = await seedMemberSession(page, { id: 'memory-user', email: 'memory@example.test', name: 'Thao' });
    await page.addInitScript((u) => {
      const stored = JSON.parse(localStorage.getItem('bepviet_user_v1') || JSON.stringify(u));
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      stored.cookingDays = [todayKey];
      stored.cookingHistory = [
        { recipeId: 'vn-thit-kho-tau', title: 'Thịt Kho Tàu Nước Dừa', cookedAt: now.toISOString() },
      ];
      localStorage.setItem('bepviet_user_v1', JSON.stringify(stored));
    }, user);

    await page.goto('/#profile');
    await page.getByRole('tab', { name: /Tổng kết tháng/i }).click();
    const recapRegion = page.getByRole('region', { name: /Tổng kết căn bếp hàng tháng/i });
    await expect(recapRegion).toBeVisible();

    // Kiểm tra chuyển kỳ Tuần / Tháng / Năm & nút tải thẻ kỳ này
    await recapRegion.getByRole('tab', { name: 'Tuần này' }).click();
    await expect(recapRegion.locator('[data-recap-days]')).toHaveText('1');
    await expect(recapRegion.locator('[data-recap-recipes]')).toHaveText('1');
    await recapRegion.getByRole('button', { name: /Tải thẻ kỳ này/i }).click();
    await expect(recapRegion.getByRole('button', { name: /Đã tải thẻ kỳ này/i })).toBeVisible();
    await recapRegion.getByRole('tab', { name: 'Năm nay' }).click();
    await expect(recapRegion.locator('[data-recap-days]')).toHaveText('1');

    // Lưu ký ức gia đình riêng tư (tiêu đề + ghi chú)
    await recapRegion.getByRole('button', { name: 'Lưu ký ức mới' }).click();
    await recapRegion.getByLabel('Tiêu đề ký ức bếp').fill('Nồi thịt kho ngoại dạy');
    await recapRegion.getByLabel('Bí quyết hoặc câu chuyện bếp').fill('Thắng nước màu bằng đường phèn lửa thật nhỏ.');
    await recapRegion.getByRole('button', { name: 'Lưu ký ức riêng tư' }).click();

    await expect(recapRegion.getByText('Nồi thịt kho ngoại dạy')).toBeVisible();
    await expect(recapRegion.getByText('Riêng tư', { exact: true })).toBeVisible();

    // Kiểm tra không tràn ngang trên 390px
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    // Tải lại trang vẫn còn ký ức riêng tư -> xóa sạch
    await page.reload();
    await page.getByRole('tab', { name: /Tổng kết tháng/i }).click();
    await expect(recapRegion.getByText('Nồi thịt kho ngoại dạy')).toBeVisible();
    await recapRegion.getByRole('button', { name: 'Xóa ký ức Nồi thịt kho ngoại dạy' }).click();
    await expect(recapRegion.getByText('Nồi thịt kho ngoại dạy')).toHaveCount(0);
  });
});
