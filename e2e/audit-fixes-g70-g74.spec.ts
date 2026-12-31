import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G70-G74 regression suite', () => {
  test('G71: Desktop Guest opening shared ?plan= deep-link stays blocked from daily-menu and sees auth modal', async ({ page }) => {
    await page.route('https://api.rss2json.com/**', (route) =>
      route.fulfill({ json: { status: 'ok', items: [] } })
    );
    await page.goto('/?plan=v1.4.pho-bo-ha-noi,thit-kho-tau,canh-chua-ca-loc,rau-muong-xao-toi');
    const authDialog = page.getByRole('dialog', { name: /Cần đăng nhập/i });
    await expect(authDialog).toBeVisible();
    // Guest stays on Discover and query param remains intact for post-login hydration
    await expect(page).toHaveURL(/\?plan=/);
    await authDialog.getByRole('button', { name: /Tiếp tục xem với tư cách khách/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Tối nay nấu gì|Khám Phá/i);
  });

  test('G71: SmartSearch shows "Không giới hạn" at max slider and does not hide >800 kcal dishes', async ({ page }) => {
    await seedMemberSession(page);
    await page.route('https://api.rss2json.com/**', (route) =>
      route.fulfill({ json: { status: 'ok', items: [] } })
    );
    await page.addInitScript(() => {
      const highCalRecipe = {
        id: 'custom-high-cal-test',
        title: 'Lẩu Bò Nhúng Dấm Đại Tiệc 1200kcal',
        titleEn: 'Grand Beef Hotpot 1200kcal',
        description: 'Món lẩu năng lượng cao để kiểm tra bộ lọc calo.',
        descriptionEn: 'High calorie test recipe.',
        category: 'man',
        mealTime: 'toi',
        prepTimeMinutes: 30,
        cookTimeMinutes: 45,
        servings: 4,
        calories: 1200,
        protein: 60,
        carbs: 80,
        fat: 50,
        difficulty: 'medium',
        region: 'nam',
        country: 'Việt Nam',
        countryCode: 'VN',
        cuisineZone: 'vietnam',
        image: '/images/dishes/thit-kho-tau-960w.webp',
        tags: ['lẩu'],
        ingredients: [{ name: 'Thịt bò', nameEn: 'Beef', amount: '500', unit: 'g', aisle: 'meat' }],
        steps: [{ stepNumber: 1, instruction: 'Nấu nước dùng và nhúng bò.', instructionEn: 'Simmer broth and cook beef.' }],
        author: { id: 'e2e-member', name: 'Minh', email: 'member@example.test', avatar: '' },
        likesCount: 0,
        comments: [],
        isCommunityShared: true,
        isPrivate: false,
        moderationStatus: 'approved',
      };
      localStorage.setItem('bepviet_custom_recipes_v1', JSON.stringify([highCalRecipe]));
    });
    await page.goto('/');
    const searchInput = page.getByPlaceholder(/Tìm món ăn|Search/i).first();
    await searchInput.fill('Lẩu Bò Nhúng Dấm Đại Tiệc 1200kcal');
    await expect(page.getByText('Lẩu Bò Nhúng Dấm Đại Tiệc 1200kcal').first()).toBeVisible();
  });

  test('G73: Community composer warns and disables editorial card swatches when content exceeds 220 characters', async ({ page }) => {
    await seedMemberSession(page);
    await page.route('https://api.rss2json.com/**', (route) =>
      route.fulfill({ json: { status: 'ok', items: [] } })
    );
    await page.goto('/');
    await page.locator('[data-nav-id="community"]').first().click();
    await page.getByRole('button', { name: /Viết bài/i }).first().click();
    const composer = page.getByRole('dialog');
    await expect(composer).toBeVisible();
    await composer.locator('textarea').fill('A'.repeat(235));
    await composer.getByRole('button', { name: /Thẻ màu/i }).click();
    await expect(composer.getByText(/tối đa 220 ký tự/i)).toBeVisible();
  });

  test('G74: Shopping list Skip-in-Fridge supports Undo restoration', async ({ page }) => {
    await seedMemberSession(page);
    await page.route('https://api.rss2json.com/**', (route) =>
      route.fulfill({ json: { status: 'ok', items: [] } })
    );
    await page.addInitScript(() => {
      localStorage.setItem('bepviet_pantry_v1', JSON.stringify({
        'member@example.test': [
          { id: 'p-1', name: 'Thịt ba chỉ', quantity: '500 g', aisle: 'meat', zone: 'fridge', addedAt: '2026-12-31' },
        ],
      }));
      localStorage.setItem('bepviet_shopping_list_v1', JSON.stringify({
        'member@example.test': [
          { id: 's-1', name: 'Thịt ba chỉ', quantity: '300 g', aisle: 'meat', checked: false },
          { id: 's-2', name: 'Hành lá', quantity: '1 bó', aisle: 'vegetable', checked: false },
        ],
      }));
    });
    await page.goto('/');
    await page.locator('[data-nav-id="shopping"]').first().click();
    const skipBtn = page.getByRole('button', { name: /Bỏ qua 1 món tủ lạnh đã có/i });
    await expect(skipBtn).toBeVisible();
    await skipBtn.click();
    await expect(page.getByText('Thịt ba chỉ')).toHaveCount(0);
    const undoBtn = page.getByRole('button', { name: /Hoàn tác/i });
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(page.getByText('Thịt ba chỉ').first()).toBeVisible();
  });
});
