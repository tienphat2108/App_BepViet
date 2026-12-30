import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G17 - Kitchen handbook validation, keyboard tabs, mobile targets & timer guard', () => {
  test.beforeEach(async ({ page }) => {
    await seedMemberSession(page);
  });
  test('Hides invalid conversion results, allows 0 and negative temps, supports arrow tabs, and blocks double-click duplicate timers', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Sổ tay quy đổi/i }).first().click();

    const dialog = page.getByRole('dialog', { name: /Sổ tay mẹo bếp/i });
    await expect(dialog).toBeVisible();

    const amountInput = dialog.getByLabel(/Số lượng/i);
    const tempInput = dialog.getByLabel(/Giá trị nhiệt độ/i);
    await page.setViewportSize({ width: 320, height: 568 });
    expect((await amountInput.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    // 1. Số âm & 1e308 phải ẩn kết quả và hiện cảnh báo lỗi
    await amountInput.fill('-2');
    await expect(dialog.getByText(/Kết quả quy đổi/i)).toHaveCount(0);
    await expect(dialog.getByRole('alert').first()).toBeVisible();

    await amountInput.fill('1e308');
    await expect(dialog.getByText(/∞/)).toHaveCount(0);
    await expect(dialog.getByText(/Kết quả quy đổi/i)).toHaveCount(0);
    await expect(dialog.getByRole('alert').first()).toBeVisible();

    // 2. Giá trị 0 hợp lệ vẫn hiển thị 0 g
    await amountInput.fill('0');
    await expect(dialog.getByText(/Kết quả quy đổi/i)).toBeVisible();
    await expect(dialog.getByText(/^0 g$/)).toBeVisible();

    // 3. Xóa nhiệt độ sau khi chọn °F không hiện -18°C hay 80°C mà hiện lỗi
    await dialog.getByRole('button', { name: '°F', exact: true }).click();
    await tempInput.fill('');
    await expect(dialog.getByText('-18°C')).toHaveCount(0);
    await expect(dialog.getByText('~80°C')).toHaveCount(0);
    await expect(dialog.getByRole('alert').first()).toBeVisible();

    // 4. Nhiệt độ âm hợp lệ (-10°C -> 14°F)
    await dialog.getByRole('button', { name: '°C', exact: true }).click();
    await tempInput.fill('-10');
    await expect(dialog.getByText('-10°C')).toBeVisible();
    await expect(dialog.getByText('14°F')).toBeVisible();

    // 5. Điều hướng tab bằng bàn phím (ArrowRight, End, Home)
    const tabs = dialog.getByRole('tab');
    await tabs.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('End');
    await expect(tabs.nth(3)).toBeFocused();
    await expect(tabs.nth(3)).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('Home');
    await expect(tabs.first()).toBeFocused();
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');

    // 6. Chống bấm đúp hẹn giờ nhanh
    await page.keyboard.press('ArrowRight');
    const firstTimerBtn = dialog.getByRole('button', { name: /Bấm giờ ngay/i }).first();
    await firstTimerBtn.click();
    await expect(dialog.getByRole('button', { name: /Đã bấm giờ/i }).first()).toBeDisabled();

    const storedTimers = await page.evaluate(() => {
      const raw = localStorage.getItem('bepviet_kitchen_timers_v1');
      return raw ? JSON.parse(raw) : [];
    });
    expect(Array.isArray(storedTimers) ? storedTimers.length : 0).toBe(1);

    // 7. Bộ chuyển đổi thiết bị: xóa trống thời gian hiện cảnh báo lỗi thay vì ép thành 0 -> 3 phút
    await tabs.nth(2).click();
    const applianceMins = dialog.getByLabel(/Thời gian gốc/i);
    await applianceMins.fill('');
    await expect(dialog.getByRole('alert').first()).toBeVisible();
    await applianceMins.fill('30');
    await expect(dialog.getByRole('button', { name: /Bấm giờ này/i })).toBeVisible();

    // 8. Vùng chạm mobile >= 44px tại 320px
    await tabs.nth(1).click();
    await page.setViewportSize({ width: 320, height: 568 });
    const tabBox = await tabs.nth(1).boundingBox();
    expect(tabBox && tabBox.height >= 44).toBe(true);
    const secondTimerBox = await dialog.getByRole('button', { name: /Bấm giờ ngay/i }).first().boundingBox();
    expect(secondTimerBox && secondTimerBox.height >= 44).toBe(true);
  });

  test('Locks Shopping page background scroll on backdrop wheel while keeping handbook panel scrollable', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');

    const sidebar = page.getByRole('complementary', { name: /Điều hướng thanh bên/i });
    await sidebar.getByRole('button', { name: /Đi Chợ/i }).click();
    await page.waitForFunction(() => document.documentElement.scrollHeight > window.innerHeight + 120);

    await sidebar.getByRole('button', { name: /Sổ tay quy đổi/i }).click();
    const dialog = page.getByRole('dialog', { name: /Sổ tay mẹo bếp/i });
    await expect(dialog).toBeVisible();

    // Đưa chuột ra vùng tối bên ngoài bảng rồi cuộn xuống: trang Đi Chợ phía sau không được nhúc nhích
    const hitBackdrop = await page.evaluate(() => {
      const el = document.elementFromPoint(420, 360);
      return el?.getAttribute('role') === 'dialog';
    });
    expect(hitBackdrop).toBe(true);

    await page.mouse.move(420, 360);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // Bên trong bảng vẫn cuộn mượt và cuộn kịch đáy cũng không lan ra trang nền
    await dialog.getByRole('tab', { name: /Bảng bấm giờ nhanh/i }).click();
    const panel = dialog.getByRole('tabpanel');
    const panelBox = await panel.boundingBox();
    expect(panelBox).not.toBeNull();
    await page.mouse.move(panelBox!.x + panelBox!.width / 2, panelBox!.y + panelBox!.height / 2);
    await page.mouse.wheel(0, 320);
    await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

    await page.mouse.wheel(0, 4000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // Đóng bảng xong, trang Đi Chợ cuộn lại bình thường
    await dialog.getByRole('button', { name: /Đóng sổ tay mẹo bếp/i }).click();
    await expect(dialog).toBeHidden();
    await page.mouse.move(500, 360);
    await page.mouse.wheel(0, 350);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });
});
