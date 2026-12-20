import type { SyntheticEvent } from 'react';
import type { Recipe, RecipeCategory } from '../types';

export const HERO_FEAST = {
  src: '/images/dishes/hero-feast-1440w.webp',
  srcSet: '/images/dishes/hero-feast-768w.webp 768w, /images/dishes/hero-feast-1440w.webp 1440w',
};

export const DISH_IMAGES = {
  thitKhoTau: '/images/dishes/thit-kho-tau-960w.webp',
  canhChuaCa: '/images/dishes/canh-chua-ca-loc-960w.webp',
  phoBo: '/images/dishes/pho-bo-ha-noi-960w.webp',
};

const FALLBACK_DISH_POOLS: Record<RecipeCategory, string[]> = {
  man: [
    '/images/dishes/beef-bourguignon-france-960w.webp',
    '/images/dishes/japanese-beef-curry-japan-960w.webp',
    '/images/dishes/moussaka-greece-960w.webp',
    '/images/dishes/ca-hap-gung-hanh-960w.webp',
    '/images/dishes/thit-kho-tau-960w.webp',
  ],
  canh: [
    '/images/dishes/tom-yum-goong-thailand-960w.webp',
    '/images/dishes/french-onion-soup-france-960w.webp',
    '/images/dishes/kimchi-jjigae-korea-960w.webp',
    '/images/dishes/canh-chua-ca-loc-960w.webp',
  ],
  xao: [
    '/images/dishes/thai-pineapple-rice-thailand-960w.webp',
    '/images/dishes/nasi-goreng-indonesia-960w.webp',
    '/images/dishes/bo-luc-lac-xao-khoai-960w.webp',
    '/images/dishes/rau-muong-xao-toi-960w.webp',
  ],
  chay: [
    '/images/dishes/dau-phu-sot-ca-chua-960w.webp',
    '/images/dishes/rau-muong-xao-toi-960w.webp',
  ],
  sang: [
    '/images/dishes/pho-bo-ha-noi-960w.webp',
    '/images/dishes/pizza-margherita-italy-960w.webp',
  ],
  trang_mieng: [
    '/images/dishes/che-khuc-bach-960w.webp',
    '/images/dishes/che-buoi-an-giang-960w.webp',
  ],
};

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) % 100000;
  }
  return Math.abs(h);
}

/** Chọn ảnh món cục bộ WebP phù hợp nhóm món/từ khóa khi ảnh gốc bị thiếu hoặc tải lỗi. */
export function getFallbackDishImage(
  recipe?: Pick<Recipe, 'id' | 'category' | 'title'> | null
): string {
  const category = recipe?.category || 'man';
  const titleNorm = (recipe?.title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/\b(pizza)\b/.test(titleNorm)) return '/images/dishes/pizza-margherita-italy-960w.webp';
  if (/\b(pho|bun|ramen|noodle)\b/.test(titleNorm)) return '/images/dishes/pho-bo-ha-noi-960w.webp';
  if (/\b(ca|fish|salmon|tuna|cod|tom|shrimp|prawn|hai san|seafood)\b/.test(titleNorm) && category === 'man') {
    return '/images/dishes/ca-hap-gung-hanh-960w.webp';
  }
  if (/\b(bo|beef|steak)\b/.test(titleNorm) && category === 'man') {
    return '/images/dishes/beef-bourguignon-france-960w.webp';
  }
  if (/\b(ca ri|curry)\b/.test(titleNorm)) return '/images/dishes/japanese-beef-curry-japan-960w.webp';
  if (/\b(dau phu|dau hu|tofu|salad|chay|vegan)\b/.test(titleNorm)) {
    return '/images/dishes/dau-phu-sot-ca-chua-960w.webp';
  }

  const pool = FALLBACK_DISH_POOLS[category] || FALLBACK_DISH_POOLS.man;
  const seed = hashSeed(`${recipe?.id || ''}|${recipe?.title || ''}`);
  return pool[seed % pool.length];
}

const ALLOWED_EXTERNAL_IMAGE_HOSTS = [
  'themealdb.com',
  'cdn.dummyjson.com',
  'images.unsplash.com',
  'upload.wikimedia.org',
  'openfoodfacts.org',
  'budgetbytes.com',
  'smittenkitchen.com',
  'minimalistbaker.com',
  'wp.com',
];

const NON_DISH_IMAGE_RE =
  /(gravatar|avatar|emoji|pixel|spacer|1x1|feedburner|doubleclick|analytics|badge|icon|logo|\.(?:mp3|mp4|wav|ogg|m4a|pdf|svg)(?:$|\?))/i;

/** Kiểm tra và làm sạch URL ảnh món từ nguồn ngoài; nếu lỗi hoặc không thuộc domain ảnh hợp lệ trả rỗng để dùng ảnh dự phòng cục bộ. */
export function sanitizeExternalDishImageUrl(raw: string | undefined | null): string {
  const clean = (raw || '').replace(/&amp;/g, '&').trim();
  if (!clean || clean.length > 2048) return '';
  if (clean.startsWith('/images/') || clean.startsWith('data:image/')) return clean;
  if (NON_DISH_IMAGE_RE.test(clean)) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_EXTERNAL_IMAGE_HOSTS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
    return allowed ? parsed.href : '';
  } catch {
    return '';
  }
}

/** Đảm bảo thẻ <img> luôn chuyển sang ảnh món cục bộ WebP khi ảnh ngoài bị 403/404/lỗi mạng. */
export function handleRecipeImageError(
  event: SyntheticEvent<HTMLImageElement>,
  recipe?: Pick<Recipe, 'id' | 'category' | 'title'> | null
): void {
  const img = event.currentTarget;
  if (img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.removeAttribute('srcset');
  img.src = getFallbackDishImage(recipe);
}

// Ánh xạ các đường dẫn ảnh cũ (đã lưu trong localStorage hoặc bản cũ) sang ảnh WebP tối ưu.
const LEGACY_PATHS: Record<string, string> = {
  '/src/assets/images/hero_vietnamese_feast_1791725993566.jpg': HERO_FEAST.src,
  '/src/assets/images/recipe_thit_kho_tau_1791726009725.jpg': DISH_IMAGES.thitKhoTau,
  '/src/assets/images/recipe_canh_chua_ca_1791726026097.jpg': DISH_IMAGES.canhChuaCa,
  '/src/assets/images/recipe_pho_bo_vietnam_1791726040192.jpg': DISH_IMAGES.phoBo,
};

const LOCAL_DISH_IMAGE_RE = /^\/images\/dishes\/([a-z0-9-]+?)(?:-(?:480|768|960|1440)w)?\.(?:jpe?g|webp)$/i;

function extractLocalDishSlug(url: string): string | null {
  const match = url.trim().match(LOCAL_DISH_IMAGE_RE);
  return match ? match[1] : null;
}

export function resolveLocalImage(url: string | undefined): string {
  if (!url) return '';
  const mapped = LEGACY_PATHS[url] ?? url;
  const slug = extractLocalDishSlug(mapped);
  if (!slug) return mapped;
  if (slug === 'hero-feast') return HERO_FEAST.src;
  return `/images/dishes/${slug}-960w.webp`;
}

function buildUnsplashSrcSet(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'images.unsplash.com') return undefined;
    const makeUrl = (width: number) => {
      const next = new URL(parsed.toString());
      next.searchParams.set('auto', 'format');
      next.searchParams.set('fit', 'crop');
      next.searchParams.set('w', String(width));
      next.searchParams.set('q', '75');
      return next.toString();
    };
    return `${makeUrl(480)} 480w, ${makeUrl(800)} 800w`;
  } catch {
    return undefined;
  }
}

export function localImageSrcSet(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const mapped = LEGACY_PATHS[url] ?? url;
  const slug = extractLocalDishSlug(mapped);
  if (slug) {
    if (slug === 'hero-feast') return HERO_FEAST.srcSet;
    return `/images/dishes/${slug}-480w.webp 480w, /images/dishes/${slug}-960w.webp 960w`;
  }
  if (mapped.startsWith('https://images.unsplash.com/')) {
    return buildUnsplashSrcSet(mapped);
  }
  return undefined;
}
