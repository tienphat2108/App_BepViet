import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BadgeCheck,
  ChefHat,
  Clock,
  Crown,
  Flame,
  Heart,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { FriendStatus, Language, PublicPerson, Recipe } from '../types';
import { localImageSrcSet } from '../assets/images';
import { defaultAvatarDataUrl } from '../utils/avatar';

interface PublicProfileModalProps {
  person: PublicPerson;
  recipes: Recipe[];
  language: Language;
  status: FriendStatus;
  onClose: () => void;
  onSendRequest: () => void;
  onCancelRequest: () => void;
  onAcceptRequest: () => void;
  onDeclineRequest: () => void;
  onRemoveFriend: () => void;
  onOpenRecipe: (recipe: Recipe) => void;
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({
  person,
  recipes,
  language,
  status,
  onClose,
  onSendRequest,
  onCancelRequest,
  onAcceptRequest,
  onDeclineRequest,
  onRemoveFriend,
  onOpenRecipe,
}) => {
  const isEn = language === 'en';
  const [confirmRemove, setConfirmRemove] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Khi modal công thức mở chồng lên, Esc chỉ đóng lớp trên cùng.
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== dialogRef.current) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const totalLikes = recipes.reduce((sum, r) => sum + r.likesCount, 0);
  const stats = [
    { icon: ChefHat, label: `${recipes.length} ${isEn ? 'public dishes' : 'món công khai'}` },
    { icon: Heart, label: `${totalLikes} ${isEn ? 'likes' : 'lượt thích'}` },
    ...(person.xp !== undefined ? [{ icon: Award, label: `${person.xp.toLocaleString()} XP` }] : []),
    ...(person.streakDays !== undefined
      ? [{ icon: Flame, label: `${person.streakDays} ${isEn ? 'day streak' : 'ngày chuỗi'}` }]
      : []),
  ];

  const friendAction = () => {
    if (status === 'self') {
      return (
        <span className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
          <Users className="w-4 h-4" />
          {isEn ? 'This is your page' : 'Đây là trang của bạn'}
        </span>
      );
    }
    if (status === 'friends') {
      return confirmRemove ? (
        <span className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {isEn ? `Unfriend ${person.name}?` : `Hủy kết bạn với ${person.name}?`}
          </span>
          <button
            onClick={() => setConfirmRemove(false)}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
          >
            {isEn ? 'Keep' : 'Giữ lại'}
          </button>
          <button
            onClick={() => {
              setConfirmRemove(false);
              onRemoveFriend();
            }}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors"
          >
            {isEn ? 'Unfriend' : 'Hủy kết bạn'}
          </button>
        </span>
      ) : (
        <span className="flex items-center gap-2 flex-wrap">
          <span className="px-4 py-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4" />
            {isEn ? 'Friends' : 'Bạn bè'}
          </span>
          <button
            onClick={() => setConfirmRemove(true)}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center gap-1.5"
          >
            <UserMinus className="w-3.5 h-3.5" />
            {isEn ? 'Unfriend' : 'Hủy kết bạn'}
          </button>
        </span>
      );
    }
    if (status === 'incoming') {
      return (
        <span className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onAcceptRequest}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-colors flex items-center gap-1.5"
          >
            <UserCheck className="w-4 h-4" />
            {isEn ? 'Accept request' : 'Chấp nhận kết bạn'}
          </button>
          <button
            onClick={onDeclineRequest}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
          >
            {isEn ? 'Decline' : 'Từ chối'}
          </button>
        </span>
      );
    }
    if (status === 'outgoing') {
      return (
        <span className="flex items-center gap-2 flex-wrap">
          <span className="px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            {isEn ? 'Request sent' : 'Đã gửi lời mời'}
          </span>
          <button
            onClick={onCancelRequest}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
          >
            {isEn ? 'Withdraw' : 'Thu hồi'}
          </button>
        </span>
      );
    }
    return (
      <button
        onClick={onSendRequest}
        className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md transition-colors flex items-center gap-1.5"
      >
        <UserPlus className="w-4 h-4" />
        {isEn ? 'Add friend' : 'Kết bạn'}
      </button>
    );
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-sm p-0 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? `Profile of ${person.name}` : `Trang cá nhân của ${person.name}`}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto bg-stone-50 dark:bg-stone-950 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-28 sm:h-36 relative overflow-hidden rounded-t-3xl"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to right, #d97706, #ea580c, #e11d48)',
            backgroundSize: '18px 18px, cover',
          }}
        >
          <UtensilsCrossed className="absolute right-6 bottom-3 w-14 h-14 text-white/20" />
          <button
            onClick={onClose}
            title={isEn ? 'Close' : 'Đóng'}
            className="absolute top-3 right-3 p-2 rounded-xl bg-stone-950/40 hover:bg-stone-950/60 text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 sm:px-7 pb-6 -mt-12 relative z-10 space-y-5">
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-lg p-5 space-y-3">
            <div className="flex items-start gap-4">
              <img
                src={person.avatar || defaultAvatarDataUrl(person.name)}
                alt={person.name}
                referrerPolicy="no-referrer"
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-4 ring-white dark:ring-stone-900 shadow-md shrink-0 bg-stone-200 dark:bg-stone-700 -mt-10"
              />
              <div className="min-w-0 flex-1 pt-1 space-y-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 tracking-tight break-words">
                    {person.name}
                  </h2>
                  {person.isVerified && <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />}
                  {person.role === 'super_admin' ? (
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                      <Crown className="w-3 h-3" /> Super Admin
                    </span>
                  ) : person.role === 'admin' ? (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Admin
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  {person.badgeTitle || (isEn ? 'Home chef' : 'Bếp gia đình')}
                  {person.joinedLabel ? ` · ${isEn ? 'joined' : 'tham gia'} ${person.joinedLabel}` : ''}
                </p>
              </div>
            </div>

            {person.bio && (
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-wrap break-words">
                {person.bio}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {stats.map((stat) => (
                <span
                  key={stat.label}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-300"
                >
                  <stat.icon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span className="tabular-nums">{stat.label}</span>
                </span>
              ))}
            </div>

            <div className="pt-3 border-t border-stone-200/80 dark:border-stone-700/80">{friendAction()}</div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200 flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {isEn ? 'Public dishes' : 'Công thức công khai'}
              <span className="px-1.5 py-0.5 rounded-md bg-stone-200/70 dark:bg-stone-800 text-[10px] tabular-nums text-stone-600 dark:text-stone-300">
                {recipes.length}
              </span>
            </h3>
            {recipes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-8 text-center">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {isEn
                    ? 'This cook has not shared a public dish yet.'
                    : 'Người này chưa đăng món công khai nào.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {recipes.map((recipe) => (
                  <button
                    key={recipe.id}
                    onClick={() => onOpenRecipe(recipe)}
                    className="group text-left rounded-2xl overflow-hidden bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-amber-400 dark:hover:border-amber-700 shadow-xs hover:shadow-md transition-all"
                  >
                    <div className="h-32 overflow-hidden bg-stone-200 dark:bg-stone-800">
                      <img
                        loading="lazy"
                        decoding="async"
                        src={recipe.image}
                        srcSet={localImageSrcSet(recipe.image)}
                        sizes="(min-width: 640px) 300px, 92vw"
                        alt={isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <span className="block text-xs font-bold text-stone-900 dark:text-stone-100 truncate group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                        {isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
                      </span>
                      <span className="block text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                        {recipe.calories} kcal · {recipe.prepTimeMinutes + recipe.cookTimeMinutes}{' '}
                        {isEn ? 'min' : 'phút'} · {recipe.likesCount} {isEn ? 'likes' : 'thích'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <p className="text-[10px] text-stone-400 dark:text-stone-500">
              {isEn
                ? 'Only dishes shared publicly appear on this page.'
                : 'Trang này chỉ hiển thị món đã chia sẻ công khai.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};