import { defineConfig } from '@vite-pwa/assets-generator/config';
import { minimal2023Preset } from '@vite-pwa/assets-generator/presets/minimal-2023';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      // Nền tràn viền cùng màu thương hiệu để launcher cắt tròn không lộ góc trắng.
      resizeOptions: { fit: 'contain', background: '#f59e0b' },
    },
  },
  images: ['public/icons/icon.svg'],
});
