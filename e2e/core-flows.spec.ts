import { expect, test } from '@playwright/test';

test.describe('Bếp Việt core E2E flows', () => {
  test('a repeated module load error stays visible after one reload attempt', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const propagated = await page.evaluate(() => {
      sessionStorage.setItem('bepviet_preload_reload_at', String(Date.now()));
      return window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    });
    expect(propagated).toBe(true);
  });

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

    // Chờ thực đơn và tiến độ trong ngày xuất hiện sau khi tải dữ liệu.
    await expect(page.getByText(/Mâm cơm hôm nay/i)).toBeVisible();
    await expect(page.getByRole('progressbar', { name: /Hôm nay đã nạp/i })).toBeVisible();

    // Kiểm tra Command Palette (Ctrl+K): mở bằng phím tắt, lọc món và đóng bằng Escape
    await page.keyboard.press('Control+k');
    const cmdDialog = page.getByRole('dialog', { name: /Bảng tìm kiếm và điều hướng nhanh/i });
    await expect(cmdDialog).toBeVisible();
    await cmdDialog.getByRole('combobox').fill('pho');
    await expect(cmdDialog.getByRole('option', { name: /Phở/i }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cmdDialog).toBeHidden();

    // Kiểm tra Bản đồ & Hộ chiếu ẩm thực 51 quốc gia từ ô Bento
    await page.getByRole('button', { name: /Bản đồ món/i }).click();
    const atlasDialog = page.getByRole('dialog', { name: /Bản đồ và Hộ chiếu ẩm thực thế giới/i });
    await expect(atlasDialog).toBeVisible();
    await atlasDialog.getByPlaceholder(/Tìm theo tên quốc gia/i).fill('Pháp');
    const picker = atlasDialog.locator('.atlas-picker select');
    if (await picker.isVisible()) {
      await expect(picker).toHaveValue('FR');
      await expect(picker.locator('option:checked')).toContainText('Pháp');
    } else {
      await expect(atlasDialog.getByRole('button', { name: /Pháp \(France\)/i })).toBeVisible();
    }
    await atlasDialog.getByRole('button', { name: /Đóng bản đồ ẩm thực/i }).click();
    await expect(atlasDialog).toBeHidden();

    // Kiểm tra so sánh 2 món ăn cạnh nhau
    const compareButtons = page.getByRole('button', { name: 'So sánh', exact: true });
    await compareButtons.nth(0).click();
    await compareButtons.nth(0).click();
    await page.getByRole('button', { name: /So sánh ngay \(2\/3\)/i }).click();
    const compareDialog = page.getByRole('dialog', { name: /So sánh món ăn cạnh nhau/i });
    await expect(compareDialog).toBeVisible();
    await expect(compareDialog.getByText(/Chỉ số đường huyết \(GI\)/i)).toBeVisible();
    await expect(compareDialog.getByText(/Chi phí dự tính \/ phần/i)).toBeVisible();
    await compareDialog.getByRole('button', { name: /Đóng bảng so sánh/i }).click();
    await expect(compareDialog).toBeHidden();
    await page.getByRole('button', { name: 'Xóa', exact: true }).click();

    // Kiểm tra Sổ Tay Mẹo Bếp & Quy Đổi (Side Drawer) từ thanh điều hướng bên trái
    await page.getByRole('button', { name: /Sổ tay quy đổi/i }).first().click();
    const handbookDialog = page.getByRole('dialog', { name: /Sổ tay mẹo bếp và quy đổi định lượng/i });
    await expect(handbookDialog).toBeVisible();
    await handbookDialog.getByRole('tab', { name: /Bảng bấm giờ nhanh/i }).click();
    await expect(handbookDialog.getByText(/Trứng luộc lòng đào/i)).toBeVisible();
    await handbookDialog.getByRole('button', { name: /Đóng sổ tay mẹo bếp/i }).click();
    await expect(handbookDialog).toBeHidden();

    // Kiểm tra Slide-over Filter Drawer (Bộ lọc & Quốc gia)
    await page.getByRole('button', { name: /Bộ lọc nâng cao/i }).click();
    const filterDrawer = page.getByRole('dialog', { name: /Bộ lọc công thức chuyên sâu/i });
    await expect(filterDrawer).toBeVisible();
    await expect(filterDrawer.getByText(/Bộ lọc & Quốc gia/i)).toBeVisible();
    await filterDrawer.getByRole('button', { name: /Đóng bộ lọc/i }).click();
    await expect(filterDrawer).toBeHidden();

    // Kiểm tra bộ lọc cơm nhà thực tế & bảo vệ dinh dưỡng gia đình (Mục 4)
    const onePotBtn = page.getByRole('button', { name: /Nấu 1 nồi/i });
    await onePotBtn.click();
    await expect(onePotBtn).toHaveAttribute('aria-pressed', 'true');
    await onePotBtn.click();
    await expect(onePotBtn).toHaveAttribute('aria-pressed', 'false');

    const lowGiBtn = page.getByRole('button', { name: /Đường huyết GI thấp/i });
    await lowGiBtn.click();
    await expect(lowGiBtn).toHaveAttribute('aria-pressed', 'true');
    await lowGiBtn.click();
    await expect(lowGiBtn).toHaveAttribute('aria-pressed', 'false');

    // Kiểm tra thanh so sánh nằm gọn phía trên lưới món, không che nút So sánh của món kế bên
    const firstCompareBtn = page.locator('article').nth(0).getByRole('button', { name: /^So sánh$/i });
    const secondCompareBtn = page.locator('article').nth(1).getByRole('button', { name: /^So sánh$/i });
    await firstCompareBtn.click();
    const compareRegion = page.getByRole('region', { name: /Danh sách món đang chọn so sánh/i });
    await expect(compareRegion).toBeVisible();
    const [compareBox, secondBtnBox] = await Promise.all([
      compareRegion.boundingBox(),
      secondCompareBtn.boundingBox(),
    ]);
    expect(compareBox && secondBtnBox).toBeTruthy();
    expect(compareBox!.y + compareBox!.height).toBeLessThanOrEqual(secondBtnBox!.y + 1);
    await secondCompareBtn.click();
    await expect(compareRegion.getByRole('button', { name: /So sánh ngay \(2\/3\)/i })).toBeEnabled();

    // Kiểm tra có thể kéo thanh so sánh sang vị trí khác
    const beforeDrag = await compareRegion.boundingBox();
    expect(beforeDrag).toBeTruthy();
    await page.mouse.move(beforeDrag!.x + 18, beforeDrag!.y + beforeDrag!.height / 2);
    await page.mouse.down();
    await page.mouse.move(beforeDrag!.x + 138, beforeDrag!.y + 110, { steps: 6 });
    await page.mouse.up();
    const afterDrag = await compareRegion.boundingBox();
    expect(afterDrag).toBeTruthy();
    expect(Math.abs(afterDrag!.x - beforeDrag!.x)).toBeGreaterThan(40);
    expect(Math.abs(afterDrag!.y - beforeDrag!.y)).toBeGreaterThan(40);

    await compareRegion.getByRole('button', { name: /^Xóa$/i }).click();
    await expect(compareRegion).toBeHidden();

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

    // Kiểm tra gợi ý ghép mâm 3 món & đồ uống hợp vị + ghép 1 chạm vào Thực đơn
    const pairBtn = dialog.getByRole('button', { name: /Ghép mâm Tối hôm nay \(3 món\)/i });
    await pairBtn.scrollIntoViewIfNeeded();
    await expect(dialog.getByText(/Đồ uống hợp vị:/i)).toBeVisible();
    await pairBtn.click();
    await expect(dialog.getByText(/Đã ghép vào mâm Tối hôm nay/i)).toBeVisible();

    // Nút xuất thẻ ảnh PNG và in bản A4 công thức
    await expect(dialog.getByRole('button', { name: /Tải thẻ ảnh/i })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /In bản A4/i })).toBeVisible();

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
    await page.keyboard.press('Escape');

    // Đóng chế độ nấu & chi tiết món -> kiểm tra dải "Vừa xem gần đây" hiện món vừa mở
    await page.keyboard.press('Escape');
    const recentStrip = page.getByRole('region', { name: /Món vừa xem gần đây/i });
    await expect(recentStrip).toBeVisible();
    await expect(recentStrip.getByRole('button', { name: /Thịt Kho Tàu Nước Dừa/i })).toBeVisible();
  });

  test('3. Daily menu planner renders meals without raw code tokens and supports carry-over dinner to lunch', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Thực Đơn/i }).click();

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

    // Kiểm tra nút xuất thẻ ảnh PNG và in bản A4 thực đơn 7 ngày
    await expect(page.getByRole('button', { name: /Tải thẻ ảnh/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /In bản A4/i })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Tải thẻ ảnh/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^thuc-don-7-ngay-.*\.png$/);

    // Kiểm tra nút chia sẻ link thực đơn (Mục 5) và chế độ Cơm hộp 5 ngày (Mục 3)
    await expect(page.getByRole('button', { name: /Chia sẻ link/i })).toBeVisible();

    // Chuyển sang chế độ Nấu tiệc / Mâm cỗ (6 - 20 người) và kiểm tra đổi số khách + lịch sơ chế
    await page.getByRole('tab', { name: /Nấu tiệc \/ Mâm cỗ/i }).click();
    await expect(page.getByText(/Chi phí bình quân \/ người/i)).toBeVisible();
    await page.getByRole('button', { name: '12 người', exact: true }).click();
    await expect(page.getByText(/Tổng dự toán \(12 người\)/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Sao chép link tiệc/i })).toBeVisible();
    await page.getByRole('button', { name: /Lịch sơ chế song song/i }).click();
    await expect(page.getByText(/Nấu song song cả mâm: Mâm cỗ 12 người/i)).toBeVisible();
    await page.keyboard.press('Escape');

    // Chuyển sang chế độ Sơ chế cuối tuần / Cơm hộp 5 ngày (Mục 3)
    await page.getByRole('tab', { name: /Cơm hộp 5 ngày/i }).click();
    await expect(page.getByText(/Thời gian nấu gộp Chủ Nhật/i)).toBeVisible();
    await expect(page.getByText(/Ngăn mát/i).first()).toBeVisible();
    await expect(page.getByText(/Ngăn đông/i).first()).toBeVisible();
  });

  test('4. Shopping list adds item, switches By Aisle vs By Dish, and opens Virtual Fridge', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Đi Chợ/i }).click();

    const nameInput = page.getByLabel('Tên nguyên liệu');
    await nameInput.fill('Thịt bò thăn');
    await page.locator('form button[type="submit"]').first().click();
    await expect(page.getByText('Thịt bò thăn').first()).toBeVisible();

    // Xóa 1 mục ở Đi Chợ phải hiện thanh Hoàn tác 5 giây và bấm Hoàn tác khôi phục lại ngay
    await page.getByRole('button', { name: /Xóa Thịt bò thăn/i }).first().click();
    const undoBar = page.getByRole('status').filter({ hasText: /Đã xóa "Thịt bò thăn"/i });
    await expect(undoBar).toBeVisible();
    await undoBar.getByRole('button', { name: /^Hoàn tác$/i }).click();
    await expect(page.getByText('Thịt bò thăn').first()).toBeVisible();

    // Kiểm tra đồng bộ URL hash (#shopping), Back/Forward và chuyển sang tab khác sau Back vẫn cập nhật hash đúng
    expect(page.url()).toContain('#shopping');
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Dinh Dưỡng/i }).click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#nutrition');
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Đi Chợ/i }).click();
    await expect(page.getByText('Thịt bò thăn').first()).toBeVisible();

    // Chuyển chế độ xem Theo món ăn
    const byDishTab = page.getByRole('tab', { name: 'Theo món ăn' });
    await byDishTab.click();
    await expect(byDishTab).toHaveAttribute('aria-selected', 'true');

    // Mở tab Tủ Lạnh
    await page.getByRole('tab', { name: /Tủ lạnh/i }).first().click();
    await expect(page.getByText(/Tủ Lạnh Của Tôi/i)).toBeVisible();

    // Kiểm tra quét mã vạch sản phẩm siêu thị (không cần AI) -> tự vào danh sách nhập Tủ Lạnh
    await page.getByRole('button', { name: /Quét mã vạch/i }).click();
    const barcodeDialog = page.getByRole('dialog', { name: /Quét \/ Tra Mã Vạch Sản Phẩm/i });
    await expect(barcodeDialog).toBeVisible();
    await barcodeDialog.getByPlaceholder(/Nhập số mã vạch/i).fill('8801073114814');
    await barcodeDialog.getByRole('button', { name: /Tra cứu/i }).click();
    await expect(barcodeDialog).toBeHidden();
    await expect(page.getByText(/Đã quét mã vạch/i)).toBeVisible();

    // Kiểm tra dán nhanh hóa đơn -> tách giá 110.000 đ -> nhập vào Tủ Lạnh Ảo & Sổ chi tiêu
    await page.getByRole('button', { name: /Dán hóa đơn \/ ghi chú/i }).click();
    await page.locator('#pantry-receipt-text').fill('Thịt ba chỉ 500g 85.000đ\nCà chua bi 500g 25k');
    await page.getByRole('button', { name: /Tách nguyên liệu & giá/i }).click();
    await expect(page.getByText(/Ghi 110\.000 đ vào Sổ chi tiêu/i)).toBeVisible();
    await page.getByRole('button', { name: /Nhập 2 món vào Tủ lạnh/i }).click();
    await expect(page.getByText(/Đã nhập 2 món vào Tủ Lạnh Ảo/i)).toBeVisible();
    await expect(page.getByText('Cà chua bi').first()).toBeVisible();
  });

  test('5. Health calculator keeps the selected goal when BMI changes and shows matching suggestions', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Dinh Dưỡng/i }).click();

    const weightInput = page.locator('#health-weight');
    const heightInput = page.locator('#health-height');
    const goal = page.locator('#health-goal');
    await goal.click();
    await page.getByRole('option', { name: /Duy Trì Vóc Dáng/i }).click();
    await weightInput.fill('100');
    await heightInput.fill('160');

    await expect(goal).toHaveAttribute('data-value', 'maintain');
    await expect(page.getByText(/Gợi ý món ăn · Giữ cân/i)).toBeVisible();

    // Kiểm tra phác đồ 3 thể trạng và lịch tập 7 ngày
    await expect(page.getByRole('tab', { name: /Gầy - Tăng cân/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Vừa - Giữ cân/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Thừa cân \/ Béo phì - Giảm cân/i })).toBeVisible();
    await expect(page.getByText(/Lịch Tập Thể Dục 7 Ngày/i)).toBeVisible();

    // Bấm "Áp dụng thực đơn này" phải hiện thông báo nổi đúng ngay trong khung nhìn (không bị lệch lên đầu trang)
    const applySampleBtn = page.getByRole('button', { name: /^Áp dụng thực đơn này$/i });
    await applySampleBtn.scrollIntoViewIfNeeded();
    await applySampleBtn.click();
    const toast = page.getByRole('status').filter({ hasText: /Đã áp dụng/i });
    await expect(toast).toBeVisible();
    const toastBox = await toast.boundingBox();
    expect(toastBox && toastBox.y >= 40 && toastBox.y <= 180).toBeTruthy();
    await expect(toast.getByRole('button', { name: /Xem Thực Đơn/i })).toBeVisible();

    // Bấm "Gom đi chợ" phải hiện thông báo nổi và khóa nút (chỉ cho gom 1 lần cho bộ thực đơn đó)
    const bodyGuide = page.getByRole('region', { name: /Đề xuất bữa ăn và lịch tập chuẩn theo thể trạng/i });
    const shopSampleBtn = bodyGuide.getByRole('button', { name: /^Gom đi chợ$/i });
    await shopSampleBtn.click();
    await expect(page.getByRole('status').filter({ hasText: /Đã gom/i })).toBeVisible();
    const shoppedBtn = bodyGuide.getByRole('button', { name: /^Đã gom đi chợ$/i });
    await expect(shoppedBtn).toBeDisabled();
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

    // Kiểm tra 5 nút điều hướng đáy căn đều trái-phải và cân giữa trên-dưới (không bị đẩy lệch lên trên)
    const alignment = await mobileNav.evaluate((nav) => {
      const navRect = nav.getBoundingClientRect();
      const navMidY = navRect.top + navRect.height / 2;
      const buttons = Array.from(nav.querySelectorAll('button'));
      const iconTops = buttons.map((b) => b.querySelector('svg')?.getBoundingClientRect().top ?? 0);
      const labelBottoms = buttons.map((b) => b.querySelector('span:last-of-type')?.getBoundingClientRect().bottom ?? 0);
      const contentMids = iconTops.map((top, i) => (top + labelBottoms[i]) / 2);
      const widths = buttons.map((b) => b.getBoundingClientRect().width);
      return {
        count: buttons.length,
        maxIconSpread: Math.max(...iconTops) - Math.min(...iconTops),
        maxVerticalOffset: Math.max(...contentMids.map((m) => Math.abs(m - navMidY))),
        maxWidthSpread: Math.max(...widths) - Math.min(...widths),
      };
    });
    expect(alignment.count).toBe(5);
    expect(alignment.maxIconSpread).toBeLessThanOrEqual(1.5);
    expect(alignment.maxVerticalOffset).toBeLessThanOrEqual(2);
    expect(alignment.maxWidthSpread).toBeLessThanOrEqual(1.5);

    // Kiểm tra thanh phân trang di động hiện đủ số trang liền kề (không chỉ 1 số giữa) và không tràn ngang
    const pagerNav = page.getByRole('navigation', { name: /Phân trang danh sách món ăn/i });
    await pagerNav.scrollIntoViewIfNeeded();
    await expect(pagerNav).toBeVisible();
    await expect(pagerNav.getByRole('button', { name: '5', exact: true }).first()).toBeVisible();
    const jumpSelect = pagerNav.getByRole('combobox', { name: /Chọn nhanh trang/i }).first();
    await jumpSelect.click();
    await page.getByRole('option', { name: /^Trang 15\// }).click();
    await expect(pagerNav.getByRole('button', { name: '14', exact: true }).first()).toBeVisible();
    await expect(pagerNav.getByRole('button', { name: '15', exact: true }).first()).toHaveAttribute('aria-current', 'page');
    await expect(pagerNav.getByRole('button', { name: '16', exact: true }).first()).toBeVisible();
    await pagerNav.getByRole('button', { name: '16', exact: true }).first().click();
    await expect(pagerNav.getByRole('button', { name: '16', exact: true }).first()).toHaveAttribute('aria-current', 'page');
    const overflowAfterPage16 = await page.evaluate(
      () => Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    expect(overflowAfterPage16).toBe(0);
  });

  test('7. Settings text size only changes preview until Save, and Cancel restores without changing root font size', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Cài Đặt/i }).first().click();

    const dialog = page.getByRole('dialog', { name: /Cài Đặt/i });
    await expect(dialog).toBeVisible();

    const preview = dialog.getByText(/Xem trước: mâm cơm nhà ấm bụng/i);
    await expect(preview).toBeVisible();
    const cancelBtn = dialog.getByRole('button', { name: /^Hủy$/i });
    const saveBtn = dialog.getByRole('button', { name: /^Lưu$/i });
    await expect(cancelBtn).toBeDisabled();
    await expect(saveBtn).toBeDisabled();

    // Chọn "Rất lớn": chỉ đổi cỡ chữ phần xem trước (19px), hệ thống ngoài vẫn giữ 16px
    await dialog.getByRole('button', { name: /^Rất lớn$/i }).click();
    await expect.poll(() => preview.evaluate((el) => getComputedStyle(el).fontSize)).toBe('19px');
    await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe('16px');
    await expect(cancelBtn).toBeEnabled();
    await expect(saveBtn).toBeEnabled();

    // Bấm Hủy: trả xem trước về 16px, hệ thống vẫn 16px
    await cancelBtn.click();
    await expect.poll(() => preview.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
    await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe('16px');
    await expect(saveBtn).toBeDisabled();

    // Chọn lại "Rất lớn" và bấm Lưu: lúc này toàn hệ thống mới đổi sang 19px
    await dialog.getByRole('button', { name: /^Rất lớn$/i }).click();
    await saveBtn.click();
    await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe('19px');
    await expect(dialog.getByText(/Đã lưu và áp dụng cỡ chữ mới/i)).toBeVisible();
    await expect(saveBtn).toBeDisabled();
  });
});
