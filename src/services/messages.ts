import { ConversationMap, DirectMessage, FriendState } from '../types';
import { nameKey } from '../utils/people';

const STORAGE_KEY = 'bepviet_messages_v1';
const MAX_MESSAGE_LENGTH = 1000;

type MessageStore = Record<string, ConversationMap>;

function loadStore(): MessageStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as MessageStore;
    }
  } catch (e) {
    console.warn('Failed reading messages from storage', e);
  }
  return {};
}

function saveStore(store: MessageStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (e) {
    console.warn('Failed saving messages to storage', e);
  }
}

const messageId = (): string => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Chỉ cho phép nhắn tin khi đối phương đang có trong danh sách bạn bè. */
export function canMessageFriend(friendState: FriendState, targetKey: string): boolean {
  if (!targetKey) return false;
  return friendState.friends.some((f) => f.key === targetKey);
}

const LEGACY_VIRTUAL_FRIEND_KEY = nameKey('Cô Ba Sài Gòn');

/** Tải hội thoại thật theo tài khoản (loại bỏ hội thoại mẫu từ người dùng ảo cũ). */
export function loadConversations(
  email: string,
  _selfKey: string,
  _friendState: FriendState
): ConversationMap {
  const account = email.trim().toLowerCase();
  const store = loadStore();
  const existing = store[account];
  if (existing) {
    if (LEGACY_VIRTUAL_FRIEND_KEY in existing) {
      const cleaned: ConversationMap = { ...existing };
      delete cleaned[LEGACY_VIRTUAL_FRIEND_KEY];
      store[account] = cleaned;
      saveStore(store);
      return cleaned;
    }
    return existing;
  }

  const empty: ConversationMap = {};
  store[account] = empty;
  saveStore(store);
  return empty;
}

export function saveConversations(email: string, conversations: ConversationMap): void {
  const store = loadStore();
  store[email.trim().toLowerCase()] = conversations;
  saveStore(store);
}

export type SendMessageResult =
  | { ok: true; conversations: ConversationMap; message: DirectMessage }
  | { ok: false; reason: 'not_friends' | 'empty' };

export function sendDirectMessage(
  conversations: ConversationMap,
  friendState: FriendState,
  selfKey: string,
  friendKey: string,
  rawText: string
): SendMessageResult {
  if (!canMessageFriend(friendState, friendKey)) {
    return { ok: false, reason: 'not_friends' };
  }
  const text = rawText.trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!text) {
    return { ok: false, reason: 'empty' };
  }
  const message: DirectMessage = {
    id: messageId(),
    senderKey: selfKey,
    receiverKey: friendKey,
    text,
    createdAt: new Date().toISOString(),
    read: true,
  };
  const prev = conversations[friendKey] ?? [];
  return {
    ok: true,
    message,
    conversations: {
      ...conversations,
      [friendKey]: [...prev, message],
    },
  };
}

export function markConversationRead(
  conversations: ConversationMap,
  friendKey: string,
  selfKey: string
): ConversationMap {
  const list = conversations[friendKey];
  if (!list || !list.some((m) => m.senderKey !== selfKey && !m.read)) {
    return conversations;
  }
  return {
    ...conversations,
    [friendKey]: list.map((m) => (m.senderKey !== selfKey && !m.read ? { ...m, read: true } : m)),
  };
}

export function countUnreadForFriend(
  conversations: ConversationMap,
  friendKey: string,
  selfKey: string
): number {
  const list = conversations[friendKey];
  if (!list) return 0;
  return list.reduce((sum, m) => sum + (m.senderKey !== selfKey && !m.read ? 1 : 0), 0);
}

/** Chỉ đếm tin nhắn chưa đọc từ những người hiện vẫn là bạn bè. */
export function countTotalUnreadMessages(
  conversations: ConversationMap,
  friendState: FriendState,
  selfKey: string
): number {
  return friendState.friends.reduce(
    (sum, friend) => sum + countUnreadForFriend(conversations, friend.key, selfKey),
    0
  );
}
