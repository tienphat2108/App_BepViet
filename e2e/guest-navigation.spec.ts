import { expect, test } from '@playwright/test';

test('guest reset and undo keep the other household’s chat data throughout', async ({ page }) => {
  await page.goto('/#messages');
  await page.getByRole('button', { name: 'Tạo nhóm', exact: true }).first().click();
  const input = page.getByPlaceholder(/Tên nhóm/);
  await input.fill('Guest test kitchen');
  await input.press('Enter');
  await expect(page.getByText('Guest test kitchen').first()).toBeVisible();
  const groups = 'bepviet_chat_groups_v1';
  const history = 'bepviet_chatbot_history_persisted_v1:b@example.test';
  await page.evaluate(({ groups, history }) => {
    const store = JSON.parse(localStorage.getItem(groups)!);
    store.byOwner['b@example.test'] = [{ ...store.byOwner.guest[0], name: 'B kitchen' }];
    localStorage.setItem(groups, JSON.stringify(store));
    localStorage.setItem(history, '[]');
  }, { groups, history });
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
  expect(await read()).toEqual(['Guest test kitchen', 'B kitchen', '[]']);
});

test('shopping budget changes currency format with the interface language', async ({ page }) => {
  await page.goto('/#shopping');
  await expect(page.getByRole('button', { name: /Hạn mức: 4\.500\.000 đ/ })).toBeVisible();
  await page.getByRole('button', { name: /^VI$/ }).first().click();
  await expect(page.getByRole('button', { name: /Cap: 4,500,000 VND/ })).toBeVisible();
});

test('guest history canonicalizes restricted tabs and preserves shared post links', async ({ page }) => {
  await page.goto('/#shopping');
  await expect(page.getByText(/Danh Sách Đi Chợ Thông Minh/i).first()).toBeVisible();
  await page.goto('/?post=qa-link#profile');
  await expect(page).toHaveURL(/\/\?post=qa-link$/);
  await expect(page.getByText(/Nấu cơm nhà, đậm đà tình thân/i).first()).toBeVisible();
  for (const hash of ['my-recipes', 'challenges']) {
    await page.evaluate(tab => { location.hash = tab; }, hash);
    await expect(page).toHaveURL(/\/\?post=qa-link$/);
  }
  await page.evaluate(() => { location.hash = 'shopping'; });
  await expect(page.getByText(/Danh Sách Đi Chợ Thông Minh/i).first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/\?post=qa-link$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/\?post=qa-link#shopping$/);
  await expect(page.getByText(/Danh Sách Đi Chợ Thông Minh/i).first()).toBeVisible();
});
