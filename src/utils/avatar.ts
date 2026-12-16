export const SYSTEM_LOGO_AVATAR = '/icons/icon.svg';

const AVATAR_PALETTE = [
  '#D97706',
  '#E11D48',
  '#059669',
  '#0284C7',
  '#7C3AED',
  '#EA580C',
  '#0D9488',
  '#4F46E5',
];

function hashSeed(seed: string): number {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function avatarColorFor(seed: string): string {
  return AVATAR_PALETTE[hashSeed(seed) % AVATAR_PALETTE.length];
}

export function randomAvatarSeed(): string {
  return `seed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const AVATAR_DATA_URL_CACHE = new Map<string, string>();

/** Ảnh mặc định kiểu Facebook: bóng người trên nền màu, màu theo tài khoản (cache 8 màu để tránh cấp phát lặp). */
export function defaultAvatarDataUrl(seed: string): string {
  const bg = avatarColorFor(seed);
  const cached = AVATAR_DATA_URL_CACHE.get(bg);
  if (cached) return cached;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
    `<rect width="96" height="96" fill="${bg}"/>` +
    `<g fill="rgba(255,255,255,0.92)">` +
    `<circle cx="48" cy="36" r="16"/>` +
    `<ellipse cx="48" cy="86" rx="28" ry="25"/>` +
    `</g></svg>`;
  const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  AVATAR_DATA_URL_CACHE.set(bg, dataUrl);
  return dataUrl;
}

export function resolveAvatarSrc(
  avatar: string | undefined,
  seed: string,
  isAdmin = false
): string {
  if (isAdmin) return SYSTEM_LOGO_AVATAR;
  return avatar && avatar.trim() ? avatar : defaultAvatarDataUrl(seed);
}

/** Cắt giữa ảnh vuông 256px, nén JPEG để lưu gọn trong hồ sơ + đồng bộ. */
export function readAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('not-image'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('too-large'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('no-canvas');
        ctx.drawImage(
          img,
          (img.naturalWidth - side) / 2,
          (img.naturalHeight - side) / 2,
          side,
          side,
          0,
          0,
          256,
          256
        );
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('decode-failed'));
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode-failed'));
    };
    img.src = url;
  });
}