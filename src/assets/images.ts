import type { SyntheticEvent } from 'react';
import type { Recipe } from '../types';

export const HERO_FEAST = {
  src: '/images/dishes/hero-feast-1440w.webp',
  srcSet: '/images/dishes/hero-feast-768w.webp 768w, /images/dishes/hero-feast-1440w.webp 1440w',
};

export const DISH_IMAGES = {
  thitKhoTau: '/images/dishes/thit-kho-tau-960w.webp',
  canhChuaCa: '/images/dishes/canh-chua-ca-loc-960w.webp',
  phoBo: '/images/dishes/pho-bo-ha-noi-960w.webp',
};

export const DISH_PLACEHOLDER_IMAGE = '/images/dishes/dish-placeholder.svg';

/** Ảnh giữ chỗ trung tính khi món tự tạo chưa tải ảnh hoặc ảnh ngoài lỗi - tuyệt đối không lấy ảnh thật của món khác thay thế. */
export function getFallbackDishImage(
  _recipe?: Pick<Recipe, 'id' | 'category' | 'title'> | null
): string {
  return DISH_PLACEHOLDER_IMAGE;
}

const ALLOWED_EXTERNAL_IMAGE_HOSTS = [
  'themealdb.com',
  'cdn.dummyjson.com',
  'images.unsplash.com',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'openfoodfacts.org',
  'budgetbytes.com',
  'smittenkitchen.com',
  'minimalistbaker.com',
  'justonecookbook.com',
  'thewoksoflife.com',
  'recipetineats.com',
  'wp.com',
  'images.immediate.co.uk', 'images.production.immediate.co.uk',
  'beptruong.edu.vn',
  'delightfulplate.com',
  'vickypham.com',
  'savourydays.com',
  'api.openverse.org',
];

const NON_DISH_IMAGE_RE =
  /(gravatar|avatar|emoji|pixel|spacer|1x1|feedburner|doubleclick|analytics|badge|icon|logo|\.(?:mp3|mp4|wav|ogg|m4a|pdf|svg)(?:$|\?))/i;

/** Kiểm tra và làm sạch URL ảnh món từ nguồn ngoài; nếu lỗi hoặc không thuộc domain ảnh hợp lệ trả rỗng để dùng ảnh dự phòng cục bộ. */
export function sanitizeExternalDishImageUrl(raw: string | undefined | null): string {
  const clean = (raw || '').replace(/&amp;/g, '&').trim();
  if (!clean || clean.length > 2048) return '';
  if (clean.startsWith('/images/')) {
    return /^\/images\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)+$/.test(clean) ? clean : '';
  }
  if (/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[a-z0-9+/]+={0,2}$/i.test(clean)) return clean;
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
