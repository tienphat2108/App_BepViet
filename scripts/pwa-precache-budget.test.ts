import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { packCatalog, unpackCatalog } from '../src/data/catalogCodec';
import test from 'node:test';

test('catalog round-trip preserves literal symbols, optional fields and independent ingredients', () => {
  const [recipe] = JSON.parse(readFileSync('src/data/githubRecipes.json', 'utf8'));
  const original = structuredClone(recipe.ingredients[0]);
  delete original.nameEn;
  recipe.ingredients = [original, { ...original, amount: '½' }];
  const symbols = Array.from({ length: 1024 }, (_, i) => String.fromCharCode(128 + i)).join('');
  recipe.steps = [
    { stepNumber: 1, instruction: 'Trộn đều '.repeat(10) + symbols, instructionEn: 'Mix well '.repeat(10), timerSeconds: 45 },
    { stepNumber: 2, instruction: 'Để nguội.', instructionEn: 'Cool.', tip: 'Thử lại' },
  ];
  const decoded = unpackCatalog(JSON.parse(JSON.stringify(packCatalog([recipe]))));
  assert.deepEqual(decoded, [recipe]);
  assert.notEqual(decoded[0].ingredients[0], decoded[0].ingredients[1]);
});

test('built PWA keeps offline screens and recipes within the install budget', {
  skip: !existsSync('dist/sw.js') && 'Run npm run build first',
}, async () => {
  const worker = readFileSync('dist/sw.js', 'utf8');
  const urls = Array.from(worker.matchAll(/\{url:"([^"]+)",revision:/g), m => m[1]);
  assert.ok(urls.includes('index.html'));
  assert.equal(new Set(urls).size, urls.length);
  const assets = readdirSync('dist/assets');
  const parts = assets.filter(f => f.startsWith('extendedRecipes-part') && f.endsWith('.bin'));
  assert.ok(parts.length > 0);
  for (const part of parts) assert.ok(statSync('dist/assets/' + part).size < 500_000, part);
  const rows = [];
  for (const part of parts.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    assert.ok(urls.includes('assets/' + part));
    const decoded = gunzipSync(readFileSync('dist/assets/' + part)).toString();
    rows.push(...unpackCatalog(JSON.parse(decoded)));
  }
  assert.deepEqual(rows, JSON.parse(readFileSync('src/data/githubRecipes.json', 'utf8')));
  const gzipBytes = assets.filter(file => file.startsWith('extendedRecipes-'))
    .reduce((total, file) => total + gzipSync(readFileSync('dist/assets/' + file)).length, 0);
  assert.ok(gzipBytes < rows.length * 860, 'Extended catalog gzip: ' + gzipBytes);
  for (const file of assets.filter(f => /\.(css|js)$/.test(f) && !f.startsWith('supabase-'))) {
    assert.ok(urls.includes('assets/' + file), file);
  }
  const bytes = urls.reduce((sum, url) => sum + statSync('dist/' + url).size, 0);
  const cloud = urls.some(url => url.startsWith('assets/supabase-'));
  assert.ok(bytes < (cloud ? 4_850_000 : 4_650_000), String(bytes));
});
