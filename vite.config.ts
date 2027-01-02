import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import { createHash } from 'node:crypto';
import { packCatalog } from './src/data/catalogCodec.ts';
import type { Recipe } from './src/types/index.ts';
import { gzipSync } from 'node:zlib';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Tách theo món và giữ từng gói nén dưới 500 KB.
function catalogModule(recipes: Recipe[], emit: (fileName: string, source: Buffer) => void): string {
  const files: string[] = [];
  function pack(batch: Recipe[]): void {
    const data = gzipSync(JSON.stringify(packCatalog(batch)), { level: 9 });
    if (data.length > 480_000) {
      if (batch.length < 2) throw new Error('Một công thức vượt giới hạn gói ngoại tuyến');
      const mid = Math.floor(batch.length / 2);
      pack(batch.slice(0, mid));
      pack(batch.slice(mid));
      return;
    }
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 16);
    const file = 'assets/extendedRecipes-part' + files.length + '-' + hash + '.bin';
    emit(file, data);
    files.push('/' + file);
  }
  // Fixed boundaries keep existing PWA assets reusable when recipes are appended.
  for (let i = 0; i < recipes.length; i += 300) pack(recipes.slice(i, i + 300));
  return `
    import { unpackCatalog } from '/src/data/catalogCodec.ts';
    async function load(url) {
      const response = await fetch(url, { priority: 'low' });
      if (!response.ok || !response.body) throw Error('Không tải được danh mục');
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
      return unpackCatalog(await new Response(stream).json());
    }
    export default async () => (await Promise.all(${JSON.stringify(files)}.map(load))).flat();
  `;
}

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

// Chỉ trả tài khoản demo cho trình duyệt trên chính máy chạy Vite.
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
function recipeApis(): Plugin {
  const routes = {
    '/tphase-chat': () => import('./netlify/functions/tphase-chat.mjs'),
    '/analyze-food': () => import('./netlify/functions/analyze-food.mjs'),
    '/search-locations': () => import('./netlify/functions/search-locations.mjs'),
    '/import-recipe-url': () => import('./netlify/functions/import-recipe-url.mjs'),
  };
  const attach = (middlewares: any) => {
    middlewares.use('/api', async (req: any, res: any, next: any) => {
      const route = req.url.split('?')[0];
      if (!Object.hasOwn(routes, route)) return next();
      if (req.method !== 'GET' && req.method !== 'POST') {
        next();
        return;
      }
      try {
        // Handler đọc cấu hình xác thực khi import, sau khi Vite đã nạp .env.
        const { default: handler, MAX_BODY_BYTES } = await routes[route as keyof typeof routes]();
        const declared = Number(req.headers['content-length'] || 0);
        if (declared > MAX_BODY_BYTES) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, code: 'invalid', error: 'Dữ liệu quá lớn.' }));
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
            res.end(JSON.stringify({ ok: false, code: 'invalid', error: 'Dữ liệu quá lớn.' }));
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
        const response = await handler(request, {
          ip: req.socket?.remoteAddress || '127.0.0.1',
        });
        res.statusCode = response.status;
        response.headers.forEach((value: string, key: string) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        console.error('Recipe API failed', route);
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, code: 'upstream', error: 'Máy chủ gặp lỗi.' }));
      }
    });
  };
  return {
    name: 'bepviet-recipe-apis',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}


export default defineConfig(({ mode, command }) => {
  const env = mode === 'test' ? process.env : loadEnv(mode, process.cwd(), '');
  const cloudEnabled = env.VITE_SUPABASE_URL?.trim() && env.VITE_SUPABASE_ANON_KEY?.trim();
  const serverKey = env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? env.GEMINI_API_KEY : '';
  if (serverKey) process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || serverKey;
  if (env.GEMINI_VISION_MODEL) process.env.GEMINI_VISION_MODEL = process.env.GEMINI_VISION_MODEL || env.GEMINI_VISION_MODEL;
  // Biến máy chủ cho endpoint phân tích ảnh (không có tiền tố VITE_).
  if (env.SUPABASE_URL) process.env.SUPABASE_URL = process.env.SUPABASE_URL || env.SUPABASE_URL;
  if (env.SUPABASE_ANON_KEY) process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
  if (command === 'serve') {
    for (const key of ['TPHASE_CHAT_URL', 'TPHASE_BEPVIET_TOKEN']) {
      if (env[key]) process.env[key] ||= env[key];
    }
  }
  return {
    plugins: [
      {
        name: 'bepviet-production-endpoints',
        apply: 'build',
        configResolved({ env }) {
          // Địa chỉ máy phát triển không dùng được trên điện thoại của người thử.
          const value = env.VITE_FOOD_VISION_URL?.trim();
          if (!value) return;
          const host = new URL(value, 'https://app.invalid').hostname.replace(/\.$/, '');
          if (host === 'localhost' || host.endsWith('.localhost') || /^127\./.test(host) ||
              host === '[::1]' || host === '0.0.0.0') {
            env.VITE_FOOD_VISION_URL = '';
          }
        },
      },
      react(),
      tailwindcss(),
      recipeApis(),
      devDemoAccounts(),
      {
        name: 'bepviet-catalog',
        enforce: 'pre',
        resolveId(source, importer) {
          if (source === './githubRecipes.json' && importer?.endsWith('extendedRecipes.ts')) {
            return '\0bepviet-catalog';
          }
        },
        load(id) {
          if (id !== '\0bepviet-catalog') return;
          const file = path.resolve(import.meta.dirname, 'src/data/githubRecipes.json');
          this.addWatchFile(file);
          const recipes = JSON.parse(fs.readFileSync(file, 'utf8'));
          // Tránh biến danh mục thành mã JS kèm source map lớn trong Vite dev.
          if (command === 'serve') {
            return { code: 'export default JSON.parse(' + JSON.stringify(JSON.stringify(recipes)) + ')', map: { mappings: '' } };
          }
          return catalogModule(recipes, (fileName, source) => this.emitFile({ type: 'asset', fileName, source }));
        },
        transformIndexHtml(_, { bundle }) {
          // Tải song song với giao diện, vẫn để useRecipeCatalog khởi tạo khi trình duyệt rảnh.
          const catalog = Object.values(bundle ?? {}).filter(
            (file) => file.type === 'chunk' && file.name === 'extendedRecipes'
          );
          return catalog.map(file => ({
            tag: 'link',
            injectTo: 'head' as const,
            attrs: { rel: 'modulepreload', href: '/' + file.fileName, crossorigin: true, fetchpriority: 'low' },
          }));
        },
      },
      VitePWA({
        // Chỉ build production mới sinh service worker; dev chạy như web thường.
        devOptions: { enabled: false },
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icons/*.png'],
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
          // Cài đủ các gói công thức trước khi service worker sẵn sàng cho lần mở ngoại tuyến đầu.
          globPatterns: ['**/*.{js,css,html,woff2,ico,svg,mp3,bin}'],
          // Bản chỉ lưu trên thiết bị không bao giờ gọi SDK. Bản có cloud cần SDK để khôi phục phiên.
          globIgnores: ['fonts/fraunces-latin-ext.woff2', ...cloudEnabled ? [] : ['assets/supabase-*.js']],
          navigateFallback: 'index.html',
          // Không để service worker nuốt response API (phân tích ảnh, demo accounts).
          navigateFallbackDenylist: [/^\/api\//, /^\/__dev\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({ url, request }) => url.origin === self.location.origin &&
                !request.headers.has('authorization') &&
                /^\/(assets\/[^/]+-[\w-]{8}\.(js|css)|fonts\/fraunces-latin-ext\.woff2)$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'bepviet-optional-assets',
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 24, maxAgeSeconds: 30 * 86400 },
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
                return url.protocol === 'https:' && [
                  'openfoodfacts.org',
                  'images.unsplash.com',
                  'upload.wikimedia.org',
                  'thumb.wikimedia.org',
                  'themealdb.com',
                  'cdn.dummyjson.com',
                  'justonecookbook.com',
                  'thewoksoflife.com',
                  'recipetineats.com',
                  'budgetbytes.com', 'smittenkitchen.com', 'minimalistbaker.com',
                  'wp.com', 'images.immediate.co.uk', 'images.production.immediate.co.uk', 'beptruong.edu.vn',
                  'delightfulplate.com', 'vickypham.com', 'savourydays.com', 'api.openverse.org',
                ].some(host => url.hostname === host || url.hostname.endsWith('.' + host));
              },
              handler: 'CacheFirst',
              options: {
                cacheName: 'bepviet-recipe-images',
                // Ngưỡng mềm cho ảnh tự lưu. Không xóa ảnh người dùng chủ động tải.
                plugins: [{
                  cacheWillUpdate: async ({ response }) => {
                    const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
                    if (!estimate?.usage) return response;
                    const limit = Math.min(96 * 1024 * 1024, (estimate.quota ?? Infinity) * 0.8);
                    const size = Number(response.headers.get('content-length')) || 0;
                    return estimate.usage + size >= limit ? null : response;
                  },
                }],
                expiration: { maxEntries: 350, maxAgeSeconds: 30 * 24 * 60 * 60 },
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
      // Giữ các mẫu chặn của Vite và ngăn đọc trực tiếp tệp tài khoản demo.
      fs: {
        deny: [
          '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
          '**/.git/**', '**/.secrets/**',
        ],
      },
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          // Giữ cache thư viện khi chỉ mã ứng dụng thay đổi.
          codeSplitting: {
            groups: [
              { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
              { name: 'lucide', test: /node_modules[\\/]lucide-react[\\/]/, priority: 15 },
            ],
          },
        },
      },
    },
  };
});
