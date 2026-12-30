import { expect, test } from '@playwright/test';
import { INITIAL_USER } from '../src/services/storage';
import { seedMemberSession } from './helpers/memberSession';

test('restoring a legacy family and budget backup preserves the other household', async ({ page }) => {
  const a = 'a@example.test';
  const b = 'b@example.test';
  const family = 'bepviet_family_kitchen_v1';
  const finance = 'bepviet_kitchen_finance_v1';
  const user = { ...INITIAL_USER, id: 'qa-a', name: 'Lan', email: a };
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(({ user, family, finance, b }) => {
    const accounts = JSON.parse(localStorage.getItem('bepviet_system_users_v1')!);
    accounts.push({ ...user, status: 'active' });
    localStorage.setItem('bepviet_system_users_v1', JSON.stringify(accounts));
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
    localStorage.setItem(family, JSON.stringify({ [b]: { householdName: 'Keep B' } }));
    localStorage.setItem(finance, JSON.stringify({ [b]: { monthlyBudgetVnd: 800000 } }));
  }, { user, family, finance, b });
  await page.reload();
  await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
  const settings = page.getByRole('dialog', { name: /Cài Đặt/i });
  await settings.getByText('Dữ liệu', { exact: true }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('button', { name: 'Tải xuống tệp sao lưu' }).click(),
  ]);
  const chunks: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  const { data } = JSON.parse(Buffer.concat(chunks).toString());
  const upload: Record<string,string> = {};
  for (const key of [family, finance]) {
    const bucket = JSON.parse(data[key]);
    expect(Object.keys(bucket)).toEqual([a]);
    if (key === family) bucket[a].householdName = 'Bếp nhà Hoa';
    else bucket[a].monthlyBudgetVnd = 1200000;
    upload[key] = JSON.stringify({ ...bucket, [b]: { obsolete: true } });
  }
  await settings.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'family.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'bepviet', version: 1, data: upload })),
  });
  await settings.getByRole('button', { name: 'Khôi phục ngay' }).click();
  await expect(settings.getByText(/Đã khôi phục 2 mục/)).toBeVisible();
  await page.reload();
  const [homes, budgets] = await page.evaluate(keys => keys.map(k => JSON.parse(localStorage.getItem(k)!)), [family, finance]);
  expect(homes[a].householdName).toBe('Bếp nhà Hoa');
  expect(budgets[a].monthlyBudgetVnd).toBe(1200000);
  expect(homes[b]).toEqual({ householdName: 'Keep B' });
  expect(budgets[b]).toEqual({ monthlyBudgetVnd: 800000 });
});

test('water goal and receipt corrections at 320px', async ({ page }) => {
  await seedMemberSession(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/#nutrition');
  const add = page.getByRole('button', { name: '+500 ml', exact: true });
  for (let i = 0; i < 3; i++) await add.click();
  const glass = page.getByRole('button', { name: /\+250 ml/ });
  await glass.click();
  await expect(page.getByText('(7/7,2 ly)')).toBeVisible();
  await glass.click();
  const progress = page.getByRole('progressbar', { name: 'Tiến độ uống nước trong ngày' });
  await expect(progress).toHaveAttribute('aria-valuenow', '1800');
  await expect(progress).toHaveAttribute('aria-valuetext', '2000 / 1800 ml');
  await page.goto('/#shopping');
  await page.getByText('Tủ lạnh', { exact: true }).first().click();
  await page.getByRole('button', { name: /Hóa đơn \/ Ảnh AI/ }).click();
  await page.locator('#pantry-receipt-text').fill('Trứng gà 10 quả 35000');
  await page.getByRole('button', { name: 'Tách nguyên liệu & giá' }).click();
  const qty = page.getByLabel('Số lượng dòng 1');
  await expect(qty).toHaveValue('10 quả');
  await qty.fill('-2 quả');
  const save = page.getByRole('button', { name: 'Nhập 1 món vào Tủ lạnh' });
  await expect(save).toBeDisabled();
  await qty.fill('8 quả');
  await expect(save).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
