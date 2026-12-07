import type { UserRole } from '../types';
import { normalizeUserRole } from '../utils/roles';

export interface DemoAccount {
  email: string;
  password: string;
  name: string;
  role: UserRole;
}

/**
 * Tài khoản demo chỉ tồn tại trên máy phát triển. Vite đọc
 * .secrets/demo-accounts.json (đã gitignore) và trả qua /__dev/demo-accounts;
 * bản build production không chứa mật khẩu nào.
 */
let cache: Promise<DemoAccount[]> | null = null;

function isValidAccount(value: unknown): value is DemoAccount {
  if (!value || typeof value !== 'object') return false;
  const account = value as DemoAccount;
  return (
    typeof account.email === 'string' &&
    typeof account.password === 'string' &&
    typeof account.name === 'string' &&
    (account.role === 'admin' || account.role === 'user' || (account.role as string) === 'super_admin')
  );
}

export function loadDemoAccounts(): Promise<DemoAccount[]> {
  if (!import.meta.env.DEV) return Promise.resolve([]);
  if (!cache) {
    cache = fetch('/__dev/demo-accounts', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : []))
      .then((data) =>
        Array.isArray(data)
          ? data
              .filter(isValidAccount)
              .map((account) => ({ ...account, role: normalizeUserRole(account.role) }))
          : []
      )
      .catch(() => []);
  }
  return cache;
}
