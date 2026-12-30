import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { Recipe } from '../src/types';
import { INITIAL_RECIPES } from '../src/data/recipes';
import {
  buildRecipeFromDummyJson,
  buildRecipeFromGithubBbc,
  buildRecipeFromKodeco,
  buildRecipeFromMeal,
  GITHUB_RECIPE_SOURCES,
  type DummyJsonRecipeRaw,
  type GithubBbcRecipeRaw,
  type GithubKodecoRecipeRaw,
} from '../src/services/dishSync';
import { localizeRecipe } from '../src/utils/recipeLocalization';
import { buildCatalogRecord, type CatalogRecipeRecord } from '../src/services/recipeCatalogApi';

type SourceKind = 'local' | 'themealdb' | 'github' | 'all';

interface CliOptions {
  source: SourceKind;
  file?: string;
  out?: string;
  limit: number;
  upload: boolean;
  dryRun: boolean;
}

const MEALDB_BASE = 'https://www.themealdb.com/api/json/v1/1';
const UPLOAD_BATCH_SIZE = 200;

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    source: 'local',
    limit: 10_000,
    upload: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--source' && argv[i + 1]) {
      const val = argv[++i] as SourceKind;
      if (val === 'local' || val === 'themealdb' || val === 'github' || val === 'all') {
        opts.source = val;
      }
    } else if (arg === '--file' && argv[i + 1]) {
      opts.file = argv[++i];
    } else if (arg === '--out' && argv[i + 1]) {
      opts.out = argv[++i];
    } else if (arg === '--limit' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isInteger(n) && n > 0) opts.limit = Math.min(50_000, n);
    } else if (arg === '--upload') {
      opts.upload = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    }
  }
  if (opts.dryRun && opts.upload) throw new Error('Không thể kết hợp --dry-run và --upload.');
  if (!opts.out && !opts.upload) opts.dryRun = true;
  return opts;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function collectFromThemealdb(limit: number): Promise<Recipe[]> {
  const areasRes = await fetchJson<{ meals?: Array<{ strArea?: string }> }>(`${MEALDB_BASE}/list.php?a=list`);
  const areas = (areasRes?.meals ?? []).map((m) => m.strArea?.trim()).filter((a): a is string => Boolean(a));
  const mealIds = new Set<string>();

  for (const area of areas) {
    if (mealIds.size >= limit) break;
    const list = await fetchJson<{ meals?: Array<{ idMeal?: string }> }>(
      `${MEALDB_BASE}/filter.php?a=${encodeURIComponent(area)}`,
    );
    for (const item of list?.meals ?? []) {
      if (item.idMeal) mealIds.add(item.idMeal);
      if (mealIds.size >= limit) break;
    }
  }

  const ids = Array.from(mealIds).slice(0, limit);
  const out: Recipe[] = [];
  for (let i = 0; i < ids.length; i += 8) {
    const batch = ids.slice(i, i + 8);
    const results = await Promise.all(
      batch.map(async (id) => {
        const res = await fetchJson<{ meals?: Array<Record<string, string | null>> }>(
          `${MEALDB_BASE}/lookup.php?i=${encodeURIComponent(id)}`,
        );
        const meal = res?.meals?.[0];
        return meal ? buildRecipeFromMeal(meal as never) : null;
      }),
    );
    for (const recipe of results) {
      if (recipe) out.push(recipe);
    }
  }
  return out;
}

async function collectFromGithubOpen(limit: number): Promise<Recipe[]> {
  const out: Recipe[] = [];

  const dummyUrl = GITHUB_RECIPE_SOURCES.find((s) => s.id === 'github-dummyjson')?.rawUrl;
  if (dummyUrl && out.length < limit) {
    const raw = await fetchJson<{ recipes?: DummyJsonRecipeRaw[] }>(dummyUrl);
    for (const item of raw?.recipes ?? []) {
      if (out.length >= limit) break;
      const built = buildRecipeFromDummyJson(item);
      if (built) out.push(built);
    }
  }

  const kodecoUrl = GITHUB_RECIPE_SOURCES.find((s) => s.id === 'github-kodeco')?.rawUrl;
  if (kodecoUrl && out.length < limit) {
    const raw = await fetchJson<GithubKodecoRecipeRaw[]>(kodecoUrl);
    for (const [idx, item] of (raw ?? []).entries()) {
      if (out.length >= limit) break;
      const built = buildRecipeFromKodeco(item, idx);
      if (built) out.push(built);
    }
  }

  const bbcUrl = GITHUB_RECIPE_SOURCES.find((s) => s.id === 'github-bbc')?.rawUrl;
  if (bbcUrl && out.length < limit) {
    const raw = await fetchJson<GithubBbcRecipeRaw[]>(bbcUrl);
    for (const [idx, item] of (raw ?? []).entries()) {
      if (out.length >= limit) break;
      const built = buildRecipeFromGithubBbc(item, idx);
      if (built) out.push(built);
    }
  }

  return out;
}

function collectFromFile(filePath: string, limit: number): Recipe[] {
  const resolved = path.resolve(process.cwd(), filePath);
  const content = fs.readFileSync(resolved, 'utf8').trim();
  if (!content) return [];
  let items: unknown[] = [];
  if (content.startsWith('[')) {
    const parsed = JSON.parse(content) as unknown;
    items = Array.isArray(parsed) ? parsed : [];
  } else {
    const lines = content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length && items.length < limit; idx += 1) {
      const line = lines[idx].trim();
      if (!line) continue;
      try {
        items.push(JSON.parse(line) as unknown);
      } catch {
        console.warn(`[ingest-open-catalog] Bỏ qua dòng NDJSON lỗi tại dòng ${idx + 1}.`);
      }
    }
  }
  return items.slice(0, limit).filter((x): x is Recipe => Boolean(x && typeof x === 'object'));
}

export function deduplicateCatalogRecords(recipes: Recipe[], limit = 10_000): {
  records: CatalogRecipeRecord[];
  droppedInvalid: number;
  droppedDuplicate: number;
} {
  const seenIds = new Set<string>();
  const seenTitleKeys = new Set<string>();
  const seenProviderKeys = new Set<string>();
  const records: CatalogRecipeRecord[] = [];
  let droppedInvalid = 0;
  let droppedDuplicate = 0;

  for (const recipe of recipes) {
    if (records.length >= limit) break;
    const localized = localizeRecipe(recipe);
    const record = buildCatalogRecord(localized);
    if (!record) {
      droppedInvalid += 1;
      continue;
    }
    const providerKey = `${record.source_provider}:${record.source_id}`;
    if (seenIds.has(record.id) || seenTitleKeys.has(record.title_key) || seenProviderKeys.has(providerKey)) {
      droppedDuplicate += 1;
      continue;
    }
    seenIds.add(record.id);
    seenTitleKeys.add(record.title_key);
    seenProviderKeys.add(providerKey);
    records.push(record);
  }

  return { records, droppedInvalid, droppedDuplicate };
}

export function renderCatalogSqlSeed(records: CatalogRecipeRecord[]): string {
  const lines = ['begin;', 'set local standard_conforming_strings = on;'];
  for (let i = 0; i < records.length; i += UPLOAD_BATCH_SIZE) {
    const json = JSON.stringify(records.slice(i, i + UPLOAD_BATCH_SIZE)).replaceAll("'", "''");
    lines.push(`select public.ingest_catalog_recipes('${json}'::jsonb);`);
  }
  return [...lines, 'commit;', ''].join('\n');
}

async function uploadToSupabase(records: CatalogRecipeRecord[]): Promise<number> {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error('Thieu SUPABASE_URL (hoac VITE_SUPABASE_URL) va SUPABASE_SERVICE_ROLE_KEY de nap len DB.');
  }
  const sb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let uploaded = 0;
  for (let i = 0; i < records.length; i += UPLOAD_BATCH_SIZE) {
    const batch = records.slice(i, i + UPLOAD_BATCH_SIZE);
    const { data, error } = await sb.rpc('ingest_catalog_recipes', { p_records: batch });
    if (error) throw error;
    if (!Number.isInteger(data) || data < 0 || data > batch.length) throw new Error('Invalid catalog ingestion count');
    uploaded += data;
  }
  return uploaded;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const collected: Recipe[] = [];

  if (opts.file) {
    collected.push(...collectFromFile(opts.file, opts.limit));
  } else {
    if (opts.source === 'local' || opts.source === 'all') {
      collected.push(...INITIAL_RECIPES);
    }
    if (opts.source === 'themealdb' || opts.source === 'all') {
      collected.push(...(await collectFromThemealdb(opts.limit)));
    }
    if (opts.source === 'github' || opts.source === 'all') {
      collected.push(...(await collectFromGithubOpen(opts.limit)));
    }
  }

  const { records, droppedInvalid, droppedDuplicate } = deduplicateCatalogRecords(collected, opts.limit);
  const byProvider: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  for (const r of records) {
    byProvider[r.source_provider] = (byProvider[r.source_provider] ?? 0) + 1;
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
  }

  let writtenPath: string | null = null;
  if (opts.out) {
    const target = path.resolve(process.cwd(), opts.out);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (target.endsWith('.sql')) {
      fs.writeFileSync(target, renderCatalogSqlSeed(records), 'utf8');
    } else {
      fs.writeFileSync(target, JSON.stringify(records, null, 2), 'utf8');
    }
    writtenPath = target;
  }

  let uploadedCount = 0;
  if (opts.upload) {
    uploadedCount = await uploadToSupabase(records);
  }

  console.log(
    JSON.stringify(
      {
        mode: opts.upload ? 'upload' : opts.out ? 'export' : 'dry-run',
        source: opts.file ? `file:${opts.file}` : opts.source,
        collected: collected.length,
        cleanRecords: records.length,
        droppedInvalid,
        droppedDuplicate,
        byProvider,
        byCategory,
        writtenPath,
        uploadedCount,
        skippedOnUpload: opts.upload ? records.length - uploadedCount : 0,
      },
      null,
      2,
    ),
  );
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.normalize('scripts/ingest-open-catalog.ts'));

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
