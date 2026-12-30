import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { INITIAL_RECIPES } from '../../src/data/recipes';
import { deduplicateCatalogRecords, renderCatalogSqlSeed } from '../../scripts/ingest-open-catalog';

const migration = await readFile(new URL('../catalog_api.sql', import.meta.url), 'utf8');

const bootstrap = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
`;

test('catalog_api.sql: repeatable migration, search_path locked, normalize text, RLS, FTS/GIN filters, keyset paging and Summary/Detail split', async () => {
  const db = new PGlite();
  try {
    await db.exec(bootstrap);
    await db.exec(migration);
    await db.exec(migration);

    // 1. Moi ham trong public phai khoa search_path=pg_catalog
    const fns = await db.query<{ proname: string; proconfig: string[] | null }>(`
      select p.proname, p.proconfig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
    `);
    assert.ok(fns.rows.length >= 3);
    const unsafe = fns.rows.filter((r) => !r.proconfig || !r.proconfig.includes('search_path=pg_catalog'));
    assert.deepEqual(unsafe, []);

    // 2. Ham bo dau tieng Viet khong lam tach tu
    const normRes = await db.query<{ v: string }>(
      `select public.catalog_normalize_text('Phở Bò Huế - Crème Brûlée Đậu Hũ') as v`,
    );
    assert.equal(normRes.rows[0].v, 'pho bo hue creme brulee dau hu');

    // 3. Seed 4 mon that tu INITIAL_RECIPES bang renderCatalogSqlSeed + 2 mon draft/rejected
    const sample = deduplicateCatalogRecords(INITIAL_RECIPES.slice(0, 6), 4).records;
    assert.equal(sample.length, 4);
    const stamped = sample.map((rec, idx) => ({
      ...rec,
      published_at: `2026-12-0${idx + 1}T10:00:00.000Z`,
    }));
    await db.exec(renderCatalogSqlSeed(stamped));
    const first = stamped[0];
    const changed = { ...first, description: "Chef's test" };
    await db.exec(renderCatalogSqlSeed([changed]));
    const ingest = (records: unknown[]) => db.query<{ n: number }>(
      'select public.ingest_catalog_recipes($1::jsonb) as n', [JSON.stringify(records)],
    );
    await db.exec('set role anon');
    await assert.rejects(ingest([first]), /permission denied/);
    await db.exec('reset role; set role service_role');
    const clashes = [
      { ...first, id: 'collision-title', source_id: 'different-source' },
      { ...first, id: 'collision-source', title_key: 'other title' },
      { ...first, source_id: 'another-source', title_key: 'another title' },
      { ...first, title_key: stamped[1].title_key },
    ];
    assert.equal((await ingest(clashes)).rows[0].n, 0);
    assert.deepEqual((await db.query('select description from public.catalog_recipes where id = $1', [first.id])).rows,
      [{ description: changed.description }]);
    assert.equal((await ingest(stamped)).rows[0].n, stamped.length);
    await db.exec('reset role');

    await db.exec(`
      insert into public.catalog_recipes (
        id, title_key, source_provider, source_id, status,
        title, title_en, category, country, country_code, calories, image,
        ingredient_keys, search_text, ingredients, steps, published_at
      ) values
      (
        'draft-hidden-1', 'mon nhap an', 'bepviet', 'draft-1', 'draft',
        'Món Nháp Ẩn', 'Hidden Draft', 'man', 'Việt Nam', 'VN', 300, '/images/dishes/test.webp',
        array['thit ga']::text[], 'mon nhap an hidden draft thit ga', '[{"name":"Thịt gà","amount":"200","unit":"g","aisle":"meat"}]'::jsonb,
        '[{"stepNumber":1,"instruction":"Nấu chín","instructionEn":"Cook"}]'::jsonb, '2026-12-20T00:00:00Z'
      ),
      (
        'rejected-hidden-1', 'mon bi loai', 'bepviet', 'rej-1', 'rejected',
        'Món Bị Loại', 'Rejected Dish', 'man', 'Việt Nam', 'VN', 250, '/images/dishes/test.webp',
        array['thit bo']::text[], 'mon bi loai rejected dish thit bo', '[{"name":"Thịt bò","amount":"200","unit":"g","aisle":"meat"}]'::jsonb,
        '[{"stepNumber":1,"instruction":"Nấu chín","instructionEn":"Cook"}]'::jsonb, '2026-12-21T00:00:00Z'
      );
    `);

    // 4. Chuyen sang role anon: kiem tra RLS, Summary payload khong chua ingredients/steps, keyset paging
    await db.exec('set role anon;');

    const firstPage = await db.query<Record<string, unknown>>(
      `select * from public.search_catalog_recipes(p_limit => 2)`,
    );
    // RPC tra limit + 1 (3 dong) de client biet hasMore = true
    assert.equal(firstPage.rows.length, 3);
    assert.equal('ingredients' in firstPage.rows[0], false);
    assert.equal('steps' in firstPage.rows[0], false);
    assert.ok(firstPage.rows.every((r) => r.id !== 'draft-hidden-1' && r.id !== 'rejected-hidden-1'));

    // Phan trang keyset den het 4 mon published khong trung, khong sot
    const collectedIds: string[] = [];
    let cursorAt: string | null = null;
    let cursorId: string | null = null;
    for (let page = 0; page < 5; page += 1) {
      const pageRows: Array<{ id: string; published_at: Date }> = (
        await db.query<{ id: string; published_at: Date }>(
          `select id, published_at from public.search_catalog_recipes(
            p_cursor_published_at => $1::timestamptz,
            p_cursor_id => $2::text,
            p_limit => 2
          )`,
          [cursorAt, cursorId],
        )
      ).rows;
      const hasMore = pageRows.length > 2;
      const slice = hasMore ? pageRows.slice(0, 2) : pageRows;
      for (const row of slice) collectedIds.push(row.id);
      if (!hasMore) break;
      const last = slice[slice.length - 1];
      cursorAt = last.published_at.toISOString();
      cursorId = last.id;
    }
    assert.equal(collectedIds.length, 4);
    assert.equal(new Set(collectedIds).size, 4);

    // 5. Tim kiem khong dau (ca prefix dau tu tren GIN search_vector) va loc theo ingredient_keys GIN
    const target = stamped[0];
    const queryWord = target.search_text.split(' ').find((w) => w.length >= 4) || target.title;
    const prefixWord = queryWord.slice(0, Math.max(3, queryWord.length - 1));
    const searchHit = await db.query<{ id: string }>(
      `select id from public.search_catalog_recipes(p_query => $1, p_limit => 24)`,
      [prefixWord],
    );
    assert.ok(searchHit.rows.some((r) => r.id === target.id));

    const firstIngKey = target.ingredient_keys[0];
    const ingHit = await db.query<{ id: string }>(
      `select id from public.search_catalog_recipes(p_ingredients => $1::text[], p_limit => 24)`,
      [[firstIngKey]],
    );
    assert.ok(ingHit.rows.some((r) => r.id === target.id));

    // 6. get_catalog_recipe tra day du ingredients/steps cho mon published, rong voi draft/rejected
    const detailRes = await db.query<{ id: string; ingredients: unknown[]; steps: unknown[] }>(
      `select id, ingredients, steps from public.get_catalog_recipe($1)`,
      [target.id],
    );
    assert.equal(detailRes.rows.length, 1);
    assert.ok(Array.isArray(detailRes.rows[0].ingredients) && detailRes.rows[0].ingredients.length > 0);
    assert.ok(Array.isArray(detailRes.rows[0].steps) && detailRes.rows[0].steps.length > 0);

    const hiddenDetail = await db.query(`select id from public.get_catalog_recipe('draft-hidden-1')`);
    assert.equal(hiddenDetail.rows.length, 0);

    // 7. anon khong duoc ghi/xoa bang catalog_recipes
    await assert.rejects(
      db.query(`delete from public.catalog_recipes where id = $1`, [target.id]),
      /permission denied/i,
    );
  } finally {
    await db.close();
  }
});
