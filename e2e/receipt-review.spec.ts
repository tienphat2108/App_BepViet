import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('receipt review shows selected total, warns on mismatch without auto-editing prices, and avoids double counting', async ({ page }) => {
  await seedMemberSession(page);
  await page.goto('/#shopping');
  await page.getByRole('tab', { name: /Tủ lạnh/i }).click();
  await page.getByRole('button', { name: /Hóa đơn \/ Ảnh AI/ }).click();

  const textarea = page.locator('#pantry-receipt-text');
  const extractBtn = page.getByRole('button', { name: 'Tách nguyên liệu & giá' });

  // Sample 1: receipt with declared total, customer cash, and change
  await textarea.fill([
    'Thịt ba chỉ 500g 85.000đ',
    'Cà chua 1kg 25k',
    'Trứng gà 10 quả 35000',
    'Tổng cộng 145.000đ',
    'Tiền khách đưa 200.000đ',
    'Tiền thừa 55.000đ',
  ].join('\n'));
  await extractBtn.click();

  await expect(page.getByText('Nguyên liệu nhận diện (3/3)')).toBeVisible();
  await expect(page.getByText(/Tổng tiền đã chọn:\s*145\.000\s*đ/)).toBeVisible();
  await expect(page.getByText(/Tổng hóa đơn:\s*145\.000\s*đ/)).toBeVisible();
  await expect(page.getByText(/Khớp tổng hóa đơn/)).toBeVisible();

  // Uncheck row 3 -> mismatch warning shown, price NOT auto-edited
  const row3Checkbox = page.getByLabel(/Chọn dòng 3:/);
  const row3Price = page.getByLabel('Giá bằng đồng dòng 3');
  await row3Checkbox.uncheck();

  await expect(page.getByText(/Tổng tiền đã chọn:\s*110\.000\s*đ/)).toBeVisible();
  await expect(page.getByText(/Lệch tổng hóa đơn:.*-35\.000\s*đ/)).toBeVisible();
  await expect(row3Price).toHaveValue('35000');

  // Re-check and edit row 3 price -> mismatch reflects +5.000 đ without mutating back
  await row3Checkbox.check();
  await row3Price.fill('40000');
  await expect(page.getByText(/Tổng tiền đã chọn:\s*150\.000\s*đ/)).toBeVisible();
  await expect(page.getByText(/Lệch tổng hóa đơn:.*\+5\.000\s*đ/)).toBeVisible();
  await expect(row3Price).toHaveValue('40000');

  // Restore matching price and import -> only 145.000 đ logged (no double count)
  await row3Price.fill('35000');
  await expect(page.getByText(/Khớp tổng hóa đơn/)).toBeVisible();
  await page.getByRole('button', { name: 'Nhập 3 món vào Tủ lạnh' }).click();
  await expect(page.getByText(/Đã nhập 3 món vào Tủ Lạnh Ảo và ghi 145\.000\s*đ vào Sổ chi tiêu/)).toBeVisible();

  // Sample 2 & 3 preview without declared total -> no false mismatch warning
  await textarea.fill([
    'Gạo 1,5 kg 45.000đ',
    'Sữa 1 hộp 25,000đ',
    'Táo 1kg 40k',
    'Táo 1kg 40k',
  ].join('\n'));
  await extractBtn.click();
  await expect(page.getByText('Nguyên liệu nhận diện (4/4)')).toBeVisible();
  await expect(page.getByText(/Tổng tiền đã chọn:\s*150\.000\s*đ/)).toBeVisible();
  await expect(page.getByText(/Lệch tổng hóa đơn/)).toHaveCount(0);

  await textarea.fill([
    'Giò lụa 500g 60k',
    'Giò heo 1kg 90k',
    'Táo 1kg 40k',
    'Táo 2kg 80k',
  ].join('\n'));
  await extractBtn.click();
  await expect(page.getByText('Nguyên liệu nhận diện (4/4)')).toBeVisible();
  await expect(page.getByText(/Tổng tiền đã chọn:\s*270\.000\s*đ/)).toBeVisible();
  // G25: Editing source text invalidates old preview and blocks import; failed re-parse clears stale drafts completely
  await textarea.fill(['Gạo 1 kg 45k', 'Tổng cộng 45k'].join('\n'));
  await extractBtn.click();
  await expect(page.getByText(/Khớp tổng hóa đơn \(45\.000\s*đ\)/)).toBeVisible();
  const importOneBtn = page.getByRole('button', { name: 'Nhập 1 món vào Tủ lạnh' });
  await expect(importOneBtn).toBeEnabled();

  await textarea.fill('Tổng cộng 90k');
  await expect(page.getByText(/Khớp tổng hóa đơn/)).toHaveCount(0);
  await expect(page.getByText(/Nội dung hóa đơn đã thay đổi/)).toBeVisible();
  await expect(importOneBtn).toBeDisabled();

  await extractBtn.click();
  await expect(page.getByRole('alert')).toContainText('Chưa tách được nguyên liệu nào');
  await expect(page.getByText(/Khớp tổng hóa đơn/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Nhập \d+ món vào Tủ lạnh/ })).toHaveCount(0);
});
