import { INITIAL_RECIPES } from '../src/data/recipes';
import { RESET_SCOPES, applyBackup, BACKUP_VERSION } from '../src/services/dataManager';
import assert from 'node:assert/strict';
import test from 'node:test';
import { syncRows, readWorldParts, mergeCloudValue, shouldApplyRemote, syncEmailBucket, SYNC_KEYS } from '../src/services/cloudSync';

test('cloud upload, download and sign-out only transfer the active email bucket', () => {
  const a = 'a@example.com';
  const b = 'b@example.com';
  const local = JSON.stringify({ [a]: [1], [b]: [2] });
  const remote = JSON.stringify({ [a]: [3], [b]: [4] });
  assert.deepEqual(JSON.parse(syncEmailBucket(a.toUpperCase(), local)), { [a]: [1] });
  assert.deepEqual(JSON.parse(syncEmailBucket(a, remote, local)), { [a]: [3], [b]: [2] });
  assert.deepEqual(JSON.parse(syncEmailBucket(a, '', local)), { [b]: [2] });
  assert.equal(syncEmailBucket(a, '[1]'), '');
  assert.equal(syncEmailBucket(a, JSON.stringify({ [b]: [4] }), local), local);
  assert.throws(() => syncEmailBucket(null, local));
  assert.throws(() => syncEmailBucket(a, remote, 'broken'));
});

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

test('mergeCloudValue handles real email-keyed maps for downloadedRecipes, shoppingList, pantry, and kitchenFinance', () => {
  const email = 'lan@bepviet.vn';
  const mergedDl = JSON.parse(
    mergeCloudValue(
      SYNC_KEYS.downloadedRecipes,
      JSON.stringify({ [email]: ['pho-bo'] }),
      JSON.stringify({ [email]: ['bun-cha'] }),
    ),
  );
  assert.deepEqual(mergedDl[email].sort(), ['bun-cha', 'pho-bo']);

  const mergedShop = JSON.parse(
    mergeCloudValue(
      SYNC_KEYS.shoppingList,
      JSON.stringify({ [email]: [{ id: 's1', name: 'Hành' }] }),
      JSON.stringify({ [email]: [{ id: 's2', name: 'Tỏi' }] }),
    ),
  );
  assert.equal(mergedShop[email].length, 2);

  const mergedFinance = JSON.parse(
    mergeCloudValue(
      SYNC_KEYS.kitchenFinance,
      JSON.stringify({
        [email]: {
          monthlyBudgetVnd: 5_000_000,
          spendRecords: [{ id: 'sp1', amountVnd: 100_000 }],
          rescuedRecords: [],
          homeMealsCookedByMonth: { '2026-12': 3 },
        },
      }),
      JSON.stringify({
        [email]: {
          monthlyBudgetVnd: 5_000_000,
          spendRecords: [{ id: 'sp2', amountVnd: 200_000 }, { id: 'sp1', amountVnd: 100_000, voided: true, updatedAt: '2026-12-20T01:00:00Z' }],
          rescuedRecords: [{ id: 'rs1', itemName: 'Cà chua' }],
          homeMealsCookedByMonth: { '2026-12': 5 },
        },
      }),
    ),
  );
  assert.equal('homeMealsCookedByMonth' in mergedFinance, false);
  assert.equal(mergedFinance[email].spendRecords.length, 2);
  assert.equal(mergedFinance[email].spendRecords[0].voided, true);
  assert.equal(mergedFinance[email].rescuedRecords.length, 1);
  assert.equal(mergedFinance[email].homeMealsCookedByMonth['2026-12'], 5);
});

test('world recipes merge by id, keep local repairs and survive custom reset', () => {
  const key = SYNC_KEYS.worldRecipes;
  const dish = INITIAL_RECIPES[0];
  const local = JSON.stringify([{ ...dish, id: 'one' }]);
  const remote = JSON.stringify([{ ...dish, id: 'one', title: 'Old' }, { ...dish, id: 'two' }]);
  const merged = JSON.parse(mergeCloudValue(key, local, remote));
  assert.deepEqual(merged.map((r: { id: string }) => r.id), ['one', 'two']);
  assert.notEqual(merged[0].title, 'Old');
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map([[key as string, local]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  } });
  try {
    applyBackup({ app: 'bepviet', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data: { [key]: remote } });
    assert.deepEqual(JSON.parse(store.get(key)!), merged);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
  assert.equal(RESET_SCOPES.find(scope => scope.id === 'custom')?.keys?.includes(key), false);
});

test('world sync splits UTF-8 safely and refuses a partial catalog', () => {
  const key = SYNC_KEYS.worldRecipes;
  const value = 'á'.repeat(689_999) + '🍜' + 'ệ'.repeat(300_000);
  const rows = syncRows('user', key, value);
  assert.ok(rows.length > 1);
  assert.ok(rows.every(row => Buffer.byteLength(row.value) <= 2_097_152));
  const wire = rows.map(row => ({ ...row, value: Buffer.from(row.value).toString() }));
  assert.equal(readWorldParts(rows[0].value, wire.reverse()), value);
  assert.throws(() => readWorldParts(rows[0].value, rows.slice(1)), /part/);
  assert.equal(readWorldParts('[]', rows), '[]');
});

test('a trusted remote photo fills a missing photo without replacing the local dish', () => {
  const dish = INITIAL_RECIPES[0];
  const image = 'https://beptruong.edu.vn/mon-an.jpg';
  const merged = mergeCloudValue(SYNC_KEYS.worldRecipes, JSON.stringify([{ ...dish, image: '' }]),
    JSON.stringify([{ ...dish, title: 'Old', image }]));
  const [result] = JSON.parse(merged);
  assert.equal(result.image, image);
  assert.notEqual(result.title, 'Old');
});
