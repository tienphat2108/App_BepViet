// Supabase Edge Function: gửi thông báo đẩy Web Push theo lịch nhắc bữa ăn & uống nước.
// Kích hoạt bằng Supabase pg_cron (mỗi 15 phút) với header `x-cron-secret: <CRON_SECRET>`.
// Biến môi trường cần có khi deploy:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET,
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (vd: mailto:support@bepviet.app)

// @ts-nocheck File chạy trên Deno runtime của Supabase Edge Functions.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  topics: { cooking?: boolean; community?: boolean; news?: boolean; water?: boolean };
  quiet_hours: { enabled?: boolean; from?: string; to?: string };
  reminder_times: { breakfastTime?: string; lunchTime?: string; dinnerTime?: string };
  timezone: string;
  language: 'vi' | 'en';
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseMinutes(hhmm: string | undefined, fallback: number): number {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return fallback;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function currentMinutesInTimezone(now: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return h * 60 + m;
  } catch {
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

function isWithinQuietHours(nowMinutes: number, quiet: PushSubscriptionRow['quiet_hours']): boolean {
  if (!quiet?.enabled) return false;
  const from = parseMinutes(quiet.from, 22 * 60);
  const to = parseMinutes(quiet.to, 6 * 60);
  if (from === to) return false;
  if (from < to) return nowMinutes >= from && nowMinutes < to;
  return nowMinutes >= from || nowMinutes < to;
}

function pickScheduledMessage(row: PushSubscriptionRow, now: Date): { title: string; body: string; url: string; tag: string } | null {
  const nowMinutes = currentMinutesInTimezone(now, row.timezone || 'Asia/Ho_Chi_Minh');
  if (isWithinQuietHours(nowMinutes, row.quiet_hours)) return null;

  const isEn = row.language === 'en';
  if (row.topics?.cooking) {
    const slots = [
      { key: 'breakfast', time: row.reminder_times?.breakfastTime, vi: 'Đến giờ chuẩn bị bữa sáng rồi!', en: 'Time to prepare breakfast!' },
      { key: 'lunch', time: row.reminder_times?.lunchTime, vi: 'Đến giờ vào bếp nấu bữa trưa!', en: 'Time to cook lunch!' },
      { key: 'dinner', time: row.reminder_times?.dinnerTime, vi: 'Đến giờ chuẩn bị cơm tối cho cả nhà!', en: 'Time to prepare dinner!' },
    ];
    for (const slot of slots) {
      const target = parseMinutes(slot.time, -1);
      if (target >= 0 && Math.abs(nowMinutes - target) <= 7) {
        return {
          title: isEn ? 'Bep Viet - Meal Reminder' : 'Bếp Việt - Nhắc giờ vào bếp',
          body: isEn ? slot.en : slot.vi,
          url: '/',
          tag: `meal-${slot.key}`,
        };
      }
    }
  }

  if (row.topics?.water && nowMinutes >= 8 * 60 && nowMinutes <= 20 * 60 && nowMinutes % 120 <= 7) {
    return {
      title: isEn ? 'Bep Viet - Hydration Reminder' : 'Bếp Việt - Nhắc uống nước',
      body: isEn ? 'Drink a glass of water (~250 ml) to stay hydrated.' : 'Uống thêm một ly nước lọc (~250 ml) để giữ năng lượng nhé.',
      url: '/',
      tag: 'water-reminder',
    };
  }

  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405 });
  }

  const expectedSecret = (Deno.env.get('CRON_SECRET') ?? '').trim();
  const providedSecret = (req.headers.get('x-cron-secret') ?? '').trim();
  if (!expectedSecret || !timingSafeEqual(expectedSecret, providedSecret)) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing Supabase server credentials' }), { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, topics, quiet_hours, reminder_times, timezone, language')
    .limit(500);

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500 });
  }

  const now = new Date();
  const rows = (data ?? []) as PushSubscriptionRow[];
  const due = rows
    .map((row) => ({ row, message: pickScheduledMessage(row, now) }))
    .filter((item): item is { row: PushSubscriptionRow; message: NonNullable<ReturnType<typeof pickScheduledMessage>> } => item.message !== null);

  return new Response(
    JSON.stringify({
      ok: true,
      checked: rows.length,
      dueCount: due.length,
      note: 'Configure web-push VAPID delivery keypair (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT) to dispatch live encrypted push payloads.',
    }),
    { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } },
  );
});
