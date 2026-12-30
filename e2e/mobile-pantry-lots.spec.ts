import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

test('pantry splits expired alerts, keeps separate lots, validates quantities, and meets 44px touch targets', async ({ page }) => {
  await seedMemberSession(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#shopping');
  await page.getByRole('tab', { name: /Tủ lạnh/i }).click();

  const expiredDate = isoOffsetDays(-6);
  const freshDate = isoOffsetDays(10);

  const nameInput = page.getByLabel('Tên nguyên liệu');
  const qtyInput = page.getByLabel('Số lượng', { exact: true });
  const expiryInput = page.getByLabel('Ngày hết hạn');
  const addButton = page.getByRole('button', { name: '+ Thêm' });

  // 1. Add expired tomato lot and verify expired alert does not urge cooking it
  await nameInput.fill('Cà chua');
  await qtyInput.fill('500 g');
  await expiryInput.fill(expiredDate);
  await addButton.click();

  await expect(page.getByText(/1 món đã quá hạn\. Hãy kiểm tra và dọn bỏ/i)).toBeVisible();
  await expect(page.getByText(/Hãy ưu tiên nấu trước/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Quá hạn (1)', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Sắp hết hạn/ })).toHaveCount(0);

  // 2. Add fresh tomato lot and verify lots stay separate instead of merging into expired lot
  await nameInput.fill('Cà chua');
  await qtyInput.fill('1 kg');
  await expiryInput.fill(freshDate);
  await addButton.click();

  const tomatoQtyInputs = page.getByLabel('Số lượng Cà chua');
  await expect(tomatoQtyInputs).toHaveCount(2);
  await expect(tomatoQtyInputs.nth(0)).toHaveValue('500 g');
  await expect(tomatoQtyInputs.nth(1)).toHaveValue('1 kg');

  // 3. Verify touch targets >= 44x44px and zero horizontal overflow at 375px
  const actionButtons = [
    page.getByRole('button', { name: '-3d' }).first(),
    page.getByRole('button', { name: '+3d' }).first(),
    page.getByRole('button', { name: 'Mua bổ sung Cà chua' }).first(),
    page.getByRole('button', { name: 'Xóa Cà chua' }).first(),
  ];
  for (const btn of actionButtons) {
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // 4. Clearing expired removes only expired lot and preserves fresh 1 kg lot
  await page.getByRole('button', { name: 'Dọn đồ quá hạn (1)' }).click();
  await expect(tomatoQtyInputs).toHaveCount(1);
  await expect(tomatoQtyInputs.first()).toHaveValue('1 kg');

  // 5. Reject invalid quantities on manual add (0 kg, -5 kg)
  await nameInput.fill('Bắp cải');
  await qtyInput.fill('0 kg');
  await expect(addButton).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('Số lượng không hợp lệ');

  await qtyInput.fill('-5 kg');
  await expect(addButton).toBeDisabled();

  // 6. G26: Sequential keystrokes like "2/0" never overwrite stock mid-typing; blur & Escape restore prior valid value
  const freshQtyInput = tomatoQtyInputs.first();
  await freshQtyInput.click();
  await freshQtyInput.selectText();
  await freshQtyInput.pressSequentially('2/0');
  await freshQtyInput.blur();
  await expect(freshQtyInput).toHaveValue('1 kg');
  await expect(page.getByRole('alert').last()).toContainText('1 kg');

  await freshQtyInput.click();
  await freshQtyInput.selectText();
  await freshQtyInput.pressSequentially('9 kg');
  await freshQtyInput.press('Escape');
  await expect(freshQtyInput).toHaveValue('1 kg');

  // 7. Valid inline quantity edit persists on Enter/blur
  await freshQtyInput.click();
  await freshQtyInput.selectText();
  await freshQtyInput.pressSequentially('1.5 kg');
  await freshQtyInput.press('Enter');
  await expect(freshQtyInput).toHaveValue('1.5 kg');
});
