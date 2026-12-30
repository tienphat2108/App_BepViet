import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';

test.skip(process.env.BEPVIET_LIVE_IMAGES !== '1', 'Requires the public WordPress site');

test('the recipe editor reads real WordPress results and displays a photo without a CORS redirect', async ({ page, baseURL }) => {
  const corsErrors: string[] = [];
  page.on('console', message => {
    if (/CORS policy/i.test(message.text())) corsErrors.push(message.text());
  });
  // Isolate this provider so another source cannot fill the four slots first.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL || url.hostname === 'vickypham.com' || url.hostname.endsWith('.wp.com')) {
      return route.continue();
    }
    return route.fulfill({ json: [] });
  });
  await page.addInitScript(user => {
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
  }, { ...INITIAL_USER, id: 'user-member', name: 'Test', email: 'user@bepviet.vn', role: 'user' });
  await page.goto('/');
  await page.getByRole('button', { name: /Sổ Tay Công Thức/i }).first().click();
  await page.getByRole('button', { name: /Tạo Công Thức|Tạo món mới|Thêm công thức/i }).first().click();
  const dialog = page.getByRole('dialog');
  const title = dialog.getByPlaceholder(/Cá Bống Kho Tiêu/);
  for (const query of ['user', 'fried rice']) {
    const result = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.hostname === 'vickypham.com' && url.pathname === '/wp-json/wp/v2/posts' && url.searchParams.get('search') === query;
    }, { timeout: 10000 });
    await title.fill(query);
    const response = await result;
    expect(response.status()).toBe(200);
    expect(response.request().redirectedFrom()).toBeNull();
    expect(Array.isArray(await response.json())).toBe(true);
  }
  const photo = dialog.locator('button[title$="(wordpress)"] img').first();
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(photo).toHaveAttribute('src', /^https:\/\/(?:[^/]+\.wp\.com\/)?vickypham\.com\//);
  expect(corsErrors).toEqual([]);
});
