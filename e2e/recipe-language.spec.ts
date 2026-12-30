import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('daily import and bundled recipes switch between Vietnamese and English', async ({ page }) => {
  await seedMemberSession(page);
  const fresh = {
    idMeal: '99991', strMeal: 'Tomato Salad', strCategory: 'Side', strArea: 'British',
    strMealThumb: 'https://www.themealdb.com/images/media/meals/qa-salad.jpg',
    strIngredient1: 'Cherry tomatoes, halved', strMeasure1: '250g',
    strIngredient2: 'Feta cheese, crumbled', strMeasure2: '50g',
    strInstructions: 'Mix well.\nChill before serving.',
  };
  const pending = {
    ...fresh, idMeal: '99992', strMeal: 'Marigold Salad',
    strMealThumb: 'https://www.themealdb.com/images/media/meals/qa-pending.jpg',
    strInstructions: 'Emulsify thoroughly with marigold petals.',
  };
  await page.route('https://api.rss2json.com/**', route => route.fulfill({ json: { status: 'ok', items: [] } }));
  await page.route('https://raw.githubusercontent.com/**', route => route.fulfill({ json: [] }));
  await page.route('https://www.themealdb.com/api/**', route => route.fulfill({
    json: { meals: route.request().url().endsWith('/latest.php') ? [fresh, pending] : [] },
  }));
  await page.goto('/');
  const search = page.locator('#discover-recipe-search');
  const modal = page.getByRole('dialog');
  const open = async (query: string, title: RegExp) => {
    await search.fill(query);
    await page.locator('article h3').filter({ hasText: title }).first().click();
    await expect(modal).toBeVisible();
  };
  await open('couscous', /Couscous Kiểu Maroc/i);
  await expect(modal).toContainText('Cà chua bi bổ đôi');
  await expect(modal).toContainText('Phô mai feta bóp vụn');
  await expect(modal).toContainText('Nguồn không ghi định lượng');
  await expect(modal).not.toContainText(/1\/3 phần|Đã điều chỉnh/);
  await modal.getByRole('button', { name: 'Tăng số người ăn' }).click();
  await expect(modal).not.toContainText(/1\/2 phần|Đã điều chỉnh/);
  await expect(modal).not.toContainText(/halved|crumbled|Chill before/i);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bepviet_world_recipes_v1'))).toContain('world-99992');
  await open('tomato salad', /^Salad Cà Chua$/i);
  await expect(modal).toContainText('Để lạnh trước khi dùng.');
  await page.keyboard.press('Escape');
  await search.fill('marigold');
  await expect(page.locator('article h3')).toHaveCount(0);
  await page.getByRole('button', { name: /^VI$/ }).first().click();
  await open('marigold', /Marigold Salad/);
  await expect(modal).toContainText(pending.strInstructions);
  await page.keyboard.press('Escape');
  await open('couscous', /Moroccan Couscous Salad/i);
  await expect(modal).toContainText('Cherry tomatoes, halved');
  await expect(modal).toContainText('Chill before serving.');
  await expect(modal).toContainText('quantity not specified');
  await page.keyboard.press('Escape');
  await open('piernik', /Piernik/i);
  await expect(modal.getByText('Poland', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^EN$/ }).first().click();
  await open('bánh gừng mật ong', /Bánh Gừng Mật Ong/i);
  await expect(modal).toContainText('Mật ong trong');
  await expect(modal.getByText('Ba Lan', { exact: true })).toBeVisible();
  await expect(modal).not.toContainText(/clear mật ong/i);
});
