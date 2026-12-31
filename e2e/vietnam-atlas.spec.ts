import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('Vietnam atlas narrows dishes by region, resets on search and opens the selected recipe', async ({ page }) => {
  await seedMemberSession(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Bản đồ món/i }).first().click();
  const dialog = page.getByRole('dialog', { name: /Hộ chiếu ẩm thực/i });
  const map = dialog.getByRole('region', { name: 'Bản đồ ẩm thực Việt Nam' });
  const central = map.getByRole('button', { name: /Miền Trung/ });
  const dishes = dialog.locator('.atlas-dishes article');
  await expect(central).toBeVisible();
  await expect(map.locator('svg[viewBox="0 0 60 136"]')).toHaveCount(0);
  const total = await dishes.count();
  await central.click();
  await expect(central).toHaveAttribute('aria-pressed', 'true');
  await expect(dishes.filter({ hasText: /Bún Bò Huế Chả Cua/i })).toHaveCount(1);
  for (const title of [
    'Mì Quảng Tôm Thịt',
    'Bánh Bèo Chén Huế',
    'Bánh Bột Lọc Trần Tôm Thịt',
    'Cao Lầu Hội An',
    'Cơm Hến Huế',
    'Nem Lụi Bọc Sả Nướng',
    'Bánh Nậm Xứ Huế',
  ]) {
    const image = dishes.filter({ hasText: title }).locator('img');
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(el => el instanceof HTMLImageElement ? el.naturalWidth : 0)).toBeGreaterThan(0);
    await expect(image).toHaveAttribute('src', /vn-central-.*webp/);
  }
  expect(await dishes.count()).toBeLessThan(total);
  await expect(central).toContainText('0/' + await dishes.count());
  await central.click();
  await expect(dishes).toHaveCount(total);
  await map.getByRole('button', { name: /Miền Bắc/ }).click();
  const search = dialog.getByRole('textbox');
  await search.fill('Pháp');
  await expect(map).toHaveCount(0);
  await search.fill('bun bo hue cha cua');
  await expect(central).toHaveAttribute('aria-pressed', 'false');
  await expect(dishes).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await central.click();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dishes.getByRole('button', { name: 'Chi tiết' }).click();
  await expect(page.getByRole('dialog', { name: /Chi tiết công thức/i })).toContainText(/Bún Bò Huế Chả Cua/i);
});
