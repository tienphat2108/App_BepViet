import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

// The hero image is the LCP element of the default tab. Its hashed URL is only
// known after bundling, so inject the preload link at build time to start the
// download together with the HTML instead of waiting for React to mount.
function preloadHeroImage(): Plugin {
  return {
    name: 'bepviet-preload-hero',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const files = Object.keys(ctx.bundle ?? {});
        const find = (variant: string) =>
          files.find((file) => file.includes(`hero-feast-${variant}-`) && file.endsWith('.jpg'));
        const small = find('420');
        const medium = find('768');
        const large = find('full');
        if (!medium) return html;
        const srcset = [
          small ? `/${small} 420w` : null,
          `/${medium} 768w`,
          large ? `/${large} 1376w` : null,
        ]
          .filter(Boolean)
          .join(', ');
        const sizes = '(min-width: 1536px) 1536px, (min-width: 1280px) 1216px, 100vw';
        const tag = `<link rel="preload" as="image" imagesrcset="${srcset}" imagesizes="${sizes}" fetchpriority="high">`;
        return html.replace('</head>', `    ${tag}\n  </head>`);
      },
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), preloadHeroImage()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          // Lazy views each import a handful of icons; without this group the
          // bundler emits one ~0.3 kB chunk per icon instead of one shared chunk.
          advancedChunks: {
            groups: [
              { name: 'lucide', test: /node_modules[\\/]lucide-react/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)/ },
            ],
          },
        },
      },
    },
  };
});
