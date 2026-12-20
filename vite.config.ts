import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import analyzeFood from './netlify/functions/analyze-food.mjs';

function isLoopbackRequest(req: any): boolean {
  const remote = String(req.socket?.remoteAddress || '').trim();
  const isLoopbackIp = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!isLoopbackIp) return false;
  const host = String(req.headers?.host || '').toLowerCase();
  return (
    host === 'localhost' ||
    host.startsWith('localhost:') ||
    host === '127.0.0.1' ||
    host.startsWith('127.0.0.1:') ||
    host === '[::1]' ||
    host.startsWith('[::1]:')
  );
}

// Tài khoản demo nằm trong .secrets/demo-accounts.json (đã gitignore).
// Chỉ máy chủ dev đọc file và trả qua endpoint nội bộ (giới hạn chặt loopback);
// bản build production không chứa mật khẩu demo nào.
function devDemoAccounts(): Plugin {
  const filePath = path.resolve(import.meta.dirname, '.secrets/demo-accounts.json');
  let warned = false;
  return {
    name: 'bepviet-dev-demo-accounts',
    configureServer(server) {
      server.middlewares.use('/__dev/demo-accounts', (req: any, res: any, next: any) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        if (!isLoopbackRequest(req)) {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          res.end(JSON.stringify(Array.isArray(parsed) ? parsed : []));
        } catch (error: any) {
          if (!warned) {
            warned = true;
            console.warn(
              'Không đọc được .secrets/demo-accounts.json (xem docs/demo-accounts.example.json); tài khoản demo sẽ không đăng nhập được.',
              error?.code || ''
            );
          }
          res.end('[]');
        }
      });
    },
  };
}

// Máy chủ phân tích ảnh món dùng chung một handler với Netlify Function,
// để dev/preview localhost và bản deploy chạy đúng một logic.
function foodVisionApi(): Plugin {
  const attach = (middlewares: any) => {
    middlewares.use('/api/analyze-food', async (req: any, res: any, next: any) => {
      if (req.method !== 'GET' && req.method !== 'POST') {
        next();
        return;
      }
      try {
        const MAX_BODY_BYTES = 9_000_000;
        const declared = Number(req.headers['content-length'] || 0);
        if (declared > MAX_BODY_BYTES) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, code: 'invalid', error: 'Ảnh quá lớn.' }));
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        for await (const chunk of req) {
          const buf = Buffer.from(chunk);
          totalBytes += buf.length;
          if (totalBytes > MAX_BODY_BYTES) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, code: 'invalid', error: 'Ảnh quá lớn.' }));
            return;
          }
          chunks.push(buf);
        }
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request(`http://localhost${req.originalUrl || req.url}`, {
          method: req.method,
          headers: {
            'content-type': req.headers['content-type'] || 'application/octet-stream',
            accept: 'application/json',
            authorization: req.headers['authorization'] || '',
          },
          body: req.method === 'GET' ? undefined : body,
        });
        const response = await analyzeFood(request, {
          ip: req.socket?.remoteAddress || '127.0.0.1',
        });
        res.statusCode = response.status;
        response.headers.forEach((value: string, key: string) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        console.error('Food vision middleware failed', error);
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, code: 'upstream', error: 'Máy chủ phân tích ảnh gặp lỗi.' }));
      }
    });
  };
  return {
    name: 'bepviet-food-vision',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}


export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const serverKey = env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? env.GEMINI_API_KEY : '';
  if (serverKey) process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || serverKey;
  if (env.GEMINI_VISION_MODEL) process.env.GEMINI_VISION_MODEL = process.env.GEMINI_VISION_MODEL || env.GEMINI_VISION_MODEL;
  // Biến máy chủ cho endpoint phân tích ảnh (không có tiền tố VITE_).
  if (env.SUPABASE_URL) process.env.SUPABASE_URL = process.env.SUPABASE_URL || env.SUPABASE_URL;
  if (env.SUPABASE_ANON_KEY) process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
  return {
    plugins: [
      react(),
      tailwindcss(),
      foodVisionApi(),
      devDemoAccounts(),
      VitePWA({
        // Chỉ build production mới sinh service worker; dev chạy như web thường.
        devOptions: { enabled: false },
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icons/*.png', 'icons/favicon.ico', 'icons/icon.svg', 'sw-push.js'],
        manifest: {
          name: 'Bếp Việt - Cẩm Nang Nấu Ăn & Dinh Dưỡng',
          short_name: 'Bếp Việt',
          description:
            'Hướng dẫn nấu ăn gia đình, gợi ý thực đơn, phân tích dinh dưỡng, danh sách đi chợ và cộng đồng ẩm thực Việt.',
          lang: 'vi',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          theme_color: '#FAF7F2',
          background_color: '#FAF7F2',
          categories: ['food', 'lifestyle', 'health'],
          icons: [
            { src: '/icons/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/icons/maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Nạp thêm trình xử lý sự kiện Web Push nền (public/sw-push.js).
          importScripts: ['/sw-push.js'],
          // App shell: HTML, JS, CSS, font, âm thanh, icon. Ảnh món và gói công thức mở rộng để runtime cache.
          globPatterns: ['**/*.{js,css,html,woff2,ico,svg,webmanifest,mp3}'],
          globIgnores: ['**/extendedRecipes-*.js'],
          navigateFallback: 'index.html',
          // Không để service worker nuốt response API (phân tích ảnh, demo accounts).
          navigateFallbackDenylist: [/^\/api\//, /^\/__dev\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // Gói công thức mở rộng (~1.7 MB) lưu cache khi tải lần đầu để rút gọn precache lúc cài PWA trên 4G.
              urlPattern: ({ request, url }) =>
                request.method === 'GET' &&
                url.origin === self.location.origin &&
                /^\/assets\/extendedRecipes-.*\.js$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'bepviet-extended-recipes',
                expiration: { maxEntries: 4, maxAgeSeconds: 30 * 24 * 60 * 60 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // Ảnh món: cùng origin hoặc các host ảnh của danh mục công thức.
              // Không đụng request có Authorization để tránh lưu dữ liệu phiên.
              urlPattern: ({ request, url }) => {
                if (
                  request.method !== 'GET' ||
                  request.destination !== 'image' ||
                  request.headers.has('authorization')
                ) {
                  return false;
                }
                if (url.origin === self.location.origin) return true;
                return [
                  'images.openfoodfacts.org',
                  'images.unsplash.com',
                  'upload.wikimedia.org',
                  'www.themealdb.com',
                  'cdn.dummyjson.com',
                ].includes(url.hostname);
              },
              handler: 'CacheFirst',
              options: {
                cacheName: 'bepviet-recipe-images',
                expiration: { maxEntries: 120, maxAgeSeconds: 30 * 24 * 60 * 60 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify-file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          // Tách các nhóm thư viện lớn và danh mục công thức tĩnh để giảm gói tải đầu
          // và giữ cache trình duyệt ổn định giữa các lần cập nhật mã ứng dụng.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
              { name: 'lucide', test: /node_modules[\\/]lucide-react[\\/]/, priority: 15 },
            ],
          },
        },
      },
    },
  };
});
