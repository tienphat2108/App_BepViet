import { applyBackup, buildBackup } from '../src/services/dataManager';
import { collectCookingDays, computeCookingStreak } from '../src/utils/gamificationSync';
import { INITIAL_USER, saveUser, loadUser, loadUserProfileByEmail } from '../src/services/storage';
import type { DishVerificationSubmission } from '../src/types';
import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteCook, loadJournal, mastery, recordCook, reminder } from '../src/services/cookJournal';

test('journal isolation, mastery thresholds and latest nonempty note', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: {
    getItem: store.get.bind(store), setItem: store.set.bind(store), removeItem: store.delete.bind(store)
  }, configurable: true });
  const cook = (rating: number, nextTimeNote = '') => recordCook('a', {
    recipeId: 'pho', servings: 2, rating, nextTimeNote, tasteOutcome: 'balanced'
  });
  assert.equal(cook(0), null);
  assert.equal(mastery([]), 'none');
  assert.equal(mastery(cook(5, 'old')!), 'beginner');
  assert.equal(mastery(cook(5, 'new')!), 'beginner');
  assert.equal(mastery(cook(4)!), 'signature');
  assert.equal(mastery(cook(4)!), 'signature');
  assert.equal(mastery(cook(1)!), 'familiar');
  assert.equal(mastery(cook(1)!), 'signature');
  assert.equal(reminder(loadJournal('a','pho')!), 'new');
  assert.deepEqual(loadJournal('b','pho'), []);
  assert.deepEqual(loadJournal('a','bun'), []);
  const entries = loadJournal('a', 'pho')!;
  const id = entries.find(e => e.nextTimeNote === 'new')!.id;
  assert.deepEqual(deleteCook('b', 'pho', id), []);
  assert.deepEqual(deleteCook('a', 'pho', 'unknown'), entries);
  const remaining = deleteCook('a', 'pho', id)!;
  assert.equal(remaining.length, 5);
  assert.equal(mastery(remaining), 'familiar');
  assert.equal(reminder(loadJournal('a', 'pho')!), 'old');
  for (const entry of remaining) deleteCook('a', 'pho', entry.id);
  assert.equal(store.size, 0);
  cook(5);
  store.set([...store.keys()][0], 'broken');
  assert.equal(deleteCook('a', 'pho', id), null);
  assert.equal(cook(5), null);
  assert.equal([...store.values()][0], 'broken');
});

test('strict streak spans weeks, years and local daylight changes without a freeze', () => {
  const days = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-03'];
  assert.equal(computeCookingStreak(days, new Date(2027, 0, 4, 23)), 4);
  assert.equal(computeCookingStreak(days, new Date(2027, 0, 5)), 0);
  assert.equal(computeCookingStreak([...days, '2027-01-05'], new Date(2027, 0, 5)), 1);
  assert.equal(computeCookingStreak(['2026-03-07', '2026-03-08', '2026-03-09'], new Date(2026, 2, 9)), 3);
  assert.equal(computeCookingStreak(['2024-02-29', '2024-03-01'], new Date(2024, 2, 1)), 2);
});

test('archived cooking days survive truncation, reload and switching accounts', async () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value),
    key: (i: number) => [...values.keys()][i], get length() { return values.size; },
  } });
  const user = { ...INITIAL_USER, id: 'day-a', email: 'a@example.test', provider: 'email' as const };
  for (let i = 10; i <= 20; i++) saveUser({ ...user, pantryCookingDays: ['2026-12-' + i] });
  assert.equal(loadUser().cookingDays?.length, 11);
  saveUser({ ...user, id: 'day-b', email: 'b@example.test' });
  assert.deepEqual(loadUser().cookingDays, []);
  const a = loadUserProfileByEmail(user.email)!;
  saveUser(a);
  const backup = buildBackup(a.id);
  saveUser({ ...a, pantryCookingDays: ['2026-12-21'] });
  await applyBackup(backup, a.id);
  assert.equal(loadUser().cookingDays?.length, 12);
  const photo = { recipeId: 'pho', userId: a.id, status: 'approved', submittedAt: new Date(2026, 11, 22, 0, 5).toISOString() } as DishVerificationSubmission;
  const days = collectCookingDays(a, ['2026-12-21', '2026-02-30'], [
    photo, { ...photo, userEmail: 'b@example.test', submittedAt: '2026-12-24' },
    { ...photo, status: 'pending', submittedAt: '2026-12-25' },
  ]);
  assert.equal(days.size, 13);
  assert.equal(computeCookingStreak(days, new Date(2026, 11, 22)), 13);
});
