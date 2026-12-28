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
