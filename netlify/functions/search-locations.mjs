import { createRateLimiter } from './lib/rate-limit.mjs';

export const MAX_BODY_BYTES = 0;
const limiter = createRateLimiter({ burstLimit: 30, dailyLimit: 500 });

function clean(value) {
  return typeof value === 'string'
    ? value.replace(/[\p{Cc}\p{Cf}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 100)
    : '';
}

export default async function searchLocations(request, context) {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  const params = new URL(request.url).searchParams;
  const q = params.get('q')?.trim() ?? '';
  if (q.length < 2 || q.length > 100 || /[\p{Cc}<>]/u.test(q)) return new Response(null, { status: 400 });
  const rate = limiter.check(context?.ip || 'unknown');
  if (!rate.allowed) return new Response(null, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });

  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q, limit: '8' });
  if (params.get('lang') === 'en') url.searchParams.set('lang', 'en');
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json', 'User-Agent': 'BepViet/1.0 (location search)' },
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const { features } = await response.json();
    if (!Array.isArray(features)) return new Response(null, { status: 502 });
    const results = new Map();
    for (const feature of features.slice(0, 8)) {
      const p = feature?.properties;
      const label = clean(p?.name);
      if (!label || !['N', 'W', 'R'].includes(p.osm_type) || !Number.isSafeInteger(p.osm_id)) continue;
      const id = p.osm_type + p.osm_id;
      const parts = [p.city, p.state, p.country].map(clean).filter(s => s && s !== label);
      const sublabel = [...new Set(parts)].join(', ').slice(0, 100);
      const code = clean(p.countrycode).toUpperCase();
      const countryCode = /^[A-Z]{2}$/.test(code) ? code : '';
      const key = JSON.stringify([label, sublabel, countryCode]);
      if (!results.has(key)) results.set(key, { id, label, sublabel, countryCode });
    }
    return Response.json([...results.values()], { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return new Response(null, { status: error.name === 'TimeoutError' ? 504 : 502 });
  }
}
