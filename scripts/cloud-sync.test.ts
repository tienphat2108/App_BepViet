import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldApplyRemote, SYNC_KEYS } from '../src/services/cloudSync';

const key = SYNC_KEYS.pantry;
const known = '2026-01-02T12:00:00Z';
const newer = '2026-01-02T12:05:00Z';
const serverAt = { [key]: known };

test('pending edits survive pulls even with a slow device clock', () => {
  for (const time of [0, Date.parse(known) - 5000, Date.parse(known), Date.parse(newer)]) {
    const meta = { serverAt, dirtyAt: { [key]: time } };
    assert.equal(shouldApplyRemote(meta, key, newer, true), false);
    assert.equal(shouldApplyRemote(meta, SYNC_KEYS.shoppingList, newer, true), true);
  }
});

test('after acknowledgement only valid, current remote snapshots apply', () => {
  const meta = { serverAt, dirtyAt: {} };
  assert.equal(shouldApplyRemote(meta, key, newer, true), true);
  assert.equal(shouldApplyRemote(meta, key, known, false), false);
  assert.equal(shouldApplyRemote(meta, key, known, true), true);
  assert.equal(shouldApplyRemote(meta, key, '2026-01-01T12:00:00Z', true), false);
  assert.equal(shouldApplyRemote(meta, key, 'invalid', true), false);
});
