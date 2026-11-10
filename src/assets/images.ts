import heroFeastFull from './images/opt/hero-feast-full.jpg';
import heroFeast768 from './images/opt/hero-feast-768.jpg';
import heroFeast420 from './images/opt/hero-feast-420.jpg';
import thitKhoTauFull from './images/opt/thit-kho-tau-full.jpg';
import thitKhoTau640 from './images/opt/thit-kho-tau-640.jpg';
import thitKhoTau360 from './images/opt/thit-kho-tau-360.jpg';
import canhChuaCaFull from './images/opt/canh-chua-ca-full.jpg';
import canhChuaCa640 from './images/opt/canh-chua-ca-640.jpg';
import canhChuaCa360 from './images/opt/canh-chua-ca-360.jpg';
import phoBoFull from './images/opt/pho-bo-full.jpg';
import phoBo640 from './images/opt/pho-bo-640.jpg';
import phoBo360 from './images/opt/pho-bo-360.jpg';

export const HERO_FEAST = {
  src: heroFeastFull,
  srcSet: `${heroFeast420} 420w, ${heroFeast768} 768w, ${heroFeastFull} 1376w`,
};

export const DISH_IMAGES = {
  thitKhoTau: thitKhoTauFull,
  canhChuaCa: canhChuaCaFull,
  phoBo: phoBoFull,
};

const LOCAL_SETS = [
  {
    src: thitKhoTauFull,
    srcSet: `${thitKhoTau360} 360w, ${thitKhoTau640} 640w, ${thitKhoTauFull} 1200w`,
  },
  {
    src: canhChuaCaFull,
    srcSet: `${canhChuaCa360} 360w, ${canhChuaCa640} 640w, ${canhChuaCaFull} 1200w`,
  },
  {
    src: phoBoFull,
    srcSet: `${phoBo360} 360w, ${phoBo640} 640w, ${phoBoFull} 1200w`,
  },
];

// Saved recipes and submissions may still hold the pre-build "/src/assets/..."
// strings, which only ever resolved on the dev server.
const LEGACY_PATHS: Record<string, string> = {
  '/src/assets/images/hero_vietnamese_feast_1791725993566.jpg': heroFeastFull,
  '/src/assets/images/recipe_thit_kho_tau_1791726009725.jpg': thitKhoTauFull,
  '/src/assets/images/recipe_canh_chua_ca_1791726026097.jpg': canhChuaCaFull,
  '/src/assets/images/recipe_pho_bo_vietnam_1791726040192.jpg': phoBoFull,
};

export function resolveLocalImage(url: string | undefined): string {
  if (!url) return '';
  return LEGACY_PATHS[url] ?? url;
}

export function localImageSrcSet(url: string): string | undefined {
  return LOCAL_SETS.find((set) => set.src === url)?.srcSet;
}
