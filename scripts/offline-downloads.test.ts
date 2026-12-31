import assert from 'node:assert/strict';
import test from 'node:test';
import type { Recipe, User } from '../src/types';
import { prefetchRecipeImages } from '../src/services/dataManager';
import {
  cacheOfflineRecipeImage, measureOfflineRecipeImages, loadOfflineDownloads, removeOfflineRecipeImage, saveOfflineDownloads,
} from '../src/services/offlineDownloads';

test('two accounts can save one dish and remove it independently', async () => {
  const storage = new Map<string, string>();
  const a = { email: 'A@example.test', provider: 'email' } as User;
  const b = { email: 'b@example.test', provider: 'email' } as User;
  const url = '/images/dishes/pho-bo-960w.webp';
  const images = new Set([url]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
  });
  Object.assign(globalThis, {
    window: {},
    caches: { open: async () => ({ match: (key: string) => images.has(key), delete: images.delete.bind(images) }) },
  });
  saveOfflineDownloads(a, ['pho', 'pho']);
  assert.deepEqual(loadOfflineDownloads(b), []);
  assert.deepEqual(loadOfflineDownloads({ ...a, provider: 'guest' }), []);
  saveOfflineDownloads(b, ['pho']);
  saveOfflineDownloads(a, []);
  assert.equal(await removeOfflineRecipeImage(url, 'pho'), false);
  assert.deepEqual(loadOfflineDownloads(b), ['pho']);
  assert.equal(await cacheOfflineRecipeImage(url), true);
  assert.equal(await cacheOfflineRecipeImage(url, AbortSignal.abort()), false);
  saveOfflineDownloads(b, []);
  assert.equal(await removeOfflineRecipeImage(url, 'pho'), true);
  assert.equal(images.size, 0);
});

test('prefetch checks each distinct photo once and reports only retained images', async () => {
  const recipes = ['a', 'b', 'b', ''].map((image, id) => ({ image, id: String(id) })) as Recipe[];
  const reads: string[] = [];
  let scans = 0;
  Object.assign(globalThis, {
    window: {},
    caches: {
      keys: async () => ['bepviet-recipe-images'],
      open: async () => ({
        keys: async () => [{ url: ++scans === 1 ? 'a' : 'b' }],
        match: async (key: string) => { reads.push(key); return true; },
      }),
    },
  });
  const result = await prefetchRecipeImages(recipes, () => {});
  assert.deepEqual(reads, ['b']);
  assert.equal(scans, 2);
  assert.deepEqual(result, { ok: 1, failed: 1, ids: ['1', '2'] });
  scans = 0;
  const warm = await prefetchRecipeImages(recipes.slice(0, 1), () => {});
  assert.equal(scans, 1);
  assert.deepEqual(warm.ids, ['0']);
  assert.deepEqual(reads, ['b']);
});

test('cancelled prefetch stops reporting and never publishes partial downloads', async () => {
  const controller = new AbortController();
  const progress: number[] = [];
  Object.assign(globalThis, {
    window: {},
    caches: {
      keys: async () => [],
      open: async () => ({ match: () => { controller.abort(); return true; } }),
    },
  });
  const result = await prefetchRecipeImages([{ id: '1', image: 'a' } as Recipe],
    ({ done }) => progress.push(done), controller.signal);
  assert.deepEqual(progress, [0]);
  assert.deepEqual(result, { ok: 0, failed: 0, ids: [] });
});

test('storage display does not decode photos or count opaque sizes as known', async t => {
  const blob = t.mock.fn();
  const previous = globalThis.caches;
  t.after(() => { globalThis.caches = previous; });
  Object.assign(globalThis, { caches: {
    keys: async () => ['bepviet-recipe-images'],
    open: async () => ({
      keys: async () => ['known', 'opaque'],
      match: async (id: string) => ({ headers: new Headers(id === 'known' ? { 'content-length': '123' } : {}), blob }),
    }),
  } });
  assert.deepEqual(await measureOfflineRecipeImages(), { entries: 2, bytes: 123, unknown: 1 });
  assert.equal(blob.mock.callCount(), 0);
});
