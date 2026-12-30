import { defineConfig } from '@vite-pwa/assets-generator/config';
import { minimal2023Preset } from '@vite-pwa/assets-generator/presets/minimal-2023';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      // Nền tràn viền kem gốm khớp icon.svg để launcher cắt tròn không lộ viền lệch màu.
      resizeOptions: { fit: 'contain', background: '#FAF8F4' },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { fit: 'contain', background: '#FAF8F4' },
    },
  },
  images: ['public/icons/icon.svg'],
});
