import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';

test('void only one of two equal expenses after removing stock, then restore it', async ({ page }) => {
  const user = { ...INITIAL_USER, email: 'expense@example.test', id: 'qa-expense', provider: 'email' };
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(user => {
    const date = new Date().toLocaleDateString('sv-SE');
    const previous = { id: 'old', date, amountVnd: 7000, itemCount: 1, byAisle: { vegetable: 7000 } };
    localStorage.setItem('bepviet_system_users_v1', JSON.stringify([{ ...user, status: 'active' }]));
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
    localStorage.setItem('bepviet_kitchen_finance_v1', JSON.stringify({
      [user.email]: { spendRecords: [previous] },
      'other@example.test': { spendRecords: [previous] },
    }));
    localStorage.setItem('bepviet_shopping_list_v1', JSON.stringify({
      [user.email]: [{ id: 'qa', name: 'Cà chua kiểm thử', quantity: '200 g', aisle: 'vegetable', checked: true, actualPriceVnd: 7000 }],
    }));
  }, user);
  await page.reload();
  await page.getByRole('navigation', { name: /Điều hướng chính/i }).first().getByRole('button', { name: /Đi Chợ/i }).click();
  await page.getByRole('button', { name: /Chuyển 1 món đã mua/ }).click();
  await page.getByText('Xem Tủ lạnh', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Xóa Cà chua kiểm thử' }).click();
  await page.reload();
  const total = page.getByText(/Đã chi đi chợ:/);
  await expect(total).toContainText('14.000');
  await page.getByText('Lịch sử chi tiêu', { exact: true }).click();
  await expect(page.getByText('Cà chua kiểm thử 200 g', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Hủy khoản chi.*Cà chua kiểm thử/ }).click();
  await expect(total).toContainText('7.000');
  await page.reload();
  await expect(total).toContainText('7.000');
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_kitchen_finance_v1')!));
  expect(data[user.email].spendRecords[1]).toEqual(data['other@example.test'].spendRecords[0]);
  expect(data[user.email].spendRecords[0].voided).toBe(true);
  await page.getByText('Lịch sử chi tiêu', { exact: true }).click();
  await page.getByRole('button', { name: /Khôi phục.*Cà chua kiểm thử/ }).click();
  await expect(total).toContainText('14.000');
});
