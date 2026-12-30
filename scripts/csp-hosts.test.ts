import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sanitizeExternalDishImageUrl } from '../src/assets/images';

test('dish image hosts work for display, offline fetch and service worker caching', () => {
  const headers = readFileSync('public/_headers', 'utf8');
  const images = headers.match(/img-src ([^;]+)/)![1].split(/\s+/);
  const connections = headers.match(/connect-src ([^;]+)/)![1].split(/\s+/);
  const config = readFileSync('vite.config.ts', 'utf8');
  const hosts = config.match(/url\.protocol === 'https:' && \[([^\]]+)\]\.some/)![1];
  const allowed = readFileSync('src/assets/images.ts', 'utf8').match(/ALLOWED_EXTERNAL_IMAGE_HOSTS = \[([^\]]+)\]/)![1];
  const domains = (list: string) => new Set(Array.from(list.matchAll(/'([^']+)'/g), m => m[1]));
  assert.deepEqual(domains(hosts), domains(allowed));
  for (const host of domains(allowed)) assert.ok(images.includes('https://' + host), host);
  for (const origin of images.filter(s => s.startsWith('https://'))) {
    assert.ok(connections.includes(origin), origin);
    const url = origin.replace('*.', 'www.') + '/dish.jpg';
    assert.equal(sanitizeExternalDishImageUrl(url), url);
  }
});
