import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkPasswordRules,
  isPasswordRotationDue,
  passwordRuleError,
} from '../src/utils/password';
import {
  saveLocalPassword,
  verifyLocalPassword,
} from '../src/services/localCredentials';

test('accepts strong password with 8+ chars, letter, number, and special character', () => {
  const res = checkPasswordRules('BepViet@2026');
  assert.equal(res.valid, true);
  assert.equal(passwordRuleError('BepViet@2026', false), null);
});

test('rejects passwords missing length, letters, numbers, or special characters', () => {
  assert.equal(checkPasswordRules('Ab1@').minLength, false);
  assert.equal(checkPasswordRules('Ab1@').valid, false);

  assert.equal(checkPasswordRules('12345678@').hasLetter, false);
  assert.equal(checkPasswordRules('12345678@').valid, false);

  assert.equal(checkPasswordRules('BepViet@@').hasNumber, false);
  assert.equal(checkPasswordRules('BepViet@@').valid, false);

  assert.equal(checkPasswordRules('BepViet2026').hasSpecial, false);
  assert.equal(checkPasswordRules('BepViet2026').valid, false);

  assert.ok(passwordRuleError('BepViet2026', false)?.includes('8 ký tự'));
});

test('triggers password rotation reminder every 1 or 2 months continuously', () => {
  const now = Date.parse('2026-12-02T12:00:00.000Z');
  const day29 = new Date(now - 29 * 86_400_000).toISOString();
  const day31 = new Date(now - 31 * 86_400_000).toISOString();
  const day61 = new Date(now - 61 * 86_400_000).toISOString();

  assert.equal(isPasswordRotationDue(day29, 1, now).due, false);
  assert.equal(isPasswordRotationDue(day31, 1, now).due, true);
  assert.equal(isPasswordRotationDue(day31, 2, now).due, false);
  assert.equal(isPasswordRotationDue(day61, 2, now).due, true);
});

test('hashes local passwords with PBKDF2-SHA256 (100k iterations) and transparently upgrades legacy SHA-256 records', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    },
    configurable: true,
    writable: true,
  });

  await saveLocalPassword('user@bepviet.vn', 'BepViet@2026');
  const saved = JSON.parse(store.get('bepviet_local_credentials_v1')!)['user@bepviet.vn'];
  assert.equal(saved.algo, 'pbkdf2-sha256');
  assert.equal(saved.iterations, 100_000);
  assert.equal(saved.salt.length, 32);
  assert.equal(saved.hash.length, 64);

  assert.equal(await verifyLocalPassword('user@bepviet.vn', 'BepViet@2026'), true);
  assert.equal(await verifyLocalPassword('user@bepviet.vn', 'WrongPass@1'), false);

  // Legacy single-pass SHA-256 record should verify and auto-upgrade while preserving changedAt
  const legacySalt = '0123456789abcdef';
  const legacyBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${legacySalt}:OldPass@99`));
  const legacyHash = [...new Uint8Array(legacyBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const oldChangedAt = '2026-09-01T00:00:00.000Z';
  store.set(
    'bepviet_local_credentials_v1',
    JSON.stringify({ 'legacy@bepviet.vn': { salt: legacySalt, hash: legacyHash, changedAt: oldChangedAt } }),
  );

  assert.equal(await verifyLocalPassword('legacy@bepviet.vn', 'OldPass@99'), true);
  const upgraded = JSON.parse(store.get('bepviet_local_credentials_v1')!)['legacy@bepviet.vn'];
  assert.equal(upgraded.algo, 'pbkdf2-sha256');
  assert.equal(upgraded.iterations, 100_000);
  assert.equal(upgraded.changedAt, oldChangedAt);
});
