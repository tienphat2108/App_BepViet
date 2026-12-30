// Two isolated browsers use the Supabase SDK. Only the Auth session and PostgREST transport are simulated.
import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { PGlite } from '@electric-sql/pglite';
import { createServer } from 'vite';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { INITIAL_USER } from '../src/services/storage';

const api = 'http://127.0.0.1:44399';
process.env.VITE_SUPABASE_URL = api;
process.env.VITE_SUPABASE_ANON_KEY = 'test-only';
const db = new PGlite();
const member = '00000000-0000-4000-8000-000000000012';
const admin = '00000000-0000-4000-8000-000000000011';
const vite = await createServer({ server: { host: '127.0.0.1', port: 4478, strictPort: true, open: false } });
const browser = await chromium.launch();
let offline = false;
let loseWithdrawResponse = false;

async function open(id: string, tab: string) {
  const role = id === admin ? 'admin' : 'user';
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(12000);
  page.on('pageerror', console.error);
  await page.addInitScript(user => {
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
    localStorage.setItem('sb-127-auth-token', JSON.stringify({
      access_token: user.id, refresh_token: 'test', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { ...user, app_metadata: { role: user.role }, user_metadata: {} },
    }));
  }, { ...INITIAL_USER, id, name: role, role, email: role + '@example.test' });
  await page.route(api + '/**', async route => {
    const req = route.request();
    if (!req.url().includes('community_item')) return route.fulfill({ json: [] });
    if (req.headers().authorization !== 'Bearer ' + id) return route.fulfill({ status: 401 });
    if (offline && req.method() === 'POST') return route.fulfill({ status: 403, json: { message: 'Test failure' } });
    try {
      const rows = await db.transaction(async tx => {
        await tx.exec("set local role authenticated; set local request.jwt.claim.sub = '" + id + "'");
        if (req.method() === 'GET') return (await tx.query('select revision,item from public.community_items order by id')).rows;
        const { action, item_id, expected, payload, reason } = req.postDataJSON();
        return (await tx.query('select * from public.change_community_item($1,$2,$3,$4,$5)',
          [action, item_id, expected, JSON.stringify(payload), reason ?? null])).rows;
      });
      if (loseWithdrawResponse && req.method() === 'POST' && req.postDataJSON().action === 'withdraw') {
        loseWithdrawResponse = false;
        return route.abort('connectionreset');
      }
      await route.fulfill({ json: rows });
    } catch (e) {
      console.error(e);
      await route.fulfill({ status: 400 });
    }
  });
  await page.goto('http://127.0.0.1:4478/#' + tab);
  return page;
}

try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, raw_app_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub',true)::uuid $$;
    grant usage on schema public,auth to anon,authenticated,service_role;
    insert into auth.users values ('${admin}','{"role":"admin"}'), ('${member}','{}');`);
  for (const file of ['daily_recipes', 'community']) await db.exec(await readFile('supabase/' + file + '.sql', 'utf8'));
  await vite.listen();
  const writer = await open(member, 'community');
  for (const title of ['Duyệt thử', 'Từ chối thử']) {
    await writer.getByRole('button', { name: 'Viết bài', exact: true }).first().click();
    const dialog = writer.getByRole('dialog', { name: 'Soạn bài viết' });
    const input = dialog.locator('textarea');
    await input.fill(title);
    const send = dialog.getByRole('button', { name: 'Đăng bài', exact: true });
    if (title === 'Duyệt thử') {
      offline = true;
      await send.click();
      await expect(send).toBeEnabled();
      await expect(input).toHaveValue(title);
      offline = false;
    }
    await send.click();
    await expect(dialog).toBeHidden();
    await expect(writer.locator('main article').filter({ hasText: title })).toHaveCount(0);
  }
  await writer.evaluate(recipe => localStorage.setItem('bepviet_custom_recipes_v1', JSON.stringify([recipe])), {
    ...INITIAL_RECIPES[0], id: 'custom-recipe-test', title: 'Món thử độc lập', image: '', isPrivate: true,
    isCustom: true, author: { id: member, name: 'user', email: 'user@example.test', avatar: '' },
  });
  await writer.goto('http://127.0.0.1:4478/#my-recipes');
  await writer.reload();
  await writer.getByRole('button', { name: 'Đổi Công Khai', exact: true }).first().click();
  await expect(writer.locator('main').getByText('Chờ Admin duyệt').first()).toBeVisible();
  const reviewer = await open(admin, 'admin');
  await reviewer.getByRole('button', { name: /Duyệt Bài & Công Thức/ }).click();
  const cards = reviewer.locator('main article');
  await cards.filter({ hasText: 'Duyệt thử' }).getByRole('button', { name: 'Phê duyệt công khai' }).click();
  await expect(cards.filter({ hasText: 'Duyệt thử' })).toHaveCount(0);
  const rejected = cards.filter({ hasText: 'Từ chối thử' });
  await rejected.getByRole('button', { name: 'Từ chối', exact: true }).click();
  await rejected.getByPlaceholder('Nhập lý do để tác giả chỉnh sửa...').fill('Cần bổ sung nguồn');
  const confirm = rejected.getByRole('button', { name: 'Xác nhận từ chối' });
  offline = true;
  const failedDecision = reviewer.waitForResponse(res => res.url().includes('change_community_item') && res.status() === 403);
  await confirm.click();
  await failedDecision;
  await expect(rejected.getByPlaceholder('Nhập lý do để tác giả chỉnh sửa...')).toHaveValue('Cần bổ sung nguồn');
  offline = false;
  await confirm.click();
  await expect(rejected).toHaveCount(0);
  const recipeCard = cards.filter({ hasText: 'Món thử độc lập' });
  await recipeCard.getByRole('button', { name: 'Từ chối', exact: true }).click();
  const reason = recipeCard.getByPlaceholder('Nhập lý do để tác giả chỉnh sửa...');
  await reason.fill('Chỉ áp dụng cho phiên bản trước');
  await db.transaction(async tx => {
    await tx.exec("set local role authenticated; set local request.jwt.claim.sub = '" + member + "'");
    await tx.exec("select public.change_community_item('submit',id,revision,item || '{\"description\":\"Phiên bản mới\"}'::jsonb) from public.community_items where id = 'custom-recipe-test'");
  });
  await reviewer.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(recipeCard).toContainText('Phiên bản mới');
  await expect(reason).toHaveCount(0);
  await recipeCard.getByRole('button', { name: 'Phê duyệt công khai' }).click();
  await expect(recipeCard).toHaveCount(0);
  await writer.goto('http://127.0.0.1:4478/#community');
  await writer.reload();
  await expect(writer.locator('main article').filter({ hasText: 'Món thử độc lập' }).first()).toBeVisible();
  await expect(writer.locator('main article').filter({ hasText: 'Duyệt thử' }).first()).toBeVisible();
  await expect(writer.locator('main article').filter({ hasText: 'Từ chối thử' })).toHaveCount(0);
  await writer.goto('http://127.0.0.1:4478/#profile');
  await expect(writer.locator('main article').filter({ hasText: 'Từ chối thử' }).first()).toContainText('Cần bổ sung nguồn');
  const retry = writer.getByRole('button', { name: 'Sửa và gửi lại' });
  await expect(retry).toBeVisible();
  await retry.click();
  const editor = writer.getByRole('dialog', { name: 'Soạn bài viết' });
  await expect(editor.locator('textarea')).toHaveValue('Từ chối thử');
  await editor.locator('textarea').fill('Đã bổ sung nguồn thử');
  await editor.getByRole('button', { name: 'Gửi lại để duyệt' }).click();
  await expect(editor).toBeHidden();
  await expect(writer.getByRole('dialog')).toHaveCount(0);
  const revised = writer.locator('main article').filter({ hasText: 'Đã bổ sung nguồn thử' });
  await expect(revised).toContainText('Chờ Admin duyệt');
  await expect(revised).not.toContainText('Cần bổ sung nguồn');
  expect((await db.query('select id from public.community_items')).rows).toHaveLength(3);
  await reviewer.getByRole('button', { name: 'Làm mới' }).click();
  const resubmitted = cards.filter({ hasText: 'Đã bổ sung nguồn thử' });
  await expect(resubmitted).toBeVisible();
  await resubmitted.getByRole('button', { name: 'Phê duyệt công khai' }).click();
  await expect(resubmitted).toHaveCount(0);
  await writer.goto('http://127.0.0.1:4478/#community');
  await expect(revised).toBeVisible();
  await writer.goto('http://127.0.0.1:4478/#my-recipes');
  // A denied withdrawal must leave the server version intact without creating a private duplicate.
  offline = true;
  const failedWithdraw = writer.waitForResponse(res => res.url().includes('change_community_item') && res.status() === 403);
  await writer.getByRole('button', { name: 'Đổi Riêng Tư', exact: true }).first().click();
  await failedWithdraw;
  await expect(writer.getByRole('button', { name: 'Đổi Riêng Tư', exact: true }).first()).toBeVisible();
  await expect.poll(() => writer.evaluate(() =>
    JSON.parse(localStorage.getItem('bepviet_custom_recipes_v1') || '[]')
      .some((r: { id?: string }) => r.id === 'custom-recipe-test')
  )).toBe(false);
  offline = false;
  await writer.getByRole('button', { name: 'Đổi Riêng Tư', exact: true }).first().click();
  await expect(writer.getByRole('button', { name: 'Đổi Công Khai', exact: true }).first()).toBeVisible();
  await writer.reload();
  await expect(writer.getByRole('button', { name: 'Đổi Công Khai', exact: true }).first()).toBeVisible();
  expect((await db.query("select id from public.community_items where id = 'custom-recipe-test'")).rows).toHaveLength(0);
  // The database commits the withdrawal, then the connection drops before the client receives it.
  await writer.getByRole('button', { name: 'Đổi Công Khai', exact: true }).first().click();
  await expect(writer.locator('main').getByText('Chờ Admin duyệt').first()).toBeVisible();
  loseWithdrawResponse = true;
  const lost = writer.waitForEvent('requestfailed', req => req.url().includes('change_community_item'));
  await writer.getByRole('button', { name: 'Đổi Riêng Tư', exact: true }).first().click();
  await lost;
  await expect(writer.getByRole('button', { name: 'Đổi Công Khai', exact: true }).first()).toBeVisible();
  await writer.reload();
  await expect(writer.locator('main').getByText('Món thử độc lập').first()).toBeVisible();
  expect((await db.query("select id from public.community_items where id = 'custom-recipe-test'")).rows).toHaveLength(0);
  console.log('PASS: independent member/admin sessions, failed submission, rejection, resubmit, refresh, denied/confirmed/lost-response withdraw, reload');
} finally {
  await browser.close();
  await vite.close();
  await db.close();
}
