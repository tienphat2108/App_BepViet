import { expect, test } from '@playwright/test';
import { buildRecipeFromMeal } from '../src/services/dishSync';
import { seedMemberSession } from './helpers/memberSession';

test('Eton Mess stays responsive through serving changes, cooking and reopening', async ({ page }) => {
  await seedMemberSession(page);
  const recipe = buildRecipeFromMeal({
    idMeal: '52791', strMeal: 'Eton Mess', strCategory: 'Dessert', strArea: 'British',
    strMealThumb: 'https://www.themealdb.com/images/media/meals/uuxwvq1483907861.jpg',
    strIngredient1: 'strawberries', strMeasure1: '500g',
    strIngredient2: 'double cream', strMeasure2: '400ml',
    strIngredient3: 'meringue nests', strMeasure3: '3 x 7.5cm',
    strIngredient4: 'ginger cordial', strMeasure4: '1 tbsp',
    strIngredient5: 'Mint', strMeasure5: 'sprigs of fresh',
    strInstructions: 'Blend the strawberries. Fold in the cream and crushed meringue. Garnish with mint.',
  });
  expect(recipe).toBeTruthy();
  await page.addInitScript(dish => {
    localStorage.setItem('bepviet_world_recipes_v1', JSON.stringify([dish]));
  }, recipe);
  await page.goto('/');
  await page.locator('#discover-recipe-search').fill('Eton Mess');
  await page.locator('article h3').filter({ hasText: 'Eton Mess' }).first().click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Eton Mess' });
  const servings = dialog.getByText(/^\d+ người$/);
  const initial = parseInt(await servings.innerText(), 10);
  await dialog.getByRole('button', { name: 'Tăng số người ăn' }).click();
  await expect(servings).toHaveText(`${initial + 1} người`);
  await dialog.getByRole('button', { name: /Bắt đầu nấu/i }).first().click();
  await page.getByRole('button', { name: 'Đóng chế độ nấu' }).click();
  await page.getByRole('region', { name: /Món vừa xem gần đây/i })
    .getByRole('button', { name: /Eton Mess/i }).click();
  await dialog.getByRole('button', { name: 'Đóng công thức' }).click();
  await expect(dialog).toHaveCount(0);
});
