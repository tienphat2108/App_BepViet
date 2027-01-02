import assert from 'node:assert/strict';
import test from 'node:test';
import { applyBackup, buildBackup, getStorageUsage, readBackup, resetScope, restoreSnapshot } from '../src/services/dataManager';
import { loadProgress } from '../src/services/academyProgress';

test('weekly budget reset and undo isolate guest session and member accounts', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  installMemoryLocalStorage();
  Object.defineProperty(globalThis, 'sessionStorage', { value: localStorage, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  });
  const store = installMemoryLocalStorage();
  const guest = 'bepviet_weekly_budget_v1:guest:2026-12-21';
  const a = guest.replace('guest', 'a@example.test');
  const b = guest.replace('guest', 'b@example.test');
  sessionStorage.setItem('bepviet_guest_kitchen_v1', '{}');
  sessionStorage.setItem(guest, '600000');
  store.set(a, '900000');
  store.set(b, '1200000');
  const { snapshot } = resetScope('all');
  assert.equal(sessionStorage.getItem('bepviet_guest_kitchen_v1'), null);
  assert.equal(sessionStorage.getItem(guest), null);
  assert.equal(store.get(a), '900000');
  restoreSnapshot(snapshot);
  assert.equal(sessionStorage.getItem('bepviet_guest_kitchen_v1'), '{}');
  assert.equal(sessionStorage.getItem(guest), '600000');
  store.set('bepviet_user_v1', JSON.stringify({ id: 'a', email: 'a@example.test' }));
  const profiles = 'bepviet_user_profiles_v1';
  store.set(profiles, JSON.stringify({ 'a@example.test': { id: 'a' }, 'b@example.test': { id: 'b' } }));
  const reset = resetScope('all', 'a');
  assert.deepEqual(JSON.parse(store.get(profiles)!), { 'b@example.test': { id: 'b' } });
  assert.equal(store.has(a), false);
  assert.equal(store.get(b), '1200000');
  assert.equal(sessionStorage.getItem(guest), '600000');
  restoreSnapshot(reset.snapshot);
  assert.equal(JSON.parse(store.get(profiles)!)['a@example.test'].id, 'a');
});
import { CHAT_GROUPS_STORAGE_KEY as groupsKey, CHAT_HISTORY_PREFIX as historyPrefix, removeOwnerChats } from '../src/services/messages';
import { CHATBOT_CUSTOM_KB_KEY, CHATBOT_KB_PREFIX, loadCustomChatbotKnowledge, saveCustomChatbotKnowledge, createCustomKnowledgeEntry } from '../src/services/chatbotCustomKnowledge';
import { hasChatConsent } from '../src/services/tphaseChat';
import { AI_CHAT_CONSENT_KEY } from '../src/data/privacy';

test('AI consent and private teaching entries cannot transfer to another member or guest', async () => {
  const store = installMemoryLocalStorage();
  const email = 'a@example.test';
  const entry = createCustomKnowledgeEntry({ keywordsText: 'súp', answer: 'riêng tư' })!;
  store.set('bepviet_user_v1', JSON.stringify({ id: 'a', email }));
  store.set(AI_CHAT_CONSENT_KEY, '1');
  store.set(CHATBOT_CUSTOM_KB_KEY, JSON.stringify([entry]));
  assert.equal(hasChatConsent('a'), false);
  assert.deepEqual(loadCustomChatbotKnowledge(email), []);
  store.set(AI_CHAT_CONSENT_KEY, 'a');
  assert.equal(hasChatConsent('a'), true);
  assert.equal(hasChatConsent('b'), false);
  assert.equal(hasChatConsent(), false);
  saveCustomChatbotKnowledge(email, [entry]);
  assert.deepEqual(loadCustomChatbotKnowledge('b@example.test'), []);
  const backup = buildBackup('a');
  assert.ok(backup.data[CHATBOT_KB_PREFIX + email]);
  assert.ok(!backup.data[CHATBOT_CUSTOM_KB_KEY] && !backup.data[AI_CHAT_CONSENT_KEY]);
  removeOwnerChats(email);
  await applyBackup(backup, 'b');
  assert.deepEqual(loadCustomChatbotKnowledge(email), []);
  await applyBackup(backup, 'a');
  resetScope('all');
  assert.equal(loadCustomChatbotKnowledge(email).length, 1);
  resetScope('all', 'a');
  assert.deepEqual(loadCustomChatbotKnowledge(email), []);
  assert.ok(store.has(CHATBOT_CUSTOM_KB_KEY));
});

test('chat backups, guest reset, undo and cloud cleanup keep other owners intact', async () => {
  const store = installMemoryLocalStorage();
  const email = 'a@example.test';
  const group = { id: 'g', name: 'A', createdAt: '2026-12-26', members: [], messages: [] };
  const history = JSON.stringify([{ id: '1', text: 'private', sender: 'user', createdAt: '2026-12-26' }]);
  store.set('bepviet_user_v1', JSON.stringify({ id: 'a', email, provider: 'email' }));
  store.set(groupsKey, JSON.stringify({ byOwner: { guest: [], [email]: [group] } }));
  store.set(historyPrefix + email, history);
  store.set(historyPrefix + 'guest', '[]');
  store.set(`bepviet_weekly_budget_v1:${email}:2026-12-21`, '900000');
  const buckets = () => JSON.parse(store.get(groupsKey)!).byOwner;
  const backup = buildBackup('a');
  assert.equal(buildBackup().data[historyPrefix + email], undefined);
  assert.deepEqual(JSON.parse(buildBackup().data[groupsKey]).byOwner, { guest: [] });
  assert.deepEqual(JSON.parse(backup.data[groupsKey]).byOwner, { [email]: [group] });
  const { snapshot } = resetScope('all');
  assert.deepEqual(buckets(), { [email]: [group] });
  assert.equal(store.get(historyPrefix + email), history);
  assert.equal(store.get(`bepviet_weekly_budget_v1:${email}:2026-12-21`), '900000');
  restoreSnapshot(snapshot);
  removeOwnerChats(email.toUpperCase());
  assert.deepEqual(buckets(), { guest: [] });
  assert.equal(store.get(historyPrefix + 'guest'), '[]');
  assert.equal(store.has(historyPrefix + email), false);
  await applyBackup(backup, 'a');
  assert.deepEqual(buckets(), { guest: [], [email]: [group] });
  assert.equal(store.get(historyPrefix + email), history);
  backup.data[groupsKey] = JSON.stringify({ byOwner: { [email]: [{}] } });
  await assert.rejects(() => applyBackup(backup, 'a'), /invalid-groups/);
});
import { loadJournal, recordCook } from '../src/services/cookJournal';
import { createDefaultFamilyState, FAMILY_KITCHEN_KEY } from '../src/services/familyKitchen';
import { KITCHEN_FINANCE_KEY } from '../src/services/kitchenFinance';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mock = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });
  return store;
}

test('six private stores export and restore only the active account, including legacy multi-owner files', async () => {
  const store = installMemoryLocalStorage();
  const a = 'a@example.test', b = 'b@example.test';
  store.set('bepviet_user_v1', JSON.stringify({ id: 'A', email: a.toUpperCase(), provider: 'email' }));
  const family = createDefaultFamilyState({ name: 'Lan' });
  const finance = { monthlyBudgetVnd: 900000, spendRecords: [], rescuedRecords: [], homeMealsCookedByMonth: { '2026-12': 1 } };
  const buckets = {
    [FAMILY_KITCHEN_KEY]: family, [KITCHEN_FINANCE_KEY]: finance,
    bepviet_shopping_list_v1: [], bepviet_pantry_v1: { items: [] },
    bepviet_friends_v1: { friends: [], incoming: [], outgoing: [] }, bepviet_messages_v1: {},
  };
  for (const [key, data] of Object.entries(buckets)) store.set(key, JSON.stringify({ [a]: data, [b]: { private: true } }));
  assert.deepEqual(buildBackup().data, {});
  const bundle = buildBackup('A');
  const read = () => readBackup(new File([JSON.stringify(bundle)], 'backup.json'), 'A');
  for (const [key, data] of Object.entries(buckets)) {
    assert.deepEqual(JSON.parse(bundle.data[key]), { [a]: data });
    bundle.data[key] = store.get(key)!;
    store.set(key, JSON.stringify({ [b]: { newer: true } }));
  }
  const parsed = await read();
  await applyBackup(parsed, 'A');
  for (const [key, data] of Object.entries(buckets)) {
    assert.deepEqual(JSON.parse(store.get(key)!), { [a]: data, [b]: { newer: true } });
  }
  const before = new Map(store);
  for (const [key, raw] of [
    [FAMILY_KITCHEN_KEY, '{'],
    [FAMILY_KITCHEN_KEY, JSON.stringify({ [a]: { ...family, members: [null] } })],
    [KITCHEN_FINANCE_KEY, JSON.stringify({ [a]: { ...finance, monthlyBudgetVnd: -1 } })],
    [KITCHEN_FINANCE_KEY, '{"__proto__":{}}'],
  ]) {
    const old = bundle.data[key];
    bundle.data[key] = raw;
    await assert.rejects(read);
    await assert.rejects(() => applyBackup(bundle, 'A'));
    bundle.data[key] = old;
  }
  const write = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key === KITCHEN_FINANCE_KEY) throw new Error('quota');
    write(key, value);
  };
  parsed.data[FAMILY_KITCHEN_KEY] = JSON.stringify({ [a]: { ...family, householdName: 'Changed' } });
  await assert.rejects(() => applyBackup(parsed, 'A'), /quota/);
  assert.deepEqual(store, before);
});

test('reset and undo roll back partial writes and leave untouched accounts alone', () => {
  const store = installMemoryLocalStorage();
  const first = 'academy:guest';
  const second = 'academy:v2:guest';
  const pantry = 'bepviet_pantry_v1';
  store.set(first, '{"cut":1}');
  store.set(second, '{"cut":2}');
  store.set(pantry, '{"other":{}}');
  const before = new Map(store);
  const remove = localStorage.removeItem;
  localStorage.removeItem = key => {
    if (key === second) throw new Error('blocked');
    remove(key);
  };
  assert.throws(() => resetScope('all'), /blocked/);
  assert.deepEqual(store, before);
  localStorage.removeItem = remove;
  const { snapshot } = resetScope('all');
  store.set(pantry, '{"other":{"updated":true}}');
  const write = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key === second) throw new Error('quota');
    write(key, value);
  };
  assert.throws(() => restoreSnapshot(snapshot), /quota/);
  assert.equal(store.has(first), false);
  localStorage.setItem = write;
  restoreSnapshot(snapshot);
  assert.equal(store.get(pantry), '{"other":{"updated":true}}');
  assert.equal(store.get(first), before.get(first));
});

test('reset validates shared storage before deleting any keys', () => {
  const store = installMemoryLocalStorage();
  store.set('academy:guest', '{}');
  store.set('bepviet_pantry_v1', '{');
  const before = new Map(store);
  assert.throws(() => resetScope('all'));
  assert.deepEqual(store, before);
});

test('all-data reset counts both academy versions and journals, undo restores exact values', () => {
  const store = installMemoryLocalStorage();
  store.set('academy:guest', '{"cut":0}');
  store.set('academy:v2:guest', '{"cut":2}');
  store.set('cookJournal:["guest","pho"]', '[]');
  store.set('other-app', 'keep');
  store.set('cookJournal:unrelated', 'keep');
  const before = new Map(store);
  assert.equal(getStorageUsage().keyCount, 3);
  assert.equal(resetScope('log').keys.length, 0);
  const { snapshot } = resetScope('all');
  assert.deepEqual([...store.keys()], ['other-app', 'cookJournal:unrelated']);
  assert.deepEqual(loadProgress(), {});
  restoreSnapshot(snapshot);
  assert.deepEqual(store, before);
});

test('backup migrates old progress, isolates profiles and validates before writing', async () => {
  const store = installMemoryLocalStorage();
  const input = { recipeId: 'pho', rating: 5, servings: 2, tasteOutcome: 'balanced' as const, nextTimeNote: 'less salt' };
  const entries = recordCook('a', input);
  assert.ok(entries);
  recordCook('b', input);
  store.set('academy:a', '{"cut":0}');
  store.set('academy:v2:b', '{"taste":3}');
  const bundle = buildBackup('a');
  const journal = 'cookJournal:["a","pho"]';
  assert.deepEqual(Object.keys(bundle.data).sort(), ['academy:v2:a', journal]);
  const file = () => new File([JSON.stringify(bundle)], 'backup.json');
  await assert.rejects(readBackup(file(), 'b'));
  await assert.rejects(() => applyBackup(bundle, 'b'));
  store.delete(journal);
  store.delete('academy:a');
  await applyBackup(await readBackup(file(), 'a'), 'a');
  assert.deepEqual(loadProgress('a'), { cut: 2 });
  assert.deepEqual(loadJournal('a', 'pho'), entries);
  assert.deepEqual(loadProgress('b'), { taste: 3 });
  const before = new Map(store);
  bundle.data.bepviet_theme_v1 = 'dark';
  bundle.data[journal] = JSON.stringify([{ ...entries[0], recipeId: 'bun' }]);
  await assert.rejects(readBackup(file(), 'a'));
  await assert.rejects(() => applyBackup(bundle, 'a'));
  bundle.data[journal] = JSON.stringify(entries);
  bundle.data['academy:v2:a'] = '{"cut":3}';
  await assert.rejects(readBackup(file(), 'a'));
  assert.deepEqual(store, before);
});

test('buildBackup excludes credentials, system accounts, sessions, verifications and privilege fields', () => {
  const store = installMemoryLocalStorage();
  store.set('bepviet_local_credentials_v1', JSON.stringify({ 'a@b.vn': { salt: 's', hash: 'h' } }));
  store.set('bepviet_password_changed_v1', JSON.stringify({ 'a@b.vn': '2026-01-01T00:00:00Z' }));
  store.set('bepviet_system_users_v1', JSON.stringify([{ email: 'admin@bepviet.vn', role: 'super_admin' }]));
  store.set('bepviet_auth_session_v1', '1');
  store.set('bepviet_verifications_v1', JSON.stringify({ 'a@b.vn': { phone: '0909' } }));
  store.set('bepviet_user_v1', JSON.stringify({ id: 'u1', email: 'a@b.vn', name: 'An', role: 'super_admin', status: 'active' }));
  store.set('bepviet_theme_v1', 'dark');

  assert.equal(buildBackup().data.bepviet_user_v1, undefined);
  const bundle = buildBackup('u1');
  assert.equal('bepviet_local_credentials_v1' in bundle.data, false);
  assert.equal('bepviet_password_changed_v1' in bundle.data, false);
  assert.equal('bepviet_system_users_v1' in bundle.data, false);
  assert.equal('bepviet_auth_session_v1' in bundle.data, false);
  assert.equal('bepviet_verifications_v1' in bundle.data, false);
  assert.equal(bundle.data.bepviet_theme_v1, 'dark');

  const exportedUser = JSON.parse(bundle.data.bepviet_user_v1);
  assert.equal(exportedUser.name, 'An');
  assert.equal('role' in exportedUser, false);
  assert.equal('status' in exportedUser, false);
});

test('readBackup and applyBackup block injected sensitive keys and prevent role/account escalation', async () => {
  const store = installMemoryLocalStorage();
  store.set(
    'bepviet_user_v1',
    JSON.stringify({ id: 'u-normal', email: 'user@bepviet.vn', provider: 'email', name: 'Old', role: 'user', status: 'active' }),
  );
  store.set('bepviet_local_credentials_v1', '{"orig":true}');

  const craftedPayload = JSON.stringify({
    app: 'bepviet',
    version: 1,
    exportedAt: '2026-12-03T00:00:00Z',
    data: {
      bepviet_local_credentials_v1: '{"hacked":true}',
      bepviet_system_users_v1: '[{"email":"evil@x.vn","role":"super_admin"}]',
      bepviet_user_v1: JSON.stringify({
        id: 'u-admin',
        email: 'admin@bepviet.vn',
        provider: 'google',
        name: 'New Name',
        role: 'super_admin',
        status: 'suspended',
        favoriteRecipeIds: ['pho-bo'],
      }),
      bepviet_theme_v1: 'dark',
    },
  });

  const fakeFile = new File([craftedPayload], 'crafted.json', { type: 'application/json' });
  const guest = await readBackup(fakeFile);
  assert.equal(guest.data.bepviet_user_v1, undefined);
  const parsed = await readBackup(fakeFile, 'u-normal');

  assert.equal('bepviet_local_credentials_v1' in parsed.data, false);
  assert.equal('bepviet_system_users_v1' in parsed.data, false);
  assert.equal(parsed.data.bepviet_theme_v1, 'dark');

  await applyBackup(parsed, 'u-normal');
  assert.equal(store.get('bepviet_local_credentials_v1'), '{"orig":true}');
  assert.equal(store.get('bepviet_system_users_v1'), undefined);
  assert.equal(store.get('bepviet_theme_v1'), 'dark');

  const restoredUser = JSON.parse(store.get('bepviet_user_v1')!);
  assert.equal(restoredUser.id, 'u-normal');
  assert.equal(restoredUser.email, 'user@bepviet.vn');
  assert.equal(restoredUser.provider, 'email');
  assert.equal(restoredUser.role, 'user');
  assert.equal(restoredUser.status, 'active');
  assert.equal(restoredUser.name, 'New Name');
  assert.deepEqual(restoredUser.favoriteRecipeIds, ['pho-bo']);
});

test('guest and member resets preserve other journals, academy progress and submissions', () => {
  const store = installMemoryLocalStorage();
  const keys = (id: string) => ['academy:' + id, 'academy:v2:' + id, 'cookJournal:' + JSON.stringify([id, 'pho'])];
  for (const id of ['guest', 'a', 'b']) for (const key of keys(id)) store.set(key, '[]');
  const submissions = 'bepviet_submissions_v1';
  store.set(submissions, JSON.stringify([{ userId: 'a' }, { userId: 'b' }]));
  resetScope('all');
  assert.ok(keys('guest').every(key => !store.has(key)));
  assert.ok(keys('a').every(key => store.has(key)));
  const { snapshot } = resetScope('all', 'a');
  assert.ok(keys('a').every(key => !store.has(key)));
  assert.ok(keys('b').every(key => store.has(key)));
  assert.deepEqual(JSON.parse(store.get(submissions)!), [{ userId: 'b' }]);
  restoreSnapshot(snapshot);
  assert.ok(keys('a').every(key => store.has(key)));
});

test('restore cannot replace another account’s recipes or borrow its approved submission', async () => {
  const store = installMemoryLocalStorage();
  const recipes = 'bepviet_custom_recipes_v1';
  const submissions = 'bepviet_submissions_v1';
  const other = { id: 'dish', authorId: 'b', isPrivate: true };
  const approved = { id: 'photo', userId: 'b', status: 'approved' };
  store.set(recipes, JSON.stringify([other]));
  store.set(submissions, JSON.stringify([approved]));
  const bundle = buildBackup('a');
  bundle.data[recipes] = JSON.stringify([{ ...other, authorId: 'a' }]);
  bundle.data[submissions] = JSON.stringify([{ ...approved, userId: 'a' }]);
  await applyBackup(bundle, 'a');
  assert.deepEqual(JSON.parse(store.get(recipes)!), [other]);
  assert.deepEqual(JSON.parse(store.get(submissions)!), [approved]);
});

test('guest backup excludes other accounts downloaded/private recipes and guest reset preserves credentials & victim buckets', () => {
  const store = installMemoryLocalStorage();
  store.set('bepviet_downloaded_recipes', JSON.stringify({ 'victim@bepviet.vn': ['thit-kho-tau'] }));
  store.set('bepviet_custom_recipes_v1', JSON.stringify([
    { id: 'priv-1', title: 'Bí quyết riêng', isPrivate: true, author: { email: 'victim@bepviet.vn', name: 'V', avatar: '' } },
  ]));
  store.set('bepviet_local_credentials_v1', JSON.stringify({ 'victim@bepviet.vn': { salt: 's', hash: 'h' } }));
  store.set('bepviet_messages_v1', JSON.stringify({ 'victim@bepviet.vn': [{ id: 'm1', senderKey: 'a', receiverKey: 'b', text: 'hi', createdAt: '2026-12-01' }] }));

  const guestBundle = buildBackup('guest');
  assert.equal(guestBundle.data.bepviet_downloaded_recipes, undefined);
  assert.equal(guestBundle.data.bepviet_custom_recipes_v1, undefined);

  resetScope('all', 'guest');
  assert.ok(store.get('bepviet_local_credentials_v1')?.includes('victim@bepviet.vn'));
  assert.ok(store.get('bepviet_messages_v1')?.includes('victim@bepviet.vn'));
  assert.ok(store.get('bepviet_custom_recipes_v1')?.includes('priv-1'));
});

test('guest reset preserves shared state and backup cannot publish forged posts', async () => {
  const store = installMemoryLocalStorage();
  const keys = ['cloud_meta', 'consent', 'ai_chat_consent', 'ai_vision_consent', 'web_push', 'food_log', 'meal_plan'];
  for (const key of keys) store.set('bepviet_' + key + '_v1', '{}');
  resetScope('all', 'guest');
  for (const key of keys) assert.equal(store.get('bepviet_' + key + '_v1'), '{}');
  store.set('bepviet_user_v1', JSON.stringify({ id: 'a', email: 'a@example.test', role: 'user' }));
  const bundle = buildBackup('a');
  const key = 'bepviet_custom_recipes_v1';
  const post = { id: 'own', author: { id: 'a', email: 'a@example.test' }, isPrivate: false, isApproved: true, moderationStatus: 'approved' };
  bundle.data = { [key]: JSON.stringify([post, { ...post, id: 'other', author: { email: 'b@example.test' } }]) };
  await applyBackup(bundle, 'a');
  assert.deepEqual(JSON.parse(store.get(key)!), [{ ...post, moderationStatus: 'pending', isApproved: false }]);
  resetScope('all', 'a');
  for (const protectedKey of keys.slice(0, 5)) assert.equal(store.get('bepviet_' + protectedKey + '_v1'), '{}');
});
