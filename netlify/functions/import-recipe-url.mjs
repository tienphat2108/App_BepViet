import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { get } from 'node:https';
import { BlockList, isIPv4 } from 'node:net';
import { createRateLimiter } from './lib/rate-limit.mjs';

export const MAX_BODY_BYTES = 4096;
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const AUTH_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export function isProductionRuntime(env = process.env) {
  if (env.NETLIFY_DEV === 'true' || env.NETLIFY_LOCAL === 'true') return false;
  return Boolean(
    env.AWS_LAMBDA_FUNCTION_NAME ||
    env.URL ||
    env.DEPLOY_URL ||
    env.SITE_ID ||
    env.NETLIFY === 'true'
  );
}

const IS_NETLIFY_PROD = isProductionRuntime();

async function verifyAccessToken(token) {
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    return typeof user?.id === 'string' && user.id ? { id: user.id } : null;
  } catch {
    return null;
  }
}
const hosts = new Set([
  'budgetbytes.com', 'smittenkitchen.com', 'minimalistbaker.com', 'justonecookbook.com',
  'thewoksoflife.com', 'recipetineats.com', 'bbcgoodfood.com', 'beptruong.edu.vn',
  'delightfulplate.com', 'vickypham.com', 'savourydays.com',
].flatMap(host => [host, 'www.' + host]));
const limiter = createRateLimiter();
const resolver = new Resolver({ timeout: 2500, tries: 1 });
const reserved = new BlockList();
for (const [ip, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) reserved.addSubnet(ip, prefix);

async function readText(body, limit) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of body) {
    bytes += chunk.byteLength;
    if (bytes > limit) throw new RangeError('size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function download(url, address, signal) {
  return new Promise((resolve, reject) => {
    // Ghim IP đã kiểm tra cho kết nối này, vẫn xác thực chứng chỉ theo tên miền gốc.
    get(url, {
      agent: false,
      family: 4,
      lookup: (_, _options, done) => done(null, address, 4),
      signal,
      headers: {
        'User-Agent': 'BepViet/1.0 (recipe import)',
        Accept: 'text/html, application/ld+json',
        'Accept-Encoding': 'identity',
      },
    }, resolve).on('error', reject);
  });
}

const entities = {
  amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', deg: '°',
  frac12: '½', frac14: '¼', frac34: '¾', ndash: '\u2013', rsquo: '’', times: '×',
};
function plainText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/&(#(?:x[\da-f]+|\d+)|[a-z]\w*);/gi, (raw, key) => {
    if (!key.startsWith('#')) return Object.hasOwn(entities, key) ? entities[key] : raw;
    const point = Number(key.slice(1).replace(/^x/i, '0x'));
    return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
      ? String.fromCodePoint(point) : raw;
  }).replace(/<[^<>]*>/g, ' ').trim();
}

function recipeImage(images) {
  for (const image of [images].flat()) {
    const raw = typeof image === 'string' ? image : image?.url ?? image?.contentUrl;
    if (typeof raw !== 'string' || raw.length > 2048 || !URL.canParse(raw)) continue;
    const url = new URL(raw.replaceAll('&amp;', '&'));
    if (url.protocol !== 'https:' || url.port || url.username || url.password) continue;
    if (hosts.has(url.hostname) || url.hostname.endsWith('.wp.com') ||
        url.hostname === 'images.immediate.co.uk' || url.hostname === 'images.production.immediate.co.uk') return url.href;
  }
}

function instructions(value, depth = 0) {
  if (!value || depth > 12) return [];
  if (Array.isArray(value)) return value.flatMap(item => instructions(item, depth + 1));
  if (value.itemListElement) return instructions(value.itemListElement, depth + 1);
  const text = plainText(value.text ?? value.name ?? value);
  return text ? [text] : [];
}

function extractRecipe(html) {
  const blocks = /^\s*[\[{]/.test(html) ? [html] : html.split(/<script\b/i).slice(1).flatMap(script => {
    const match = /^([^<>]*)>([\s\S]*?)<\/script\s*>/i.exec(script);
    return match && /\stype\s*=\s*["']application\/ld\+json["']/i.test(match[1]) ? [match[2]] : [];
  });
  for (const block of blocks) {
    let root;
    try {
      root = JSON.parse(block);
    } catch {
      continue;
    }
    const nodes = [root].flat();
    for (const node of nodes) {
      if (Array.isArray(node?.['@graph'])) {
        for (const entry of node['@graph']) nodes.push(entry);
      }
      if (![node?.['@type']].flat().includes('Recipe')) continue;
      const name = plainText(node.name);
      const ingredients = [node.recipeIngredient].flat().map(plainText).filter(Boolean);
      const steps = instructions(node.recipeInstructions);
      if (!name || !ingredients.length || !steps.length) continue;
      const recipe = { '@type': 'Recipe', name, recipeIngredient: ingredients, recipeInstructions: steps };
      const image = recipeImage(node.image);
      if (image) recipe.image = image;
      const calories = node.nutrition?.calories;
      if (typeof calories === 'number' || plainText(calories)) recipe.nutrition = { calories: plainText(String(calories)) };
      for (const field of ['description', 'recipeYield', 'prepTime', 'cookTime']) {
        const value = [node[field]].flat()[0];
        if (typeof value === 'number' && Number.isFinite(value)) recipe[field] = value;
        else if (plainText(value)) recipe[field] = plainText(value);
      }
      return recipe;
    }
  }
}

function fail(status, code, error, headers) {
  return Response.json(
    { ok: false, code, error },
    { status, headers: { 'Cache-Control': 'no-store', ...headers } },
  );
}

export default async function importRecipeUrl(request, context, {
  resolve = host => resolver.resolve4(host),
  fetchPage = download,
  authEnabled = AUTH_ENABLED,
  isProd = IS_NETLIFY_PROD,
  verifyToken = verifyAccessToken,
} = {}) {
  if (request.method !== 'POST') return fail(405, 'invalid_request', 'Chỉ nhận POST.', { Allow: 'POST' });
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return fail(415, 'invalid_request', 'Cần gửi dữ liệu JSON.');
  }
  if (isProd && !authEnabled) return fail(503, 'not_configured', 'Dịch vụ nhập công thức chưa được cấu hình.');
  if (!request.body) return fail(400, 'invalid_request', 'Thiếu dữ liệu JSON.');
  let rateSubject;
  if (authEnabled) {
    const header = request.headers.get('authorization') || '';
    const token = header.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return fail(401, 'unauthorized', 'Cần đăng nhập tài khoản để nhập công thức từ liên kết.');
    const user = await verifyToken(token);
    if (!user) return fail(401, 'unauthorized', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    rateSubject = `user:${user.id}`;
  } else {
    const ip = typeof context?.ip === 'string' && context.ip.trim() || 'local-unknown';
    rateSubject = `ip:${ip}`;
  }
  const key = createHash('sha256').update(rateSubject).digest('hex');
  const limit = limiter.check(key);
  if (!limit.allowed) return fail(429, 'rate_limited', 'Vui lòng thử lại sau.', { 'Retry-After': String(limit.retryAfter) });
  let url;
  try {
    const body = JSON.parse(await readText(request.body, MAX_BODY_BYTES));
    if (typeof body?.url !== 'string') return fail(400, 'invalid_request', 'Thiếu đường dẫn.');
    url = new URL(body.url);
  } catch (error) {
    if (error instanceof RangeError) return fail(413, 'too_large', 'Dữ liệu gửi lên quá lớn.');
    return fail(400, 'invalid_request', 'Đường dẫn không hợp lệ.');
  }
  let page;
  try {
    const signal = AbortSignal.timeout(8000);
    for (let redirects = 0; ; redirects++) {
      if (url.protocol !== 'https:' || url.port || url.username || url.password || !hosts.has(url.hostname)) {
        return fail(400, 'unsupported_host', 'Chỉ hỗ trợ liên kết HTTPS từ các trang nấu ăn được chọn.');
      }
      const addresses = await resolve(url.hostname);
      if (!addresses.length || addresses.some(ip => !isIPv4(ip) || reserved.check(ip))) {
        return fail(400, 'unsupported_host', 'Địa chỉ nguồn không được hỗ trợ.');
      }
      page = await fetchPage(url, addresses[0], signal);
      if (![301, 302, 303, 307, 308].includes(page.statusCode)) break;
      const location = page.headers?.location;
      page.destroy();
      page = undefined;
      if (redirects >= 2 || !location) {
        return fail(422, 'upstream', 'Hãy dùng đường dẫn trực tiếp đến trang công thức.');
      }
      url = new URL(location, url);
    }
    if (page.statusCode !== 200 || !/^(text\/html|application\/ld\+json)(?:;|$)/i.test(page.headers['content-type'] ?? '')) {
      page.destroy();
      if (page.statusCode === 404) return fail(404, 'not_found', 'Không tìm thấy trang công thức.');
      if (page.statusCode === 429) return fail(429, 'rate_limited', 'Trang nguồn đang giới hạn yêu cầu. Hãy thử lại sau.');
      if ([401, 403, 406].includes(page.statusCode)) {
        return fail(422, 'blocked', 'Trang nguồn từ chối yêu cầu. Bạn có thể dán nội dung công thức thay cho liên kết.');
      }
      return fail(422, 'upstream', 'Hãy dùng đường dẫn trực tiếp đến trang công thức.');
    }
    const recipe = extractRecipe(await readText(page, 2_000_000));
    if (!recipe) return fail(422, 'no_recipe', 'Chưa tìm thấy công thức có đủ nguyên liệu và bước nấu.');
    return Response.json({ ok: true, recipe }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    page?.destroy?.();
    if (error instanceof RangeError) return fail(413, 'too_large', 'Trang nguồn quá lớn.');
    return fail(502, 'upstream', 'Không thể đọc trang công thức. Vui lòng thử lại.');
  }
}
