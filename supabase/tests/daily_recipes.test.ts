import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('../', import.meta.url);
const schema = await readFile(new URL('schema.sql', root), 'utf8');
const migration = await readFile(new URL('daily_recipes.sql', root), 'utf8');
const assertions = await readFile(new URL('tests/daily_recipes.test.sql', root), 'utf8');
const community = await readFile(new URL('community.sql', root), 'utf8');
const scheduling = await readFile(new URL('schedule_daily_recipes.sql', root), 'utf8');
const bootstrap = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_app_meta_data jsonb, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
`;

test('local PostgreSQL: repeatable migration, review/RLS assertions, quotas, stale leases, bounded retries', async () => {
  const db = new PGlite();
  try {
    await db.exec(bootstrap);
    await db.exec(schema);
    await db.exec(migration);
    await db.exec(migration);
    await db.exec(assertions);
    assert.equal((await db.query('select * from public.world_dishes')).rows.length, 0);
    assert.equal((await db.query('select * from public.world_dish_runs')).rows.length, 0);
  } finally {
    await db.close();
  }
});

test('local PostgreSQL: every function in schema public locks search_path to pg_catalog', async () => {
  const db = new PGlite();
  try {
    await db.exec(bootstrap);
    await db.exec(schema);
    await db.exec(migration);
    await db.exec(community);
    const functions = await db.query<{ proname: string; proconfig: string[] | null }>(`
      select p.proname, p.proconfig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
      order by p.proname
    `);
    assert.ok(functions.rows.length >= 8);
    const unsafe = functions.rows.filter(
      (row) => !row.proconfig || !row.proconfig.includes('search_path=pg_catalog'),
    );
    assert.deepEqual(unsafe, []);
  } finally {
    await db.close();
  }
});

test('local PostgreSQL: reapplying migration preserves reviewed dishes and account-sync behavior', async () => {
  const db = new PGlite();
  try {
    await db.exec(bootstrap);
    await db.exec(schema);
    const before = await db.query("select pg_get_functiondef('public.require_consent_on_signup()'::regprocedure) as definition");
    await db.exec(migration);
    await db.exec(`insert into public.world_dishes(source_id, title_key, meal, status, reviewed_at, daily_slot)
      values ('98765', 'rejected soup', '{"idMeal":"98765","strMeal":"Rejected soup"}', 'rejected', clock_timestamp(), 1);`);
    const original = await db.query('select * from public.world_dishes');
    await db.exec(migration);
    assert.deepEqual((await db.query('select * from public.world_dishes')).rows, original.rows);
    assert.deepEqual((await db.query("select pg_get_functiondef('public.require_consent_on_signup()'::regprocedure) as definition")).rows, before.rows);
    assert.equal((await db.query<{ preserved: boolean }>("select to_regclass('public.user_sync') is not null as preserved")).rows[0].preserved, true);
  } finally {
    await db.close();
  }
});

test('local PostgreSQL: schedule validates configuration, is idempotent, and resolves rotated Vault secrets at dispatch', async () => {
  const db = new PGlite();
  // Extension stubs exercise SQL wiring without scheduling jobs or making HTTP requests.
  const script = scheduling.replace(/^create extension[^;]+;$/gm, '');
  try {
    await db.exec(bootstrap);
    await db.exec(`
      create schema vault;
      create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
      create schema cron;
      create table cron.job(jobid bigint generated always as identity primary key, jobname text unique, schedule text, command text);
      create function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint language sql as $$
        insert into cron.job(jobname, schedule, command) values (p_name, p_schedule, p_command)
        on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid;
      $$;
      create schema net;
      create table net.http_request_queue(id bigint generated always as identity, url text, headers jsonb, body jsonb, timeout_ms integer);
      grant select on vault.decrypted_secrets, net.http_request_queue to anon, authenticated;
      create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint language sql as $$
        insert into net.http_request_queue(url, headers, body, timeout_ms) values ($1, $2, $3, $4) returning id;
      $$;
    `);
    const expectInvalid = async () => {
      await assert.rejects(db.exec(script), /DAILY_RECIPES_CONFIG_ERROR/);
      await db.exec('rollback;');
      assert.equal((await db.query('select * from cron.job')).rows.length, 0);
    };
    await expectInvalid();
    await db.query('insert into vault.decrypted_secrets values ($1,$2),($3,$4)', [
      'bepviet_project_url', 'https://offline-test.supabase.co', 'bepviet_daily_recipes_secret', 'short',
    ]);
    await expectInvalid();
    const secret = 'offline-vault-secret-at-least-thirty-two-characters';
    await db.query('update vault.decrypted_secrets set decrypted_secret=$1 where name=$2', [secret, 'bepviet_daily_recipes_secret']);
    for (const url of ['http://offline-test.supabase.co', 'https://offline-test.supabase.co.evil.invalid',
      'https://user:pass@offline-test.supabase.co', 'https://offline-test.supabase.co/path', 'https://offline-test.supabase.co:1234',
      'https://bad-.supabase.co', 'https://offline-test.supabase.co\n', `https://${'a'.repeat(64)}.supabase.co`]) {
      await db.query('update vault.decrypted_secrets set decrypted_secret=$1 where name=$2', [url, 'bepviet_project_url']);
      await expectInvalid();
    }
    await db.query('update vault.decrypted_secrets set decrypted_secret=$1 where name=$2', ['https://offline-test.supabase.co/', 'bepviet_project_url']);
    await db.exec(script);
    await db.exec(script);
    const jobs = await db.query<{ command: string; schedule: string; jobname: string }>('select command,schedule,jobname from cron.job');
    assert.deepEqual(jobs.rows, [{ command: 'select public.dispatch_daily_recipes();', schedule: '0,20,40 23 * * *', jobname: 'bepviet-daily-dishes' }]);
    assert.equal(JSON.stringify(jobs.rows).includes(secret), false);
    assert.equal((await db.query('select * from net.http_request_queue')).rows.length, 0);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const privileges = await db.query<{ allowed: boolean }>("select has_function_privilege($1, 'public.dispatch_daily_recipes()', 'EXECUTE') as allowed", [role]);
      assert.equal(privileges.rows[0].allowed, false);
    }
    for (const role of ['anon', 'authenticated']) {
      for (const table of ['vault.decrypted_secrets', 'net.http_request_queue']) {
        const access = await db.query<{ allowed: boolean }>("select has_table_privilege($1, $2, 'SELECT') as allowed", [role, table]);
        assert.equal(access.rows[0].allowed, false);
      }
    }
    await db.exec('select public.dispatch_daily_recipes();');
    const first = await db.query<{ url: string; headers: Record<string, string>; timeout_ms: number }>('select * from net.http_request_queue order by id');
    assert.equal(first.rows[0].url, 'https://offline-test.supabase.co/functions/v1/daily-recipes');
    assert.equal(first.rows[0].headers['x-cron-secret'], secret);
    assert.equal(first.rows[0].timeout_ms, 115000);
    const rotated = `${secret}-rotated`;
    await db.query('update vault.decrypted_secrets set decrypted_secret=$1 where name=$2', [rotated, 'bepviet_daily_recipes_secret']);
    await db.exec('select public.dispatch_daily_recipes();');
    const last = await db.query<{ headers: Record<string, string> }>('select headers from net.http_request_queue order by id desc limit 1');
    assert.equal(last.rows[0].headers['x-cron-secret'], rotated);
    await db.exec("delete from vault.decrypted_secrets where name='bepviet_daily_recipes_secret';");
    await assert.rejects(db.exec('select public.dispatch_daily_recipes();'), /DAILY_RECIPES_CONFIG_ERROR/);
  } finally {
    await db.close();
  }
});

test('community: separate identities, private queue, stale review, resubmission and withdrawal', async () => {
  const db = new PGlite();
  const member = '00000000-0000-4000-8000-000000000012';
  const admin = '00000000-0000-4000-8000-000000000011';
  const other = '00000000-0000-4000-8000-000000000013';
  const login = (id: string) => db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${id}'`);
  const read = async () => (await db.query<{revision: string; item: any}>('select * from public.community_items')).rows;
  const draft = {
    title: 'Test', description: 'Message', postType: 'status', isPrivate: false, image: '',
    author: { id: admin, email: 'secret@example.test', name: 'Member', badgeTitle: 'Quản Trị Viên' },
    moderationStatus: 'approved', moderationNote: 'secret', category: 'man', region: 'all',
    mealTime: 'all', difficulty: 'easy', servings: 1, prepTimeMinutes: 0, cookTimeMinutes: 0,
    calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [], steps: [], tags: [],
  };
  const change = (action: string, revision: string | null, reason = '', body = draft) =>
    db.query("select public.change_community_item($1,'status-test',$2,$3,$4)", [action, revision, JSON.stringify(body), reason]);
  try {
    await db.exec(bootstrap);
    await db.exec(migration);
    await db.exec(community);
    await db.exec(community);
    await db.exec(`insert into auth.users values ('${member}','{}','{"role":"admin"}'), ('${admin}','{"role":"admin"}','{}'), ('${other}','{}','{}')`);
    await login(member);
    for (const invalid of [{ servings: 0 }, { servings: 1.5 }, { calories: -1 }, { cookTimeMinutes: 10081 }]) {
      await assert.rejects(change('submit', null, '', { ...draft, ...invalid }), /Invalid submission range/);
    }
    await assert.rejects(db.exec('delete from public.community_submit_rate'));
    await db.exec(`reset role; insert into public.community_submit_rate values ('${member}', now(), 10)`);
    await login(member);
    await assert.rejects(change('submit', null), /Submission rate exceeded/);
    await db.exec("reset role; update public.community_submit_rate set started_at = now() - interval '2 minutes'");
    await login(member);
    await assert.rejects(change('submit', null, '', { ...draft, isPrivate: true }));
    await assert.rejects(change('submit', null, '', { ...draft, postType: 'announcement' }));
    await assert.rejects(change('submit', null, '', { ...draft, image: 'javascript:alert(1)' }));
    await assert.rejects(change('submit', null, '', { ...draft, image: 'data:image/svg+xml;base64,PHN2Zz4=' }));
    await assert.rejects(change('submit', null, '', { ...draft, image: 'http://example.com/a.jpg' }));
    await assert.rejects(change('submit', null, '', { ...draft, image: 'https://user:pass@example.com/a.jpg' }));
    await assert.rejects(change('submit', null, '', { ...draft, image: '/images/../secret.png' }));
    await change('submit', null);
    const [first] = await read();
    assert.equal(first.item.moderationStatus, 'pending');
    assert.equal(first.item.author.id, member);
    assert.equal(first.item.author.email, undefined);
    assert.equal(first.item.moderationNote, undefined);
    await assert.rejects(change('approve', first.revision));
    await assert.rejects(db.exec('delete from public.community_items'));
    await login(other);
    assert.equal((await read()).length, 0);
    await assert.rejects(change('submit', first.revision));
    await assert.rejects(change('withdraw', first.revision));
    await login(admin);
    assert.equal((await read()).length, 1);
    await assert.rejects(change('reject', first.revision, '  '));
    await change('reject', first.revision, 'Edit');
    await login(member);
    const [rejected] = await read();
    assert.equal(rejected.item.moderationNote, 'Edit');
    await change('submit', rejected.revision);
    const [second] = await read();
    await login(admin);
    await assert.rejects(change('approve', first.revision));
    await change('approve', second.revision);
    await login(other);
    const [published] = await read();
    assert.equal(published.item.moderationStatus, 'approved');
    assert.equal(published.item.moderationNote, undefined);
    await login(member);
    await change('submit', published.revision);
    const [edit] = await read();
    await db.exec("set role anon; set request.jwt.claim.sub = ''");
    assert.equal((await read()).length, 0);
    await assert.rejects(change('approve', edit.revision));
    await login(member);
    await change('withdraw', edit.revision);
    await login(admin);
    assert.equal((await read()).length, 0);
    await change('submit', null);
    assert.equal((await read())[0].item.moderationStatus, 'approved');
  } finally {
    await db.close();
  }
});
