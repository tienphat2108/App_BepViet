import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.use({ serviceWorkers: 'block', viewport: { width: 1024, height: 576 } });
test.beforeEach(async ({ page }) => {
  await seedMemberSession(page);
  await page.route('**/chat', route => route.abort());
});

test('Local assistant guides and confirmed settings', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Mở Trợ lý Bếp Việt/ }).first().click();
  const input = page.getByLabel('Nhập câu hỏi cho Trợ lý Bếp Việt');
  const ask = async (text: string) => { await input.fill(text); await input.press('Enter'); };
  const water = () => page.evaluate(() => JSON.parse(localStorage.bepviet_prefs_v1 || '{}').notifications?.water ?? false);
  await ask('Thêm thành viên vào nhóm thế nào?');
  await expect(page.getByText(/Gõ tên rồi chọn tài khoản/).first()).toBeVisible();
  await ask('Bật nhắc uống nước mỗi 2 giờ');
  const yes = page.getByRole('button', { name: 'Có', exact: true });
  await expect(yes).toBeVisible();
  expect(await water()).toBe(false);
  await ask('Không');
  await expect(yes).toHaveCount(0);
  expect(await water()).toBe(false);
  await ask('Bật nhắc uống nước mỗi 1 giờ');
  await expect(page.getByText(/Mình chưa hỗ trợ thay đổi/)).toBeVisible();
  await ask('Bật nhắc uống nước mỗi 2 giờ');
  await yes.click();
  await expect.poll(water).toBe(true);
  await expect.poll(() => page.evaluate(() => Number(localStorage.bepviet_water_reminder_next_at_v1) - Date.now())).toBeGreaterThan(7100000);
  await ask('Tắt nhắc uống nước');
  await expect(yes).toBeVisible();
  await ask('Có');
  await expect.poll(water).toBe(false);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bepviet_water_reminder_next_at_v1'))).toBeNull();
});

test('Separate optional account fields', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Cài Đặt/i }).first().click();
  const record = () => page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_account_consent_v1:e2e-member') || 'null'));
  for (const [name, key, value] of [['Số điện thoại', 'phone', '0000000000'], ['Ngày sinh', 'birthDate', '1999-02-03']]) {
    const field = page.getByLabel(name, { exact: true });
    const box = page.locator('form').filter({ has: field }).getByRole('checkbox');
    await expect(field).toBeDisabled();
    await expect(box).not.toBeChecked();
    if (process.env.TEST_ACCOUNT_CONSENT) await expect(box).toBeEnabled();
    if (await box.isDisabled()) {
      await expect(page.getByText(/Tạm khóa nhập mới/)).toBeVisible();
      expect(await record()).toBeNull();
      continue;
    }
    await box.check();
    await field.fill(value);
    await page.getByRole('button', { name: 'Lưu ' + name.toLowerCase() }).click();
    await expect.poll(async () => (await record())?.values[key]).toBe(value);
    expect(JSON.stringify((await record()).history)).not.toContain(value);
    await page.getByRole('button', { name: 'Rút đồng ý và xóa ' + name.toLowerCase() }).click();
    await expect.poll(async () => (await record()).history.at(-1).action).toBe('withdraw');
    expect((await record()).values[key]).toBeUndefined();
  }
});

test('Aligned filters', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Bộ lọc nâng cao/i }).click();
  const time = page.locator('input[max="240"]');
  await expect(time).toBeVisible();
  await expect.poll(async () => Math.abs((await time.boundingBox())!.y - (await page.locator('input[max="800"]').boundingBox())!.y)).toBeLessThan(2);
  await time.press('Home');
  expect(await time.inputValue()).not.toBe('240');
});

test('Chef submit label', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#profile');
  await page.getByRole('button', {name:'Đăng ký',exact:true}).first().click();
  await page.getByRole('button', {name:/Đầu bếp xác minh/i}).first().click();
  const submit = page.getByRole('button', {name:'Gửi hồ sơ'});
  await submit.scrollIntoViewIfNeeded();
  await expect(submit.locator('svg')).toHaveCount(0);
  expect(await submit.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
});

test('Group picker accepts known accounts only', async ({page}) => {
  await page.goto('/#messages');
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.bepviet_system_users_v1);
    list.push({...list.at(-1), name:'Hà Thử', email:'guest@example.test', id:'test-guest'});
    localStorage.bepviet_system_users_v1 = JSON.stringify(list);
  });
  await page.reload();
  await page.getByText('Tạo nhóm đầu tiên').click();
  await page.getByLabel('Tên nhóm trò chuyện').fill('Nhóm thử');
  await page.getByRole('button',{name:'Tạo nhóm',exact:true}).last().click();
  await page.getByText('Thêm thành viên').click();
  const input = page.getByLabel('Tìm tài khoản theo tên');
  await input.fill('Không khớp');
  await expect(page.getByText('Không khớp')).toHaveCount(0);
  await input.fill('ha thu');
  await page.getByRole('button',{name:/Hà Thử/}).click();
  await expect(page.getByText(/Hà Thử/).first()).toBeVisible();
});
