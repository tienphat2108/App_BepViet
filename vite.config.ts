import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Mỗi nhóm trường chỉ xuất hiện một lần trong bundle. Mỗi lần gọi vẫn tạo một đối tượng riêng.
function catalogModule(recipes: unknown[], parts: Map<string, string>): string {
  const factories = new Map<string, string>();
  const definitions: string[] = [];
  // Đặt các bước cùng ngôn ngữ gần nhau để gzip tận dụng được những cụm từ lặp.
  const vi: unknown[] = [];
  const en: unknown[] = [];
  function encode(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(encode).join(',')}]`;
    if (!value || typeof value !== 'object') return JSON.stringify(value);
    const keys = Object.keys(value);
    const shape = JSON.stringify(keys);
    let name = factories.get(shape);
    if (!name) {
      name = 'row' + factories.size;
      factories.set(shape, name);
      const args = keys.map((_, i) => 'v' + i);
      const fields = keys.map((key, i) => {
        const source = key === 'instruction' ? 'vi[v++]' : key === 'instructionEn' ? 'en[e++]' : args[i];
        return `[${JSON.stringify(key)}]:${source}`;
      });
      const params = args.filter((_, i) => keys[i] !== 'instruction' && keys[i] !== 'instructionEn');
      definitions.push(`function ${name}(${params}){return {${fields}}}`);
    }
    const values = Object.entries(value).flatMap(([key, field]) => {
      if (key === 'instruction') vi.push(field);
      else if (key === 'instructionEn') en.push(field);
      else return [encode(field)];
      return [];
    });
    return `${name}(${values})`;
  }
  // Chia tại ranh giới món, chừa chỗ cho mã tạo đối tượng và phần bao của bundler.
  const batches: { row: string; vi: unknown[]; en: unknown[] }[][] = [[]];
  let bytes = 0;
  for (const recipe of recipes) {
    const row = encode(recipe);
    const size = Buffer.byteLength(row) + Buffer.byteLength(JSON.stringify([vi, en])) + 1;
    if (bytes + size > 450_000) {
      batches.push([]);
      bytes = 0;
    }
    batches.at(-1)!.push({ row, vi: vi.splice(0), en: en.splice(0) });
    bytes += size;
  }
  parts.clear();
  const constructors = definitions.join('\n');
  const imports = batches.map((rows, i) => {
    const id = 'extendedRecipes-part' + i;
    const steps = `const vi=${JSON.stringify(rows.flatMap(r => r.vi))},en=${JSON.stringify(rows.flatMap(r => r.en))};let v=0,e=0;`;
    parts.set(id, constructors + '\n' + steps + '\nexport default [' + rows.map(r => r.row).join(',') + ']');
    return `import part${i} from "${id}";`;
  });
  return imports.join('\n') + '\nexport default [' + batches.map((_, i) => '...part' + i).join(',') + ']';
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
function foodVisionApi(): Plugin {
  const attach = (middlewares: any) => {
    middlewares.use('/api/analyze-food', async (req: any, res: any, next: any) => {
      if (req.method !== 'GET' && req.method !== 'POST') {
        next();
        return;
      }
      try {
        // Handler đọc cấu hình xác thực khi import, sau khi Vite đã nạp .env.
        const { default: analyzeFood, MAX_BODY_BYTES } = await import('./netlify/functions/analyze-food.mjs');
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


export default defineConfig(({ mode, command }) => {
  const catalogParts = new Map<string, string>();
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
      {
        name: 'bepviet-catalog',
        enforce: 'pre',
        resolveId(source, importer) {
          if (catalogParts.has(source)) return '\0' + source;
          if (source === './githubRecipes.json' && importer?.endsWith('extendedRecipes.ts')) {
            return '\0bepviet-catalog';
          }
        },
        load(id) {
          if (id.startsWith('\0extendedRecipes-part')) return catalogParts.get(id.slice(1));
          if (id !== '\0bepviet-catalog') return;
          const file = path.resolve(import.meta.dirname, 'src/data/githubRecipes.json');
          this.addWatchFile(file);
          const recipes = JSON.parse(fs.readFileSync(file, 'utf8'));
          // Tránh biến danh mục thành mã JS kèm source map lớn trong Vite dev.
          if (command === 'serve') {
            return { code: 'export default JSON.parse(' + JSON.stringify(JSON.stringify(recipes)) + ')', map: { mappings: '' } };
          }
          return catalogModule(recipes, catalogParts);
        },
        transformIndexHtml(_, { bundle }) {
          // Tải song song với giao diện, vẫn để useRecipeCatalog khởi tạo khi trình duyệt rảnh.
          const catalog = Object.values(bundle ?? {}).filter(
            (file) => file.type === 'chunk' && (file.name === 'extendedRecipes' || catalogParts.has(file.name))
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
              // Lưu danh mục mở rộng khi tải để giảm lượng dữ liệu lúc cài PWA.
              urlPattern: ({ request, url }) =>
                request.method === 'GET' &&
                url.origin === self.location.origin &&
                /^\/assets\/extendedRecipes-.*\.js$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'bepviet-extended-recipes',
                expiration: { maxEntries: 16, maxAgeSeconds: 30 * 24 * 60 * 60 },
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
                  'thumb.wikimedia.org',
                  'www.themealdb.com',
                  'cdn.dummyjson.com',
                  'www.justonecookbook.com',
                  'thewoksoflife.com',
                  'www.recipetineats.com',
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
              { name: id => id.slice(1), test: /^\0extendedRecipes-part/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
              { name: 'lucide', test: /node_modules[\\/]lucide-react[\\/]/, priority: 15 },
            ],
          },
        },
      },
    },
  };
});
