import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/search-locations.mjs';
import { searchWorldLocations } from '../src/services/worldLocations';

const request = (q: string) => new Request('http://localhost/api/search-locations?' + new URLSearchParams({ q }));

test('location proxy validates input, bounds results and throttles each IP', async t => {
  assert.equal((await handler(request('x'))).status, 400);
  assert.equal((await handler(request('x'.repeat(101)))).status, 400);
  const properties = { name: ' Hà Nội ', country: 'Việt Nam', countrycode: 'vn', osm_type: 'R', osm_id: 42 };
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    assert.equal(url.hostname, 'photon.komoot.io');
    assert.equal(url.searchParams.get('q'), 'Hà Nội & Huế');
    return Response.json({ features: [null, {}, { properties }, { properties: { ...properties, osm_id: 43 } }] });
  });
  const run = (ip: string) => handler(request('Hà Nội & Huế'), { ip });
  assert.deepEqual(await (await run('a')).json(), [{ id: 'R42', label: 'Hà Nội', sublabel: 'Việt Nam', countryCode: 'VN' }]);
  for (let i = 1; i < 30; i++) await run('a');
  assert.equal((await run('a')).status, 429);
  assert.equal((await run('b')).status, 200);
});

test('location client supports online, offline, unaccented names and cancellation', async t => {
  const item = { id: 'N1', label: 'Huế', sublabel: 'Việt Nam', countryCode: 'VN' };
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('lang=vi')) return Response.json([item]);
    throw new Error('offline');
  });
  assert.deepEqual(await searchWorldLocations('Huế', 'vi'), [item]);
  assert.equal((await searchWorldLocations('viet nam', 'en'))[0].countryCode, 'VN');
  assert.deepEqual(await searchWorldLocations(' ', 'vi'), []);
  await assert.rejects(searchWorldLocations('Huế', 'vi', AbortSignal.abort()), { name: 'AbortError' });
});
