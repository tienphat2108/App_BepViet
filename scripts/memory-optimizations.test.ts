import assert from 'node:assert/strict';
import test from 'node:test';
import { IMAGE_CACHE_NAME, listCachedOfflineImageUrls } from '../src/services/offlineDownloads';
import { defaultAvatarDataUrl } from '../src/utils/avatar';

test('listCachedOfflineImageUrls opens CacheStorage once and returns both full and relative URLs', async () => {
  let openCount = 0;
  let keysCount = 0;
  const fakeWindow = { location: { origin: 'https://bepviet.example' } };
  const fakeCaches = {
    keys: async () => [IMAGE_CACHE_NAME],
    open: async (name: string) => {
      openCount += 1;
      assert.equal(name, IMAGE_CACHE_NAME);
      return {
        keys: async () => {
          keysCount += 1;
          return [
            { url: 'https://bepviet.example/images/dishes/pho-bo-960w.webp' },
            { url: 'https://cdn.example.com/external.webp' },
          ];
        },
      };
    },
  };

  Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'caches', { value: fakeCaches, configurable: true, writable: true });

  const urls = await listCachedOfflineImageUrls();
  assert.equal(openCount, 1);
  assert.equal(keysCount, 1);
  assert.equal(urls.has('/images/dishes/pho-bo-960w.webp'), true);
  assert.equal(urls.has('https://bepviet.example/images/dishes/pho-bo-960w.webp'), true);
  assert.equal(urls.has('https://cdn.example.com/external.webp'), true);
});

test('defaultAvatarDataUrl reuses cached SVG data URLs across repeated calls', () => {
  const a = defaultAvatarDataUrl('Chef An');
  const b = defaultAvatarDataUrl('Chef An');
  assert.equal(a, b);
  assert.ok(a.startsWith('data:image/svg+xml;utf8,'));
});
