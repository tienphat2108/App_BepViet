import { collectRecipes, loadExistingKeys } from './collector.ts';
import type { Candidate, ExistingDish, SafeErrorCode } from './collector.ts';

export interface RecipeStore {
  acquire(): Promise<unknown>;
  page(after: string | null, limit: number): Promise<ExistingDish[]>;
  finish(runDate: string, leaseId: string, candidates: Candidate[], error: SafeErrorCode | null): Promise<unknown>;
}
export type StoreConfig = { url: string; serviceRoleKey: string; signal: AbortSignal; deadline: number };
type Dependencies = {
  getEnv: (name: string) => string | undefined;
  createStore: (config: StoreConfig) => RecipeStore;
  fetch: typeof fetch;
  now?: () => number;
};
type Lease = { run_date: string; lease_id: string; remaining_count: number; added_count: number };
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3;
const safeCodes = new Set([
  'UPSTREAM_ERROR', 'UPSTREAM_TIMEOUT', 'INVALID_UPSTREAM', 'NO_VALID_CANDIDATES',
  'TIME_BUDGET_EXCEEDED', 'DATABASE_ERROR', 'INTERNAL_ERROR', 'RETRY_EXHAUSTED', 'STALE_LEASE',
]);

export async function secretMatches(expected: string, received: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    crypto.subtle.digest('SHA-256', encoder.encode(received)),
  ]);
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

function response(status: string, added: number, error: string | null = null, httpStatus = 200): Response {
  return new Response(JSON.stringify({ status, added_count: added, ...(error ? { error_code: error } : {}) }), {
    status: httpStatus,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(httpStatus === 405 ? { Allow: 'POST' } : {}) },
  });
}

function finishedResponse(result: unknown): Response {
  if (!isRecord(result) || !count(result.added_count) || !['success', 'error'].includes(String(result.status))) {
    throw new Error('DATABASE_ERROR');
  }
  if (result.status === 'success') return response('success', result.added_count);
  const code = typeof result.error_code === 'string' && safeCodes.has(result.error_code) ? result.error_code : 'DATABASE_ERROR';
  return response('error', result.added_count, code, 503);
}

export function createDailyRecipesHandler(dependencies: Dependencies): (request: Request) => Promise<Response> {
  const now = dependencies.now ?? Date.now;
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return response('error', 0, 'METHOD_NOT_ALLOWED', 405);
    if (request.headers.has('origin')) return response('error', 0, 'FORBIDDEN', 403);
    const secret = dependencies.getEnv('DAILY_RECIPES_SECRET');
    if (!secret || Array.from(secret).length < 32 || /[\u0000-\u001f\u007f]/u.test(secret)) return response('error', 0, 'CONFIG_ERROR', 503);
    const supplied = request.headers.get('x-cron-secret') ?? '';
    if (!await secretMatches(secret, supplied)) return response('error', 0, 'UNAUTHORIZED', 401);
    const url = dependencies.getEnv('SUPABASE_URL');
    const serviceRoleKey = dependencies.getEnv('SUPABASE_SERVICE_ROLE_KEY');
    const apiKey = dependencies.getEnv('THEMEALDB_API_KEY');
    if (!url?.trim() || !serviceRoleKey?.trim() || !apiKey?.trim()) return response('error', 0, 'CONFIG_ERROR', 503);

    const started = now();
    const collectionDeadline = started + 95_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 110_000);
    let store: RecipeStore | undefined;
    let lease: Lease | undefined;
    let finishing = false;
    try {
      store = dependencies.createStore({ url, serviceRoleKey, signal: controller.signal, deadline: started + 110_000 });
      const acquired = await store.acquire();
      if (!isRecord(acquired) || !count(acquired.added_count)) throw new Error('DATABASE_ERROR');
      if (acquired.status === 'success') return response('noop', acquired.added_count);
      if (acquired.status === 'running') return response('running', acquired.added_count, null, 202);
      if (acquired.status === 'error') return finishedResponse(acquired);
      if (acquired.status !== 'acquired' || !count(acquired.remaining_count)
        || acquired.remaining_count + acquired.added_count !== 3
        || typeof acquired.run_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(acquired.run_date)
        || typeof acquired.lease_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(acquired.lease_id)) {
        throw new Error('DATABASE_ERROR');
      }
      lease = acquired as unknown as Lease;
      const existing = await loadExistingKeys((after, limit) => store!.page(after, limit), collectionDeadline, now);
      const collection = await collectRecipes({
        apiKey, existing, remaining: lease.remaining_count, deadline: collectionDeadline, fetch: dependencies.fetch, now,
      });
      finishing = true;
      return finishedResponse(await store.finish(lease.run_date, lease.lease_id, collection.candidates, collection.error_code));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const code = message === 'TIME_BUDGET_EXCEEDED' ? 'TIME_BUDGET_EXCEEDED'
        : message === 'STALE_LEASE' ? 'STALE_LEASE' : 'DATABASE_ERROR';
      if (store && lease && !finishing && !controller.signal.aborted) {
        try {
          return finishedResponse(await store.finish(lease.run_date, lease.lease_id, [], code === 'STALE_LEASE' ? 'DATABASE_ERROR' : code));
        } catch {
          return response('error', lease.added_count, 'DATABASE_ERROR', 503);
        }
      }
      return response('error', lease?.added_count ?? 0, code, 503);
    } finally {
      clearTimeout(timer);
    }
  };
}
