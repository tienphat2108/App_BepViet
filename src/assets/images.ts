export const HERO_FEAST = {
  src: '/images/dishes/hero-feast-1440w.webp',
  srcSet: '/images/dishes/hero-feast-768w.webp 768w, /images/dishes/hero-feast-1440w.webp 1440w',
};

export const DISH_IMAGES = {
  thitKhoTau: '/images/dishes/thit-kho-tau-960w.webp',
  canhChuaCa: '/images/dishes/canh-chua-ca-loc-960w.webp',
  phoBo: '/images/dishes/pho-bo-ha-noi-960w.webp',
};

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
