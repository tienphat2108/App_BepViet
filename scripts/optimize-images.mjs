import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const DISHES_DIR = path.resolve(import.meta.dirname, '../public/images/dishes');

async function optimizeDishImages() {
  const entries = await fs.readdir(DISHES_DIR);
  const jpgFiles = entries.filter((name) => /\.jpe?g$/i.test(name)).sort();

  let totalOriginalBytes = 0;
  let totalCardWebpBytes = 0;
  let totalFullWebpBytes = 0;

  for (const filename of jpgFiles) {
    const inputPath = path.join(DISHES_DIR, filename);
    const stat = await fs.stat(inputPath);
    totalOriginalBytes += stat.size;

    const base = filename.replace(/\.jpe?g$/i, '');
    const isHero = base === 'hero-feast';
    const sizes = isHero
      ? [
          { width: 768, quality: 78, suffix: '768w' },
          { width: 1440, quality: 80, suffix: '1440w' },
        ]
      : [
          { width: 480, quality: 78, suffix: '480w' },
          { width: 960, quality: 80, suffix: '960w' },
        ];

    for (const variant of sizes) {
      const outPath = path.join(DISHES_DIR, `${base}-${variant.suffix}.webp`);
      const info = await sharp(inputPath)
        .rotate()
        .resize({ width: variant.width, withoutEnlargement: true })
        .webp({ quality: variant.quality, effort: 5 })
        .toFile(outPath);

      if (variant.suffix === '480w' || variant.suffix === '768w') {
        totalCardWebpBytes += info.size;
      } else {
        totalFullWebpBytes += info.size;
      }
    }
  }

  const toKb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
  const cardSavedPct = Math.round((1 - totalCardWebpBytes / Math.max(1, totalOriginalBytes)) * 100);
  const fullSavedPct = Math.round((1 - totalFullWebpBytes / Math.max(1, totalOriginalBytes)) * 100);

  console.log(`[optimize-images] Đã tối ưu ${jpgFiles.length} ảnh món ăn sang WebP đa kích thước:`);
  console.log(`  - Bản JPG gốc:           ${toKb(totalOriginalBytes)}`);
  console.log(`  - Bản WebP thẻ/mobile:   ${toKb(totalCardWebpBytes)} (giảm ${cardSavedPct}%)`);
  console.log(`  - Bản WebP chi tiết/HD:  ${toKb(totalFullWebpBytes)} (giảm ${fullSavedPct}%)`);
}

optimizeDishImages().catch((err) => {
  console.error('[optimize-images] Lỗi tối ưu ảnh:', err);
  process.exit(1);
});
