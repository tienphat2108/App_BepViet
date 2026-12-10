#!/usr/bin/env node
/**
 * Nội địa hóa toàn bộ ảnh công thức đang dùng URL ngoài (https://...) sang WebP cục bộ
 * trong public/images/dishes/<slug>-480w.webp và <slug>-960w.webp.
 * Chạy với --dry-run để kiểm kê trước; chạy không cờ để tải, chuyển WebP và cập nhật src/data/*.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const OUT_DIR = path.join(ROOT, 'public', 'images', 'dishes');
const DRY_RUN = process.argv.includes('--dry-run');
const CONCURRENCY = 6;

const IMAGE_PROP_RE = /("?image"?\s*:\s*)(['"])(https?:\/\/[^'"]+)\2/g;

function slugifyId(raw) {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function makeSlugForUrl(url, fallbackIndex) {
  try {
    const parsed = new URL(url);
    const base = path.basename(parsed.pathname).replace(/\.[^.]+$/, '');
    const cleanBase = slugifyId(base);
    const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 8);
    if (cleanBase && cleanBase.length >= 4 && !/^photo-\d+$/.test(cleanBase)) {
      return `dish-${cleanBase.slice(0, 40)}-${hash}`;
    }
    return `dish-${fallbackIndex}-${hash}`;
  } catch {
    const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 10);
    return `dish-${fallbackIndex}-${hash}`;
  }
}

async function fetchImageBuffer(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent': 'BepViet-ImageLocalizer/1.0 (+https://github.com/tienphat2108/App_BepViet)',
        accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8',
      },
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      throw new Error(`Non-image content-type: ${contentType}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1024) throw new Error(`Image too small (${buf.length} bytes)`);
    return buf;
  } finally {
    clearTimeout(timeout);
  }
}

async function convertToResponsiveWebp(buffer, slug) {
  const out480 = path.join(OUT_DIR, `${slug}-480w.webp`);
  const out960 = path.join(OUT_DIR, `${slug}-960w.webp`);

  const meta = await sharp(buffer).metadata();
  if (!meta.width || !meta.height) {
    throw new Error('Invalid image metadata');
  }

  await sharp(buffer)
    .rotate()
    .resize({ width: 960, withoutEnlargement: true })
    .webp({ quality: 80, effort: 5 })
    .toFile(out960);

  await sharp(buffer)
    .rotate()
    .resize({ width: 480, withoutEnlargement: true })
    .webp({ quality: 76, effort: 5 })
    .toFile(out480);

  return `/images/dishes/${slug}-960w.webp`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const dataFiles = fs
    .readdirSync(DATA_DIR)
    .filter((f) => /\.(?:ts|json)$/.test(f))
    .map((f) => path.join(DATA_DIR, f));

  const fileContents = new Map();
  const urlToSlug = new Map();
  const perFileCounts = [];
  const hostCounts = {};
  let index = 1;

  for (const file of dataFiles) {
    const text = fs.readFileSync(file, 'utf8');
    fileContents.set(file, text);
    let count = 0;
    for (const match of text.matchAll(IMAGE_PROP_RE)) {
      const url = match[3];
      count++;
      try {
        const host = new URL(url).hostname;
        hostCounts[host] = (hostCounts[host] || 0) + 1;
      } catch {
        hostCounts.unknown = (hostCounts.unknown || 0) + 1;
      }
      if (!urlToSlug.has(url)) {
        urlToSlug.set(url, makeSlugForUrl(url, index++));
      }
    }
    if (count > 0) {
      perFileCounts.push({ file: path.relative(ROOT, file), count });
    }
  }

  console.log('=== KIỂM KÊ ẢNH MÓN ĂN NGOÀI ===');
  console.log('Theo tệp:', perFileCounts);
  console.log('Tổng URL duy nhất:', urlToSlug.size);
  console.log('Theo máy chủ:', hostCounts);

  if (DRY_RUN || urlToSlug.size === 0) return;

  const entries = Array.from(urlToSlug.entries());
  const localizedMap = new Map();
  const failed = [];
  let cursor = 0;

  async function worker() {
    while (cursor < entries.length) {
      const i = cursor++;
      const [url, slug] = entries[i];
      const out960 = path.join(OUT_DIR, `${slug}-960w.webp`);
      const out480 = path.join(OUT_DIR, `${slug}-480w.webp`);

      if (fs.existsSync(out960) && fs.existsSync(out480)) {
        localizedMap.set(url, `/images/dishes/${slug}-960w.webp`);
        continue;
      }

      try {
        const buf = await fetchImageBuffer(url);
        const localUrl = await convertToResponsiveWebp(buf, slug);
        localizedMap.set(url, localUrl);
      } catch (err) {
        failed.push({ url, error: err instanceof Error ? err.message : String(err) });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, entries.length) }, () => worker()));

  let replacedTotal = 0;
  for (const [file, text] of fileContents.entries()) {
    let fileReplaced = 0;
    const next = text.replace(IMAGE_PROP_RE, (full, prefix, quote, url) => {
      const localUrl = localizedMap.get(url);
      if (!localUrl) return full;
      fileReplaced++;
      return `${prefix}${quote}${localUrl}${quote}`;
    });
    if (fileReplaced > 0) {
      fs.writeFileSync(file, next, 'utf8');
      replacedTotal += fileReplaced;
      console.log(`Đã cập nhật ${path.relative(ROOT, file)}: ${fileReplaced} ảnh -> WebP cục bộ`);
    }
  }

  console.log(`=== HOÀN TẤT: ${localizedMap.size}/${entries.length} ảnh duy nhất (${replacedTotal} tham chiếu), lỗi: ${failed.length} ===`);
  if (failed.length > 0) {
    console.log('Danh sách lỗi:', failed.slice(0, 20));
    process.exitCode = 1;
  }
}

void main();
