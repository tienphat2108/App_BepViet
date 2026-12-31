import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';

test('bulk image download can be cancelled and retried without clearing other accounts', async ({ page }) => {
  const other = { 'other@example.test': ['other-dish'], 'user@bepviet.vn': ['saved-dish'] };
  const key = 'bepviet_downloaded_recipes';
  await page.addInitScript(({ user, key, other }) => {
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
    localStorage.setItem(key, JSON.stringify(other));
  }, { user: { ...INITIAL_USER, id: 'user-member', email: 'user@bepviet.vn', role: 'user' }, key, other });
  await page.goto('/');
  await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
  const settings = page.getByRole('dialog', { name: /Cài Đặt/i });
  await settings.getByText('Dữ liệu', { exact: true }).click();
  const start = settings.getByRole('button', { name: 'Tải tất cả' });
  const clear = settings.getByRole('button', { name: 'Xóa ảnh đã lưu' });
  await expect(start).toBeVisible();
  await settings.getByRole('button', { name: 'Cập nhật dung lượng' }).click();
  await expect(settings.getByText(/Ước tính toàn bộ trang/)).toBeVisible();
  // Hold the cache read to exercise cancellation without downloading the full catalog.
  await page.evaluate(() => {
    const keys = CacheStorage.prototype.keys;
    CacheStorage.prototype.keys = async function () {
      await new Promise(resolve => window.addEventListener('release-cache', resolve, { once: true }));
      return keys.call(this);
    };
    window.addEventListener('release-cache', () => { CacheStorage.prototype.keys = keys; }, { once: true });
  });
  await clear.click();
  await start.click();
  await expect(clear).toBeDisabled();
  await expect(settings.getByRole('button', { name: 'Xác nhận xóa' })).toHaveCount(0);
  await settings.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('release-cache')));
  await expect(start).toBeEnabled();
  await expect(clear).toBeEnabled();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).toEqual(other);
  // A retry with Cache Storage blocked must not mark any new recipe as saved.
  await page.evaluate(() => {
    CacheStorage.prototype.open = async () => { throw new DOMException('Blocked', 'SecurityError'); };
  });
  await start.click();
  await expect(settings.getByText(/Đã lưu 0 ảnh, \d+ ảnh lỗi/)).toBeVisible();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).toEqual(other);
});
