// Run with the AI_TPhase virtual environment's Python and pass its project path.
import { execFileSync } from 'node:child_process';
import { chromium, expect, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { INITIAL_USER } from '../src/services/storage';

const root = process.argv[2];
if (!root) throw Error('Expected AI_TPhase project path');
const api = 'http://127.0.0.1:44399';
const render = 'https://cooking.example.test/bepviet/chat';
const a = '00000000-0000-4000-8000-000000000001';
const b = '00000000-0000-4000-8000-000000000002';
Object.assign(process.env, {
  VITE_SUPABASE_URL: api, VITE_SUPABASE_ANON_KEY: 'test', SUPABASE_URL: api, SUPABASE_ANON_KEY: 'test',
  TPHASE_CHAT_URL: render, TPHASE_BEPVIET_TOKEN: 'b'.repeat(32),
});
const calls: string[] = [];
let unavailable = false;
let pause: Promise<void> | undefined;
// Simulate Supabase's transport. Invoke the real WSGI handler without an external network.
globalThis.fetch = async (url, init) => {
  const authorization = new Headers(init?.headers).get('authorization');
  if (String(url) === api + '/rest/v1/rpc/consume_tphase_quota') {
    if (![a, b].some(uid => authorization === 'Bearer ' + uid)) return new Response(null, { status: 401 });
    calls.push(authorization!);
    return Response.json(true);
  }
  if (url !== render || unavailable) return new Response(null, { status: 503 });
  await pause;
  const output = execFileSync('python', ['-B', '-X', 'utf8', '-c', `
import io, json, sys
from render_app import application
header, body = json.load(sys.stdin)
raw = body.encode()
app = application("a"*32, None, bepviet_token="b"*32)
result = app({"REQUEST_METHOD":"POST","PATH_INFO":"/bepviet/chat",
              "HTTP_AUTHORIZATION":header,"CONTENT_LENGTH":str(len(raw)),
              "wsgi.input":io.BytesIO(raw)}, lambda status, headers: None)
sys.stdout.buffer.write(result[0])
`], { cwd: root, input: JSON.stringify([authorization, init?.body]), windowsHide: true });
  return Response.json(JSON.parse(output.toString()));
};
const server = await createServer({ mode: 'test', envDir: false, server: { host: '127.0.0.1', open: false } });
const browser = await chromium.launch();
const checkbox = (page: Page) => page.getByRole('checkbox', { name: /Đồng ý gửi câu hỏi tới TPhase/ });
const badge = (page: Page) => page.getByText(/Gợi ý bởi AI/);
async function open(page: Page, id?: string) {
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(api + '/')) return route.fulfill({ json: [] });
    return url.startsWith(server.resolvedUrls!.local[0]) ? route.continue() : route.abort();
  });
  await page.addInitScript(user => {
    if (!user.id) return;
    localStorage.setItem('bepviet_user_v1', JSON.stringify(user));
    localStorage.setItem('bepviet_auth_session_v1', '1');
    localStorage.setItem('sb-127-auth-token', JSON.stringify({
      access_token: user.id, refresh_token: 'test', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { ...user, app_metadata: {}, user_metadata: {} },
    }));
  }, { ...INITIAL_USER, provider: 'email', id, email: id + '@example.test' });
  await page.goto(server.resolvedUrls!.local[0]);
  await page.getByRole('button', { name: /Mở Trợ lý Bếp Việt/ }).first().click();
  if (id) await expect(page.getByLabel('Nhập câu hỏi cho Trợ lý Bếp Việt')).toBeVisible();
  else await expect(page.getByText(/Đăng nhập để trò chuyện cùng/)).toBeVisible();
}
async function ask(page: Page, message: string) {
  const input = page.getByLabel('Nhập câu hỏi cho Trợ lý Bếp Việt');
  await input.fill(message);
  await input.press('Enter');
  await expect(page.getByText(message, { exact: true }).last()).toBeVisible();
  await expect(page.locator('.typing-dot')).toHaveCount(0, { timeout: 10000 });
}
try {
  await server.listen();
  const first = await (await browser.newContext()).newPage();
  const second = await browser.newPage();
  const guest = await browser.newPage();
  await open(first, a);
  await open(second, b);
  await open(guest);
  await expect(checkbox(guest)).toHaveCount(0);
  await ask(first, 'Tôi tên là Quỳnh');
  expect(calls).toEqual([]);
  await checkbox(first).check();
  await checkbox(second).check();
  await Promise.all([ask(first, 'Làm sao chọn cá tươi?'), ask(second, 'Bạn tên là gì?')]);
  await expect(badge(first)).toHaveCount(1);
  await expect(badge(second)).toHaveCount(1);
  await expect(second.getByText(/Quỳnh/)).toHaveCount(0);
  expect([...calls].sort()).toEqual(['Bearer ' + a, 'Bearer ' + b]);
  unavailable = true;
  await ask(second, 'Bạn làm được gì?');
  expect(calls).toHaveLength(3);
  await expect(badge(second)).toHaveCount(1);
  await expect(second.getByText('Trả lời trên thiết bị này')).toBeVisible();
  unavailable = false;
  let resume!: () => void;
  pause = new Promise(resolve => { resume = resolve; });
  const pending = ask(first, 'Bạn tên là gì?');
  await expect.poll(() => calls.length).toBe(4);
  await checkbox(first).uncheck();
  resume();
  await pending;
  await expect(badge(first)).toHaveCount(1);
  await ask(first, 'Cách làm bánh mì?');
  expect(calls).toHaveLength(4);
  await checkbox(first).check();
  const shared = await first.context().newPage();
  await first.close();
  await open(shared, b);
  await expect(checkbox(shared)).not.toBeChecked();
  await expect(shared.getByText(/Quỳnh/)).toHaveCount(0);
  await checkbox(shared).check();
  await shared.evaluate(() => localStorage.removeItem('sb-127-auth-token'));
  await ask(shared, 'Bạn tên là gì?');
  expect(calls).toHaveLength(4);
  await expect(badge(shared)).toHaveCount(0);
  console.log('PASS: guest, opt-in, two members, WSGI cooking, fallback, withdrawal, shared browser, missing session');
} finally {
  await browser.close();
  await server.close();
}
