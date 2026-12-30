import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';

test.skip(process.env.BEPVIET_LIVE_IMPORT !== '1', 'Requires the public recipe site');

test('live egg fried rice preview respects servings and privacy', async ({ page, baseURL }) => {
  const url = 'https://thewoksoflife.com/egg-fried-rice/';
  await page.route('**/*', route => route.request().url().startsWith(baseURL!) ? route.continue() : route.abort());
  await page.addInitScript(user => {
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
  }, { ...INITIAL_USER, id: 'user-member', name: 'Test', email: 'user@bepviet.vn', role: 'user' });
  await page.goto('/');
  await page.getByRole('button', { name: /Sổ Tay Công Thức/i }).first().click();
  await page.getByRole('button', { name: /Tạo Công Thức|Tạo món mới|Thêm công thức/i }).first().click();
  const dialog = page.getByRole('dialog');
  const title = dialog.getByPlaceholder(/Cá Bống Kho Tiêu/);
  await title.fill('Bản nháp');
  await dialog.getByRole('button', { name: 'Nhập từ văn bản hoặc liên kết' }).click();
  await dialog.getByLabel('Văn bản hoặc liên kết công thức').fill(url);
  const servings = dialog.getByLabel('Số người');
  await servings.fill('3');
  const read = dialog.getByRole('button', { name: 'Đọc liên kết' });
  await read.click();
  await expect(dialog.getByRole('status')).toContainText(/egg fried rice/i, { timeout: 15000 });
  await expect(title).toHaveValue('Bản nháp');
  await dialog.getByRole('button', { name: 'Điền vào biểu mẫu' }).click();
  await expect(title).toHaveValue(/egg fried rice/i);
  await expect(servings).toHaveValue('6');
  await expect(dialog.getByRole('button', { name: /Riêng Tư/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByText(/12 nguyên liệu và 6 bước nấu/)).toBeVisible();
});
