import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('guest reset and undo keep the other household’s chat data throughout', async ({ page }) => {
  const groups = 'bepviet_chat_groups_v1';
  const history = 'bepviet_chatbot_history_persisted_v1:b@example.test';
  await page.addInitScript(({ groups, history }) => {
    if (sessionStorage.chatSeeded) return;
    sessionStorage.chatSeeded = '1';
    const sample = { id: 'grp-1', name: 'Guest test kitchen', members: [], messages: [], createdAt: '2026-12-28T00:00:00Z' };
    localStorage.setItem(groups, JSON.stringify({
      byOwner: {
        guest: [sample],
        'b@example.test': [{ ...sample, id: 'grp-2', name: 'B kitchen' }],
      },
    }));
    localStorage.setItem(history, '[]');
  }, { groups, history });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const read = () => page.evaluate(({ groups, history }) => [
    JSON.parse(localStorage.getItem(groups) ?? '{}').byOwner?.guest?.[0]?.name ?? null,
    JSON.parse(localStorage.getItem(groups) ?? '{}').byOwner?.['b@example.test']?.[0]?.name,
    localStorage.getItem(history),
  ], { groups, history });
  await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
  const settings = page.getByRole('dialog', { name: /Cài Đặt/i });
  await settings.getByText('Dữ liệu', { exact: true }).click();
  await settings.getByText('Toàn bộ dữ liệu', { exact: true }).click();
  await settings.getByRole('button', { name: 'Xóa', exact: true }).click();
  expect(await read()).toEqual([null, 'B kitchen', '[]']);
  await Promise.all([page.waitForEvent('load'), settings.getByRole('button', { name: 'Hoàn tác' }).click()]);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await read()).toEqual(['Guest test kitchen', 'B kitchen', '[]']);
});

test('shopping budget changes currency format with the interface language', async ({ page }) => {
  await seedMemberSession(page);
  await page.goto('/#shopping');
  await expect(page.getByRole('button', { name: /Hạn mức: 4\.500\.000 đ/ })).toBeVisible();
  await page.getByRole('button', { name: /^VI$/ }).first().click();
  await expect(page.getByRole('button', { name: /Cap: 4,500,000 VND/ })).toBeVisible();
});

test('guest history canonicalizes restricted tabs and preserves shared post links', async ({ page }) => {
  await page.goto('/#shopping');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(/Tối nay nấu gì/i).first()).toBeVisible();
  await page.goto('/?post=qa-link#profile');
  await expect(page).toHaveURL(/\/\?post=qa-link$/);
  await expect(page.getByText(/Tối nay nấu gì/i).first()).toBeVisible();
  for (const hash of ['shopping', 'daily-menu', 'my-recipes', 'challenges']) {
    await page.evaluate(tab => { location.hash = tab; }, hash);
    await expect(page).toHaveURL(/\/\?post=qa-link$/);
  }
  await page.evaluate(() => { location.hash = 'community'; });
  await expect(page.getByText(/Cộng Đồng/i).first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/\?post=qa-link$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/\?post=qa-link#community$/);
});

test('Living Kitchen changes the dish and protects guest shopping', async ({ page }) => {
  await page.goto('/');
  const random = page.getByRole('button', { name: /Chọn ngẫu nhiên/ });
  await expect(random).toHaveCSS('transform', 'none');
  await expect(random.locator('svg')).toHaveCount(0);
  const hero = page.locator('img.hero-settle');
  const initialAlt = await hero.getAttribute('alt');
  expect((initialAlt ?? '').trim().length).toBeGreaterThan(2);
  await expect(page.getByText(/Đăng nhập để xem bạn đã có những nguyên liệu/)).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Nguyên liệu' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Thêm vào Đi chợ', exact: true }).click();
  const gate = page.getByRole('dialog', { name: 'Cần đăng nhập' });
  await expect(gate).toBeVisible();
  await gate.getByRole('button', { name: 'Tiếp tục xem với tư cách khách' }).click();
  await page.getByRole('button', { name: 'Đổi món gợi ý' }).click();
  await expect(hero).not.toHaveAttribute('alt', initialAlt!);
  await hero.evaluate((image: HTMLImageElement) => image.decode());
  await expect(page.getByText(/^(Đã có|Trong tủ có) \d+\/\d+ nguyên liệu/)).toHaveCount(0);
});

for (const source of ['journal', 'finish', 'pantry']) {
  test('Living Kitchen counts a cooking day once after ' + source, async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('img.hero-settle')).toBeVisible();
    await page.evaluate(() => {
      const account = { id: 'test-cook', name: 'Minh', email: 'cook@example.test', role: 'user', avatar: '', status: 'active', joinedDate: '2026-01-01', dishesCooked: 0, xpPoints: 0 };
      localStorage.setItem('bepviet_system_users_v1', JSON.stringify([account]));
      localStorage.setItem('bepviet_user_v1', JSON.stringify({ ...account, provider: 'email', favoriteRecipeIds: [], createdRecipeIds: [], unlockedBadgeIds: [], level: 1, streakDays: 0, dishesCookedCount: 0, xpPoints: 0 }));
      localStorage.setItem('bepviet_auth_session_v1', '1');
      localStorage.setItem('bepviet_pantry_v1', JSON.stringify({ [account.email]: { items: [{ id: 'shrimp', name: 'Tôm tươi', quantity: '300 g', zone: 'fridge' }] } }));
    });
    await page.reload();
    await expect(page.getByText('0 ngày vào bếp tuần này')).toBeVisible();
    if (source === 'finish') {
      await page.getByRole('button', { name: 'Bắt đầu nấu', exact: true }).first().click();
      await page.getByText('Bắt đầu Bước 1', { exact: true }).click();
      const next = page.getByRole('button', { name: /Bước Kế Tiếp/i });
      for (let i = 0; i < 30 && await next.isVisible(); i++) await next.click();
      await page.getByRole('button', { name: 'Hoàn tất bữa nấu' }).click();
    } else {
      if (source === 'pantry') {
        await page.locator('#discover-recipe-search').fill('Tôm Rim');
        await page.locator('article h3').filter({ hasText: /Tôm Rim/i }).first().click();
      } else {
        await page.locator('img.hero-settle').click();
      }
      const modal = page.getByRole('dialog', { name: /Chi tiết công thức/i });
      if (source === 'journal') {
        await modal.locator('summary').filter({ hasText: 'Nhật ký nấu ăn' }).click();
        for (let i = 0; i < 2; i++) {
          await modal.locator('input[name="rating"][value="5"]').check();
          await modal.getByRole('button', { name: /Lưu lần nấu/ }).click();
        }
      } else {
        await modal.getByRole('button', { name: /Đã nấu - trừ khỏi tủ lạnh/ }).click();
      }
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden();
    }
    await expect(page.getByText('1 ngày vào bếp tuần này')).toBeVisible();
    await page.reload();
    await expect(page.getByText('1 ngày vào bếp tuần này')).toBeVisible();
  });
}
