import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { seedMemberSession } from './helpers/memberSession';

test('Private memory keeps photo and audio across reload without publishing', async ({ page }) => {
  const member = await seedMemberSession(page, { id: 'media-test', email: 'media@example.test' });
  await page.addInitScript(() => localStorage.setItem('bepviet_theme_v1', 'dark'));
  const writes: string[] = [];
  page.on('request', req => {
    if (req.method() === 'POST' && req.postData()?.includes('PrivateMediaTest')) writes.push(req.url());
  });
  await page.goto('/#profile');
  const tab = page.getByRole('tab', { name: /Tổng kết tháng/i });
  await tab.click();
  await page.getByRole('button', { name: 'Lưu ký ức mới' }).click();
  await page.getByLabel('Tiêu đề ký ức bếp').fill('PrivateMediaTest');
  const form = page.locator('form').filter({ has: page.getByLabel('Tiêu đề ký ức bếp') });
  await form.locator('input[accept*="image"]').setInputFiles({
    name: 'dish.webp', mimeType: 'image/webp', buffer: readFileSync('public/images/dishes/bo-luc-lac-xao-khoai-480w.webp'),
  });
  await expect(form.getByText(/Đã chọn ảnh/)).toBeVisible();
  await form.locator('input[accept*="audio"]').setInputFiles({
    name: 'sound.mp3', mimeType: 'audio/mpeg', buffer: readFileSync('public/sounds/csgo-case-tick.mp3'),
  });
  await expect(form.getByText(/Đã chọn ghi âm/)).toBeVisible();
  await form.getByRole('button', { name: 'Lưu ký ức riêng tư' }).click();
  const photo = page.getByRole('img', { name: 'PrivateMediaTest' });
  await expect(photo).toBeVisible();
  await page.reload();
  await tab.click();
  await expect(photo).toBeVisible();
  await photo.evaluate((img: HTMLImageElement) => img.decode());
  await expect(page.locator('article audio')).toHaveAttribute('src', /^data:audio\/mpeg;base64,/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => localStorage[k].includes('PrivateMediaTest')));
  expect(keys).toEqual(['bepviet_kitchen_memories_v1:' + member.id]);
  expect(writes).toEqual([]);
});
