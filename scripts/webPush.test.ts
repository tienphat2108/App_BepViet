import assert from 'node:assert/strict';
import test from 'node:test';
import { pickScheduledMessage, type PushSubscriptionRow } from '../supabase/functions/send-push-reminders/schedule';
import {
  buildPushSubscriptionRow,
  sanitizePushTargetUrl,
  serializePushSubscription,
  urlBase64ToUint8Array,
} from '../src/services/webPush';

test('urlBase64ToUint8Array decodes base64url VAPID public keys and rejects invalid input', () => {
  // "BepVietPushKeyTest" encoded as base64url without padding
  const bytes = urlBase64ToUint8Array('QmVwVmlldFB1c2hLZXlUZXN0');
  assert.equal(Buffer.from(bytes).toString('utf8'), 'BepVietPushKeyTest');

  // Supports '-' and '_' base64url characters
  const withUrlChars = urlBase64ToUint8Array('_-8A');
  assert.deepEqual(Array.from(withUrlChars), [255, 239, 0]);

  assert.throws(() => urlBase64ToUint8Array(''), /INVALID_VAPID_KEY/);
  assert.throws(() => urlBase64ToUint8Array('not valid key!@#'), /INVALID_VAPID_KEY/);
});

test('serializePushSubscription validates HTTPS endpoints and key lengths strictly', () => {
  const valid = serializePushSubscription({
    toJSON: () => ({
      endpoint: 'https://fcm.googleapis.com/fcm/send/example-token-123456',
      keys: {
        p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
    }),
  });
  assert.ok(valid);
  assert.equal(valid.endpoint, 'https://fcm.googleapis.com/fcm/send/example-token-123456');

  // Rejects non-HTTPS endpoints
  assert.equal(
    serializePushSubscription({
      toJSON: () => ({
        endpoint: 'http://insecure.example.com/push/1234567890',
        keys: { p256dh: 'aaaaaaaaaaaaaaaaaaaaaaaa', auth: 'bbbbbbbbbb' },
      }),
    }),
    null,
  );

  // Rejects missing auth/p256dh keys
  assert.equal(
    serializePushSubscription({
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/example-token-123456',
        keys: { p256dh: 'short', auth: '' },
      }),
    }),
    null,
  );
});

test('sanitizePushTargetUrl restricts notification clicks to safe same-origin paths', () => {
  assert.equal(sanitizePushTargetUrl('/#daily-menu'), '/#daily-menu');
  assert.equal(sanitizePushTargetUrl('/'), '/');
  assert.equal(sanitizePushTargetUrl('https://evil.example.com/phish'), '/');
  assert.equal(sanitizePushTargetUrl('//evil.example.com/phish'), '/');
  assert.equal(sanitizePushTargetUrl('javascript:alert(1)'), '/');
  assert.equal(sanitizePushTargetUrl('/ok\r\nSet-Cookie: a=1'), '/');
  assert.equal(sanitizePushTargetUrl(null), '/');
});

test('buildPushSubscriptionRow packages topics, quiet hours, and reminder times cleanly', () => {
  const row = buildPushSubscriptionRow(
    'user-uuid-123',
    {
      endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/sample-endpoint',
      p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
    {
      topics: { cooking: true, community: false, news: true, water: true },
      quietHours: { enabled: true, from: '22:30', to: '06:30' },
      reminders: { enabled: true, breakfastTime: '06:45', lunchTime: '11:45', dinnerTime: '18:00' },
      language: 'vi',
    },
    'Asia/Ho_Chi_Minh',
    'Mozilla/5.0 Test',
  );

  assert.equal(row.user_id, 'user-uuid-123');
  assert.equal(row.topics.water, true);
  assert.equal(row.topics.community, false);
  assert.equal(row.quiet_hours.enabled, true);
  assert.equal(row.quiet_hours.from, '22:30');
  assert.equal(row.reminder_times.dinnerTime, '18:00');
  assert.equal(row.timezone, 'Asia/Ho_Chi_Minh');
  assert.equal(row.language, 'vi');
});

test('invalid stored times cannot stop reminders for other subscriptions', () => {
  const now = new Date('2026-12-28T00:00:00Z');
  const row: PushSubscriptionRow = {
    id: 'fixture', user_id: 'member', endpoint: '', p256dh: '', auth: '',
    topics: { cooking: true }, quiet_hours: {}, reminder_times: { breakfastTime: '07:00' },
    timezone: 'Asia/Ho_Chi_Minh', language: 'vi',
  };
  const invalid = JSON.parse('{"breakfastTime":["07:00"]}');
  const due = [{ ...row, reminder_times: invalid }, row].map(item => pickScheduledMessage(item, now));
  assert.equal(due[0], null);
  assert.equal(due[1]?.slotKey, '2026-12-28:meal-breakfast');
  assert.equal(pickScheduledMessage({ ...row, last_notified_slot: due[1]?.slotKey }, now), null);
  assert.equal(pickScheduledMessage({ ...row, topics: JSON.parse('{"cooking":"false"}') }, now), null);
  assert.equal(pickScheduledMessage({ ...row, quiet_hours: { enabled: true, from: '22:00', to: '08:00' } }, now), null);
});
