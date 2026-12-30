import type { Page } from '@playwright/test';
import { INITIAL_SYSTEM_USERS, INITIAL_USER } from '../../src/services/storage';

export async function seedMemberSession(
  page: Page,
  overrides: { id?: string; name?: string; email?: string } = {},
) {
  const user = {
    ...INITIAL_USER,
    id: overrides.id ?? 'e2e-member',
    name: overrides.name ?? 'Minh',
    email: overrides.email ?? 'member@example.test',
    provider: 'email' as const,
    role: 'user' as const,
  };
  await page.addInitScript(({ u, initialUsers }) => {
    if (sessionStorage.getItem('bepviet_e2e_member_init')) return;
    sessionStorage.setItem('bepviet_e2e_member_init', '1');
    const existing = JSON.parse(localStorage.getItem('bepviet_system_users_v1') || 'null');
    const list = Array.isArray(existing) && existing.length > 0 ? existing : [...initialUsers];
    if (!list.some((item: { email?: string }) => item.email === u.email)) {
      list.push({ ...u, status: 'active', joinedDate: '2026-01-01', dishesCooked: 0 });
    }
    localStorage.setItem('bepviet_system_users_v1', JSON.stringify(list));
    localStorage.setItem('bepviet_system_users_version_v1', '4');
    localStorage.setItem('bepviet_user_v1', JSON.stringify(u));
    localStorage.setItem('bepviet_auth_session_v1', '1');
  }, { u: user, initialUsers: INITIAL_SYSTEM_USERS });
  return user;
}
