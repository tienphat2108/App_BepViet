import { INITIAL_USER } from '../src/services/storage';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { RESET_SCOPES, applyBackup, BACKUP_VERSION } from '../src/services/dataManager';
import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteHealthLogs, pinCloudProfile, remainingRecipesAfterSignOut, syncRecipeList, executeSafeCloudSignOut, isKeyAllowedForCloudSync, serializeForCloud, syncRows, readWorldParts, mergeCloudValue, shouldApplyRemote, syncEmailBucket, SYNC_KEYS, type SyncKey } from '../src/services/cloudSync';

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

test('world recipes merge by id, keep local repairs and survive custom reset', async () => {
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
    await applyBackup({ app: 'bepviet', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data: { [key]: remote } });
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

test('executeSafeCloudSignOut blocks sign-out on partial flush failure, succeeds on retry, and isolates on force', async () => {
  const dirty = new Set<SyncKey>([SYNC_KEYS.pantry, SYNC_KEYS.shoppingList]);
  let timersCancelled = 0;
  let remoteSignOutCalls = 0;
  let clearLocalCalls = 0;
  let blockedKeys: SyncKey[] = [];
  let networkRecovered = false;

  const deps = {
    signedIn: true,
    cancelTimers: () => { timersCancelled += 1; },
    flushDirty: async () => {
      let pushed = 0;
      if (dirty.delete(SYNC_KEYS.pantry)) pushed += 1;
      if (networkRecovered && dirty.delete(SYNC_KEYS.shoppingList)) pushed += 1;
      return pushed;
    },
    getMeta: () => ({ ownerId: 'A', dirtyAt: Object.fromEntries(Array.from(dirty, key => [key, 1])) }),
    remoteSignOut: async () => {
      remoteSignOutCalls += 1;
    },
    clearLocal: () => { clearLocalCalls += 1; },
    onBlocked: (keys: SyncKey[]) => { blockedKeys = keys; },
  };

  // 1. Offline partial failure: keep session and local data intact.
  const blocked = await executeSafeCloudSignOut(deps, { force: false });
  assert.equal(blocked.signedOut, false);
  assert.deepEqual(blocked.pendingKeys, [SYNC_KEYS.shoppingList]);
  assert.deepEqual(blockedKeys, [SYNC_KEYS.shoppingList]);
  assert.equal(timersCancelled, 1);
  assert.equal(remoteSignOutCalls, 0);
  assert.equal(clearLocalCalls, 0);

  // 2. Force exit while still offline: discard pending edits and always clear local keys for A-B isolation.
  const forced = await executeSafeCloudSignOut(deps, { force: true });
  assert.equal(forced.signedOut, true);
  assert.deepEqual(forced.pendingKeys, []);
  assert.equal(remoteSignOutCalls, 1);
  assert.equal(clearLocalCalls, 1);

  // 3. Normal retry after network recovers: flush remaining key, sign out cleanly, and clear local keys.
  networkRecovered = true;
  const recovered = await executeSafeCloudSignOut(deps, { force: false });
  assert.equal(recovered.signedOut, true);
  assert.deepEqual(recovered.pendingKeys, []);
  assert.equal(remoteSignOutCalls, 2);
  assert.equal(clearLocalCalls, 2);
});

test('sign-out preserves local data on a stale owner, late edits or failed session removal', async () => {
  let ownerId = 'A';
  let stamp = 1;
  const deps = {
    signedIn: true,
    cancelTimers: () => {},
    flushDirty: async () => 0,
    getMeta: () => ({ ownerId, dirtyAt: { [SYNC_KEYS.pantry]: stamp } }),
    remoteSignOut: async () => { stamp++; },
    clearLocal: () => assert.fail('Unexpected local cleanup'),
  };
  const options = { expectedOwnerId: 'A', force: true };
  assert.equal((await executeSafeCloudSignOut(deps, options)).signedOut, false);
  await assert.rejects(executeSafeCloudSignOut({
    ...deps, remoteSignOut: async () => { throw new Error('Session retained'); },
  }, options), /Session retained/);
  await assert.rejects(executeSafeCloudSignOut({
    ...deps, remoteSignOut: async () => { ownerId = 'B'; },
  }, options), { code: 'unauthenticated' });
  await assert.rejects(executeSafeCloudSignOut(deps, options), { code: 'unauthenticated' });
});

test('sensitive health data stays off cloud sync until explicitly opted in', () => {
  assert.equal(isKeyAllowedForCloudSync(SYNC_KEYS.foodLog, false), false);
  assert.equal(isKeyAllowedForCloudSync(SYNC_KEYS.wellnessLog, false), false);
  assert.equal(isKeyAllowedForCloudSync(SYNC_KEYS.mealPlan, false), true);
  assert.equal(isKeyAllowedForCloudSync(SYNC_KEYS.foodLog, true), true);
  assert.equal(isKeyAllowedForCloudSync(SYNC_KEYS.wellnessLog, true), true);

  const profileRaw = JSON.stringify({
    id: 'u1',
    name: 'Lan',
    role: 'admin',
    status: 'active',
    joinedDate: '2026-01-01',
    healthProfile: { weight: 58, height: 162, targetDailyCalories: 1750 },
  });
  const withoutHealth = JSON.parse(serializeForCloud(SYNC_KEYS.profile, profileRaw, false));
  assert.equal('healthProfile' in withoutHealth, false);
  assert.equal('role' in withoutHealth, false);
  assert.equal(withoutHealth.name, 'Lan');

  const withHealth = JSON.parse(serializeForCloud(SYNC_KEYS.profile, profileRaw, true));
  assert.deepEqual(withHealth.healthProfile, { weight: 58, height: 162, targetDailyCalories: 1750 });
  assert.equal('role' in withHealth, false);
});

test('cloud profile reconciles cooking days only within the same account', () => {
  const left = JSON.stringify({ email: 'a@example.test', cookingDays: ['2026-12-12'], xpPoints: 7 });
  const merge = (email: string) => JSON.parse(mergeCloudValue(SYNC_KEYS.profile, left,
    JSON.stringify({ email, pantryCookingDays: ['2026-12-10'], xpPoints: 88 })));
  assert.deepEqual(merge('A@example.test').cookingDays, ['2026-12-10', '2026-12-12']);
  assert.equal(merge('a@example.test').xpPoints, 7);
  assert.deepEqual(merge('b@example.test').cookingDays, ['2026-12-12']);
});

test('sync preserves moderation decisions and isolates other authors on a shared device', () => {
  const pending = { id: 'a', author: { email: 'a@test.vn' }, moderationStatus: 'pending' };
  const other = { id: 'b', author: { email: 'b@test.vn' }, moderationStatus: 'rejected', moderationNote: 'Lặp' };
  const local = JSON.stringify([pending, other]);
  assert.deepEqual(JSON.parse(syncRecipeList('a@test.vn', local)), [pending]);
  const decision = { ...pending, moderationStatus: 'approved', updatedAt: '2026-12-30T10:00:00Z' };
  const merged = mergeCloudValue(SYNC_KEYS.customRecipes, local, JSON.stringify([decision]));
  assert.deepEqual(JSON.parse(syncRecipeList('a@test.vn', merged, local)), [other, decision]);
});

test('cloud session pins local identity, hides withdrawn health data and preserves other authors', () => {
  const local = { ...INITIAL_USER, id: 'a', email: 'a@example.test' };
  const incoming = { ...local, id: 'b', email: 'b@example.test', role: 'admin' as const, provider: 'guest' as const,
    healthProfile: { ...local.healthProfile, weight: 83 } };
  assert.deepEqual(pinCloudProfile(local, incoming, false), { ...local, phone: undefined, birthDate: undefined, status: local.status, joinedDate: local.joinedDate });
  assert.equal(pinCloudProfile(local, incoming, true).healthProfile.weight, 83);
  const other = { author: { email: incoming.email }, isPrivate: true };
  const raw = JSON.stringify([other, { author: { email: local.email } }]);
  assert.deepEqual(JSON.parse(remainingRecipesAfterSignOut(raw, local.email.toUpperCase())), [other]);
  assert.equal(remainingRecipesAfterSignOut(raw, null), raw);
  assert.throws(() => remainingRecipesAfterSignOut('{', local.email));
});

test('withdrawal removes only the two health rows for the current account', async () => {
  const calls: unknown[] = [];
  const query = {
    from(table: string) { calls.push(table); return this; },
    delete() { return this; },
    eq(key: string, value: string) { calls.push([key, value]); return this; },
    in(key: string, values: string[]) { calls.push([key, values]); return { error: null }; },
  };
  await deleteHealthLogs(query as unknown as Parameters<typeof deleteHealthLogs>[0], 'a');
  assert.deepEqual(calls, ['user_sync', ['user_id', 'a'], ['data_key', [SYNC_KEYS.foodLog, SYNC_KEYS.wellnessLog]]]);
});
