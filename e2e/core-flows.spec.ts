import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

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
    await seedMemberSession(page);
    // Keep the built-in catalog independent of third-party RSS releases.
    await page.route('https://api.rss2json.com/v1/api.json?*', route =>
      route.fulfill({ json: { status: 'ok', items: [] } }));
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Đợi ảnh bìa hero và thẻ món đầu tiên nạp thành công (đưa thẻ vào vùng nhìn trước khi kiểm lazy-load)
    const heroImg = page.locator('img.hero-settle');
    await expect(heroImg).toBeVisible();
    await expect.poll(async () => heroImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    const firstCardImg = page.locator('article img').first();
    await firstCardImg.scrollIntoViewIfNeeded();
    await expect(firstCardImg).toBeVisible();
    await expect.poll(async () => firstCardImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    // Chờ khối Khám phá mẫu C (Tủ lạnh & Ngày vào bếp) hiển thị đầy đủ
    await expect(page.getByText(/Tủ lạnh của bạn/i)).toBeVisible();
    await expect(page.getByText(/ngày vào bếp tuần này/i)).toBeVisible();

    // Kiểm tra Command Palette (Ctrl+K): mở bằng phím tắt, lọc món và đóng bằng Escape
    await page.keyboard.press('Control+k');
    const cmdDialog = page.getByRole('dialog', { name: /Bảng tìm kiếm và điều hướng nhanh/i });
    await expect(cmdDialog).toBeVisible();
    await cmdDialog.getByRole('combobox').fill('pho');
    await expect(cmdDialog.getByRole('option', { name: /Phở/i }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cmdDialog).toBeHidden();

    // Kiểm tra Bản đồ & Hộ chiếu ẩm thực từ thanh điều hướng bên trái
    await page.getByRole('button', { name: /Bản đồ \d+ quốc gia|Bản đồ món/i }).first().click();
    const atlasDialog = page.getByRole('dialog', { name: /Bản đồ và Hộ chiếu ẩm thực thế giới/i });
    await expect(atlasDialog).toBeVisible();
    const description = atlasDialog.getByText(/công thức từ \d+ quốc gia/);
    const count = (await description.innerText()).match(/từ (\d+) quốc gia/)![1];
    expect(Number(count)).toBeGreaterThan(0);
    await expect(page.getByText(`Bản đồ ${count} quốc gia`, { exact: true })).toHaveCount(1);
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
    await handbookDialog.getByRole('tab', { name: /Cứu món & Thiết bị/i }).click();
    await expect(handbookDialog.getByText(/Chuyển đổi thiết bị nấu ăn/i)).toBeVisible();
    await handbookDialog.getByPlaceholder(/Tìm lỗi:/i).fill('mặn');
    await expect(handbookDialog.getByText(/Món bị quá mặn/i)).toBeVisible();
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
    await seedMemberSession(page);
    await page.goto('/');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'wakeLock', {
        value: {
          request: () => new Promise(resolve => {
            document.body.dataset.wake = 'pending';
            window.addEventListener('grant-lock', () => resolve({
              release: async () => { document.body.dataset.wake = 'released'; },
            }), { once: true });
          }),
        },
      });
    });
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
    await expect(page.locator('body')).toHaveAttribute('data-wake', 'pending');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Chế độ nấu ăn/i })).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('grant-lock')));
    await expect(page.locator('body')).toHaveAttribute('data-wake', 'released');

    // Đóng chế độ nấu & chi tiết món -> kiểm tra dải "Vừa xem gần đây" hiện món vừa mở
    await page.keyboard.press('Escape');
    const recentStrip = page.getByRole('region', { name: /Món vừa xem gần đây/i });
    await expect(recentStrip).toBeVisible();
    await expect(recentStrip.getByRole('button', { name: /Thịt Kho Tàu Nước Dừa/i })).toBeVisible();
  });

  test('3. Daily menu planner renders meals without raw code tokens and supports carry-over dinner to lunch', async ({ page }) => {
    await seedMemberSession(page);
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
    const step = page.getByRole('button', { name: 'Đánh dấu hoàn thành bước' }).first();
    await expect(step).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => {
      const box = await step.boundingBox();
      return box ? Math.min(box.width, box.height) : 0;
    }).toBeGreaterThanOrEqual(44);
    await step.click();
    await expect(step).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');

    // Chuyển sang chế độ Sơ chế cuối tuần / Cơm hộp 5 ngày (Mục 3)
    await page.getByRole('tab', { name: /Cơm hộp 5 ngày/i }).click();
    await expect(page.getByText(/Thời gian nấu gộp Chủ Nhật/i)).toBeVisible();
    await expect(page.getByText(/Ngăn mát/i).first()).toBeVisible();
    await expect(page.getByText(/Ngăn đông/i).first()).toBeVisible();
  });

  test('4. Shopping list adds item, switches By Aisle vs By Dish, and opens Virtual Fridge', async ({ page }) => {
    await seedMemberSession(page);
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
    await seedMemberSession(page);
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
    await seedMemberSession(page);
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

  test('8. Cooking Academy quiz opens practice dish, Cook Journal persists reminder, and Cooking Mode opens Dish Rescue', async ({ page }) => {
    await seedMemberSession(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // 1. Mở Học viện kỹ năng từ thanh điều hướng bên trái (T02 + G01)
    await page.getByRole('button', { name: /Học viện kỹ năng/i }).first().click();
    const academyDialog = page.getByRole('dialog', { name: /Học viện kỹ năng/i });
    await expect(academyDialog).toBeVisible();

    // Kiểm tra điều hướng bàn phím trên danh sách lộ trình dọc (ArrowDown -> lộ trình 2, ArrowUp -> lộ trình 1)
    const firstTab = academyDialog.locator('#academy-desktop-tab-0');
    const secondTab = academyDialog.locator('#academy-desktop-tab-1');
    await expect(secondTab).toHaveAttribute('aria-controls', 'academy-tabpanel');
    await firstTab.focus();
    await page.keyboard.press('ArrowDown');
    await expect(secondTab).toBeFocused();
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowUp');
    await expect(firstTab).toBeFocused();
    await expect(firstTab).toHaveAttribute('aria-selected', 'true');

    // Trả lời sai: không lộ "Giải thích:" trước khi thử lại; trả lời đúng bằng Enter -> giữ focus & Tab tới nút Thực hành
    const firstLesson = academyDialog.locator('article').first();
    await firstLesson.getByRole('button', { name: 'Ép chặt chồng lát khi thái', exact: true }).click();
    await expect(firstLesson.getByRole('status')).toContainText(/Chưa đúng/i);
    await expect(firstLesson.getByText(/Giải thích:/i)).toBeHidden();

    const correctOpt = firstLesson.getByRole('button', { name: 'Thái lát dày 2 mm rồi cắt sợi rộng 2 mm', exact: true });
    await correctOpt.focus();
    await page.keyboard.press('Enter');
    await expect(firstLesson.getByRole('status')).toContainText(/Đúng rồi! Đã hoàn thành bài/i);
    await expect(firstLesson.getByText(/Giải thích:/i)).toBeVisible();
    await expect(firstLesson.getByRole('status')).toBeFocused();

    // Nhấn Tab kế tiếp đi thẳng tới nút "Thực hành món này" của bài đang học
    const practiceBtn = firstLesson.getByRole('button', { name: /Thực hành món này/i }).first();
    await page.keyboard.press('Tab');
    await expect(practiceBtn).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(academyDialog).toBeHidden();

    const recipeDialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(recipeDialog).toBeVisible();
    await expect(recipeDialog.getByRole('button', { name: /Chấm 5 trên 5 sao/i })).toBeAttached();

    // 2. Ghi nhận lần nấu trong Nhật ký nấu ăn (T03)
    const journalSummary = recipeDialog.locator('summary', { hasText: /Nhật ký nấu ăn/i });
    await journalSummary.scrollIntoViewIfNeeded();
    await journalSummary.click();
    await recipeDialog.locator('input[name="rating"][value="5"]').check();
    await recipeDialog.getByLabel('Lần sau').fill('Giảm bớt nửa muỗng nước mắm lần sau');
    await recipeDialog.getByRole('button', { name: /Lưu lần nấu/i }).click();

    await expect(recipeDialog.getByText(/Lần trước bạn dặn/i)).toBeVisible();
    await expect(recipeDialog.getByText(/Giảm bớt nửa muỗng nước mắm lần sau/i).first()).toBeVisible();
    await expect(journalSummary).toContainText(/Mới thử/i);

    // 3. Mở Chế độ nấu ăn và kiểm tra Bác sĩ cứu món khẩn cấp (T01)
    await recipeDialog.getByRole('button', { name: /Bắt Đầu Nấu/i }).first().click();
    await page.getByRole('button', { name: /Bắt đầu Bước 1/i }).click();
    const rescueBtn = page.getByRole('button', { name: /^Cứu món$/i });
    await expect(rescueBtn).toBeVisible();
    await rescueBtn.click();
    await expect(rescueBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/Bác sĩ cứu món khẩn cấp/i)).toBeVisible();
    await expect(page.getByText(/Tránh làm:/i)).toBeVisible();
    await page.keyboard.press('Escape');

    // 4. Đóng chi tiết món và mở lại từ Học viện -> nhắc nhở Nhật ký vẫn hiển thị ngay đầu món
    await page.keyboard.press('Escape');
    await expect(recipeDialog).toBeHidden();
    await page.getByRole('button', { name: /Học viện kỹ năng/i }).first().click();
    await expect(academyDialog).toBeVisible();
    await academyDialog.locator('article').first().getByRole('button', { name: /Thực hành món này/i }).first().click();
    await expect(recipeDialog).toBeVisible();
    await expect(recipeDialog.getByText(/Lần trước bạn dặn\s*-\s*Giảm bớt nửa muỗng nước mắm lần sau/i)).toBeVisible();
    await journalSummary.click();
    const remove = recipeDialog.getByRole('button', { name: /^Xóa lần nấu/ });
    await remove.click();
    await recipeDialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(journalSummary).toContainText('Mới thử');
    await remove.click();
    await recipeDialog.getByRole('button', { name: 'Xác nhận xóa' }).click();
    await expect(journalSummary).toContainText('Chưa nấu');
    await expect(recipeDialog.getByText(/Lần trước bạn dặn/)).toHaveCount(0);
  });

  test('guest backup, reset, undo and restore isolate academy and journal data', async ({ page }) => {
    await page.goto('/');
    const progress = 'academy:v2:guest';
    const journal = 'cookJournal:["guest","pho"]';
    const other = 'academy:v2:other';
    const seed = {
      [progress]: '{"cut":2}',
      [other]: '{"taste":3}',
      [journal]: JSON.stringify([{ id: 'sample', recipeId: 'pho', rating: 5, servings: 2,
        cookedAt: '2026-12-22T00:00:00Z', tasteOutcome: 'balanced', nextTimeNote: 'Bớt muối' }]),
    };
    await page.evaluate(data => Object.entries(data).forEach(([k,v]) => localStorage.setItem(k,v)), seed);
    const settings = page.getByRole('dialog', { name: /Cài Đặt/i });
    const openData = async () => {
      await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
      await settings.getByText('Dữ liệu', { exact: true }).click();
    };
    const reset = async () => {
      await settings.getByText('Toàn bộ dữ liệu', { exact: true }).click();
      await settings.getByRole('button', { name: 'Xóa', exact: true }).click();
      expect(await page.evaluate(keys => keys.map(k => localStorage.getItem(k)), Object.keys(seed))).toEqual([null, seed[other], null]);
    };
    await openData();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      settings.getByRole('button', { name: 'Tải xuống tệp sao lưu' }).click(),
    ]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    const bundle = JSON.parse(buffer.toString());
    expect(bundle.data[other]).toBeUndefined();
    expect(bundle.data[progress]).toBe(seed[progress]);
    expect(bundle.data[journal]).toBe(seed[journal]);
    await reset();
    await Promise.all([page.waitForEvent('load'), settings.getByRole('button', { name: 'Hoàn tác' }).click()]);
    expect(await page.evaluate(keys => keys.map(k => localStorage.getItem(k)), Object.keys(seed))).toEqual(Object.values(seed));
    await openData();
    await reset();
    const otherTab = await page.context().newPage();
    await otherTab.goto('/manifest.webmanifest');
    await otherTab.evaluate(key => localStorage.setItem(key, '{"cut":3}'), progress);
    await expect(settings.getByRole('alert')).toContainText('tab khác');
    await expect(settings.getByRole('button', { name: 'Hoàn tác' })).toHaveCount(0);
    await otherTab.close();
    const input = settings.locator('input[type=file][accept*="json"]');
    bundle.data[other] = seed[other];
    await input.setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bundle)) });
    await expect(settings.getByText(/khác hồ sơ/)).toBeVisible();
    await input.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
    await settings.getByRole('button', { name: 'Khôi phục ngay' }).click();
    await expect(settings.getByText(/Đã khôi phục/)).toBeVisible();
    await page.reload();
    expect(await page.evaluate(keys => keys.map(k => localStorage.getItem(k)), [progress,journal,other]))
      .toEqual([seed[progress], seed[journal], seed[other]]);
  });

  test('round-2: A11y labels, EN menu/family display, accented receipt unit, and invalid shopping quantity guard', async ({ page }) => {
    await seedMemberSession(page, { name: 'Lan' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // 1. A11y: World Atlas search input
    await page.getByRole('button', { name: /Bản đồ \d+ quốc gia|Bản đồ món/i }).first().click();
    const atlasDialog = page.getByRole('dialog', { name: /Bản đồ và Hộ chiếu ẩm thực thế giới/i });
    await expect(atlasDialog.getByLabel(/Tìm theo tên quốc gia hoặc món ăn/i)).toBeVisible();
    await page.keyboard.press('Escape');

    // 2. Shopping invalid quantities (-2 kg, 0 g, 1/0 kg) + Pantry switch A11y + accented receipt unit
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Đi Chợ/i }).click();
    await page.getByLabel('Tên nguyên liệu').fill('Thịt ba chỉ');
    const qtyInput = page.getByLabel('Số lượng');
    const submitBtn = page.locator('form button[type="submit"]').first();
    for (const badQty of ['-2 kg', '0 g', '1/0 kg']) {
      await qtyInput.fill(badQty);
      await expect(submitBtn).toBeDisabled();
      await expect(page.getByRole('alert')).toContainText(/lớn hơn 0/i);
    }
    await qtyInput.fill('500 g');
    await expect(submitBtn).toBeEnabled();

    await page.getByRole('tab', { name: /Tủ lạnh/i }).first().click();
    await expect(page.getByRole('switch', { name: /Mặc định có sẵn gia vị cơ bản/i })).toBeVisible();
    await page.getByRole('button', { name: /Hóa đơn \/ Ảnh AI/i }).click();
    await page.getByRole('button', { name: /Dán hóa đơn \/ ghi chú/i }).click();
    await page.locator('#pantry-receipt-text').fill('Trứng gà 10 quả 35000');
    await page.getByRole('button', { name: /Tách nguyên liệu & giá/i }).click();
    await expect(page.getByText(/10 quả/i).first()).toBeVisible();
    await expect(page.getByText(/35\.000/i).first()).toBeVisible();

    // 3. Family inputs A11y + EN menu & family labels
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Thực Đơn/i }).click();
    await expect(page.getByLabel('Tên thành viên gia đình')).toBeVisible();
    await expect(page.getByLabel('Vai trò thành viên')).toBeVisible();

    await page.getByRole('button', { name: /^VI$/i }).first().click();
    await expect(page.getByText("Today's menu")).toBeVisible();
    await expect(page.getByText(/Breakfast \(\d+ kcal\)/)).toBeVisible();
    await expect(page.getByText(/Lunch \(\d+ kcal\)/)).toBeVisible();
    await expect(page.getByText(/Dinner \(\d+ kcal\)/)).toBeVisible();
    await expect(page.getByText("Lan's Kitchen")).toBeVisible();
    await expect(page.getByText('(Kitchen Host)')).toBeVisible();

    // 4. LoginView email/password A11y (guest sign-in page)
    await page.evaluate(() => {
      localStorage.removeItem('bepviet_auth_session_v1');
      localStorage.removeItem('bepviet_user_v1');
    });
    await page.goto('/');
    await page.getByRole('button', { name: /^Sign in$/i }).first().click();
    await expect(page.getByLabel('Email address', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  });

  test('round-2: guest backup excludes 6 private stores and background TheMealDB sync stops on tab switch', async ({ page }) => {
    let latestCalls = 0;
    let filterCalls = 0;
    await page.route('**/www.themealdb.com/**', async (route) => {
      const url = route.request().url();
      if (url.includes('latest.php')) latestCalls++;
      if (url.includes('filter.php')) {
        filterCalls++;
        return; // Giữ yêu cầu chờ cho đến khi ứng dụng hủy.
      }
      await route.fulfill({ json: { meals: url.includes('list.php') ? [{ strArea: 'Hungarian' }] : [] } });
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Seed dữ liệu 6 kho riêng thuộc tài khoản khác để kiểm chứng backup của khách không rò rỉ
    const privateKeys = [
      'bepviet_shopping_list_v1',
      'bepviet_pantry_v1',
      'bepviet_friends_v1',
      'bepviet_messages_v1',
      'bepviet_family_kitchen_v1',
      'bepviet_kitchen_finance_v1',
    ];
    await page.evaluate((keys) => {
      for (const k of keys) localStorage.setItem(k, JSON.stringify({ 'a@test.local': [] }));
    }, privateKeys);

    await expect.poll(() => filterCalls, { timeout: 10000 }).toBe(1);
    const cancelled = page.waitForEvent('requestfailed', {
      predicate: request => request.url().includes('filter.php'),
      timeout: 5000,
    });
    await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Cộng Đồng/i }).click();
    expect((await cancelled).failure()?.errorText).toContain('ABORTED');
    expect(latestCalls).toBe(1);

    // Xuất tệp sao lưu ở chế độ khách: không chứa bất kỳ khóa nào trong 6 kho riêng
    await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
    const settings = page.getByRole('dialog', { name: /Cài Đặt/i });
    await settings.getByText('Dữ liệu', { exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      settings.getByRole('button', { name: 'Tải xuống tệp sao lưu' }).click(),
    ]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    const bundle = JSON.parse(Buffer.concat(chunks).toString()) as { data: Record<string, string> };
    for (const k of privateKeys) {
      expect(bundle.data[k]).toBeUndefined();
    }
    expect(filterCalls).toBe(1);
  });

  test('round-3: World Food Atlas omits checkmark before VN, filters cooked dishes under Đã nấu, and syncs count', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Một món có lịch sử lặp, món còn lại chỉ có trong nhật ký.
    await page.evaluate(() => {
      const now = new Date().toISOString();
      const user = {
        id: 'user-member',
        name: 'Người Dùng',
        email: 'user@bepviet.vn',
        avatar: '',
        provider: 'email',
        streakDays: 1,
        xpPoints: 120,
        level: 2,
        role: 'user',
        favoriteRecipeIds: [],
        likedRecipeIds: [],
        sharedPosts: [],
        hiddenPostIds: [],
        createdRecipeIds: [],
        unlockedBadgeIds: [],
        claimedChallengeIds: [],
        recipeCollections: [],
        dishesCookedCount: 3,
        cookingHistory: [
          { id: 'c1', recipeId: 'thit-kho-tau', recipeTitle: 'Thịt Kho Tàu Nước Dừa', category: 'man', cookedAt: now, servings: 2, caloriesLogged: false },
          { id: 'c3', recipeId: 'thit-kho-tau', recipeTitle: 'Thịt Kho Tàu Nước Dừa', category: 'man', cookedAt: now, servings: 2, caloriesLogged: false },
        ],
        healthProfile: {
          gender: 'male',
          age: 28,
          weight: 65,
          height: 170,
          activityLevel: 'moderate',
          goal: 'maintain',
          targetDailyCalories: 2000,
          bmi: 22.5,
          bmr: 1600,
          tdee: 2000,
        },
      };
      const recipeId = 'canh-chua-ca-loc';
      localStorage.setItem('cookJournal:' + JSON.stringify([user.id, recipeId]), JSON.stringify([{
        id: 'c2', recipeId, cookedAt: now, servings: 2, rating: 5, tasteOutcome: 'balanced', nextTimeNote: '',
      }]));
      localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
      localStorage.setItem('bepviet_auth_session_v1', '1');
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Mở Bản đồ & Hộ chiếu ẩm thực thế giới
    await page.getByRole('button', { name: /Bản đồ món/i }).first().click();
    const atlasDialog = page.getByRole('dialog', { name: /Bản đồ và Hộ chiếu ẩm thực thế giới/i });
    await expect(atlasDialog).toBeVisible();

    // Hình 1: không có dấu tích ✓ trước tên Việt Nam trong dropdown Quốc gia
    const vnOptionAll = atlasDialog.locator('.atlas-picker option[value="VN"]');
    await expect(vnOptionAll).not.toContainText('✓');
    const allOptionText = (await vnOptionAll.textContent()) ?? '';
    const totalMatch = allOptionText.match(/\((\d+)\)/);
    expect(totalMatch).toBeTruthy();
    const totalVnDishes = Number(totalMatch![1]);
    expect(totalVnDishes).toBeGreaterThan(2);

    // Hình 2: bấm nút Đã nấu -> chỉ hiển thị đúng 2 món đã nấu của VN và cập nhật số món khớp thực tế
    const cookedFilterBtn = atlasDialog.getByRole('button', { name: /^Đã nấu$/i });
    await cookedFilterBtn.click();
    await expect(cookedFilterBtn).toHaveAttribute('aria-pressed', 'true');

    const visibleDishes = atlasDialog.locator('.atlas-dishes article');
    await expect(visibleDishes).toHaveCount(2);
    await expect(visibleDishes.filter({ hasText: 'Thịt Kho Tàu Nước Dừa' })).toHaveCount(1);
    await expect(visibleDishes.filter({ hasText: 'Canh Chua Cá Lóc' })).toHaveCount(1);
    for (const card of await visibleDishes.all()) {
      await expect(card.getByText('Đã nấu', { exact: true })).toBeVisible();
    }

    await expect(atlasDialog.locator('.atlas-picker option[value="VN"]')).toHaveText('Việt Nam (2)');
    await expect(atlasDialog.getByText(`2/${totalVnDishes} món đã nấu`, { exact: true })).toBeVisible();

    await visibleDishes.first().getByRole('button', { name: 'Chi tiết' }).click();
    await page.getByRole('button', { name: 'Gửi ảnh duyệt' }).click();
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
        window.addEventListener('grant-camera', () => {
          const stream = document.createElement('canvas').captureStream();
          const [track] = stream.getTracks();
          resolve(stream);
          queueMicrotask(() => { document.body.dataset.camera = track.readyState; });
        }, { once: true });
      });
    });
    await page.getByRole('button', { name: /Chụp Trực Tiếp/i }).click();
    await page.getByRole('button', { name: 'Đóng cửa sổ chụp ảnh' }).click();
    await expect(page.getByRole('dialog', { name: 'Xác nhận món ăn bằng ảnh' })).toBeHidden();
    await page.evaluate(() => window.dispatchEvent(new Event('grant-camera')));
    await expect(page.locator('body')).toHaveAttribute('data-camera', 'ended');
  });

  test('round-4: guest backup/reset isolated', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // 1) Guest backup excludes victim downloaded & private recipes; Guest full reset preserves victim credentials & messages
    await page.evaluate(() => {
      localStorage.setItem('bepviet_downloaded_recipes', JSON.stringify({ 'victim@bepviet.vn': ['thit-kho-tau'] }));
      localStorage.setItem('bepviet_custom_recipes_v1', JSON.stringify([{
        id: 'custom-secret-r4', title: 'Bí quyết riêng R4', isPrivate: true,
        author: { name: 'Victim', email: 'victim@bepviet.vn', avatar: '' },
        ingredients: [], steps: [],
      }]));
      localStorage.setItem('bepviet_local_credentials_v1', JSON.stringify({ 'victim@bepviet.vn': { salt: 's', hash: 'h' } }));
      localStorage.setItem('bepviet_messages_v1', JSON.stringify({ 'victim@bepviet.vn': [{ id: 'm1', senderKey: 'a', receiverKey: 'b', text: 'secret', createdAt: '2026-12-25' }] }));
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
    const settings = page.getByRole('dialog', { name: /Cài Đặt/i });
    await settings.getByText('Dữ liệu', { exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      settings.getByRole('button', { name: 'Tải xuống tệp sao lưu' }).click(),
    ]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    const bundle = JSON.parse(Buffer.concat(chunks).toString()) as { data: Record<string, string> };
    expect(bundle.data.bepviet_downloaded_recipes).toBeUndefined();
    expect(bundle.data.bepviet_custom_recipes_v1).toBeUndefined();

    await settings.locator('button.bg-rose-600').first().click();
    await settings.getByRole('button', { name: /^Xóa$/ }).click();
    const afterGuestReset = await page.evaluate(() => ({
      creds: localStorage.getItem('bepviet_local_credentials_v1'),
      msgs: localStorage.getItem('bepviet_messages_v1'),
    }));
    expect(afterGuestReset.creds).toContain('victim@bepviet.vn');
    expect(afterGuestReset.msgs).toContain('victim@bepviet.vn');
    await settings.getByRole('button', { name: /Đóng/i }).first().click();

  });

  test('round-4: empty recipe steps blocked, CaseOpening filter switch spins', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('bepviet_friends_v1', JSON.stringify({
        'user@bepviet.vn': { friends: [{ key: 'friend', name: 'Bạn' }], incoming: [], outgoing: [] },
      }));
      localStorage.setItem('bepviet_user_v1', JSON.stringify({
        id: 'user-member', name: 'Người Dùng', email: 'user@bepviet.vn', avatar: '', provider: 'email',
        streakDays: 1, xpPoints: 100, level: 2, role: 'user', favoriteRecipeIds: [], likedRecipeIds: [],
        sharedPosts: [], hiddenPostIds: [], createdRecipeIds: [], unlockedBadgeIds: [], claimedChallengeIds: [],
        recipeCollections: [], dishesCookedCount: 0, cookingHistory: [],
        healthProfile: { gender: 'male', age: 28, weight: 65, height: 170, activityLevel: 'moderate', goal: 'maintain', targetDailyCalories: 2000, bmi: 22.5, bmr: 1600, tdee: 2000 },
      }));
      localStorage.setItem('bepviet_auth_session_v1', '1');
    });
    await page.addInitScript(() => {
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'bepviet_friends_v1' && JSON.parse(value)['user@bepviet.vn']?.friends.length === 0) {
          sessionStorage.friendListCleared = 'yes';
        }
        save.call(this, key, value);
      };
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.friendListCleared)).toBeUndefined();

    // CaseOpeningModal does not freeze on "Chuẩn bị quay..." after Result -> switch filter pill
    await page.getByRole('button', { name: /Chọn ngẫu nhiên|Gợi ý món/i }).first().click();
    const caseDialog = page.getByRole('dialog');
    await expect(caseDialog).toBeVisible();
    await caseDialog.getByRole('button', { name: /Hiện ngay/i }).click();
    await expect(caseDialog.getByRole('button', { name: /Quay lại|Nấu ngay|Xem công thức/i }).first()).toBeVisible();
    await caseDialog.getByRole('button', { name: /Nhanh <= 30p/i }).click();
    await expect(caseDialog.getByRole('button', { name: /Hiện ngay|Quay lại|Nấu ngay/i }).first()).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Sổ Tay Công Thức/i }).first().click();
    await page.getByRole('button', { name: /Tạo Công Thức|Tạo món mới|Thêm công thức/i }).first().click();
    const createDialog = page.getByRole('dialog');
    await expect(createDialog).toBeVisible();
    const titleInput = createDialog.getByPlaceholder(/Cá Bống Kho Tiêu/);
    await page.evaluate(() => {
      const original = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).includes('themealdb.com/api/json/v1/1/search.php')) return original(url, init);
        document.body.dataset.photo = 'pending';
        return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => {
          document.body.dataset.photo = 'aborted';
          reject(new DOMException('Cancelled', 'AbortError'));
        }));
      };
    });
    await titleInput.fill('Spaghetti');
    await expect(page.locator('body')).toHaveAttribute('data-photo', 'pending');
    await titleInput.fill('A');
    await expect(page.locator('body')).toHaveAttribute('data-photo', 'aborted');
    await titleInput.fill('Món Không Bước');
    const stepBoxes = createDialog.locator('textarea:visible');
    const stepCount = await stepBoxes.count();
    for (let i = 0; i < stepCount; i++) await stepBoxes.nth(i).fill('');
    await createDialog.getByRole('button', { name: /Lưu công thức|Đăng công thức/i }).last().click();
    await expect(createDialog.getByRole('alert')).toContainText('ít nhất 1 bước');
    await page.keyboard.press('Escape');

  });

  test('round-4: water XP capped once per day', async ({ page }) => {
    await seedMemberSession(page);
    await page.goto('/');
    await page.getByRole('button', { name: /Dinh Dưỡng & Sức Khỏe/i }).first().click();
    const plusWater = page.getByRole('button', { name: /\+250 ml/i }).first();
    const minusWater = page.getByRole('button', { name: /Giảm 250 ml/i }).first();
    const readXP = () => page.evaluate(() => JSON.parse(localStorage.bepviet_user_v1).xpPoints);
    await expect(plusWater).toBeVisible();
    const before = await readXP();
    // The default member reaches the 1,800 ml target on the eighth glass.
    for (let i = 0; i < 8; i++) await plusWater.click();
    await expect.poll(readXP).toBe(before + 10);
    for (let i = 0; i < 3; i++) {
      await minusWater.click();
      await plusWater.click();
    }
    await expect(page.getByText('2.000 / 1.800 ml', { exact: true })).toBeVisible();
    expect(await readXP()).toBe(before + 10);
  });
});
