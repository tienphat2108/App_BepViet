import { resolveLocalImage } from '../assets/images';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, Trash2 } from 'lucide-react';
import type {
  ChatGroup,
  ChatGroupMember,
  ConversationMap,
  FriendState,
  Language,
} from '../types';
import { defaultAvatarDataUrl } from '../utils/avatar';
import { formatCompactTimeAgo, formatExactDateTime } from '../utils/time';
import { canMessageFriend, countUnreadForFriend } from '../services/messages';

interface MessagesViewProps {
  authed: boolean;
  selfKey: string;
  selfName: string;
  friends: FriendState;
  conversations: ConversationMap;
  activeFriendKey: string | null;
  chatGroups: ChatGroup[];
  activeGroupId: string | null;
  language: Language;
  onSelectFriend: (friendKey: string | null) => void;
  onSendMessage: (friendKey: string, text: string) => void;
  onMarkRead: (friendKey: string) => void;
  onSelectGroup: (groupId: string | null) => void;
  onCreateGroup: (name: string, extraMembers: ChatGroupMember[]) => void;
  onAddGroupMembers: (groupId: string, newMembers: ChatGroupMember[]) => void;
  onSendGroupMessage: (groupId: string, text: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onOpenRecipe?: (recipeId: string) => void;
  onOpenPerson: (personKey: string) => void;
  onGoCommunity: () => void;
  onOpenLogin: () => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  authed,
  selfKey,
  friends,
  conversations,
  activeFriendKey,
  chatGroups,
  activeGroupId,
  language,
  onSelectFriend,
  onSendMessage,
  onMarkRead,
  onSelectGroup,
  onCreateGroup,
  onAddGroupMembers,
  onSendGroupMessage,
  onDeleteGroup,
  onOpenRecipe,
  onOpenPerson,
  onGoCommunity,
  onOpenLogin,
}) => {
  const isEn = language === 'en';
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedFriendKeys, setSelectedFriendKeys] = useState<string[]>([]);
  const [manualMemberNames, setManualMemberNames] = useState('');
  const [showAddMember, setShowAddMember] = useState(false);
  const [extraMemberInput, setExtraMemberInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const sortedGroups = useMemo(() => {
    const filtered = chatGroups.filter((g) =>
      normalizedQuery ? g.name.toLowerCase().includes(normalizedQuery) : true
    );
    return [...filtered].sort((a, b) => {
      const aLast = a.messages[a.messages.length - 1]?.createdAt ?? a.createdAt;
      const bLast = b.messages[b.messages.length - 1]?.createdAt ?? b.createdAt;
      return Date.parse(bLast) - Date.parse(aLast);
    });
  }, [chatGroups, normalizedQuery]);

  const sortedFriends = useMemo(() => {
    const list = friends.friends.filter((f) =>
      normalizedQuery ? f.name.toLowerCase().includes(normalizedQuery) : true
    );
    return [...list].sort((a, b) => {
      const aMsgs = conversations[a.key] ?? [];
      const bMsgs = conversations[b.key] ?? [];
      const aTime = aMsgs.length ? Date.parse(aMsgs[aMsgs.length - 1].createdAt) : Date.parse(a.since) || 0;
      const bTime = bMsgs.length ? Date.parse(bMsgs[bMsgs.length - 1].createdAt) : Date.parse(b.since) || 0;
      return bTime - aTime;
    });
  }, [friends.friends, conversations, normalizedQuery]);

  const activeGroup = useMemo(
    () => (activeGroupId ? chatGroups.find((g) => g.id === activeGroupId) : undefined),
    [chatGroups, activeGroupId]
  );

  const activeFriend = useMemo(
    () => (!activeGroup && activeFriendKey ? friends.friends.find((f) => f.key === activeFriendKey) : undefined),
    [activeGroup, friends.friends, activeFriendKey]
  );

  const activeMessages = useMemo(
    () => (activeFriend ? conversations[activeFriend.key] ?? [] : []),
    [activeFriend, conversations]
  );

  const isStillFriend = activeFriend ? canMessageFriend(friends, activeFriend.key) : false;
  const hasSelection = Boolean(activeGroup || activeFriend);

  useEffect(() => {
    if (activeFriend) {
      onMarkRead(activeFriend.key);
    }
  }, [activeFriend, activeMessages.length, onMarkRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeFriend?.key, activeMessages.length, activeGroup?.id, activeGroup?.messages.length]);

  const handleSubmitDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend || !isStillFriend) return;
    const text = draft.trim();
    if (!text) return;
    onSendMessage(activeFriend.key, text);
    setDraft('');
  };

  const handleSubmitGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const text = draft.trim();
    if (!text) return;
    onSendGroupMessage(activeGroup.id, text);
    setDraft('');
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newGroupName.trim();
    if (!name) return;

    const friendMembers: ChatGroupMember[] = selectedFriendKeys
      .map((key) => friends.friends.find((f) => f.key === key))
      .filter((f): f is FriendState['friends'][number] => Boolean(f))
      .map((f) => ({ key: f.key, name: f.name, avatar: f.avatar }));

    const manualMembers: ChatGroupMember[] = manualMemberNames
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((memberName, idx) => ({
        key: `member-${Date.now()}-${idx}-${memberName.toLowerCase().replace(/\s+/g, '-')}`,
        name: memberName,
      }));

    onCreateGroup(name, [...friendMembers, ...manualMembers]);
    setNewGroupName('');
    setSelectedFriendKeys([]);
    setManualMemberNames('');
    setShowCreateGroup(false);
  };

  const handleAddMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const names = extraMemberInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    const newMembers: ChatGroupMember[] = names.map((name, idx) => ({
      key: `member-${Date.now()}-${idx}-${name.toLowerCase().replace(/\s+/g, '-')}`,
      name,
    }));
    onAddGroupMembers(activeGroup.id, newMembers);
    setExtraMemberInput('');
    setShowAddMember(false);
  };

  return (
    <section className="max-w-6xl mx-auto">
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-[330px_1fr] lg:grid-cols-[360px_1fr] h-[calc(100dvh-13rem)] min-h-[540px] max-h-[780px]">
        {/* Left pane: Groups + Friends list */}
        <aside
          className={`flex flex-col border-r border-stone-200 dark:border-stone-800 min-h-0 ${
            hasSelection ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50">
                  {isEn ? 'Messages' : 'Tin nhắn'}
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                  {chatGroups.length + friends.friends.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateGroup((prev) => !prev)}
                className="min-h-11 sm:min-h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
              >
                {showCreateGroup
                  ? isEn
                    ? 'Close'
                    : 'Đóng'
                  : isEn
                    ? 'New group'
                    : 'Tạo nhóm'}
              </button>
            </div>

            {/* Inline Create Group Form */}
            {showCreateGroup && (
              <form
                onSubmit={handleCreateGroupSubmit}
                aria-label={isEn ? 'Create a chat group' : 'Tạo nhóm trò chuyện mới'}
                className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-2.5"
              >
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Create a chat group' : 'Tạo nhóm trò chuyện mới'}
                </p>
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  maxLength={80}
                  aria-label={isEn ? 'Group name' : 'Tên nhóm trò chuyện'}
                  placeholder={isEn ? 'Group name (e.g., Family Kitchen)' : 'Tên nhóm (VD: Gia đình, Hội nấu ăn)'}
                  className="w-full min-h-11 sm:min-h-9 px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:border-stone-900 dark:focus:border-stone-300"
                />

                {friends.friends.length > 0 && (
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-stone-500 dark:text-stone-400">
                      {isEn ? 'Pick friends (optional):' : 'Chọn bạn bè vào nhóm (tùy chọn):'}
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {friends.friends.map((friend) => {
                        const checked = selectedFriendKeys.includes(friend.key);
                        return (
                          <button
                            key={friend.key}
                            type="button"
                            onClick={() =>
                              setSelectedFriendKeys((prev) =>
                                prev.includes(friend.key)
                                  ? prev.filter((k) => k !== friend.key)
                                  : [...prev, friend.key]
                              )
                            }
                            className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                              checked
                                ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-900 dark:border-stone-100'
                                : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                            }`}
                          >
                            {friend.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={manualMemberNames}
                  onChange={(e) => setManualMemberNames(e.target.value)}
                  aria-label={isEn ? 'Add member names' : 'Thêm tên thành viên'}
                  placeholder={
                    isEn
                      ? 'Add member names (comma-separated, optional)'
                      : 'Thêm tên thành viên (cách nhau bằng dấu phẩy)'
                  }
                  className="w-full min-h-11 sm:min-h-9 px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:border-stone-900 dark:focus:border-stone-300"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateGroup(false)}
                    className="min-h-11 sm:min-h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    {isEn ? 'Cancel' : 'Hủy'}
                  </button>
                  <button
                    type="submit"
                    disabled={!newGroupName.trim()}
                    className="min-h-11 sm:min-h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-stone-900 text-xs font-semibold"
                  >
                    {isEn ? 'Create' : 'Tạo nhóm'}
                  </button>
                </div>
              </form>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={isEn ? 'Search groups or friends' : 'Tìm nhóm hoặc bạn bè'}
                placeholder={isEn ? 'Search groups or friends...' : 'Tìm nhóm hoặc bạn bè...'}
                className="w-full min-h-11 sm:min-h-9 pl-9 pr-3 py-2 text-xs rounded-xl bg-stone-100 dark:bg-stone-800 border border-transparent focus:border-stone-400 focus:bg-white dark:focus:bg-stone-900 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-4">
            {/* Groups Section */}
            <div className="space-y-1">
              <div className="px-2.5 pt-1 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                  {isEn ? `Groups (${chatGroups.length})` : `Nhóm chat (${chatGroups.length})`}
                </span>
              </div>

              {sortedGroups.length === 0 ? (
                <div className="px-3 py-3 rounded-xl bg-stone-50 dark:bg-stone-800/40 text-xs text-stone-500 dark:text-stone-400 space-y-2">
                  <p>
                    {isEn
                      ? 'No groups yet. Create a group to share dishes and decide what to cook together.'
                      : 'Chưa có nhóm chat nào. Tạo nhóm để cùng chọn thực đơn và gửi món ăn lên nhóm.'}
                  </p>
                  {!showCreateGroup && (
                    <button
                      type="button"
                      onClick={() => setShowCreateGroup(true)}
                      className="min-h-11 sm:min-h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
                    >
                      {isEn ? 'Create first group' : 'Tạo nhóm đầu tiên'}
                    </button>
                  )}
                </div>
              ) : (
                sortedGroups.map((group) => {
                  const last = group.messages[group.messages.length - 1];
                  const selected = activeGroup?.id === group.id;
                  const lastTime = last ? formatCompactTimeAgo(last.createdAt, isEn) : '';
                  const previewText = last
                    ? last.sharedRecipe
                      ? `${last.senderName}: ${isEn ? 'Shared dish' : 'Đã gửi món'} ${isEn ? last.sharedRecipe.titleEn || last.sharedRecipe.title : last.sharedRecipe.title}`
                      : `${last.senderName}: ${last.text}`
                    : isEn
                      ? `${group.members.length} members`
                      : `${group.members.length} thành viên`;

                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        onSelectFriend(null);
                        onSelectGroup(group.id);
                      }}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors ${
                        selected
                          ? 'bg-stone-100 dark:bg-stone-800 ring-1 ring-stone-300 dark:ring-stone-600'
                          : 'hover:bg-stone-100/70 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 flex items-center justify-center text-xs font-bold shrink-0">
                        {group.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {group.name}
                          </span>
                          {lastTime && (
                            <span className="text-[11px] text-stone-400 dark:text-stone-500 tabular-nums shrink-0">
                              {lastTime}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {previewText}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Direct Friends Section */}
            <div className="space-y-1">
              <div className="px-2.5 pt-1 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                  {isEn ? `Friends (${friends.friends.length})` : `Bạn bè (${friends.friends.length})`}
                </span>
              </div>

              {!authed ? (
                <div className="px-3 py-3 rounded-xl bg-stone-50 dark:bg-stone-800/40 text-xs text-stone-500 dark:text-stone-400 space-y-2">
                  <p>
                    {isEn
                      ? 'Sign in to message friends directly.'
                      : 'Đăng nhập để nhắn tin trực tiếp với bạn bè.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="min-h-11 sm:min-h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
                  >
                    {isEn ? 'Sign in' : 'Đăng nhập'}
                  </button>
                </div>
              ) : friends.friends.length === 0 ? (
                <div className="px-3 py-3 rounded-xl bg-stone-50 dark:bg-stone-800/40 text-xs text-stone-500 dark:text-stone-400 space-y-2">
                  <p>
                    {isEn
                      ? 'No confirmed friends yet. Connect with cooks in Community.'
                      : 'Chưa có bạn bè. Kết bạn trong mục Cộng đồng để nhắn tin riêng.'}
                  </p>
                  <button
                    type="button"
                    onClick={onGoCommunity}
                    className="min-h-11 sm:min-h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 text-xs font-semibold"
                  >
                    {isEn ? 'Browse Community' : 'Khám phá Cộng đồng'}
                  </button>
                </div>
              ) : sortedFriends.length === 0 ? (
                <p className="px-3 py-2 text-xs text-stone-500 dark:text-stone-400">
                  {isEn ? 'No matching friends found.' : 'Không tìm thấy bạn bè phù hợp.'}
                </p>
              ) : (
                sortedFriends.map((friend) => {
                  const msgs = conversations[friend.key] ?? [];
                  const last = msgs[msgs.length - 1];
                  const unread = countUnreadForFriend(conversations, friend.key, selfKey);
                  const selected = activeFriend?.key === friend.key;
                  const lastTime = last ? formatCompactTimeAgo(last.createdAt, isEn) : '';

                  return (
                    <button
                      key={friend.key}
                      type="button"
                      onClick={() => {
                        onSelectGroup(null);
                        onSelectFriend(friend.key);
                      }}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors ${
                        selected
                          ? 'bg-stone-100 dark:bg-stone-800 ring-1 ring-stone-300 dark:ring-stone-600'
                          : 'hover:bg-stone-100/70 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <img
                        src={friend.avatar || defaultAvatarDataUrl(friend.name)}
                        alt={friend.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm truncate ${
                              unread > 0
                                ? 'font-bold text-stone-900 dark:text-stone-50'
                                : 'font-semibold text-stone-800 dark:text-stone-100'
                            }`}
                          >
                            {friend.name}
                          </span>
                          {lastTime && (
                            <span className="text-[11px] text-stone-400 dark:text-stone-500 tabular-nums shrink-0">
                              {lastTime}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span
                            className={`text-xs truncate ${
                              unread > 0
                                ? 'font-semibold text-stone-800 dark:text-stone-200'
                                : 'text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            {last
                              ? `${last.senderKey === selfKey ? (isEn ? 'You: ' : 'Bạn: ') : ''}${last.text}`
                              : isEn
                                ? 'Start a conversation'
                                : 'Bắt đầu trò chuyện'}
                          </span>
                          {unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Right pane: Active group or direct conversation */}
        <div
          className={`flex flex-col min-h-0 bg-stone-50/50 dark:bg-stone-950/30 ${
            hasSelection ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeGroup ? (
            <>
              {/* Group header */}
              <div className="px-4 py-3 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectGroup(null)}
                      aria-label={isEn ? 'Back to messages' : 'Quay lại danh sách'}
                      className="md:hidden p-1.5 -ml-1 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="w-10 h-10 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 flex items-center justify-center text-xs font-bold shrink-0">
                      {activeGroup.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-stone-900 dark:text-stone-50 truncate">
                        {activeGroup.name}
                      </span>
                      <span className="block text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {activeGroup.members.map((m) => m.name).join(', ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowAddMember((prev) => !prev)}
                      className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-200 transition-colors"
                    >
                      {isEn ? 'Add member' : 'Thêm thành viên'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGroup(activeGroup.id)}
                      aria-label={isEn ? 'Delete group' : 'Xóa nhóm'}
                      className="h-8 w-8 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {showAddMember && (
                  <form onSubmit={handleAddMemberSubmit} className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={extraMemberInput}
                      onChange={(e) => setExtraMemberInput(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Enter member names (comma-separated)...'
                          : 'Nhập tên thành viên mới (VD: Cô Lan, Chú Nam)...'
                      }
                      className="flex-1 h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!extraMemberInput.trim()}
                      className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 disabled:opacity-40 text-xs font-semibold"
                    >
                      {isEn ? 'Add' : 'Thêm'}
                    </button>
                  </form>
                )}
              </div>

              {/* Group message thread */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
                {activeGroup.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
                    <div className="w-14 h-14 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 flex items-center justify-center text-base font-bold">
                      {activeGroup.name.slice(0, 2).toUpperCase()}
                    </div>
                    <p className="text-sm font-semibold text-stone-800 dark:text-stone-100">
                      {activeGroup.name}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs">
                      {isEn
                        ? 'Send messages here or share dinner poll dishes from Family Kitchen directly into this group.'
                        : 'Nhắn tin cùng cả nhóm hoặc gửi trực tiếp các món từ Bếp Gia Đình vào đây để cả nhà cùng xem.'}
                    </p>
                  </div>
                ) : (
                  activeGroup.messages.map((msg) => {
                    const isMine = msg.senderKey === selfKey;
                    const compactTime = formatCompactTimeAgo(msg.createdAt, isEn);
                    const exactTime = formatExactDateTime(msg.createdAt, isEn);
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        {!isMine && (
                          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 px-1 mb-0.5">
                            {msg.senderName}
                          </span>
                        )}

                        <div
                          className={`max-w-[82%] sm:max-w-[72%] rounded-2xl text-sm leading-relaxed break-words space-y-2 ${
                            isMine
                              ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 rounded-br-md px-3.5 py-2.5'
                              : 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-bl-md px-3.5 py-2.5'
                          }`}
                        >
                          {msg.text && <p>{msg.text}</p>}

                          {msg.sharedRecipe && (
                            <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100">
                              <div className="flex items-center gap-3 p-2.5">
                                {msg.sharedRecipe.image && (
                                  <img
                                    src={resolveLocalImage(msg.sharedRecipe.image)}
                                    alt={msg.sharedRecipe.title}
                                    className="w-14 h-14 rounded-lg object-cover shrink-0 bg-stone-200 dark:bg-stone-800"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                                    {isEn ? 'Suggested Dish' : 'Món ăn đề xuất'}
                                  </span>
                                  <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 line-clamp-2">
                                    {isEn
                                      ? msg.sharedRecipe.titleEn || msg.sharedRecipe.title
                                      : msg.sharedRecipe.title}
                                  </p>
                                  <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                                    {msg.sharedRecipe.calories} kcal
                                    {msg.sharedRecipe.cookTimeMinutes
                                      ? ` - ${msg.sharedRecipe.cookTimeMinutes} ${isEn ? 'min' : 'phút'}`
                                      : ''}
                                  </span>
                                </div>
                              </div>
                              {onOpenRecipe && (
                                <div className="px-2.5 pb-2.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenRecipe(msg.sharedRecipe!.recipeId)}
                                    className="w-full h-8 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                                  >
                                    {isEn ? 'View recipe' : 'Xem công thức'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <time
                          dateTime={msg.createdAt}
                          title={exactTime}
                          className="mt-1 px-1 text-[10px] text-stone-400 dark:text-stone-500 tabular-nums"
                        >
                          {compactTime}
                        </time>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Group composer */}
              <form
                onSubmit={handleSubmitGroup}
                className="p-3 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={1000}
                  placeholder={
                    isEn ? `Message ${activeGroup.name}...` : `Nhắn vào nhóm ${activeGroup.name}...`
                  }
                  className="flex-1 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-transparent focus:border-stone-400 focus:bg-white dark:focus:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label={isEn ? 'Send message' : 'Gửi tin nhắn'}
                  className="h-10 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-stone-900 text-sm font-semibold transition-colors shrink-0"
                >
                  {isEn ? 'Send' : 'Gửi'}
                </button>
              </form>
            </>
          ) : activeFriend ? (
            <>
              {/* Direct chat header */}
              <div className="px-4 py-3 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectFriend(null)}
                    aria-label={isEn ? 'Back to friends' : 'Quay lại danh sách'}
                    className="md:hidden p-1.5 -ml-1 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPerson(activeFriend.key)}
                    className="flex items-center gap-2.5 min-w-0 text-left group"
                  >
                    <img
                      src={activeFriend.avatar || defaultAvatarDataUrl(activeFriend.name)}
                      alt={activeFriend.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                    />
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-stone-900 dark:text-stone-50 truncate">
                        {activeFriend.name}
                      </span>
                      <span className="block text-[11px] text-stone-500 dark:text-stone-400 font-medium">
                        {isEn ? 'Friends' : 'Bạn bè'}
                      </span>
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPerson(activeFriend.key)}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-200 transition-colors shrink-0"
                >
                  {isEn ? 'Profile' : 'Xem trang'}
                </button>
              </div>

              {/* Direct message thread */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
                {activeMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
                    <img
                      src={activeFriend.avatar || defaultAvatarDataUrl(activeFriend.name)}
                      alt={activeFriend.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover bg-stone-200 dark:bg-stone-700"
                    />
                    <p className="text-sm font-semibold text-stone-800 dark:text-stone-100">
                      {activeFriend.name}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs">
                      {isEn
                        ? 'You are friends on Bếp Việt. Say hello or swap your favorite recipes.'
                        : 'Hai bạn đã là bạn bè trên Bếp Việt. Gửi lời chào hoặc trao đổi bí quyết nấu ăn nhé.'}
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isMine = msg.senderKey === selfKey;
                    const compactTime = formatCompactTimeAgo(msg.createdAt, isEn);
                    const exactTime = formatExactDateTime(msg.createdAt, isEn);
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] sm:max-w-[70%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                            isMine
                              ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 rounded-br-md'
                              : 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200/80 dark:border-stone-700/80 rounded-bl-md'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <time
                          dateTime={msg.createdAt}
                          title={exactTime}
                          className="mt-1 px-1 text-[10px] text-stone-400 dark:text-stone-500 tabular-nums"
                        >
                          {compactTime}
                        </time>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Direct composer */}
              {isStillFriend ? (
                <form
                  onSubmit={handleSubmitDirect}
                  className="p-3 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={1000}
                    placeholder={
                      isEn
                        ? `Message ${activeFriend.name}...`
                        : `Nhắn tin cho ${activeFriend.name}...`
                    }
                    className="flex-1 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-transparent focus:border-stone-400 focus:bg-white dark:focus:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    aria-label={isEn ? 'Send message' : 'Gửi tin nhắn'}
                    className="h-10 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-stone-900 text-sm font-semibold transition-colors shrink-0"
                  >
                    {isEn ? 'Send' : 'Gửi'}
                  </button>
                </form>
              ) : (
                <div className="p-3.5 bg-stone-100 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 text-center text-xs text-stone-600 dark:text-stone-400">
                  {isEn
                    ? 'You can only send messages while you are friends.'
                    : 'Bạn chỉ có thể nhắn tin khi hai người là bạn bè.'}
                </div>
              )}
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
              <h2 className="text-base font-heading font-semibold text-stone-800 dark:text-stone-100">
                {isEn ? 'Select a group or friend to start chatting' : 'Chọn nhóm hoặc bạn bè để bắt đầu nhắn tin'}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm leading-relaxed">
                {isEn
                  ? 'Create a family or cooking group to discuss meals and receive dishes shared from Family Kitchen.'
                  : 'Tạo nhóm gia đình hoặc hội nấu ăn để bàn thực đơn hằng ngày và nhận các món được gửi từ Bếp Gia Đình.'}
              </p>
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
              >
                {isEn ? 'Create new group' : 'Tạo nhóm mới'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
