import assert from 'node:assert/strict';
import test from 'node:test';
import { applyBackup, buildBackup, readBackup } from '../src/services/dataManager';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mock = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });
  return store;
}

test('buildBackup excludes credentials, system accounts, sessions, verifications and privilege fields', () => {
  const store = installMemoryLocalStorage();
  store.set('bepviet_local_credentials_v1', JSON.stringify({ 'a@b.vn': { salt: 's', hash: 'h' } }));
  store.set('bepviet_password_changed_v1', JSON.stringify({ 'a@b.vn': '2026-01-01T00:00:00Z' }));
  store.set('bepviet_system_users_v1', JSON.stringify([{ email: 'admin@bepviet.vn', role: 'super_admin' }]));
  store.set('bepviet_auth_session_v1', '1');
  store.set('bepviet_verifications_v1', JSON.stringify({ 'a@b.vn': { phone: '0909' } }));
  store.set('bepviet_user_v1', JSON.stringify({ id: 'u1', email: 'a@b.vn', name: 'An', role: 'super_admin', status: 'active' }));
  store.set('bepviet_theme_v1', 'dark');

  const bundle = buildBackup();
  assert.equal('bepviet_local_credentials_v1' in bundle.data, false);
  assert.equal('bepviet_password_changed_v1' in bundle.data, false);
  assert.equal('bepviet_system_users_v1' in bundle.data, false);
  assert.equal('bepviet_auth_session_v1' in bundle.data, false);
  assert.equal('bepviet_verifications_v1' in bundle.data, false);
  assert.equal(bundle.data.bepviet_theme_v1, 'dark');

  const exportedUser = JSON.parse(bundle.data.bepviet_user_v1);
  assert.equal(exportedUser.name, 'An');
  assert.equal('role' in exportedUser, false);
  assert.equal('status' in exportedUser, false);
});

test('readBackup and applyBackup block injected sensitive keys and prevent role/account escalation', async () => {
  const store = installMemoryLocalStorage();
  store.set(
    'bepviet_user_v1',
    JSON.stringify({ id: 'u-normal', email: 'user@bepviet.vn', provider: 'email', name: 'Old', role: 'user', status: 'active' }),
  );
  store.set('bepviet_local_credentials_v1', '{"orig":true}');

  const craftedPayload = JSON.stringify({
    app: 'bepviet',
    version: 1,
    exportedAt: '2026-12-03T00:00:00Z',
    data: {
      bepviet_local_credentials_v1: '{"hacked":true}',
      bepviet_system_users_v1: '[{"email":"evil@x.vn","role":"super_admin"}]',
      bepviet_user_v1: JSON.stringify({
        id: 'u-admin',
        email: 'admin@bepviet.vn',
        provider: 'google',
        name: 'New Name',
        role: 'super_admin',
        status: 'suspended',
        favoriteRecipeIds: ['pho-bo'],
      }),
      bepviet_theme_v1: 'dark',
    },
  });

  const fakeFile = new File([craftedPayload], 'crafted.json', { type: 'application/json' });
  const parsed = await readBackup(fakeFile);

  assert.equal('bepviet_local_credentials_v1' in parsed.data, false);
  assert.equal('bepviet_system_users_v1' in parsed.data, false);
  assert.equal(parsed.data.bepviet_theme_v1, 'dark');

  applyBackup(parsed);
  assert.equal(store.get('bepviet_local_credentials_v1'), '{"orig":true}');
  assert.equal(store.get('bepviet_system_users_v1'), undefined);
  assert.equal(store.get('bepviet_theme_v1'), 'dark');

  const restoredUser = JSON.parse(store.get('bepviet_user_v1')!);
  assert.equal(restoredUser.id, 'u-normal');
  assert.equal(restoredUser.email, 'user@bepviet.vn');
  assert.equal(restoredUser.provider, 'email');
  assert.equal(restoredUser.role, 'user');
  assert.equal(restoredUser.status, 'active');
  assert.equal(restoredUser.name, 'New Name');
  assert.deepEqual(restoredUser.favoriteRecipeIds, ['pho-bo']);
});
