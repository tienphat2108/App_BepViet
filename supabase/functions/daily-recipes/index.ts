import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { createDailyRecipesHandler } from './handler.ts';
import type { RecipeStore, StoreConfig } from './handler.ts';
import type { ExistingDish } from './collector.ts';

function createStore(config: StoreConfig): RecipeStore {
  const client = createClient(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => fetch(input, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.any([
          config.signal,
          ...(init?.signal ? [init.signal] : []),
          AbortSignal.timeout(Math.max(1, Math.min(8_000, config.deadline - Date.now()))),
        ]),
      }),
    },
  });
  return {
    async acquire() {
      const { data, error } = await client.rpc('acquire_world_dish_run');
      if (error) throw new Error('DATABASE_ERROR');
      return data;
    },
    async page(after, limit) {
      let query = client.from('world_dishes').select('source_id,title_key').order('source_id').limit(limit);
      if (after !== null) query = query.gt('source_id', after);
      const { data, error } = await query;
      if (error || !data) throw new Error('DATABASE_ERROR');
      return data as ExistingDish[];
    },
    async finish(runDate, leaseId, candidates, errorCode) {
      const { data, error } = await client.rpc('finish_world_dish_run', {
        p_run_date: runDate, p_lease_id: leaseId, p_candidates: candidates, p_error_code: errorCode,
      });
      if (error) throw new Error(error.message === 'STALE_LEASE' ? 'STALE_LEASE' : 'DATABASE_ERROR');
      return data;
    },
  };
}

Deno.serve(createDailyRecipesHandler({ getEnv: (name) => Deno.env.get(name), createStore, fetch }));
