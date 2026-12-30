import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';

test('built PWA keeps offline screens and recipes within the install budget', {
  skip: !existsSync('dist/sw.js') && 'Run npm run build first',
}, async () => {
  const worker = readFileSync('dist/sw.js', 'utf8');
  const urls = Array.from(worker.matchAll(/\{url:"([^"]+)",revision:/g), m => m[1]);
  assert.ok(urls.includes('index.html'));
  assert.equal(new Set(urls).size, urls.length);
  const assets = readdirSync('dist/assets');
  const parts = assets.filter(f => f.startsWith('extendedRecipes-part') && f.endsWith('.js'));
  assert.ok(parts.length > 0);
  for (const part of parts) assert.ok(statSync('dist/assets/' + part).size < 500_000, part);
  const rows = [];
  for (const part of parts.sort()) {
    const chunk = await import('../dist/assets/' + part);
    rows.push(...Object.values(chunk).find(Array.isArray)!);
  }
  assert.deepEqual(rows, JSON.parse(readFileSync('src/data/githubRecipes.json', 'utf8')));
  for (const file of assets.filter(f => /\.(css|js)$/.test(f) && !f.startsWith('supabase-'))) {
    assert.ok(urls.includes('assets/' + file), file);
  }
  const bytes = urls.reduce((sum, url) => sum + statSync('dist/' + url).size, 0);
  const cloud = urls.some(url => url.startsWith('assets/supabase-'));
  assert.ok(bytes < (cloud ? 4_850_000 : 4_650_000), String(bytes));
});
