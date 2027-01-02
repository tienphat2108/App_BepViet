import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import chat from '../netlify/functions/tphase-chat.mjs';

const a = '00000000-0000-4000-8000-000000000001';
const b = '00000000-0000-4000-8000-000000000002';

test('chat quota uses the authenticated UID, isolates accounts, and resets on UTC boundaries', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key, is_anonymous boolean default false, deleted_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub', true)::uuid $$;
    insert into auth.users(id) values ('${a}'), ('${b}');`);
  const sql = await readFile('supabase/tphase_chat.sql', 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  const consume = (id: string) => db.transaction(async tx => {
    await tx.exec(`set local role authenticated; set local request.jwt.claim.sub = '${id}'`);
    return (await tx.query<{ ok: boolean }>('select public.consume_tphase_quota() as ok')).rows[0].ok;
  });
  await db.exec('set role anon');
  await assert.rejects(db.query('select public.consume_tphase_quota()'), /permission denied/);
  await db.exec('reset role');
  assert.deepEqual(await Promise.all([consume(a), consume(a), consume(a), consume(a), consume(b)]),
    [true, true, true, false, true]);
  await db.exec(`update public.tphase_chat_limits set minute_utc = 0, day_count = 19 where user_id = '${a}'`);
  assert.equal(await consume(a), true);
  assert.equal(await consume(a), false);
  await db.exec(`update public.tphase_chat_limits set day_utc = '2001-01-01', minute_utc = 0 where user_id = '${a}'`);
  assert.equal(await consume(a), true);
  await db.exec(`update auth.users set is_anonymous = true where id = '${b}'`);
  await assert.rejects(consume(b), /insufficient_privilege|insufficient privilege/);
});

test('proxy only forwards message, separates credentials and fails closed', async t => {
  const render = 'https://cooking.example.test/bepviet/chat';
  const vars = { TPHASE_CHAT_URL: render, TPHASE_BEPVIET_TOKEN: 'x'.repeat(32),
    SUPABASE_URL: 'https://auth.example.test', SUPABASE_ANON_KEY: 'test' };
  const before = Object.keys(vars).map(key => [key, process.env[key]] as const);
  Object.assign(process.env, vars);
  t.after(() => {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const message = 'Làm sao chọn cá tươi?';
  const answer = { reply: 'Mắt trong', mode: 'cooking-knowledge', blocked: false };
  const calls: string[] = [];
  let quota: unknown = true;
  let upstream = () => Response.json({ ...answer, private: 'omit' });
  t.mock.method(globalThis, 'fetch', async (url: URL | string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    assert.equal(init.redirect, 'error');
    if (String(url) === vars.SUPABASE_URL + '/rest/v1/rpc/consume_tphase_quota') {
      calls.push('quota');
      if (headers.get('authorization') !== 'Bearer user') return new Response(null, { status: 401 });
      assert.equal(init.body, '{}');
      return Response.json(quota);
    }
    assert.equal(url, render);
    assert.equal(headers.get('authorization'), 'Bearer ' + vars.TPHASE_BEPVIET_TOKEN);
    assert.deepEqual(JSON.parse(String(init.body)), { message });
    calls.push('render');
    return upstream();
  });
  const send = (body: unknown = { message }, authorization = 'Bearer user') =>
    chat(new Request('https://app.test/api/tphase-chat', { method: 'POST',
      headers: { authorization, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  assert.equal((await send(undefined, '')).status, 401);
  for (const bad of [{ message, user_id: b }, { message, scope: 'other' }, { message: ' ' },
    { message: '🍲'.repeat(601) }, { message: '\0' }, null]) assert.equal((await send(bad)).status, 400);
  assert.equal((await send({ message: 'ế'.repeat(3000) })).status, 413);
  assert.deepEqual(calls, []);
  assert.equal((await send(undefined, 'Bearer expired')).status, 401);
  quota = false;
  assert.equal((await send()).status, 429);
  quota = {};
  assert.equal((await send()).status, 503);
  quota = true;
  const ok = await send();
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await ok.json(), answer);
  assert.deepEqual(calls, ['quota', 'quota', 'quota', 'quota', 'render']);
  upstream = () => Response.json({ reply: 'bad' });
  assert.equal((await send()).status, 502);
  upstream = () => { throw Error('timeout'); };
  assert.equal((await send()).status, 502);
  delete process.env.TPHASE_BEPVIET_TOKEN;
  assert.equal((await send()).status, 503);
});
