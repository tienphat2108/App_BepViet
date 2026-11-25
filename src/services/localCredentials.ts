import { loadDemoAccounts } from './demoAccounts';

const CREDENTIALS_KEY = 'bepviet_local_credentials_v1';

interface StoredCredential {
  salt: string;
  hash: string;
}

function loadAll(): Record<string, StoredCredential> {
  try {
    const raw = localStorage.getItem(CREDENTIALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // hỏng dữ liệu thì coi như chưa đặt mật khẩu cục bộ
  }
  return {};
}

function saveAll(map: Record<string, StoredCredential>): void {
  try {
    localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed saving local credentials', e);
  }
}

async function digest(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Ngữ cảnh không bảo mật (http LAN): băm dự phòng cho bản demo cục bộ.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

function randomSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function saveLocalPassword(email: string, password: string): Promise<void> {
  const salt = randomSalt();
  const hash = await digest(password, salt);
  const all = loadAll();
  all[email.toLowerCase()] = { salt, hash };
  saveAll(all);
}

export async function verifyLocalPassword(email: string, password: string): Promise<boolean> {
  const key = email.toLowerCase();
  const stored = loadAll()[key];
  if (stored) return (await digest(password, stored.salt)) === stored.hash;
  if (!password) return false;
  // Email chưa có mật khẩu cục bộ: chỉ tài khoản demo khai báo trong
  // .secrets (chỉ tồn tại ở máy phát triển) mới được nhận mật khẩu có sẵn;
  // email lạ phải đăng ký trước, không tự nhận mật khẩu đầu tiên.
  const demo = (await loadDemoAccounts()).find((account) => account.email.toLowerCase() === key);
  if (!demo || password !== demo.password) return false;
  await saveLocalPassword(email, password);
  return true;
}

export async function changeLocalPassword(
  email: string,
  current: string,
  next: string
): Promise<boolean> {
  if (!(await verifyLocalPassword(email, current))) return false;
  await saveLocalPassword(email, next);
  return true;
}