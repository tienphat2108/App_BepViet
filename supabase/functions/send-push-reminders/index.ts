// Supabase Edge Function: gửi thông báo đẩy Web Push theo lịch nhắc bữa ăn & uống nước.
// Kích hoạt bằng Supabase pg_cron (mỗi 15 phút) với header `x-cron-secret: <CRON_SECRET>`.
// Biến môi trường cần có khi deploy:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET,
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (vd: mailto:support@bepviet.app)

// @ts-nocheck File chạy trên Deno runtime của Supabase Edge Functions.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

import { pickScheduledMessage, type PushSubscriptionRow } from './schedule.ts';

async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const left = new Uint8Array(ha);
  const right = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
}

const ALLOWED_PUSH_HOST_RE = /^(?:fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/i;

function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    return ALLOWED_PUSH_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405 });
  }

  const expectedSecret = (Deno.env.get('CRON_SECRET') ?? '').trim();
  const providedSecret = (req.headers.get('x-cron-secret') ?? '').trim();
  if (!expectedSecret || !(await timingSafeEqual(expectedSecret, providedSecret))) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing Supabase server credentials' }), { status: 500 });
  }

  const vapidPublic = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim();
  const vapidPrivate = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim();
  const vapidSubject = (Deno.env.get('VAPID_SUBJECT') ?? '').trim();
  const canDeliver = Boolean(vapidPublic && vapidPrivate && vapidSubject);

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const PAGE_SIZE = 250;
  const MAX_PAGES = 400;
  const rows: PushSubscriptionRow[] = [];
  let lastId: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    let query = supabase
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth, topics, quiet_hours, reminder_times, timezone, language, last_notified_slot')
      .order('id', { ascending: true })
      .limit(PAGE_SIZE);
    if (lastId) query = query.gt('id', lastId);
    const { data, error } = await query;
    if (error) {
      return new Response(JSON.stringify({ ok: false, error: 'Unable to load push subscriptions' }), { status: 500 });
    }
    const batch = (data ?? []) as PushSubscriptionRow[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    lastId = batch[batch.length - 1].id;
  }

  const now = new Date();
  const due = rows
    .filter((row) => isAllowedPushEndpoint(row.endpoint))
    .map((row) => ({ row, scheduled: pickScheduledMessage(row, now) }))
    .filter((item): item is { row: PushSubscriptionRow; scheduled: NonNullable<ReturnType<typeof pickScheduledMessage>> } => item.scheduled !== null);

  if (!canDeliver) {
    return new Response(
      JSON.stringify({
        ok: true,
        dryRun: true,
        checked: rows.length,
        dueCount: due.length,
        note: 'Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT secrets to dispatch encrypted Web Push payloads.',
      }),
      { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } },
    );
  }

  const webpushMod = await import('npm:web-push@3.6.7');
  const webpush = webpushMod.default ?? webpushMod;
  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  let sentCount = 0;
  let prunedCount = 0;
  let failedCount = 0;

  const CONCURRENCY = 10;
  for (let i = 0; i < due.length; i += CONCURRENCY) {
    const slice = due.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      slice.map(async ({ row, scheduled }) => {
        try {
          await webpush.sendNotification(
            { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
            JSON.stringify(scheduled.payload),
            { TTL: 3600, timeout: 5000 },
          );
        } catch (err: unknown) {
          const code = err && typeof err === 'object' && 'statusCode' in err ? Number(err.statusCode) : 0;
          if (code !== 404 && code !== 410) throw err;
          const { error } = await supabase.from('push_subscriptions').delete().eq('id', row.id);
          if (error) throw error;
          prunedCount += 1;
          return;
        }
        const { error } = await supabase.from('push_subscriptions')
          .update({ last_notified_slot: scheduled.slotKey }).eq('id', row.id);
        if (error) throw error;
        sentCount += 1;
      }),
    );
    failedCount += results.filter(result => result.status === 'rejected').length;
  }

  return new Response(
    JSON.stringify({
      ok: true,
      dryRun: false,
      checked: rows.length,
      dueCount: due.length,
      sentCount,
      prunedCount,
      failedCount,
    }),
    { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } },
  );
});
