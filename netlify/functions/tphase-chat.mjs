import { readLimitedBody } from './lib/read-body.mjs';

export const MAX_BODY_BYTES = 8192;

function json(status, data = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default async function tphaseChat(request) {
  if (request.method !== 'POST') return json(405);
  const authorization = request.headers.get('authorization') || '';
  if (!/^Bearer \S+$/i.test(authorization)) return json(401);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return json(415);

  let message;
  try {
    const raw = await readLimitedBody(request, MAX_BODY_BYTES);
    if (raw === null) return json(413);
    const body = JSON.parse(raw);
    message = body?.message;
    if (typeof message !== 'string' || Object.keys(body).length !== 1 ||
        !message.trim() || [...message].length > 600 || /[\0\uD800-\uDFFF]/u.test(message)) return json(400);
  } catch {
    return json(400);
  }

  const { SUPABASE_URL, SUPABASE_ANON_KEY, TPHASE_CHAT_URL, TPHASE_BEPVIET_TOKEN } = process.env;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !/^[\w-]{32,128}$/.test(TPHASE_BEPVIET_TOKEN || '') ||
      !/^https:\/\/[\w.-]+\/bepviet\/chat$/.test(TPHASE_CHAT_URL || '')) return json(503);

  try {
    // Supabase verifies the JWT and atomically charges auth.uid() in one RPC.
    const quota = await fetch(new URL('/rest/v1/rpc/consume_tphase_quota', SUPABASE_URL), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { apikey: SUPABASE_ANON_KEY, authorization, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (quota.status === 401 || quota.status === 403) return json(401);
    if (!quota.ok) return json(503);
    const allowed = await quota.json();
    if (allowed === false) return json(429);
    if (allowed !== true) return json(503);
  } catch {
    return json(503);
  }

  try {
    const response = await fetch(TPHASE_CHAT_URL, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${TPHASE_BEPVIET_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    if (!response.ok) return json(502);
    const { reply, mode, blocked } = await response.json();
    if (typeof reply !== 'string' || !reply.trim() || typeof mode !== 'string' ||
        typeof blocked !== 'boolean') return json(502);
    return json(200, { reply, mode, blocked });
  } catch {
    return json(502);
  }
}
