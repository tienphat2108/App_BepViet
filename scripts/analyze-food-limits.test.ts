import assert from 'node:assert/strict';
import test from 'node:test';

import { createRateLimiter } from '../netlify/functions/lib/rate-limit.mjs';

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
