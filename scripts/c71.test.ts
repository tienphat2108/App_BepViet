import { unsubscribeWebPush, WEB_PUSH_STORAGE_KEY } from '../src/services/webPush';
import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { decodeDailyPlanShareParam, decodeFeastShareParam } from '../src/utils/planShareUrl';
import { buildWorldFoodAtlas } from '../src/utils/worldAtlas';
import { clearDeletedAccount } from '../src/services/cloudSync';

test('shared plans and feasts exclude private, unreviewed and non-recipe entries', () => {
  const base = INITIAL_RECIPES[0];
  const catalog = [
    { ...base, id: 'open' },
    { ...base, id: 'secret', isPrivate: true },
    { ...base, id: 'pending', moderationStatus: 'pending' as const },
    { ...base, id: 'status', postType: 'status' as const },
  ];
  assert.equal(decodeDailyPlanShareParam('v1.3.open,secret,pending,status,,,', catalog)?.matchedCount, 1);
  assert.equal(decodeFeastShareParam('v1.6.open,secret,pending,status', catalog), null);
  const atlas = buildWorldFoodAtlas(INITIAL_RECIPES, []);
  assert.ok(atlas.countries.length > 0);
  for (const country of atlas.countries) assert.ok(country.descriptionEn && country.descriptionEn !== country.descriptionVi);
});

test('deleting an account preserves other accounts and personal journals', () => {
  const store = new Map(['a', 'b'].flatMap(id => [
    ['bepviet_account_consent_v1:' + id, '{}'],
    [`cookJournal:["${id}","pho"]`, '[]'],
  ] as [string, string][]));
  const users = 'bepviet_system_users_v1';
  store.set(users, '[{"id":"a"},{"id":"b"}]');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i],
    getItem: store.get.bind(store), removeItem: store.delete.bind(store), setItem: store.set.bind(store),
  } });
  clearDeletedAccount('a', 'a@example.test');
  assert.equal(store.size, 3);
  assert.equal(store.get(users), '[{"id":"b"}]');
  assert.ok(store.has('bepviet_account_consent_v1:b') && store.has('cookJournal:["b","pho"]'));
});

test('push cleanup removes the device subscription and saved endpoint', async t => {
  const store = new Map([[WEB_PUSH_STORAGE_KEY, JSON.stringify({ endpoint: 'https://example.test/old' })]]);
  let active = true;
  const sub = { endpoint: 'https://example.test/new', unsubscribe: async () => { active = false; return true; } };
  const mocks = {
    window: { Notification: {}, PushManager: {} },
    Notification: { permission: 'granted' },
    navigator: { serviceWorker: { getRegistration: async () => ({
      pushManager: { getSubscription: async () => active ? sub : null },
    }) } },
    localStorage: { getItem: store.get.bind(store), removeItem: store.delete.bind(store) },
  };
  for (const [key, value] of Object.entries(mocks)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  assert.equal((await unsubscribeWebPush()).subscribed, false);
  assert.equal(active, false);
  assert.equal(store.size, 0);
});
