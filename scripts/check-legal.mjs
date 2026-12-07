#!/usr/bin/env node
/*
 * Kiểm tra tự động các điểm tuân thủ pháp luật Việt Nam có thể kiểm chứng trong mã nguồn:
 * 1. Không còn dẫn Nghị định 13/2023/NĐ-CP (hết hiệu lực từ 01/01/2026 theo NĐ 356/2025/NĐ-CP).
 * 2. Mọi khóa localStorage mang tiền tố "bepviet_" khai báo trong src/ đều được kê khai
 *    trong src/data/privacy.ts (trừ các khóa sessionStorage tạm).
 * 3. Không đặt mặc định đồng ý (useState(true)) cho bất kỳ ô consent nào trong form thu thập dữ liệu.
 * 4. Thông báo rõ dữ liệu sức khỏe là "dữ liệu cá nhân nhạy cảm" (Khoản 4 Điều 6 NĐ 356/2025/NĐ-CP).
 * 5. Minh bạch AI: nhãn nhận diện AI/trợ lý tự động có mặt trong FoodPhotoScanner và BepVietChatbot
 *    (Điều 11 Luật Trí tuệ nhân tạo 134/2025/QH15; Điều 18 NĐ 142/2026/NĐ-CP).
 * 6. Header bảo mật HTTP (public/_headers) bật Content-Security-Policy thực thi và HSTS.
 * 7. Nhắc cấu hình biến môi trường chủ quản thật (VITE_LEGAL_OWNER, VITE_PRIVACY_CONTACT)
 *    khi truyền cờ --strict (dùng trước khi deploy production).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'src');
const STRICT = process.argv.includes('--strict');

const SESSION_ONLY_KEYS = new Set([
  'bepviet_cloud_reload_at',
  'bepviet_preload_reload_at',
  'bepviet_chatbot_history_v1',
]);

function walkTsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTsFiles(full, out);
    else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walkTsFiles(SRC_DIR);
const errors = [];
const warnings = [];

// 1) Kiem tra khong con dan ND 13/2023 trong src/.
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  if (/13\/2023/i.test(text)) {
    errors.push(`Còn tham chiếu Nghị định 13/2023 đã hết hiệu lực tại ${path.relative(ROOT, file)}`);
  }
}

// 2) Kiem tra moi khoa localStorage 'bepviet_*' deu duoc ke khai trong src/data/privacy.ts.
const privacyText = fs.readFileSync(path.join(SRC_DIR, 'data', 'privacy.ts'), 'utf8');
const discoveredKeys = new Set();
for (const file of files) {
  if (file.endsWith(path.join('data', 'privacy.ts'))) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const match of text.matchAll(/['"](bepviet_[a-z0-9_]+)['"]/g)) {
    const key = match[1];
    if (SESSION_ONLY_KEYS.has(key)) continue;
    // Bo qua tien to loc trung chung (vd: const PREFIX = 'bepviet_').
    if (key === 'bepviet_') continue;
    discoveredKeys.add(key);
  }
}

for (const key of Array.from(discoveredKeys).sort()) {
  if (!privacyText.includes(key)) {
    errors.push(`Khóa lưu trữ "${key}" chưa được liệt kê trong src/data/privacy.ts`);
  }
}

// 3) Kiem tra o consent khong duoc tich san (useState(true)).
const consentFiles = [
  'src/components/LoginView.tsx',
  'src/components/FoodPhotoScanner.tsx',
  'src/components/VerificationModal.tsx',
];
for (const rel of consentFiles) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, 'utf8');
  if (/const\s+\[\s*(?:[a-zA-Z]*[Cc]onsent)\s*,\s*set[A-Za-z]+\s*\]\s*=\s*useState\(\s*true\s*\)/.test(text)) {
    errors.push(`Ô đồng ý bị tích sẵn (useState(true)) tại ${rel} - trái khoản 3 Điều 6 NĐ 356/2025/NĐ-CP`);
  }
}

// 4) Kiem tra thong bao du lieu ca nhan nhay cam cho ho so suc khoe.
const loginText = fs.readFileSync(path.join(SRC_DIR, 'components', 'LoginView.tsx'), 'utf8');
if (!/dữ liệu cá nhân nhạy cảm/i.test(privacyText)) {
  errors.push('Thiếu thông báo phân loại "dữ liệu cá nhân nhạy cảm" trong src/data/privacy.ts');
}
if (!/dữ liệu cá nhân nhạy cảm/i.test(loginText)) {
  errors.push('Thiếu thông báo "dữ liệu cá nhân nhạy cảm" tại bước xin đồng ý trong src/components/LoginView.tsx');
}

// 5) Kiem tra minh bach AI (Luat 134/2025/QH15 Dieu 11; ND 142/2026/ND-CP Dieu 18).
const photoScannerText = fs.readFileSync(path.join(SRC_DIR, 'components', 'FoodPhotoScanner.tsx'), 'utf8');
if (!/Ước tính bởi AI|Kết quả do AI ước tính/i.test(photoScannerText)) {
  errors.push('Thiếu nhãn nhận diện AI rõ ràng trong src/components/FoodPhotoScanner.tsx');
}
const chatbotText = fs.readFileSync(path.join(SRC_DIR, 'components', 'BepVietChatbot.tsx'), 'utf8');
if (!/Trả lời tự động|Trợ lý tự động/i.test(chatbotText)) {
  errors.push('Thiếu nhãn nhận diện trợ lý tự động trong src/components/BepVietChatbot.tsx');
}

// 6) Kiem tra security headers trong public/_headers.
const headersPath = path.join(ROOT, 'public', '_headers');
if (fs.existsSync(headersPath)) {
  const headersText = fs.readFileSync(headersPath, 'utf8');
  if (/Content-Security-Policy-Report-Only/i.test(headersText)) {
    errors.push('public/_headers vẫn đang dùng Content-Security-Policy-Report-Only thay vì Content-Security-Policy thực thi');
  }
  if (!/^\s*Content-Security-Policy:/m.test(headersText)) {
    errors.push('Thiếu header Content-Security-Policy trong public/_headers');
  }
  if (!/^\s*Strict-Transport-Security:/m.test(headersText)) {
    errors.push('Thiếu header Strict-Transport-Security trong public/_headers');
  }
}

// 7) Kiem tra bien moi truong chu quan that (canh bao trong dev, bao loi khi --strict).
const owner = (process.env.VITE_LEGAL_OWNER || '').trim();
const contact = (process.env.VITE_PRIVACY_CONTACT || '').trim();
if (!owner || owner === 'Bếp Việt' || !contact || contact === 'hotro@bepviet.vn') {
  const msg =
    'Chưa cấu hình VITE_LEGAL_OWNER và VITE_PRIVACY_CONTACT bằng thông tin chủ quản thật (đang dùng giá trị mẫu mặc định).';
  if (STRICT) errors.push(msg);
  else warnings.push(msg);
}

if (warnings.length > 0) {
  for (const w of warnings) console.warn(`[check:legal] CẢNH BÁO: ${w}`);
}

if (errors.length > 0) {
  console.error(`[check:legal] PHÁT HIỆN ${errors.length} VẤN ĐỀ:`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `[check:legal] OK - đã kiểm tra ${files.length} tệp, ${discoveredKeys.size} khóa lưu trữ, consent, minh bạch AI và HTTP headers; không có lỗi tuân thủ trong mã nguồn.`,
);
