import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import importRecipeUrl from '../netlify/functions/import-recipe-url.mjs';
import { parseJsonLdRecipe } from '../src/utils/recipeImporter';

const source = 'https://www.budgetbytes.com/example/';
function request(url = source) {
  return new Request('http://localhost/api/import-recipe-url', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  });
}

function page(html: string, statusCode = 200) {
  return Object.assign(Readable.from([Buffer.from(html)]), {
    statusCode, headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

test('recipe import pins the checked address and only forwards recipe fields to the paste parser', async () => {
  const data = {
    '@graph': [{ '@type': 'Person' }, {
      '@type': ['Recipe'], name: 'Canh <b>bí</b>', author: 'secret', nutrition: { calories: '116 kcal' },
      recipeIngredient: ['&frac12; quả bí', '2 quả cà chua'], recipeYield: ['2 người'],
      description: 'Chef&#8217;s &#xBD; &amp; &#999999999;',
      image: ['https://localhost/x.jpg', 'http://budgetbytes.com/x.jpg', { url: source + 'dish.jpg' }],
      recipeInstructions: [{ itemListElement: [{ text: 'Rửa bí &amp; cà chua.' }, 'Nấu canh.'] }],
    }],
  };
  const response = await importRecipeUrl(request(), { ip: 'guest1' }, {
    resolve: async () => ['8.8.8.8'],
    fetchPage: async (url: URL, ip: string) => {
      assert.equal(ip, '8.8.8.8');
      assert.equal(url.href, source);
      return page(`<script type="application/ld+json">invalid</script>
        <script type="application/ld+json">${JSON.stringify(data)}</script>`);
    },
  });
  assert.equal(response.status, 200);
  const { recipe } = await response.json();
  assert.equal(recipe.author, undefined);
  assert.equal(recipe.name.includes('<'), false);
  const parsed = parseJsonLdRecipe(JSON.stringify(recipe));
  assert.equal(parsed?.steps[0].instruction, 'Rửa bí & cà chua.');
  assert.equal(recipe.recipeIngredient[0], '½ quả bí');
  assert.equal(parsed?.description, 'Chef’s ½ & &#999999999;');
  assert.equal(parsed?.image, source + 'dish.jpg');
  assert.equal(parsed?.steps[1].instruction, 'Nấu canh.');
  assert.equal(parsed?.servings, 2);
  assert.equal(parsed?.calories, 116);
  assert.equal(parsed?.ingredients.length, 2);
});

test('only exact HTTPS origins and exclusively public IPv4 answers can initiate a request', async () => {
  let calls = 0;
  const fetchPage = async () => { calls++; return page(''); };
  for (const url of ['http://budgetbytes.com', 'https://budgetbytes.com.example.org',
    'https://u:p@budgetbytes.com', 'https://budgetbytes.com:8443', 'https://127.0.0.1']) {
    const result = await importRecipeUrl(request(url), { ip: url }, {
      resolve: async () => ['8.8.8.8'], fetchPage,
    });
    assert.equal(result.status, 400);
  }
  for (const ip of ['0.0.0.0', '127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '::1', '::ffff:127.0.0.1']) {
    const result = await importRecipeUrl(request(), { ip }, {
      resolve: async () => ['8.8.8.8', ip], fetchPage,
    });
    assert.equal(result.status, 400);
  }
  assert.equal(calls, 0);
});

test('redirects validate the host, recheck DNS and pin each connection, at most twice', async () => {
  for (const [destination, expected, calls] of [
    ['https://www.savourydays.com/test', 'ok', 3],
    ['https://www.example.com/', 'unsupported_host', 1],
    ['http://www.budgetbytes.com/', 'unsupported_host', 1],
    ['/rebind', 'unsupported_host', 1],
    ['/loop', 'upstream', 3],
  ] as const) {
    let count = 0;
    let lookups = 0;
    const response = await importRecipeUrl(request(), { ip: destination }, {
      resolve: async () => {
        lookups++;
        return [destination === '/rebind' && lookups > 1 ? '127.0.0.1' : '8.8.8.' + lookups];
      },
      fetchPage: async (url: URL, address: string) => {
        assert.equal(address, '8.8.8.' + ++count);
        if (count === 3 && destination !== '/loop') {
          assert.equal(url.href, 'https://www.savourydays.com/final');
          return page('{"@type":"Recipe","name":"Canh","recipeIngredient":["bí"],"recipeInstructions":["Nấu"]}');
        }
        const redirect = page('', 301);
        Object.assign(redirect.headers, { location: count === 1 ? destination : '/final' });
        return redirect;
      },
    });
    const data = await response.json();
    assert.equal(data.ok ? 'ok' : data.code, expected);
    assert.equal(count, calls);
  }
});

test('source refusals, missing recipes and throttling provide actionable codes', async () => {
  for (const status of [401, 403, 406, 404, 429]) {
    const content = page('', status);
    const result = await importRecipeUrl(request(), { ip: 'refused' }, {
      resolve: async () => ['8.8.8.8'], fetchPage: async () => content,
    });
    const data = await result.json();
    assert.equal(data.code, status === 429 ? 'rate_limited' : status === 404 ? 'not_found' : 'blocked');
    if (data.code === 'blocked') assert.match(data.error, /dán nội dung/);
    assert.equal(content.destroyed, true);
  }
});

test('redirects, incomplete recipes, oversized inputs and rate limits fail closed', async () => {
  const guest = { ip: 'guest2' };
  const resolve = async () => ['8.8.8.8'];
  for (const [content, status, code] of [
    [page('redirect', 302), 422, 'upstream'],
    [page('{"@type":"Recipe","name":"Canh"}'), 422, 'no_recipe'],
    [page('x'.repeat(2_000_001)), 413, 'too_large'],
  ] as const) {
    const result = await importRecipeUrl(request(), guest, { resolve, fetchPage: async () => content });
    assert.equal(result.status, status);
    assert.equal((await result.json()).code, code);
    assert.equal(content.destroyed, true);
  }
  for (const status of [413, 413, 429]) {
    const result = await importRecipeUrl(request(source + 'ế'.repeat(1400)), guest, { resolve });
    assert.equal(result.status, status);
    if (status === 429) assert.ok(Number(result.headers.get('retry-after')) > 0);
  }
});

test('production requires authentication even when Netlify supplies a client IP', async () => {
  const resolve = async () => ['8.8.8.8'];
  const okPage = () => page('{"@type":"Recipe","name":"Canh","recipeIngredient":["bí"],"recipeInstructions":["Nấu"]}');

  const unauth = await importRecipeUrl(request(), {}, {
    resolve,
    fetchPage: async () => okPage(),
    authEnabled: true,
    verifyToken: async () => null,
  });
  assert.equal(unauth.status, 401);
  assert.equal((await unauth.json()).code, 'unauthorized');

  const authedReq = new Request('http://localhost/api/import-recipe-url', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer valid-jwt' },
    body: JSON.stringify({ url: source }),
  });
  const authed = await importRecipeUrl(authedReq, {}, {
    resolve,
    fetchPage: async () => okPage(),
    authEnabled: true,
    verifyToken: async (token: string) => (token === 'valid-jwt' ? { id: 'u-import-1' } : null),
  });
  assert.equal(authed.status, 200);

  const missingProdIp = await importRecipeUrl(request(), {}, {
    resolve,
    fetchPage: async () => okPage(),
    authEnabled: false,
    isProd: true,
  });
  assert.equal(missingProdIp.status, 503);

  const nfIpReq = new Request('http://localhost/api/import-recipe-url', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-nf-client-connection-ip': '203.0.113.42' },
    body: JSON.stringify({ url: source }),
  });
  const withNfIp = await importRecipeUrl(nfIpReq, {}, {
    resolve,
    fetchPage: async () => okPage(),
    authEnabled: false,
    isProd: true,
  });
  assert.equal(withNfIp.status, 503);
  assert.equal((await withNfIp.json()).code, 'not_configured');
});

test('empty JSON body is rejected without fetching', async () => {
  const req = new Request('http://localhost/api/import-recipe-url', {
    method: 'POST', headers: { 'content-type': 'application/json' },
  });
  const response = await importRecipeUrl(req, {}, { isProd: false, authEnabled: false });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'invalid_request');
});

if (process.env.LIVE_IMPORT_TEST === '1') {
  for (const url of [
    'https://thewoksoflife.com/egg-fried-rice/',
    'https://www.bbcgoodfood.com/recipes/easy-pancakes',
    'https://www.recipetineats.com/chicken-fried-rice/',
  ]) {
    test('live recipe import: ' + url, async () => {
      const response = await importRecipeUrl(request(url), { ip: 'live' });
      const data = await response.json();
      assert.equal(response.status, 200, data.error);
      const recipe = parseJsonLdRecipe(JSON.stringify(data.recipe));
      assert.ok(recipe?.title && recipe.ingredients.length && recipe.steps.length);
      assert.ok(recipe.image?.startsWith('https://'));
    });
  }
}
