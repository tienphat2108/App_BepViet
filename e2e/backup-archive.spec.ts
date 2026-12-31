import { expect, test } from '@playwright/test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { seedMemberSession } from './helpers/memberSession';

test('large world backup survives a reload through IndexedDB', async ({ page }) => {
  await seedMemberSession(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Cài đặt/i }).first().click();
  const dialog = page.getByRole('dialog', { name: /Cài đặt/i });
  await dialog.getByText('Dữ liệu', { exact: true }).click();
  const recipe = { ...INITIAL_RECIPES[0], id: 'world-backup-archive-test', title: 'Cơm thử kho ngoại tuyến',
    descriptionEn: 'x'.repeat(2_000_001), isPrivate: false, isCustom: false };
  const data = { bepviet_world_recipes_v1: JSON.stringify([recipe]) };
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'archive.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'bepviet', version: 1, exportedAt: new Date().toISOString(), data })),
  });
  await dialog.getByRole('button', { name: 'Khôi phục ngay' }).click();
  await expect(dialog.getByText(/Đã khôi phục 1 mục/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.bepviet_world_recipes_v1)).toBe('"indexedDB"');
  await page.reload();
  await page.locator('#discover-recipe-search').fill(recipe.title);
  await expect(page.locator('article').filter({ hasText: recipe.title }).first()).toBeVisible();
});
