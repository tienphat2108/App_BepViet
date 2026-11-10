import { createServer } from 'node:http';
import { validWorldDishReview } from '../src/services/worldCatalog';

const adminId = '10000000-0000-4000-8000-000000000001';
const now = new Date().toISOString();
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#A4633A"/></svg>');
const dishes = Array.from({ length: 23 }, (_, i) => ({
  source_id: String(59001 + i), title_key: `fixture dish ${i + 1}`,
  meal: {
    idMeal: String(59001 + i), strMeal: `Món kiểm thử ${i + 1}`, strMealThumb: image,
    strArea: 'Vietnamese', strCategory: 'Chicken', strIngredient1: 'Chicken', strMeasure1: '500 g',
    strInstructions: 'Wash and prepare the ingredients. Cook until fully done, then serve warm.',
  },
  status: i === 22 ? 'approved' : 'pending',
  imported_at: now, reviewed_at: i === 22 ? now : null,
  review: i === 22 ? {
    calories: 350, protein: 25, carbs: 30, fat: 10, servings: 2,
    prepTimeMinutes: 10, cookTimeMinutes: 20, nutritionReference: 'Dữ liệu kiểm thử, không phải món thật',
  } : null as Record<string, unknown> | null,
}));

const user = {
  id: adminId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.test',
  app_metadata: { role: 'admin', provider: 'email', providers: ['email'] },
  user_metadata: { display_name: 'Quản trị kiểm thử', consent_version: '2026-11-10', consent_at: now },
  created_at: now,
};
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const accessToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: adminId, exp: Math.floor(Date.now() / 1000) + 86400, role: 'authenticated' })}.fixture-signature`;
let failNextQueue = false;
let failureScope: 'public' | 'queue' | null = null;
let reviewCalls = 0;

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin === 'http://localhost:4304') res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Headers', 'authorization,apikey,content-type,x-client-info,prefer,range,range-unit,x-supabase-api-version,accept-profile,content-profile,x-retry-count');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
  const url = new URL(req.url!, 'http://localhost:54329');
  const send = (status: number, data: unknown) => { res.writeHead(status).end(JSON.stringify(data)); };
  const authenticated = req.headers.authorization === `Bearer ${accessToken}`;
  let body: any = {};
  if (['POST', 'PUT'].includes(req.method!)) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { body = JSON.parse(raw || '{}'); } catch { send(400, {}); return; }
  }
  if (url.pathname === '/auth/v1/token') {
    send(200, { access_token: accessToken, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 86400, user });
  } else if (url.pathname === '/auth/v1/user') {
    send(authenticated ? 200 : 401, authenticated ? user : { message: 'Unauthorized' });
  } else if (url.pathname === '/auth/v1/logout') {
    send(200, {});
  } else if (url.pathname === '/rest/v1/user_sync') {
    send(200, req.method === 'GET' ? [] : { ...body, updated_at: now });
  } else if (url.pathname === '/rest/v1/world_dishes') {
    if (failNextQueue) { failNextQueue = false; send(503, { message: 'Fixture offline' }); return; }
    const status = url.searchParams.get('status')?.replace('eq.', '') ?? 'approved';
    if ((failureScope === 'public' && status === 'approved') || (failureScope === 'queue' && status !== 'approved')) {
      send(400, { message: 'Simulated catalog outage' }); return;
    }
    const visible = dishes.filter(d => d.status === status && (authenticated || d.status === 'approved'));
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 200);
    send(200, visible.slice(offset, offset + limit));
  } else if (url.pathname === '/rest/v1/world_dish_runs') {
    send(authenticated ? 200 : 403, authenticated ? [{
      run_date: now.slice(0, 10), started_at: now, finished_at: now,
      status: 'success', added_count: 3, error_code: null,
    }] : { message: 'FORBIDDEN' });
  } else if (url.pathname === '/rest/v1/rpc/review_world_dish') {
    if (!authenticated) { send(403, { message: 'FORBIDDEN' }); return; }
    const dish = dishes.find(d => d.source_id === body.p_source_id);
    if (!dish || dish.status !== 'pending') { send(409, { message: 'ALREADY_REVIEWED' }); return; }
    if (body.p_status === 'approved' && !validWorldDishReview(body.p_review)) { send(400, { message: 'INVALID_REVIEW' }); return; }
    reviewCalls++;
    dish.status = body.p_status;
    dish.review = body.p_review;
    dish.reviewed_at = new Date().toISOString();
    send(200, null);
  } else if (url.pathname === '/fixture/failure' && req.method === 'POST') {
    failureScope = ['public', 'queue'].includes(body.scope) ? body.scope : null;
    send(200, { scope: failureScope });
  } else if (url.pathname === '/fixture/state') {
    send(200, { reviewCalls, approved: dishes.filter(d => d.status === 'approved').length });
  } else if (url.pathname === '/fixture/fail-next' && req.method === 'POST') {
    failNextQueue = true; send(200, {});
  } else {
    send(404, { message: 'Unknown fixture route' });
  }
});

server.listen(54329, '::1', () => console.log('LOCAL TEST FIXTURE ONLY: http://localhost:54329'));
