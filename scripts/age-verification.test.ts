import assert from 'node:assert/strict';
import test from 'node:test';

import { validateMinimumAge } from '../src/utils/ageVerification';

const today = new Date(2026, 11, 2); // 2026-12-02

test('accepts users who are at least 16 years old on exact birthday and older', () => {
  assert.deepEqual(validateMinimumAge('2010-12-02', 16, today), { ok: true, age: 16 });
  assert.deepEqual(validateMinimumAge('1998-05-15', 16, today), { ok: true, age: 28 });
});

test('rejects users one day before their 16th birthday and younger', () => {
  assert.deepEqual(validateMinimumAge('2010-12-03', 16, today), { ok: false, reason: 'underage' });
  assert.deepEqual(validateMinimumAge('2015-01-01', 16, today), { ok: false, reason: 'underage' });
});

test('rejects empty, malformed, impossible calendar dates, future dates and implausible ages', () => {
  assert.deepEqual(validateMinimumAge('', 16, today), { ok: false, reason: 'required' });
  assert.deepEqual(validateMinimumAge('2000/01/01', 16, today), { ok: false, reason: 'invalid' });
  assert.deepEqual(validateMinimumAge('2000-02-31', 16, today), { ok: false, reason: 'invalid' });
  assert.deepEqual(validateMinimumAge('2026-12-03', 16, today), { ok: false, reason: 'future' });
  assert.deepEqual(validateMinimumAge('1890-01-01', 16, today), { ok: false, reason: 'invalid' });
});
