import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Lock,
  MessageCircle,
  Search,
  Send,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { ConversationMap, FriendState, Language } from '../types';
import { defaultAvatarDataUrl } from '../utils/avatar';
import { formatCompactTimeAgo, formatExactDateTime } from '../utils/time';
import { canMessageFriend, countUnreadForFriend } from '../services/messages';

interface MessagesViewProps {
  authed: boolean;
  selfKey: string;
  friends: FriendState;
  conversations: ConversationMap;
  activeFriendKey: string | null;
  language: Language;
  onSelectFriend: (friendKey: string | null) => void;
  onSendMessage: (friendKey: string, text: string) => void;
  onMarkRead: (friendKey: string) => void;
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
  language,
  onSelectFriend,
  onSendMessage,
  onMarkRead,
  onOpenPerson,
  onGoCommunity,
  onOpenLogin,
}) => {
  const isEn = language === 'en';
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const sortedFriends = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const list = friends.friends.filter((f) =>
      normalized ? f.name.toLowerCase().includes(normalized) : true
    );
    return [...list].sort((a, b) => {
      const aMsgs = conversations[a.key] ?? [];
      const bMsgs = conversations[b.key] ?? [];
      const aTime = aMsgs.length ? Date.parse(aMsgs[aMsgs.length - 1].createdAt) : Date.parse(a.since) || 0;
      const bTime = bMsgs.length ? Date.parse(bMsgs[bMsgs.length - 1].createdAt) : Date.parse(b.since) || 0;
      return bTime - aTime;
    });
  }, [friends.friends, conversations, query]);

  const activeFriend: FriendState['friends'][number] | undefined = useMemo(
    () => friends.friends.find((f) => f.key === activeFriendKey),
    [friends.friends, activeFriendKey]
  );

  const activeMessages = useMemo(
    () => (activeFriend ? conversations[activeFriend.key] ?? [] : []),
    [activeFriend, conversations]
  );

  const isStillFriend = activeFriend ? canMessageFriend(friends, activeFriend.key) : false;

  useEffect(() => {
    if (activeFriend) {
      onMarkRead(activeFriend.key);
    }
  }, [activeFriend, activeMessages.length, onMarkRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeFriend?.key, activeMessages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend || !isStillFriend) return;
    const text = draft.trim();
    if (!text) return;
    onSendMessage(activeFriend.key, text);
    setDraft('');
  };

  if (!authed) {
    return (
      <section className="max-w-xl mx-auto my-8 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 sm:p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
          <MessageCircle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
          {isEn ? 'Sign in to message friends' : 'Đăng nhập để nhắn tin với bạn bè'}
        </h2>
        <p className="text-sm text-stone-600 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
          {isEn
            ? 'Direct messaging on Bếp Việt is available exclusively between confirmed friends.'
            : 'Tính năng nhắn tin trên Bếp Việt chỉ dành cho các tài khoản đã kết bạn với nhau.'}
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
        >
          {isEn ? 'Sign in' : 'Đăng nhập ngay'}
        </button>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto">
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-[320px_1fr] lg:grid-cols-[360px_1fr] h-[calc(100dvh-13rem)] min-h-[520px] max-h-[760px]">
        {/* Left pane: Friends conversation list */}
        <aside
          className={`flex flex-col border-r border-stone-200 dark:border-stone-800 min-h-0 ${
            activeFriend ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50">
                  {isEn ? 'Messages' : 'Tin nhắn'}
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                  {friends.friends.length}
                </span>
              </div>
              <span
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold"
                title={isEn ? 'Only friends can message each other' : 'Chỉ bạn bè mới có thể nhắn tin'}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{isEn ? 'Friends only' : 'Chỉ bạn bè'}</span>
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isEn ? 'Search friends...' : 'Tìm bạn bè...'}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-stone-100 dark:bg-stone-800 border border-transparent focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {friends.friends.length === 0 ? (
              <div className="p-6 text-center space-y-3 my-6">
                <Users className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto" />
                <p className="text-sm font-semibold text-stone-700 dark:text-stone-200">
                  {isEn ? 'No friends to message yet' : 'Chưa có bạn bè để nhắn tin'}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                  {isEn
                    ? 'You can only send messages after becoming friends. Visit the Community to connect with other home cooks.'
                    : 'Bạn chỉ có thể nhắn tin khi hai người đã là bạn bè. Hãy vào Cộng đồng để kết bạn trước nhé.'}
                </p>
                <button
                  type="button"
                  onClick={onGoCommunity}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
                >
                  {isEn ? 'Browse Community' : 'Khám phá Cộng đồng'}
                </button>
              </div>
            ) : sortedFriends.length === 0 ? (
              <p className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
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
                    onClick={() => onSelectFriend(friend.key)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors ${
                      selected
                        ? 'bg-amber-50 dark:bg-amber-950/50 ring-1 ring-amber-300/70 dark:ring-amber-800/70'
                        : 'hover:bg-stone-100/80 dark:hover:bg-stone-800/70'
                    }`}
                  >
                    <img
                      src={friend.avatar || defaultAvatarDataUrl(friend.name)}
                      alt={friend.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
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
                            : (isEn ? 'Start a conversation' : 'Bắt đầu trò chuyện')}
                        </span>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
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
        </aside>

        {/* Right pane: Active conversation */}
        <div
          className={`flex flex-col min-h-0 bg-stone-50/50 dark:bg-stone-950/30 ${
            activeFriend ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeFriend ? (
            <>
              {/* Chat header */}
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
                      <span className="block text-sm font-semibold text-stone-900 dark:text-stone-50 truncate group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                        {activeFriend.name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        <UserCheck className="w-3 h-3" />
                        {isEn ? 'Friends' : 'Bạn bè'}
                      </span>
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPerson(activeFriend.key)}
                  className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors inline-flex items-center gap-1.5 shrink-0"
                >
                  <UserRound className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isEn ? 'Profile' : 'Xem trang'}</span>
                </button>
              </div>

              {/* Message thread */}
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
                        ? 'You are friends on Bếp Việt. Say hello or swap your favorite recipes!'
                        : 'Hai bạn đã là bạn bè trên Bếp Việt. Gửi lời chào hoặc trao đổi bí quyết nấu ăn nhé!'}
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
                              ? 'bg-amber-600 text-white rounded-br-md'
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

              {/* Composer */}
              {isStillFriend ? (
                <form
                  onSubmit={handleSubmit}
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
                    className="flex-1 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-transparent focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    aria-label={isEn ? 'Send message' : 'Gửi tin nhắn'}
                    className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">{isEn ? 'Send' : 'Gửi'}</span>
                  </button>
                </form>
              ) : (
                <div className="p-3.5 bg-stone-100 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center justify-center gap-2 text-xs text-stone-600 dark:text-stone-400">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn
                      ? 'You can only send messages while you are friends.'
                      : 'Bạn chỉ có thể nhắn tin khi hai người là bạn bè.'}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <MessageCircle className="w-7 h-7" />
              </div>
              <h2 className="text-base font-heading font-semibold text-stone-800 dark:text-stone-100">
                {isEn ? 'Select a friend to start chatting' : 'Chọn một người bạn để nhắn tin'}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm leading-relaxed">
                {isEn
                  ? 'Only confirmed friends appear here. Add cooks from the Community tab to unlock direct messaging.'
                  : 'Chỉ những người đã kết bạn mới xuất hiện ở đây. Hãy kết bạn trong mục Cộng đồng để mở khóa nhắn tin.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
