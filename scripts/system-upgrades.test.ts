import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { computeTimerTick } from '../src/hooks/useBackgroundTimers';
import { localDateKey, localMonthKey } from '../src/utils/localDate';
import type { KitchenTimer } from '../src/types';

test('wall-clock kitchen timer catches up accurately after mobile screen lock and fires reminders once', () => {
  const startMs = 1_700_000_000_000;
  const initial: KitchenTimer[] = [
    {
      id: 't1',
      label: 'Kho thịt',
      totalSeconds: 600,
      remainingSeconds: 600,
      endsAt: startMs + 600_000,
      isRunning: true,
      completed: false,
      reminders: [{ atSeconds: 180, action: 'Trở mặt thịt' }],
      firedReminderMarks: [],
    },
  ];

  // Giả lập điện thoại khóa màn hình 4 phút (240 giây) không có setInterval nào chạy ở giữa.
  const afterSleep = computeTimerTick(initial, startMs + 240_000);
  assert.equal(afterSleep.changed, true);
  assert.equal(afterSleep.next[0].remainingSeconds, 360);
  assert.equal(afterSleep.effects.length, 1);
  assert.equal(afterSleep.effects[0].kind, 'reminder');

  // Tick kế tiếp không được bắn trùng lại cùng một nhắc nhở.
  const nextSec = computeTimerTick(afterSleep.next, startMs + 241_000);
  assert.equal(nextSec.effects.length, 0);
  assert.equal(nextSec.next[0].remainingSeconds, 359);

  // Khi vượt mốc kết thúc, đồng hồ tự chuyển sang completed.
  const finished = computeTimerTick(nextSec.next, startMs + 605_000);
  assert.equal(finished.next[0].remainingSeconds, 0);
  assert.equal(finished.next[0].isRunning, false);
  assert.equal(finished.next[0].completed, true);
  assert.equal(finished.effects.some((e) => e.kind === 'done'), true);
});

test('localDateKey and localMonthKey keep local calendar day during 00:00-06:59 morning window', () => {
  const earlyMorning = new Date(2026, 0, 1, 5, 30, 0);
  assert.equal(localDateKey(earlyMorning), '2026-01-01');
  assert.equal(localMonthKey(earlyMorning), '2026-01');
});

test('PostgreSQL schema enforces user_sync key/size bounds and persistent vision rate limits', async () => {
  const schema = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const pushSql = await readFile(new URL('../supabase/push_subscriptions.sql', import.meta.url), 'utf8');
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key, raw_app_meta_data jsonb, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      grant usage on schema public, auth to anon, authenticated, service_role;
    `);
    await db.exec(schema);
    await db.exec(pushSql);

    const uid = '11111111-1111-4111-8111-111111111111';
    await db.query(
      `insert into auth.users (id, raw_user_meta_data) values ($1, '{"consent_version":"2026-12-07.1","age_confirmed_16_plus":"true"}'::jsonb)`,
      [uid],
    );
    await db.exec('alter table public.push_subscriptions drop constraint push_subscriptions_endpoint_https');
    await db.query(`insert into public.push_subscriptions(user_id, endpoint, p256dh, auth)
      values ($1, 'https://legacy.invalid/old', repeat('p', 32), repeat('a', 16))`, [uid]);
    await db.exec(pushSql);
    await assert.rejects(db.exec("update public.push_subscriptions set endpoint = 'https://legacy.invalid/new'"));
    await db.exec("delete from public.push_subscriptions where endpoint = 'https://legacy.invalid/old'");
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);

    const subscribe = (device: number) => db.query(
      `insert into public.push_subscriptions(user_id, endpoint, p256dh, auth)
       values ($1, $2, repeat('p', 32), repeat('a', 16))
       on conflict (user_id, endpoint) do update set language = 'en'`,
      [uid, 'https://fcm.googleapis.com/fcm/send/' + device],
    );
    const devices = async () => (await db.query<{ endpoint: string }>(
      'select endpoint from public.push_subscriptions order by endpoint'
    )).rows.map(row => row.endpoint);
    for (let i = 0; i < 10; i++) await subscribe(i);
    const original = await devices();
    assert.equal(original.length, 10);
    for (let i = 0; i < 10; i++) await subscribe(i);
    assert.deepEqual(await devices(), original);
    await subscribe(10);
    const updated = await devices();
    assert.equal(updated.length, 10);
    assert.ok(updated.includes('https://fcm.googleapis.com/fcm/send/10'));

    // Khóa không mang tiền tố bepviet_ phải bị từ chối ở tầng DB.
    await assert.rejects(() =>
      db.query(`insert into public.user_sync (user_id, data_key, value) values ($1, 'invalid_key', '{}')`, [uid]),
    );

    // Payload vượt 2 MB phải bị chặn.
    await assert.rejects(() =>
      db.query(`insert into public.user_sync (user_id, data_key, value) values ($1, 'bepviet_pantry_v1', repeat('x', 2097160))`, [uid]),
    );

    // RPC hạn mức ảnh AI chặn khi vượt burst.
    const r1 = (await db.query<{ res: { allowed: boolean } }>(`select public.consume_vision_quota(20, 2) as res`)).rows[0].res;
    const r2 = (await db.query<{ res: { allowed: boolean } }>(`select public.consume_vision_quota(20, 2) as res`)).rows[0].res;
    const r3 = (await db.query<{ res: { allowed: boolean; reason?: string } }>(`select public.consume_vision_quota(20, 2) as res`)).rows[0].res;
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
    assert.equal(r3.reason, 'burst');
  } finally {
    await db.close();
  }
});
