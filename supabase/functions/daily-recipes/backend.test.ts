import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectRecipes, loadExistingKeys, titleKey, validateMeal } from './collector.ts';
import type { Candidate, SafeErrorCode } from './collector.ts';
import { createDailyRecipesHandler, secretMatches } from './handler.ts';
import type { RecipeStore } from './handler.ts';

const rawMeal = (id = '123', title = 'Rice Soup') => ({
  idMeal: id, strMeal: title, strInstructions: 'Simmer the rice gently for twenty minutes.',
  strMealThumb: 'https://www.themealdb.com/images/media/meals/rice.jpg',
  strIngredient1: ' Rice ', strMeasure1: ' 100 g ', strCategory: ' Soup ', strArea: 'Vietnamese',
});
const emptyKeys = () => ({ ids: new Set<string>(), titles: new Set<string>() });
const jsonFetch = (value: unknown, status = 200): typeof fetch => async () => Response.json(value, { status });
const collect = (fetcher: typeof fetch, overrides: Partial<Parameters<typeof collectRecipes>[0]> = {}) => collectRecipes({
  apiKey: 'server-test-key', existing: emptyKeys(), remaining: 3, deadline: Date.now() + 60_000, fetch: fetcher, ...overrides,
});

test('valid meals preserve source fields only, trim values, and include all ingredient slots', () => {
  const value = validateMeal({
    ...rawMeal(), strContributor: 'Private Contributor', strEmail: 'person@example.invalid',
    strContributorName: 'Private Contributor', strContributorEmail: 'person@example.invalid',
    contributor: { name: 'Private Contributor', email: 'person@example.invalid' },
    calories: 999, likes: 88, strArea: 'x'.repeat(150),
  });
  assert.ok(value);
  assert.equal(value.title_key, 'rice soup');
  assert.equal(value.meal.strIngredient1, 'Rice');
  assert.equal(value.meal.strMeasure1, '100 g');
  assert.equal(value.meal.strIngredient20, '');
  assert.equal(value.meal.strMeasure20, '');
  assert.equal(value.meal.strArea.length, 100);
  for (const field of ['strContributor', 'strEmail', 'strContributorName', 'strContributorEmail', 'contributor', 'calories', 'likes']) {
    assert.equal(Object.hasOwn(value.meal, field), false);
  }
  assert.equal(JSON.stringify(value).includes('person@'), false);
  assert.equal(JSON.stringify(value).includes('Private Contributor'), false);
});

test('preserves only whitelisted provenance with trimmed HTTP(S) URLs and license text', () => {
  const provenance = {
    strSource: 'https://recipes.example.invalid/dish?version=1#recipe',
    strImageSource: 'http://images.example.invalid:8080/rice.jpg',
    strCreativeCommonsConfirmed: 'Yes',
  };
  const value = validateMeal({
    ...rawMeal(), strSource: ` ${provenance.strSource} `, strImageSource: ` ${provenance.strImageSource} `,
    strCreativeCommonsConfirmed: ' Yes ', strContributor: 'Private Contributor', strEmail: 'person@example.invalid',
    strLicense: 'not whitelisted', arbitrary: { private: 'data' },
  });
  assert.ok(value);
  assert.deepEqual(value.meal, { ...validateMeal(rawMeal())!.meal, ...provenance });
});

for (const field of ['strSource', 'strImageSource'] as const) {
  test(`${field} preserves either HTTP(S) scheme and URLs at the 2048-character boundary`, () => {
    for (const prefix of ['http://example.invalid/', 'https://example.invalid/']) {
      const url = prefix + 'a'.repeat(2_048 - prefix.length);
      const value = validateMeal({ ...rawMeal(), [field]: url });
      assert.ok(value);
      assert.equal(value.meal[field], url);
      const overLimit = validateMeal({ ...rawMeal(), [field]: `${url}a` });
      assert.ok(overLimit);
      assert.equal(Object.hasOwn(overLimit.meal, field), false);
    }
  });

  test(`${field} omits invalid optional URLs without rejecting the dish or other provenance`, () => {
    const otherField = field === 'strSource' ? 'strImageSource' : 'strSource';
    const otherUrl = 'https://example.invalid/source';
    for (const invalid of [
      undefined, null, '', '   ', 123, true, {}, ['https://example.invalid/'],
      '/recipe', '//example.invalid/recipe', 'https:example.invalid/recipe', 'https:/example.invalid/recipe',
      'not a URL', 'https://', 'https://bad host.invalid/', 'https://example.invalid:99999/',
      'ftp://example.invalid/recipe', 'javascript:alert(1)', 'data:text/plain,recipe',
      'https://user:password@example.invalid/', 'http://user@example.invalid/', 'https://:password@example.invalid/',
      'https://%75ser@example.invalid/', `https://example.invalid/${'a'.repeat(2_048)}`,
    ]) {
      const value = validateMeal({
        ...rawMeal(), [field]: invalid, [otherField]: otherUrl, strCreativeCommonsConfirmed: 'No',
      });
      assert.ok(value, `dish rejected for ${field}: ${JSON.stringify(invalid)}`);
      assert.equal(Object.hasOwn(value.meal, field), false, `${field}: ${JSON.stringify(invalid)}`);
      assert.equal(value.meal[otherField], otherUrl);
      assert.equal(value.meal.strCreativeCommonsConfirmed, 'No');
    }
  });
}

test('bounds license text to 100 characters and omits absent, empty, or non-text values', () => {
  for (const text of ['x'.repeat(100), 'x'.repeat(101), 'ế'.repeat(101)]) {
    const value = validateMeal({ ...rawMeal(), strCreativeCommonsConfirmed: ` ${text} ` });
    assert.ok(value);
    assert.equal(value.meal.strCreativeCommonsConfirmed, Array.from(text).slice(0, 100).join(''));
  }
  for (const invalid of [undefined, null, '', '  ', true, false, 123, {}, ['Yes']]) {
    const value = validateMeal({ ...rawMeal(), strCreativeCommonsConfirmed: invalid });
    assert.ok(value);
    assert.equal(Object.hasOwn(value.meal, 'strCreativeCommonsConfirmed'), false);
  }
});

test('normalizes case, compatibility characters, and repeated whitespace', () => {
  assert.equal(titleKey('  ＲＩＣＥ\n Soup  '), 'rice soup');
});

for (const [name, patch] of Object.entries({
  'missing ID': { idMeal: undefined }, 'numeric ID': { idMeal: 123 }, 'nondigit ID': { idMeal: '123x' },
  'empty title': { strMeal: '   ' }, 'long title': { strMeal: 'x'.repeat(201) },
  'missing image': { strMealThumb: undefined }, 'empty image': { strMealThumb: '' },
  'HTTP image': { strMealThumb: 'http://themealdb.com/a.jpg' },
  'lookalike image host': { strMealThumb: 'https://themealdb.com.evil.invalid/a.jpg' },
  'subdomain image host': { strMealThumb: 'https://evil.themealdb.com/a.jpg' },
  'credential image': { strMealThumb: 'https://user:pass@themealdb.com/a.jpg' },
  'relative image': { strMealThumb: '/a.jpg' },
  'missing instructions': { strInstructions: undefined }, 'short instructions': { strInstructions: 'stir' },
  'long instructions': { strInstructions: 'x'.repeat(30_001) },
  'no ingredients': { strIngredient1: '  ' }, 'numeric ingredient': { strIngredient1: 100 },
})) {
  test(`rejects ${name}`, () => assert.equal(validateMeal({ ...rawMeal(), ...patch }), null));
}

test('rejects malformed raw values and accepts the exact non-www HTTPS host', () => {
  for (const raw of [null, undefined, [], 'recipe', 1]) assert.equal(validateMeal(raw), null);
  assert.ok(validateMeal({ ...rawMeal(), strMealThumb: 'https://themealdb.com/image.jpg' }));
});

test('deduplicates both existing and collected IDs/titles, regardless of review status', async () => {
  const meals = [rawMeal('1', 'Rejected Soup'), rawMeal('2', 'Other Soup'), rawMeal('3', 'New Soup'),
    rawMeal('3', 'Renamed Soup'), rawMeal('4', ' NEW\n SOUP '), rawMeal('5', 'Fresh Soup'), rawMeal('6', 'Final Soup')];
  let calls = 0;
  const result = await collect(async () => Response.json({ meals: [meals[calls++]] }), {
    existing: { ids: new Set(['2']), titles: new Set(['rejected soup']) },
  });
  assert.deepEqual(result.candidates.map((dish) => dish.source_id), ['3', '5', '6']);
  assert.equal(calls, 7);
  assert.equal(result.error_code, null);
});

test('caps malformed candidate fetches at twelve and uses only the random endpoint', async () => {
  let calls = 0;
  const result = await collect(async (input, init) => {
    calls++;
    assert.equal(new URL(String(input)).pathname, '/api/json/v1/server-test-key/random.php');
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal);
    return Response.json({ meals: [calls % 2 ? {} : { ...rawMeal(), strInstructions: null }] });
  });
  assert.equal(calls, 12);
  assert.equal(result.attempts, 12);
  assert.equal(result.error_code, 'NO_VALID_CANDIDATES');
});

test('rejects malformed outer API shapes without throwing', async () => {
  for (const body of [null, [], {}, { meals: null }, { meals: [] }, { meals: [rawMeal(), rawMeal()] }]) {
    const result = await collect(jsonFetch(body));
    assert.equal(result.candidates.length, 0);
    assert.equal(result.attempts, 12);
  }
});

test('never collects more than the requested quota or the absolute three-row limit', async () => {
  for (const remaining of [0, 1, 2, 3, 100]) {
    let calls = 0;
    const result = await collect(async () => Response.json({ meals: [rawMeal(String(++calls), `Meal ${calls}`)] }), { remaining });
    assert.equal(result.candidates.length, Math.min(3, remaining));
    assert.equal(calls, Math.min(3, remaining));
  }
});

test('does not fetch without a configured API key', async () => {
  let calls = 0;
  const result = await collect(async () => { calls++; throw new Error('unexpected'); }, { apiKey: '' });
  assert.equal(calls, 0);
  assert.equal(result.error_code, 'INTERNAL_ERROR');
});

test('sanitizes upstream HTTP, network, malformed JSON, and oversize responses', async () => {
  for (const [fetcher, expected] of [
    [jsonFetch({ error: 'private upstream data' }, 500), 'UPSTREAM_ERROR'],
    [async () => { throw new Error('https://secret-key@private.invalid'); }, 'UPSTREAM_ERROR'],
    [async () => new Response('not JSON'), 'INVALID_UPSTREAM'],
    [async () => new Response('x'.repeat(256_001)), 'INVALID_UPSTREAM'],
  ] as const) {
    const result = await collect(fetcher);
    assert.equal(result.error_code, expected);
    assert.equal(result.attempts, 1);
    assert.equal(JSON.stringify(result).includes('private'), false);
  }
});

test('keeps valid partial imports while reporting a later network failure to the database', async () => {
  let calls = 0;
  const result = await collect(async () => ++calls === 1 ? Response.json({ meals: [rawMeal()] }) : new Response('', { status: 503 }));
  assert.equal(result.candidates.length, 1);
  assert.equal(result.error_code, 'UPSTREAM_ERROR');
});

test('per-request timeout aborts stalled fetches', async () => {
  const result = await collect(async (_input, init) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }), { requestTimeoutMs: 5 });
  assert.equal(result.error_code, 'UPSTREAM_TIMEOUT');
  assert.equal(result.attempts, 1);
});

test('total time budget prevents additional API attempts', async () => {
  let clock = 0;
  let calls = 0;
  const result = await collect(async () => { calls++; clock = 100; return Response.json({ meals: [null] }); }, {
    deadline: 100, now: () => clock,
  });
  assert.equal(calls, 1);
  assert.equal(result.error_code, 'TIME_BUDGET_EXCEEDED');
});

test('keyset pagination reads beyond 1000 rows and does not stop on server-capped short pages', async () => {
  const rows = Array.from({ length: 1105 }, (_, i) => ({ source_id: String(i + 1).padStart(6, '0'), title_key: `meal ${i}` }));
  let calls = 0;
  const keys = await loadExistingKeys(async (after, limit) => {
    calls++;
    assert.equal(limit, 250);
    return rows.filter((row) => after === null || row.source_id > after).slice(0, 87);
  }, Date.now() + 10_000);
  assert.equal(keys.ids.size, 1105);
  assert.equal(keys.titles.size, 1105);
  assert.ok(calls > 10);
});

test('pagination rejects a non-advancing cursor and observes the deadline', async () => {
  await assert.rejects(loadExistingKeys(async () => [{ source_id: '1', title_key: 'one' }], Date.now() + 10_000), /DATABASE_ERROR/);
  await assert.rejects(loadExistingKeys(async () => [], 0, () => 0), /TIME_BUDGET_EXCEEDED/);
});

const secret = 'offline-test-secret-at-least-32-characters';
const env: Record<string, string> = {
  DAILY_RECIPES_SECRET: secret, SUPABASE_URL: 'https://offline-test.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'offline-service-key', THEMEALDB_API_KEY: 'offline-meal-key',
};
const lease = {
  status: 'acquired', run_date: '2026-01-01', lease_id: '00000000-0000-4000-8000-000000000001', remaining_count: 3, added_count: 0,
};
const post = (value = secret, extra: Record<string, string> = {}) => new Request('https://function.invalid', {
  method: 'POST', headers: { 'x-cron-secret': value, ...extra },
});
function fixture(overrides: Partial<RecipeStore> = {}, envOverrides: Record<string, string | undefined> = {}) {
  const calls = { create: 0, fetch: 0, page: 0, acquire: 0, finishes: [] as { date: string; token: string; candidates: Candidate[]; error: SafeErrorCode | null }[], env: [] as string[] };
  const store: RecipeStore = {
    acquire: async () => { calls.acquire++; return lease; },
    page: async () => { calls.page++; return []; },
    finish: async (date, token, candidates, error) => {
      calls.finishes.push({ date, token, candidates, error });
      return { status: candidates.length ? 'success' : 'error', added_count: candidates.length, error_code: error };
    },
    ...overrides,
  };
  const handler = createDailyRecipesHandler({
    getEnv: (name) => { calls.env.push(name); return { ...env, ...envOverrides }[name]; },
    createStore: () => { calls.create++; return store; },
    fetch: async () => Response.json({ meals: [rawMeal(String(++calls.fetch), `Recipe ${calls.fetch}`)] }),
  });
  return { handler, calls };
}

test('digest comparison checks equal and unequal secrets', async () => {
  assert.equal(await secretMatches(secret, secret), true);
  assert.equal(await secretMatches(secret, `${secret}x`), false);
  assert.equal(await secretMatches(secret, ''), false);
});

test('unauthorized and browser requests never create a client or call the API', async () => {
  for (const request of [post('wrong'), post(''), post(secret, { Origin: 'https://browser.invalid' }),
    new Request('https://function.invalid'), new Request('https://function.invalid', { method: 'OPTIONS' })]) {
    const { handler, calls } = fixture();
    const result = await handler(request);
    assert.ok([401, 403, 405].includes(result.status));
    assert.equal(calls.create, 0);
    assert.equal(calls.fetch, 0);
    assert.equal(calls.env.includes('SUPABASE_SERVICE_ROLE_KEY'), false);
    assert.equal(result.headers.has('Access-Control-Allow-Origin'), false);
  }
});

test('missing or short cron secrets fail closed', async () => {
  for (const value of [undefined, '', 'too-short']) {
    const { handler, calls } = fixture({}, { DAILY_RECIPES_SECRET: value });
    const result = await handler(post());
    assert.equal(result.status, 503);
    assert.equal((await result.json()).error_code, 'CONFIG_ERROR');
    assert.equal(calls.create, 0);
  }
});

test('required server environment has no production API-key fallback', async () => {
  for (const name of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'THEMEALDB_API_KEY']) {
    const { handler, calls } = fixture({}, { [name]: undefined });
    assert.equal((await handler(post())).status, 503);
    assert.equal(calls.create, 0);
    assert.equal(calls.fetch, 0);
  }
});

test('authorized handler commits pending candidates with the database-supplied lease and date', async () => {
  const { handler, calls } = fixture();
  const result = await handler(post());
  assert.deepEqual(await result.json(), { status: 'success', added_count: 3 });
  assert.equal(calls.create, 1);
  assert.equal(calls.finishes.length, 1);
  assert.equal(calls.finishes[0].date, lease.run_date);
  assert.equal(calls.finishes[0].token, lease.lease_id);
  assert.equal(calls.finishes[0].candidates.length, 3);
  assert.equal(calls.finishes[0].candidates.some((candidate) => 'status' in candidate || 'review' in candidate), false);
});

test('successful days and active leases do not fetch or commit again', async () => {
  for (const status of ['success', 'running']) {
    const { handler, calls } = fixture({ acquire: async () => ({ status, added_count: 2 }) });
    const result = await handler(post());
    assert.equal((await result.json()).status, status === 'success' ? 'noop' : 'running');
    assert.equal(calls.fetch, 0);
    assert.equal(calls.page, 0);
    assert.equal(calls.finishes.length, 0);
  }
});

test('database remaining quota, rather than JavaScript row counts, bounds collection', async () => {
  const { handler, calls } = fixture({ acquire: async () => ({ ...lease, added_count: 2, remaining_count: 1 }) });
  await handler(post());
  assert.equal(calls.fetch, 1);
  assert.equal(calls.finishes[0].candidates.length, 1);
});

test('page failures are safely recorded against the acquired lease', async () => {
  const { handler, calls } = fixture({ page: async () => { throw new Error('private database credential'); } });
  const result = await handler(post());
  assert.deepEqual(await result.json(), { status: 'error', added_count: 0, error_code: 'DATABASE_ERROR' });
  assert.equal(calls.finishes[0].error, 'DATABASE_ERROR');
  assert.equal(calls.fetch, 0);
});

test('wrong or stale leases fail safely without resubmitting candidates', async () => {
  let finishes = 0;
  const { handler } = fixture({ finish: async () => { finishes++; throw new Error('STALE_LEASE'); } });
  const result = await handler(post());
  assert.deepEqual(await result.json(), { status: 'error', added_count: 0, error_code: 'STALE_LEASE' });
  assert.equal(finishes, 1);
});

test('bounded retry exhaustion is returned without API calls', async () => {
  const { handler, calls } = fixture({ acquire: async () => ({ status: 'error', added_count: 0, error_code: 'RETRY_EXHAUSTED' }) });
  assert.equal((await (await handler(post())).json()).error_code, 'RETRY_EXHAUSTED');
  assert.equal(calls.fetch, 0);
});

test('unrecognized database errors never escape through the HTTP response', async () => {
  const { handler } = fixture({ acquire: async () => ({ status: 'error', added_count: 0, error_code: 'https://credentials.invalid/key' }) });
  assert.deepEqual(await (await handler(post())).json(), { status: 'error', added_count: 0, error_code: 'DATABASE_ERROR' });
});
