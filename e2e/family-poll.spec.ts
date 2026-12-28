import { expect, test } from '@playwright/test';
import { CORE_VIETNAMESE_RECIPES } from '../src/data/coreRecipes';
import { INITIAL_USER } from '../src/services/storage';
import { matchesDietaryExclusions } from '../src/utils/cookingHelpers';

test('family dinner poll distinguishes 0 votes and ties, reconciles allergens, and applies only valid winners', async ({ page }) => {
  const eggDish = CORE_VIETNAMESE_RECIPES.find(
    (r) => r.category === 'man' && matchesDietaryExclusions(r, ['eggs'])
  );
  const safeDishes = CORE_VIETNAMESE_RECIPES.filter(
    (r) =>
      r.ingredients.length > 0 &&
      !matchesDietaryExclusions(r, ['eggs', 'seafood'])
  )
    .sort((a, b) => Number(b.category === 'man') - Number(a.category === 'man'))
    .slice(0, 2);

  expect(eggDish).toBeDefined();
  expect(safeDishes).toHaveLength(2);

  const [safeOne, safeTwo] = safeDishes;
  const email = 'family-poll@example.test';
  const user = { ...INITIAL_USER, id: 'qa-family-poll', name: 'Lan', email };

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.evaluate(
    ({ user, email, options }) => {
      const accounts = JSON.parse(localStorage.getItem('bepviet_system_users_v1') || '[]');
      accounts.push({ ...user, status: 'active' });
      localStorage.setItem('bepviet_system_users_v1', JSON.stringify(accounts));
      localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
      localStorage.setItem('bepviet_auth_session_v1', '1');
      localStorage.setItem(
        'bepviet_family_kitchen_v1',
        JSON.stringify({
          [email]: {
            householdName: 'Bếp nhà Lan',
            inviteCode: 'BV-TEST01',
            members: [
              { id: 'member-owner', name: 'Lan', roleLabel: 'Chủ bếp', allergens: [] },
              { id: 'member-2', name: 'Nam', roleLabel: 'Thành viên', allergens: [] },
            ],
            activePoll: {
              id: 'poll-fixed-1',
              date: '2026-12-26',
              question: 'Tối nay cả nhà chọn món chính nào?',
              options,
              closed: false,
            },
          },
        })
      );
    },
    {
      user,
      email,
      options: [eggDish!, safeOne, safeTwo].map((r) => ({
        recipeId: r.id,
        title: r.title,
        titleEn: r.titleEn || r.title,
        image: r.image,
        calories: r.calories,
        voterIds: [],
      })),
    }
  );

  await page.goto('/#daily-menu');
  await page.reload();
  const familySection = page.getByRole('region', { name: 'Không gian Bếp Gia Đình' });
  await expect(familySection).toBeVisible();

  // 1. 0 votes: cannot lead or apply to dinner
  await expect(familySection.getByText(/Chưa có phiếu bình chọn nào/i)).toBeVisible();
  await expect(familySection.getByText(/Đang dẫn đầu:/i)).toHaveCount(0);
  await expect(familySection.getByRole('button', { name: 'Chốt vào bữa tối hôm nay' })).toHaveCount(0);

  // 2. 1-1 tie: shows tie state and blocks applying to dinner
  await familySection.getByRole('button', { name: new RegExp(safeOne.title) }).click();
  await familySection.getByRole('combobox', { name: 'Chọn người bình chọn' }).click();
  await page.getByRole('option', { name: 'Bình chọn: Nam' }).click();
  await familySection.getByRole('button', { name: new RegExp(safeTwo.title) }).click();

  await expect(familySection.getByText(/Đang hòa 1-1/i)).toBeVisible();
  await expect(familySection.getByText(/Đang dẫn đầu:/i)).toHaveCount(0);
  await expect(familySection.getByRole('button', { name: 'Chốt vào bữa tối hôm nay' })).toHaveCount(0);

  // 3. Adding member avoiding eggs & seafood reconciles poll and removes the egg dish
  await familySection.getByLabel('Tên thành viên gia đình').fill('Bé Bông');
  await familySection.getByRole('button', { name: 'Trứng', exact: true }).click();
  await familySection.getByRole('button', { name: 'Hải sản', exact: true }).click();
  await familySection.getByRole('button', { name: 'Thêm', exact: true }).click();

  await expect(familySection.getByText(/Đã cập nhật lại bình chọn/i)).toBeVisible();
  await expect(familySection.getByRole('button', { name: new RegExp(eggDish!.title) })).toHaveCount(0);

  // 4. Break tie so safeOne leads uniquely (2-0), then apply and verify dinner card matches
  await familySection.getByRole('button', { name: new RegExp(safeOne.title) }).click();
  await expect(familySection.getByText(/Đang dẫn đầu:/i)).toContainText(safeOne.title);
  await familySection.getByRole('button', { name: 'Chốt vào bữa tối hôm nay' }).click();

  await expect(page.getByText(new RegExp(`Đã chốt "${safeOne.title}"`))).toBeVisible();
  const dinnerSection = page.locator('div', { has: page.getByRole('heading', { name: /Bữa Tối/i }) }).filter({
    hasText: 'Món Mặn (Kho/Rim/Áp chảo)',
  }).first();
  await expect(dinnerSection).toContainText(safeOne.title);
});
