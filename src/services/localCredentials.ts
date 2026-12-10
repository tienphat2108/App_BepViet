import { loadDemoAccounts } from './demoAccounts';

const CREDENTIALS_KEY = 'bepviet_local_credentials_v1';
const PASSWORD_CHANGED_KEY = 'bepviet_password_changed_v1';
const PBKDF2_ITERATIONS = 100_000;

interface StoredCredential {
  salt: string;
  hash: string;
  algo?: 'pbkdf2-sha256' | 'sha256-legacy';
  iterations?: number;
  changedAt?: string;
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

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function pbkdf2Hash(password: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return toHex(new Uint8Array(bits));
}

async function legacyDigest(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return toHex(new Uint8Array(buf));
  }
  // Ngữ cảnh HTTP cục bộ không có WebCrypto: băm dự phòng chỉ cho bản demo cục bộ.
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
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return toHex(bytes);
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function recordPasswordChanged(email: string, at = new Date().toISOString()): void {
  if (!email) return;
  try {
    const raw = localStorage.getItem(PASSWORD_CHANGED_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[email.toLowerCase()] = at;
    localStorage.setItem(PASSWORD_CHANGED_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getPasswordChangedAt(email: string): string | undefined {
  if (!email) return undefined;
  const key = email.toLowerCase();
  const stored = loadAll()[key];
  if (stored?.changedAt) return stored.changedAt;
  try {
    const raw = localStorage.getItem(PASSWORD_CHANGED_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, string>;
      if (typeof map[key] === 'string') return map[key];
    }
  } catch {
    // ignore storage errors
  }
  return undefined;
}

export async function saveLocalPassword(
  email: string,
  password: string,
  options?: { preserveChangedAt?: string },
): Promise<void> {
  const salt = randomSalt();
  const changedAt = options?.preserveChangedAt ?? new Date().toISOString();
  const all = loadAll();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hash = await pbkdf2Hash(password, salt, PBKDF2_ITERATIONS);
    all[email.toLowerCase()] = {
      salt,
      hash,
      algo: 'pbkdf2-sha256',
      iterations: PBKDF2_ITERATIONS,
      changedAt,
    };
  } else {
    const hash = await legacyDigest(password, salt);
    all[email.toLowerCase()] = { salt, hash, algo: 'sha256-legacy', changedAt };
  }
  saveAll(all);
  if (!options?.preserveChangedAt) {
    recordPasswordChanged(email, changedAt);
  }
}

export function hasLocalPassword(email: string): boolean {
  if (!email) return false;
  return Boolean(loadAll()[email.trim().toLowerCase()]);
}

export async function verifyLocalPassword(email: string, password: string): Promise<boolean> {
  const key = email.toLowerCase();
  const stored = loadAll()[key];
  if (stored) {
    if (stored.algo === 'pbkdf2-sha256') {
      if (typeof crypto === 'undefined' || !crypto.subtle) return false;
      const candidate = await pbkdf2Hash(password, stored.salt, stored.iterations || PBKDF2_ITERATIONS);
      return constantTimeEqual(candidate, stored.hash);
    }
    const candidate = await legacyDigest(password, stored.salt);
    if (!constantTimeEqual(candidate, stored.hash)) return false;
    // Tự động nâng cấp tài khoản cũ từ SHA-256 một vòng lên PBKDF2-SHA256 (giữ nguyên mốc changedAt).
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      await saveLocalPassword(email, password, { preserveChangedAt: stored.changedAt });
    }
    return true;
  }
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
