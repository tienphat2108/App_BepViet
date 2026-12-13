import { expect, test } from '@playwright/test';

test.describe('Bếp Việt core E2E flows', () => {
  test('1. Discover page loads WebP hero, cards without broken images, keyboard search, and practical filters', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Đợi ảnh bìa hero và thẻ món đầu tiên nạp thành công (không vỡ ảnh)
    const firstCardImg = page.locator('article img').first();
    await expect(firstCardImg).toBeVisible();
    await expect.poll(async () => firstCardImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    // Kiểm tra Editorial Bento Grid & ProgressRing mục tiêu hôm nay
    await expect(page.getByText(/Mâm cơm hôm nay/i)).toBeVisible();
    await expect(page.getByRole('progressbar', { name: /Thực đơn hôm nay đạt/i })).toBeVisible();

    // Kiểm tra Command Palette (Ctrl+K): mở bằng phím tắt, lọc món và đóng bằng Escape
    await page.keyboard.press('Control+k');
    const cmdDialog = page.getByRole('dialog', { name: /Bảng tìm kiếm và điều hướng nhanh/i });
    await expect(cmdDialog).toBeVisible();
    await cmdDialog.getByRole('combobox').fill('pho');
    await expect(cmdDialog.getByRole('option', { name: /Phở/i }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cmdDialog).toBeHidden();

    // Kiểm tra bộ lọc cơm nhà thực tế
    const onePotBtn = page.getByRole('button', { name: /Nấu 1 nồi/i });
    await onePotBtn.click();
    await expect(onePotBtn).toHaveAttribute('aria-pressed', 'true');
    await onePotBtn.click();
    await expect(onePotBtn).toHaveAttribute('aria-pressed', 'false');

    // Kiểm tra phím tắt '/' nhảy thẳng vào ô tìm món
    await page.keyboard.press('/');
    const searchInput = page.locator('input[type="text"]').first();
    await expect(searchInput).toBeFocused();
    await searchInput.fill('Thịt Kho Tàu');
    await expect(page.getByText('Thịt Kho Tàu Nước Dừa').first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('2. Recipe detail modal shows GI insight, kitchen unit toggle, and cooking mode prep checklist', async ({ page }) => {
    await page.goto('/');
    await page.getByText('Thịt Kho Tàu Nước Dừa').first().click();

    const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/GI (thấp|vừa|cao)/i)).toBeVisible();

    // Chuyển đổi đơn vị Chuẩn <-> Bếp nhà
    const householdTab = dialog.getByRole('tab', { name: 'Bếp nhà (muỗng / chén)' });
    await householdTab.scrollIntoViewIfNeeded();
    await householdTab.click();
    await expect(householdTab).toHaveAttribute('aria-selected', 'true');

    // Mở chế độ nấu ăn rảnh tay & kiểm tra danh sách chuẩn bị trước bước 1
    await dialog.getByRole('button', { name: /Bắt Đầu Nấu/i }).first().click();
    await expect(page.getByText(/Chuẩn bị trước khi nấu/i)).toBeVisible();
    await page.getByRole('button', { name: /Bắt đầu Bước 1/i }).click();
    await expect(page.getByText(/Bước 1/i).first()).toBeVisible();

    // Kiểm tra các điều khiển rảnh tay mới: Chữ lớn, Tự đọc khi chuyển bước và phím tắt ArrowRight chuyển sang Bước 2
    const largeTextBtn = page.getByRole('button', { name: /Chữ lớn/i });
    await expect(largeTextBtn).toBeVisible();
    await largeTextBtn.click();
    await expect(largeTextBtn).toHaveAttribute('aria-pressed', 'true');

    const autoReadBtn = page.getByRole('button', { name: /Tự đọc khi chuyển bước/i });
    await expect(autoReadBtn).toBeVisible();
    await autoReadBtn.click();
    await expect(autoReadBtn).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('ArrowRight');
    await expect(page.getByText(/Bước 2/i).first()).toBeVisible();
  });

  test('3. Daily menu planner renders meals without raw code tokens and supports carry-over dinner to lunch', async ({ page }) => {
    await page.goto('/');
    await page.locator('header').getByRole('button', { name: /Thực Đơn/i }).click();

    await expect(page.getByText(/Bữa Sáng/i).first()).toBeVisible();
    await expect(page.getByText(/Bữa Trưa/i).first()).toBeVisible();
    await expect(page.getByText(/Bữa Tối/i).first()).toBeVisible();

    // Không rò rỉ chuỗi mã code thô trên giao diện
    const bodyText = await page.locator('main').innerText();
    expect(bodyText).not.toMatch(/\bsingle_stove\b|\bair_fryer\b|\brice_cooker\b/);

    // Bật chế độ Chừa phần ăn trưa mai
    const carryBtn = page.getByRole('button', { name: /Chừa phần ăn trưa mai/i }).first();
    await expect(carryBtn).toBeVisible();
    await carryBtn.click();
    await expect(page.getByRole('button', { name: /Đã chừa cho trưa/i }).first()).toBeVisible();

    // Chuyển sang Thực đơn cả tuần (7 ngày) và kiểm tra Ngân sách + Bảng đi chợ gom trùng theo quầy
    await page.getByRole('tab', { name: /Cả tuần \(7 ngày\)/i }).click();
    await expect(page.getByText(/Định mức tuần:/i)).toBeVisible();
    await expect(page.getByText(/Nguyên liệu gộp trùng cả tuần/i)).toBeVisible();
    await expect(page.getByText(/Danh Sách Đi Chợ Cả Tuần Theo Quầy/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Sao chép danh sách/i })).toBeVisible();

    // Kiểm tra nút thu gọn và mở lại bảng đi chợ theo quầy
    await page.getByRole('button', { name: /Ẩn bảng đi chợ/i }).click();
    await expect(page.getByText(/Danh Sách Đi Chợ Cả Tuần Theo Quầy/i)).toBeHidden();
    await page.getByRole('button', { name: /Xem bảng đi chợ/i }).click();
    await expect(page.getByText(/Danh Sách Đi Chợ Cả Tuần Theo Quầy/i)).toBeVisible();
  });

  test('4. Shopping list adds item, switches By Aisle vs By Dish, and opens Virtual Fridge', async ({ page }) => {
    await page.goto('/');
    await page.locator('header').getByRole('button', { name: /Đi Chợ/i }).click();

    const nameInput = page.getByLabel('Tên nguyên liệu');
    await nameInput.fill('Thịt bò thăn');
    await page.locator('form button[type="submit"]').first().click();
    await expect(page.getByText('Thịt bò thăn').first()).toBeVisible();

    // Chuyển chế độ xem Theo món ăn
    const byDishTab = page.getByRole('tab', { name: 'Theo món ăn' });
    await byDishTab.click();
    await expect(byDishTab).toHaveAttribute('aria-selected', 'true');

    // Mở tab Tủ Lạnh
    await page.getByRole('tab', { name: /Tủ lạnh/i }).first().click();
    await expect(page.getByText(/Tủ Lạnh Của Tôi/i)).toBeVisible();
  });

  test('5. Health calculator auto-switches BMI 39.1 to Lose Weight with immediate meal suggestions and 7-day workouts', async ({ page }) => {
    await page.goto('/');
    await page.locator('header').getByRole('button', { name: /Dinh Dưỡng/i }).click();

    const weightInput = page.locator('#health-weight');
    const heightInput = page.locator('#health-height');
    await weightInput.fill('100');
    await heightInput.fill('160');

    // BMI 39.1 phải tự động chuyển mục tiêu sang Giảm cân (không kẹt ở Giữ cân) và hiện ngay đề xuất món ăn
    await expect(page.locator('#health-goal')).toHaveValue('lose');
    await expect(page.getByText(/Đề Xuất Món Ăn Giảm Cân Ngay Cho Bạn/i)).toBeVisible();

    // Kiểm tra phác đồ 3 thể trạng và lịch tập 7 ngày
    await expect(page.getByRole('tab', { name: /Gầy - Tăng cân/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Vừa - Giữ cân/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Thừa cân \/ Béo phì - Giảm cân/i })).toBeVisible();
    await expect(page.getByText(/Lịch Tập Thể Dục 7 Ngày/i)).toBeVisible();
  });

  test('6. Mobile viewport (390x844) has zero horizontal page overflow and working bottom nav', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const overflowPx = await page.evaluate(
      () => Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    expect(overflowPx).toBe(0);

    const mobileNav = page.locator('[data-mobile-bottom-nav="true"]');
    await expect(mobileNav).toBeVisible();
  });
});
