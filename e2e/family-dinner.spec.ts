import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('A family can choose a dinner mood, switch dishes and recover from an empty pantry', async ({ page }) => {
  await seedMemberSession(page);
  await page.addInitScript(() => {
    const user = JSON.parse(localStorage.bepviet_user_v1);
    user.dietaryProfile = { householdSize: 3, regionPreference: 'nam', monthlyBudgetVnd: 4500000,
      dietGoal: 'balanced', excludedAllergens: ['seafood'], dislikedIngredients: ['offal'], kitchenAppliances: ['no_oven'] };
    localStorage.bepviet_user_v1 = JSON.stringify(user);
  });
  await page.goto('/');
  const group = page.getByRole('group', { name: 'Hôm nay tôi…' });
  const hero = page.locator('img.hero-settle');
  await expect(hero).toBeVisible();
  const section = page.locator('section').filter({ has: group }).last();
  await expect(section.getByText('Ngân sách tháng còn 4.500.000đ')).toBeVisible();
  await expect(section.getByText(/3 người · ~/)).toBeVisible();
  const original = await hero.getAttribute('alt');
  for (const label of ['Hôm nay tôi mệt', 'Cuối tháng rồi', 'Trời mưa', 'Có khách', 'Nhớ cơm nhà', 'Chỉ có 15 phút']) {
    const button = group.getByRole('button', { name: label });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(hero).toBeVisible();
    if (label === 'Có khách') await expect(section.getByText(/4 người · ~/)).toBeVisible();
    await expect(hero).not.toHaveAttribute('alt', /\b(tôm|cua|cá|mực)\s/iu);
  }
  await expect(section.getByText(/^(?:[1-9]|1[0-5]) phút · 3 người/)).toBeVisible();
  await expect(section.getByRole('status')).toContainText('Cả sơ chế và nấu trong 15 phút');
  const first = await hero.getAttribute('alt');
  await page.getByRole('button', { name: 'Đổi món gợi ý' }).click();
  await expect(hero).not.toHaveAttribute('alt', first!);
  await group.getByText('Không đi chợ').click();
  await expect(section.getByRole('status')).toContainText('Chưa tìm được món');
  await section.getByText('Bỏ lựa chọn').click();
  await expect(hero).toHaveAttribute('alt', original!);
});

test('Guest dinner filters keep pantry private on a narrow web screen', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 720 });
  await page.goto('/');
  await expect(page.locator('img.hero-settle')).toBeVisible();
  const group = page.getByRole('group', { name: 'Hôm nay tôi…' });
  await expect(group.getByRole('button')).toHaveCount(7);
  await group.getByText('Trời mưa').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  await group.getByText('Không đi chợ').click();
  await expect(page.getByRole('dialog', { name: 'Cần đăng nhập' })).toBeVisible();
  await expect(page.getByText(/Ngân sách tháng còn/)).toHaveCount(0);
});

test('A single favorite does not lock the daily rotation', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T23:59:00') });
  await seedMemberSession(page);
  await page.addInitScript(() => {
    const user = JSON.parse(localStorage.bepviet_user_v1);
    user.favoriteRecipeIds = ['vn-tom-rim-thit-ba-chi'];
    localStorage.bepviet_user_v1 = JSON.stringify(user);
  });
  await page.goto('/');
  const hero = page.locator('img.hero-settle');
  await expect(hero).toBeVisible();
  const before = await hero.getAttribute('alt');
  await page.clock.fastForward(120000);
  await expect(hero).not.toHaveAttribute('alt', before!);
  expect([before, await hero.getAttribute('alt')].join(' ')).toMatch(/Tôm Rim Thịt Ba Chỉ/i);
});
