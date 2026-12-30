import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

test('importing a link requires an explicit preview and preserves the draft on failure', async ({ page, baseURL }) => {
  const url = 'https://www.budgetbytes.com/example/';
  let reads = 0;
  await page.route('**/*', route => route.request().url().startsWith(baseURL!) ? route.continue() : route.abort());
  await page.route('**/api/import-recipe-url', route => {
    expect(route.request().postDataJSON()).toEqual({ url });
    if (++reads === 1) return route.fulfill({ status: 422, json: { ok: false, error: 'Thiếu bước nấu' } });
    return route.fulfill({ json: { ok: true, recipe: {
      '@type': 'Recipe', name: 'Canh bí thử', recipeYield: 'Makes 12', recipeIngredient: ['200g bí'], recipeInstructions: ['Rửa bí.', 'Nấu canh.'],
    } } });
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
  await title.fill('Bản nháp');
  const servings = dialog.getByLabel('Số người');
  await servings.fill('3');
  const calories = dialog.getByLabel('Calo (kcal)');
  await calories.fill('246');
  await dialog.getByRole('button', { name: 'Nhập từ văn bản hoặc liên kết' }).click();
  await dialog.getByLabel('Văn bản hoặc liên kết công thức').fill(url);
  expect(reads).toBe(0);
  const read = dialog.getByRole('button', { name: 'Đọc liên kết' });
  await read.click();
  await expect(dialog.getByRole('alert')).toHaveText('Thiếu bước nấu');
  await read.click();
  await expect(dialog.getByRole('status')).toContainText('Canh bí thử');
  await expect(dialog.getByRole('status')).toContainText('Makes 12');
  await expect(dialog.getByRole('status')).not.toContainText(/\d+ (kcal|phút)/);
  await expect(title).toHaveValue('Bản nháp');
  await dialog.getByRole('button', { name: 'Điền vào biểu mẫu' }).click();
  await expect(title).toHaveValue('Canh bí thử');
  await expect(servings).toHaveValue('3');
  await expect(calories).toHaveValue('246');
  await expect(dialog.getByRole('button', { name: /Riêng Tư/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByText(/1 nguyên liệu và 2 bước nấu/)).toBeVisible();
  expect(reads).toBe(2);
});

test('URL import handles 403 blocked sites with paste-text recovery, previews real JSON-LD with image, and fits 320px mobile', async ({ page, baseURL }) => {
  const blockedUrl = 'https://www.budgetbytes.com/vegetable-fried-rice/';
  const realUrl = 'https://www.bbcgoodfood.com/recipes/egg-fried-rice';
  const dishPhoto = 'https://images.production.immediate.co.uk/volatile/sites/30/2020/08/egg-fried-rice.jpg';

  await page.route('**/*', route => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith(baseURL!)) return route.continue();
    if (reqUrl === dishPhoto) return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
    return route.abort();
  });

  await page.route('**/api/import-recipe-url', route => {
    const payload = route.request().postDataJSON() as { url?: string };
    if (payload.url === blockedUrl) {
      return route.fulfill({
        status: 422,
        json: {
          ok: false,
          code: 'blocked',
          error: 'Trang nguồn đang chặn đọc tự động (403). Hãy sao chép công thức và dán trực tiếp vào ô trên.',
        },
      });
    }
    return route.fulfill({
      status: 200,
      json: {
        ok: true,
        recipe: {
          '@type': 'Recipe',
          name: 'Easy egg-fried rice',
          description: 'Quick classic egg-fried rice with peas and soy sauce.',
          recipeYield: '4',
          prepTime: 'PT10M',
          cookTime: 'PT10M',
          nutrition: { calories: '387 calories' },
          image: dishPhoto,
          recipeIngredient: ['250g long grain rice', '3 tbsp vegetable oil', '2 eggs'],
          recipeInstructions: ['Cook the rice and let it steam-dry.', 'Stir-fry eggs and rice for 5 minutes.'],
        },
      },
    });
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
  await title.fill('Cơm rang đang viết dở');

  await dialog.getByRole('button', { name: 'Nhập từ văn bản hoặc liên kết' }).click();
  const input = dialog.getByLabel('Văn bản hoặc liên kết công thức');

  // 1. Blocked 403 site: clear message + >= 44px paste-text switch button, draft preserved.
  await input.fill(blockedUrl);
  await dialog.getByRole('button', { name: 'Đọc liên kết' }).click();
  await expect(dialog.getByRole('alert')).toContainText('chặn đọc tự động');
  const switchBtn = dialog.getByRole('button', { name: 'Xóa liên kết để dán văn bản' });
  await expect(switchBtn).toBeVisible();
  expect((await switchBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expect(title).toHaveValue('Cơm rang đang viết dở');

  await switchBtn.click();
  await expect(input).toHaveValue('');

  // 2. Supported real-site JSON-LD payload with photo, timing, and calories.
  await input.fill(realUrl);
  await dialog.getByRole('button', { name: 'Đọc liên kết' }).click();
  const status = dialog.getByRole('status');
  await expect(status).toContainText('Easy egg-fried rice');
  await expect(status).toContainText('387 kcal');
  await expect(status).toContainText('Chuẩn bị 10 phút · Nấu 10 phút');
  await expect(status.locator('img')).toHaveAttribute('src', dishPhoto);

  // 3. Check 320px mobile layout has zero horizontal overflow inside viewport.
  await page.setViewportSize({ width: 320, height: 720 });
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);

  await dialog.getByRole('button', { name: 'Điền vào biểu mẫu' }).click();
  await expect(title).toHaveValue('Easy egg-fried rice');
  await expect(dialog.getByText(/3 nguyên liệu và 2 bước nấu/)).toBeVisible();
});
