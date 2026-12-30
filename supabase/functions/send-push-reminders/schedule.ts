export interface PushSubscriptionRow {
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
  last_notified_slot?: string;
}

function parseMinutes(hhmm: unknown, fallback: number): number {
  if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return fallback;
  const [h, m] = hhmm.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return h * 60 + m;
}

function circularMinuteDiff(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, 1440 - diff);
}

function currentClockInTimezone(now: Date, timeZone: string): { minutes: number; dayKey: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const get = (type: string, fb: string) => parts.find((p) => p.type === type)?.value ?? fb;
    const h = Number(get('hour', '0')) % 24;
    const m = Number(get('minute', '0'));
    return {
      minutes: h * 60 + m,
      dayKey: `${get('year', '1970')}-${get('month', '01')}-${get('day', '01')}`,
    };
  } catch {
    return {
      minutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
      dayKey: now.toISOString().slice(0, 10),
    };
  }
}

function isWithinQuietHours(nowMinutes: number, quiet: PushSubscriptionRow['quiet_hours']): boolean {
  if (quiet?.enabled !== true) return false;
  const from = parseMinutes(quiet.from, 22 * 60);
  const to = parseMinutes(quiet.to, 6 * 60);
  if (from === to) return false;
  if (from < to) return nowMinutes >= from && nowMinutes < to;
  return nowMinutes >= from || nowMinutes < to;
}

export function pickScheduledMessage(
  row: PushSubscriptionRow,
  now: Date,
): { slotKey: string; payload: { title: string; body: string; url: string; tag: string } } | null {
  const { minutes: nowMinutes, dayKey } = currentClockInTimezone(now, row.timezone || 'Asia/Ho_Chi_Minh');
  if (isWithinQuietHours(nowMinutes, row.quiet_hours)) return null;

  const isEn = row.language === 'en';
  if (row.topics?.cooking === true) {
    const slots = [
      { key: 'breakfast', time: row.reminder_times?.breakfastTime, vi: 'Đến giờ chuẩn bị bữa sáng rồi!', en: 'Time to prepare breakfast!' },
      { key: 'lunch', time: row.reminder_times?.lunchTime, vi: 'Đến giờ vào bếp nấu bữa trưa!', en: 'Time to cook lunch!' },
      { key: 'dinner', time: row.reminder_times?.dinnerTime, vi: 'Đến giờ chuẩn bị cơm tối cho cả nhà!', en: 'Time to prepare dinner!' },
    ];
    for (const slot of slots) {
      const target = parseMinutes(slot.time, -1);
      if (target >= 0 && circularMinuteDiff(nowMinutes, target) <= 7) {
        const slotKey = `${dayKey}:meal-${slot.key}`;
        if (row.last_notified_slot === slotKey) return null;
        return {
          slotKey,
          payload: {
            title: isEn ? 'Bep Viet - Meal Reminder' : 'Bếp Việt - Nhắc giờ vào bếp',
            body: isEn ? slot.en : slot.vi,
            url: '/',
            tag: `meal-${slot.key}`,
          },
        };
      }
    }
  }

  if (row.topics?.water === true && nowMinutes >= 8 * 60 && nowMinutes <= 20 * 60 && nowMinutes % 120 <= 7) {
    const slotKey = `${dayKey}:water-${Math.floor(nowMinutes / 120)}`;
    if (row.last_notified_slot === slotKey) return null;
    return {
      slotKey,
      payload: {
        title: isEn ? 'Bep Viet - Hydration Reminder' : 'Bếp Việt - Nhắc uống nước',
        body: isEn ? 'Drink a glass of water (~250 ml) to stay hydrated.' : 'Uống thêm một ly nước lọc (~250 ml) để giữ năng lượng nhé.',
        url: '/',
        tag: 'water-reminder',
      },
    };
  }

  return null;
}
