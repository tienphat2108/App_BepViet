/**
 * Kéo dữ liệu thực phẩm thật từ Open Food Facts (máy chủ Việt Nam) về snapshot
 * gọn nhẹ để app tra cứu tức thì và vẫn chạy khi mất mạng. Chạy lại sẽ cộng dồn
 * vào snapshot sẵn có chứ không xóa phần đã tải.
 *
 *   npm run foods:sync
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { foodToRow, productToFood } from '../src/services/foodApi';
import type { CatalogPayload, CatalogRow, OffProduct } from '../src/services/foodApi';

const HOSTS = ['https://vn.openfoodfacts.org', 'https://world.openfoodfacts.org'];
const FIELDS = [
  'code',
  'product_name',
  'product_name_vi',
  'brands',
  'nutriments',
  'serving_size',
  'image_front_small_url',
  'categories_tags',
].join(',');
const PAGE_SIZE = 100;
const MAX_PAGES = 30;
const USER_AGENT = 'BepViet-TP-Studio/1.0 (dong bo du lieu thuc pham cho app nau an gia dinh)';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'src', 'data', 'foodCatalog.json');

async function fetchPage(host: string, page: number, attempts = 4): Promise<{ count?: number; products?: OffProduct[] }> {
  const url = new URL('/api/v2/search', host);
  url.searchParams.set('fields', FIELDS);
  url.searchParams.set('page_size', String(PAGE_SIZE));
  url.searchParams.set('page', String(page));
  url.searchParams.set('countries_tags_en', 'en:vietnam');

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(30000),
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as { count?: number; products?: OffProduct[] };
      if (!Array.isArray(payload.products)) throw new Error('payload không hợp lệ');
      return payload;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function main() {
  const rows = new Map<string, CatalogRow>();
  if (existsSync(target)) {
    try {
      const previous = JSON.parse(readFileSync(target, 'utf8')) as CatalogPayload;
      for (const row of previous.rows || []) rows.set(row[0], row);
      console.log(`Snapshot cũ: ${rows.size} sản phẩm.`);
    } catch {
      console.warn('Snapshot cũ không đọc được, tải lại từ đầu.');
    }
  }

  let host = HOSTS[0];
  let total = 0;
  let first: { count?: number; products?: OffProduct[] } | null = null;
  for (const candidate of HOSTS) {
    try {
      first = await fetchPage(candidate, 1);
      host = candidate;
      total = Number(first.count) || first.products?.length || 0;
      break;
    } catch (error) {
      console.warn(`Bỏ qua ${candidate}: ${(error as Error).message}`);
    }
  }
  if (!first) {
    console.error('Không kết nối được nguồn nào, giữ nguyên snapshot cũ.');
    process.exit(1);
  }

  const collect = (products: OffProduct[] = []) => {
    for (const product of products) {
      const food = productToFood(product);
      if (food?.barcode) rows.set(food.barcode, foodToRow(food));
    }
  };
  collect(first.products);
  console.log(`Nguồn: ${host} · ${total} sản phẩm · trang 1 -> tổng ${rows.size}`);

  const pages = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
  let missed = 0;
  for (let page = 2; page <= pages; page += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const payload = await fetchPage(host, page);
      collect(payload.products);
      console.log(`Trang ${page}/${pages} · tổng ${rows.size} sản phẩm hợp lệ`);
    } catch (error) {
      missed += 1;
      console.warn(`Trang ${page} lỗi (${(error as Error).message}), tiếp tục.`);
    }
  }
  if (missed) console.warn(`${missed} trang không tải được, chạy lại npm run foods:sync để bổ sung.`);

  const payload: CatalogPayload = {
    provider: 'openfoodfacts',
    host,
    fetchedAt: new Date().toISOString(),
    license: 'ODbL 1.0',
    rows: [...rows.values()],
  };
  writeFileSync(target, JSON.stringify(payload));
  const categories: Record<string, number> = {};
  for (const row of payload.rows) categories[row[9]] = (categories[row[9]] || 0) + 1;
  console.log(`Đã ghi ${target} · ${rows.size} sản phẩm · ${(JSON.stringify(payload).length / 1024).toFixed(0)} KB`);
  console.log('Phân nhóm:', categories);
}

main();