import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeCloudValue, shouldApplyRemote, SYNC_KEYS } from '../src/services/cloudSync';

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

test('mergeCloudValue preserves concurrent items across devices instead of whole-key overwrite', () => {
  const phoneShopping = JSON.stringify([
    { id: 'item-1', name: 'Hành lá', checked: true },
    { id: 'item-phone', name: 'Ớt hiểm', checked: false },
  ]);
  const laptopShopping = JSON.stringify([
    { id: 'item-1', name: 'Hành lá', checked: false },
    { id: 'item-laptop', name: 'Cà chua', checked: false },
  ]);
  const mergedShopping = JSON.parse(mergeCloudValue(SYNC_KEYS.shoppingList, phoneShopping, laptopShopping));
  assert.equal(mergedShopping.length, 3);
  assert.equal(mergedShopping.find((x: { id: string }) => x.id === 'item-1').checked, true);
  assert.ok(mergedShopping.some((x: { id: string }) => x.id === 'item-laptop'));

  const localRecipes = JSON.stringify([{ id: 'r1', title: 'Bản cũ', updatedAt: '2026-12-20T08:00:00Z' }]);
  const remoteRecipes = JSON.stringify([
    { id: 'r1', title: 'Bản mới hơn', updatedAt: '2026-12-20T09:00:00Z' },
    { id: 'r2', title: 'Món thêm trên laptop', updatedAt: '2026-12-20T09:05:00Z' },
  ]);
  const mergedRecipes = JSON.parse(mergeCloudValue(SYNC_KEYS.customRecipes, localRecipes, remoteRecipes));
  assert.equal(mergedRecipes.length, 2);
  assert.equal(mergedRecipes[0].title, 'Bản mới hơn');

  const mergedFoodLog = JSON.parse(
    mergeCloudValue(
      SYNC_KEYS.foodLog,
      JSON.stringify({ '2026-12-21': [{ id: 'f1', name: 'Phở' }] }),
      JSON.stringify({ '2026-12-21': [{ id: 'f2', name: 'Chuối' }], '2026-12-20': [{ id: 'f0', name: 'Cơm' }] }),
    ),
  );
  assert.equal(mergedFoodLog['2026-12-21'].length, 2);
  assert.equal(mergedFoodLog['2026-12-20'].length, 1);

  const mergedWellness = JSON.parse(
    mergeCloudValue(
      SYNC_KEYS.wellnessLog,
      JSON.stringify({ waterByDate: { '2026-12-21': 750 }, habitsByDate: { '2026-12-21': ['sleep'] } }),
      JSON.stringify({ waterByDate: { '2026-12-21': 1250 }, habitsByDate: { '2026-12-21': ['walk'] } }),
    ),
  );
  assert.equal(mergedWellness.waterByDate['2026-12-21'], 1250);
  assert.deepEqual(mergedWellness.habitsByDate['2026-12-21'].sort(), ['sleep', 'walk']);
});
