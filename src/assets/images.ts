export const HERO_FEAST = {
  src: '/images/dishes/hero-feast.jpg',
  srcSet: undefined as string | undefined,
};

export const DISH_IMAGES = {
  thitKhoTau: '/images/dishes/thit-kho-tau.jpg',
  canhChuaCa: '/images/dishes/canh-chua-ca-loc.jpg',
  phoBo: '/images/dishes/pho-bo-ha-noi.jpg',
};

// Ánh xạ các đường dẫn ảnh cũ (đã lưu trong localStorage hoặc bản cũ) sang ảnh thật mới.
const LEGACY_PATHS: Record<string, string> = {
  '/src/assets/images/hero_vietnamese_feast_1791725993566.jpg': HERO_FEAST.src,
  '/src/assets/images/recipe_thit_kho_tau_1791726009725.jpg': DISH_IMAGES.thitKhoTau,
  '/src/assets/images/recipe_canh_chua_ca_1791726026097.jpg': DISH_IMAGES.canhChuaCa,
  '/src/assets/images/recipe_pho_bo_vietnam_1791726040192.jpg': DISH_IMAGES.phoBo,
};

export function resolveLocalImage(url: string | undefined): string {
  if (!url) return '';
  return LEGACY_PATHS[url] ?? url;
}

export function localImageSrcSet(_url: string): string | undefined {
  return undefined;
}
