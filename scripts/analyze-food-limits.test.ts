import assert from 'node:assert/strict';
import test from 'node:test';

import { createRateLimiter } from '../netlify/functions/lib/rate-limit.mjs';
import { resolveRateKey } from '../netlify/functions/analyze-food.mjs';

function fakeClock(start = 0) {
  let current = start;
  return {
    now: () => current,
    advance(ms: number) {
      current += ms;
    },
  };
}

test('burst limit blocks the sixth request within a minute and reports retry time', () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ dailyLimit: 20, burstLimit: 5, now: clock.now });

  for (let i = 0; i < 5; i += 1) {
    assert.equal(limiter.check('user:a').allowed, true);
  }
  const blocked = limiter.check('user:a');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'burst');
  assert.ok(blocked.retryAfter >= 1 && blocked.retryAfter <= 60);

  clock.advance(60_001);
  assert.equal(limiter.check('user:a').allowed, true);
});

test('daily limit stops a user after 20 photos even when requests are spread out', () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ dailyLimit: 20, burstLimit: 5, now: clock.now });

  for (let i = 0; i < 20; i += 1) {
    assert.equal(limiter.check('user:b').allowed, true);
    clock.advance(61_000);
  }
  const blocked = limiter.check('user:b');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'daily');
  assert.ok(blocked.retryAfter <= 86_400);

  clock.advance(86_400_001);
  assert.equal(limiter.check('user:b').allowed, true);
});

test('keys are independent so one user does not exhaust another', () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ dailyLimit: 2, burstLimit: 2, now: clock.now });

  assert.equal(limiter.check('user:a').allowed, true);
  assert.equal(limiter.check('user:a').allowed, true);
  assert.equal(limiter.check('user:a').allowed, false);
  assert.equal(limiter.check('user:b').allowed, true);
  assert.equal(limiter.check('ip:abc').allowed, true);
});

test('snapshot prunes expired day buckets', () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });

  limiter.check('user:a');
  limiter.check('ip:x');
  assert.equal(limiter.snapshot().tracked, 2);
  clock.advance(86_400_001);
  assert.equal(limiter.snapshot().tracked, 0);
});

test('rate limiter bounds tracked buckets at maxBuckets', () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ maxBuckets: 3, now: clock.now });

  limiter.check('ip:1');
  limiter.check('ip:2');
  limiter.check('ip:3');
  limiter.check('ip:4');
  assert.equal(limiter.snapshot().tracked, 3);
});

test('resolveRateKey rejects missing Authorization header when auth is enabled', async () => {
  const noAuthReq = new Request('http://localhost/api/analyze-food', { method: 'POST' });
  const denied = await resolveRateKey(noAuthReq, undefined, {
    authEnabled: true,
    verifyToken: async () => ({ id: 'u1' }),
  });
  assert.deepEqual(denied, { error: 'unauthorized' });

  const validReq = new Request('http://localhost/api/analyze-food', {
    method: 'POST',
    headers: { Authorization: 'Bearer good-token' },
  });
  const allowed = await resolveRateKey(validReq, undefined, {
    authEnabled: true,
    verifyToken: async (token: string) => (token === 'good-token' ? { id: 'u1' } : null),
  });
  assert.deepEqual(allowed, { key: 'user:u1' });

  const localFallback = await resolveRateKey(noAuthReq, { ip: '127.0.0.1' }, { authEnabled: false });
  assert.ok('key' in localFallback && typeof localFallback.key === 'string' && localFallback.key.startsWith('ip:'));

  const spoofA = new Request('http://localhost/api/analyze-food', {
    method: 'POST',
    headers: { 'x-forwarded-for': '203.0.113.10', 'x-real-ip': '203.0.113.11' },
  });
  const spoofB = new Request('http://localhost/api/analyze-food', {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.99', 'x-real-ip': '198.51.100.88' },
  });
  const keyA = await resolveRateKey(spoofA, undefined, { authEnabled: false });
  const keyB = await resolveRateKey(spoofB, undefined, { authEnabled: false });
  assert.deepEqual(keyA, keyB);
});
