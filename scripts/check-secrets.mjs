// Quét dist/ và public/ tìm mật khẩu demo và chuỗi khoá bí mật.
// In ra tên nhãn, không in giá trị khớp; exit 1 nếu có vi phạm.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_DIRS = ['dist', 'public'];
const TEXT_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.css', '.html', '.htm', '.json', '.svg',
  '.txt', '.xml', '.webmanifest', '.map', '.md',
]);

const BANNED = [
  { label: 'DEMO_ADMIN_PASSWORD', needle: 'admin123' },
  { label: 'DEMO_USER_PASSWORD', needle: 'user123' },
  { label: 'SUPABASE_SERVICE_ROLE_TOKEN', needle: 'service_role' },
  { label: 'SUPABASE_SERVICE_ROLE_ENV', needle: 'SUPABASE_SERVICE_ROLE_KEY' },
  { label: 'GEMINI_KEY_ENV', needle: 'GEMINI_API_KEY' },
  { label: 'DAILY_RECIPES_SECRET_ENV', needle: 'DAILY_RECIPES_SECRET' },
  { label: 'THEMEALDB_KEY_ENV', needle: 'THEMEALDB_API_KEY' },
  { label: 'PRIVATE_KEY_BLOCK', needle: 'BEGIN PRIVATE KEY' },
];

function walk(dir, files) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      files.push(full);
    }
  }
}

const files = [];
let missing = 0;
for (const dir of TARGET_DIRS) {
  const full = path.join(ROOT, dir);
  if (!existsSync(full)) {
    missing += 1;
    console.warn(`[check:secrets] bỏ qua thư mục không tồn tại: ${dir}/`);
    continue;
  }
  walk(full, files);
}

const findings = [];
for (const file of files) {
  let content = '';
  try {
    content = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  for (const rule of BANNED) {
    if (content.includes(rule.needle)) {
      findings.push({ file: path.relative(ROOT, file), label: rule.label });
    }
  }
}

if (findings.length > 0) {
  console.error('[check:secrets] Phát hiện dữ liệu không được phép trong bản phát hành:');
  for (const finding of findings) {
    console.error(`- ${finding.file}: <redacted> (${finding.label})`);
  }
  process.exit(1);
}

if (missing === TARGET_DIRS.length) {
  console.warn('[check:secrets] Chưa có thư mục nào để quét; hãy chạy npm run build trước.');
  process.exit(0);
}

console.log(`[check:secrets] OK - đã quét ${files.length} tệp, không thấy mật khẩu demo hay khoá bí mật.`);
