import { CHATBOT_KB_PREFIX } from './chatbotCustomKnowledge';
import type {
  ChatGroup,
  ChatGroupMember,
  ConversationMap,
  DirectMessage,
  FriendState,
  GroupChatMessage,
  SharedRecipeCard,
} from '../types';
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

// ==========================================
// GROUP CHATS (Nhóm chat gia đình & hội nấu ăn)
// ==========================================

export const CHAT_GROUPS_STORAGE_KEY = 'bepviet_chat_groups_v1';
export const CHAT_HISTORY_PREFIX = 'bepviet_chatbot_history_persisted_v1:';

export function removeOwnerChats(email: string) {
  const owner = groupOwnerKey(email);
  localStorage.removeItem(CHAT_HISTORY_PREFIX + owner);
  localStorage.removeItem(CHATBOT_KB_PREFIX + owner);
  const store = readAllChatGroups();
  if (!Object.hasOwn(store.byOwner, owner) || Array.isArray(store.byOwner)) return;
  delete store.byOwner[owner];
  if (Object.keys(store.byOwner).length) writeAllChatGroups(store);
  else localStorage.removeItem(CHAT_GROUPS_STORAGE_KEY);
}

interface StoredChatGroups {
  byOwner: Record<string, ChatGroup[]>;
}

function readAllChatGroups(): StoredChatGroups {
  try {
    const raw = localStorage.getItem(CHAT_GROUPS_STORAGE_KEY);
    if (!raw) return { byOwner: {} };
    const parsed = JSON.parse(raw) as Partial<StoredChatGroups>;
    if (!parsed || typeof parsed.byOwner !== 'object' || !parsed.byOwner) {
      return { byOwner: {} };
    }
    return { byOwner: parsed.byOwner };
  } catch {
    return { byOwner: {} };
  }
}

function writeAllChatGroups(store: StoredChatGroups): void {
  try {
    localStorage.setItem(CHAT_GROUPS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Bỏ qua khi bộ nhớ đầy
  }
}

function groupOwnerKey(email: string): string {
  const norm = email.trim().toLowerCase();
  return norm || 'guest';
}

export function loadChatGroups(email: string): ChatGroup[] {
  const owner = groupOwnerKey(email);
  const store = readAllChatGroups();
  const list = store.byOwner[owner];
  if (!Array.isArray(list)) return [];
  return list.filter(
    (g): g is ChatGroup =>
      Boolean(g && typeof g.id === 'string' && typeof g.name === 'string' && Array.isArray(g.members) && Array.isArray(g.messages))
  );
}

export function saveChatGroups(email: string, groups: ChatGroup[]): void {
  const owner = groupOwnerKey(email);
  const store = readAllChatGroups();
  store.byOwner[owner] = groups;
  writeAllChatGroups(store);
}

export interface CreateGroupResult {
  ok: boolean;
  groups: ChatGroup[];
  group?: ChatGroup;
  error?: 'empty_name';
}

export function createChatGroup(
  groups: ChatGroup[],
  rawName: string,
  selfMember: ChatGroupMember,
  extraMembers: ChatGroupMember[] = []
): CreateGroupResult {
  const name = rawName.trim().slice(0, 80);
  if (!name) return { ok: false, groups, error: 'empty_name' };

  const seen = new Set<string>();
  const members: ChatGroupMember[] = [];
  for (const m of [selfMember, ...extraMembers]) {
    const key = m.key.trim().toLowerCase();
    const displayName = m.name.trim();
    if (!key || !displayName || seen.has(key)) continue;
    seen.add(key);
    members.push({ key, name: displayName, avatar: m.avatar });
  }

  const group: ChatGroup = {
    id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    createdAt: new Date().toISOString(),
    members,
    messages: [],
  };

  return {
    ok: true,
    group,
    groups: [group, ...groups],
  };
}

export function addMembersToChatGroup(
  groups: ChatGroup[],
  groupId: string,
  newMembers: ChatGroupMember[]
): ChatGroup[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group;
    const seen = new Set(group.members.map((m) => m.key.toLowerCase()));
    const merged = [...group.members];
    for (const m of newMembers) {
      const key = m.key.trim().toLowerCase();
      const name = m.name.trim();
      if (!key || !name || seen.has(key)) continue;
      seen.add(key);
      merged.push({ key, name, avatar: m.avatar });
    }
    return { ...group, members: merged };
  });
}

export interface SendGroupMessageResult {
  ok: boolean;
  groups: ChatGroup[];
  message?: GroupChatMessage;
  error?: 'not_found' | 'empty';
}

export function sendGroupMessage(
  groups: ChatGroup[],
  groupId: string,
  sender: { key: string; name: string },
  rawText: string,
  sharedRecipe?: SharedRecipeCard
): SendGroupMessageResult {
  const target = groups.find((g) => g.id === groupId);
  if (!target) return { ok: false, groups, error: 'not_found' };
  const text = rawText.trim().slice(0, 1000);
  if (!text && !sharedRecipe) return { ok: false, groups, error: 'empty' };

  const message: GroupChatMessage = {
    id: `gmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    senderKey: sender.key,
    senderName: sender.name,
    text,
    createdAt: new Date().toISOString(),
    ...(sharedRecipe ? { sharedRecipe } : {}),
  };

  return {
    ok: true,
    message,
    groups: groups.map((g) =>
      g.id === groupId ? { ...g, messages: [...g.messages, message] } : g
    ),
  };
}

export function deleteChatGroup(groups: ChatGroup[], groupId: string): ChatGroup[] {
  return groups.filter((g) => g.id !== groupId);
}
