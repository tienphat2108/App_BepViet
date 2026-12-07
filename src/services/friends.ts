import { FriendRequest, FriendState, FriendStatus, PublicPerson } from '../types';
import { nameKey } from '../utils/people';

const STORAGE_KEY = 'bepviet_friends_v1';

const LEGACY_VIRTUAL_KEYS = new Set([
  nameKey('Cô Ba Sài Gòn'),
  nameKey('Bếp Mẹ Bông'),
  nameKey('Bếp Trưởng Lâm'),
]);

function stripLegacyVirtualFriends(state: FriendState): FriendState {
  return {
    friends: (state.friends ?? []).filter((f) => !LEGACY_VIRTUAL_KEYS.has(f.key)),
    incoming: (state.incoming ?? []).filter((r) => !LEGACY_VIRTUAL_KEYS.has(r.key)),
    outgoing: (state.outgoing ?? []).filter((r) => !LEGACY_VIRTUAL_KEYS.has(r.key)),
  };
}

type FriendStore = Record<string, FriendState>;

export const emptyFriendState = (): FriendState => ({ friends: [], incoming: [], outgoing: [] });

function loadStore(): FriendStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as FriendStore;
    }
  } catch (e) {
    console.warn('Failed reading friends from storage', e);
  }
  return {};
}

function saveStore(store: FriendStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (e) {
    console.warn('Failed saving friends to storage', e);
  }
}

const requestId = (): string => `fr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Tải danh sách bạn bè thật của tài khoản (không tự tạo bạn bè ảo). */
export function loadFriendState(email: string, _people?: Map<string, PublicPerson>): FriendState {
  const account = email.trim().toLowerCase();
  const store = loadStore();
  const existing = store[account];
  if (existing) {
    const cleaned = stripLegacyVirtualFriends(existing);
    if (
      cleaned.friends.length !== existing.friends.length ||
      cleaned.incoming.length !== existing.incoming.length ||
      cleaned.outgoing.length !== existing.outgoing.length
    ) {
      store[account] = cleaned;
      saveStore(store);
    }
    return cleaned;
  }

  const empty = emptyFriendState();
  store[account] = empty;
  saveStore(store);
  return empty;
}

export function saveFriendState(email: string, state: FriendState): void {
  const store = loadStore();
  store[email.trim().toLowerCase()] = state;
  saveStore(store);
}

export function friendStatusFor(state: FriendState, key: string, selfKey: string): FriendStatus {
  if (key === selfKey) return 'self';
  if (state.friends.some((f) => f.key === key)) return 'friends';
  if (state.incoming.some((r) => r.key === key)) return 'incoming';
  if (state.outgoing.some((r) => r.key === key)) return 'outgoing';
  return 'none';
}

export function sendFriendRequest(state: FriendState, person: PublicPerson): FriendState {
  if (
    state.friends.some((f) => f.key === person.key) ||
    state.outgoing.some((r) => r.key === person.key) ||
    state.incoming.some((r) => r.key === person.key)
  ) {
    return state;
  }
  const request: FriendRequest = {
    id: requestId(),
    key: person.key,
    name: person.name,
    avatar: person.avatar,
    sentAt: new Date().toISOString(),
  };
  return { ...state, outgoing: [...state.outgoing, request] };
}

export function acceptFriendRequest(state: FriendState, id: string): FriendState {
  const request = state.incoming.find((r) => r.id === id);
  if (!request) return state;
  return {
    friends: [
      ...state.friends,
      { key: request.key, name: request.name, avatar: request.avatar, since: new Date().toISOString() },
    ],
    incoming: state.incoming.filter((r) => r.id !== id),
    outgoing: state.outgoing.filter((r) => r.key !== request.key),
  };
}

export function declineFriendRequest(state: FriendState, id: string): FriendState {
  return { ...state, incoming: state.incoming.filter((r) => r.id !== id) };
}

export function cancelFriendRequest(state: FriendState, id: string): FriendState {
  return { ...state, outgoing: state.outgoing.filter((r) => r.id !== id) };
}

export function removeFriend(state: FriendState, key: string): FriendState {
  return { ...state, friends: state.friends.filter((f) => f.key !== key) };
}