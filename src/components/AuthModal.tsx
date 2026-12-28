import React, { useState } from 'react';
import {
  X,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import { User, Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { cloudSignOut, isCloudConfigured } from '../services/cloudSync';
import { computeUserLevel, XP_PER_LEVEL } from '../utils/gamificationSync';
import { EditableAvatar } from './UserAvatar';

interface AuthModalProps {
  user: User;
  onClose: () => void;
  onUpdateUser: (user: User) => void;
  onNavigateToAdmin?: () => void;
  onOpenProfile?: () => void;
  onOpenAccountSettings?: () => void;
  onOpenKitchenProfile?: () => void;
  onOpenNutrition?: () => void;
  onOpenVault?: () => void;
  onOpenChallenges?: () => void;
  onOpenMessages?: () => void;
  onOpenDataSettings?: () => void;
  unreadMessagesCount?: number;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  language: Language;
}

/** Modal quản lý phiên: lối tắt nhanh sang Trang cá nhân, Cài đặt tài khoản và Đăng xuất. */
export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  onClose,
  onUpdateUser,
  onNavigateToAdmin,
  onOpenProfile,
  onOpenAccountSettings,
  onOpenKitchenProfile,
  onOpenNutrition,
  onOpenVault,
  onOpenChallenges,
  onOpenMessages,
  onOpenDataSettings,
  unreadMessagesCount = 0,
  onSwitchAccount,
  onSignOut,
  language,
}) => {
  const isEn = language === 'en';
  const cloud = isCloudConfigured;
  const [busy, setBusy] = useState(false);
  const isGuestSession = user.provider === 'guest';

  useModalA11y(true, onClose);

  const isAdmin = user.role === 'admin';
  const safeXp = Number.isFinite(user.xpPoints) ? Math.max(0, Math.round(user.xpPoints)) : 0;
  const userLevel = computeUserLevel(safeXp);
  const xpInLevel = safeXp % XP_PER_LEVEL;
  const xpPercent = Math.min(100, Math.round((xpInLevel / XP_PER_LEVEL) * 100));
  const quickStats = [
    { label: isEn ? 'Level' : 'Cấp độ', value: userLevel },
    { label: isEn ? 'Cooked' : 'Đã nấu', value: Math.max(0, user.dishesCookedCount || 0) },
    { label: isEn ? 'Saved' : 'Đã lưu', value: user.favoriteRecipeIds?.length ?? 0 },
    { label: isEn ? 'Badges' : 'Huy hiệu', value: user.unlockedBadgeIds?.length ?? 0 },
  ];
  const dietary = user.dietaryProfile;
  const regionLabels: Record<string, string> = isEn
    ? { bac: 'Northern VN', trung: 'Central VN', nam: 'Southern VN', all: 'All regions' }
    : { bac: 'Miền Bắc', trung: 'Miền Trung', nam: 'Miền Nam', all: 'Cả 3 miền' };
  const goalLabels: Record<string, string> = isEn
    ? { lose: 'Lose weight', gain: 'Gain weight', maintain: 'Maintain weight' }
    : { lose: 'Giảm cân', gain: 'Tăng cân', maintain: 'Giữ cân' };
  const goalText = goalLabels[user.healthProfile?.goal ?? 'maintain'] ?? (isEn ? 'Maintain weight' : 'Giữ cân');
  const targetKcal = Math.round(user.healthProfile?.targetDailyCalories || 2000).toLocaleString(isEn ? 'en-US' : 'vi-VN');
  const budgetLabel =
    dietary && dietary.monthlyBudgetVnd > 0
      ? isEn
        ? `${(dietary.monthlyBudgetVnd / 1_000_000).toFixed(1).replace(/\.0$/, '')}M VND/mo`
        : `${(dietary.monthlyBudgetVnd / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr/tháng`
      : null;
  const savedCount = user.favoriteRecipeIds?.length ?? 0;
  const createdCount = user.createdRecipeIds?.length ?? 0;
  const badgesCount = user.unlockedBadgeIds?.length ?? 0;
  const providerLabels: Record<User['provider'], string> = {
    email: 'Email',
    google: 'Google',
    facebook: 'Facebook',
    zalo: 'Zalo',
    apple: 'Apple',
    x: 'X',
    instagram: 'Instagram',
    guest: isEn ? 'Guest' : 'Khách',
  };
  const joinedLabel = (() => {
    if (!user.joinedDate) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(user.joinedDate.trim());
    if (match) return isEn ? `${match[1]}-${match[2]}-${match[3]}` : `${match[3]}/${match[2]}/${match[1]}`;
    return user.joinedDate;
  })();
  const shortcuts = [
    onOpenVault && {
      id: 'vault',
      title: isEn ? 'Recipe vault' : 'Kho công thức',
      desc: isEn ? `${savedCount} saved · ${createdCount} own` : `${savedCount} lưu · ${createdCount} tự tạo`,
      onClick: onOpenVault,
      badge: 0,
    },
    onOpenChallenges && {
      id: 'challenges',
      title: isEn ? 'Achievements' : 'Thành tích',
      desc: isEn ? `${badgesCount} badges · ${user.streakDays}d` : `${badgesCount} huy hiệu · ${user.streakDays} ngày`,
      onClick: onOpenChallenges,
      badge: 0,
    },
    onOpenMessages && {
      id: 'messages',
      title: isEn ? 'Messages' : 'Tin nhắn',
      desc: isEn ? 'Chats & kitchen groups' : 'Trò chuyện & nhóm bếp',
      onClick: onOpenMessages,
      badge: unreadMessagesCount,
    },
    onOpenDataSettings && {
      id: 'data',
      title: isEn ? 'Backup & data' : 'Sao lưu & Dữ liệu',
      desc: isEn ? 'Export, import & sync' : 'Xuất, nhập & đồng bộ',
      onClick: onOpenDataSettings,
      badge: 0,
    },
  ].filter(Boolean) as Array<{ id: string; title: string; desc: string; onClick: () => void; badge: number }>;

  const handleSwitchAccountClick = () => {
    if (cloud) {
      setBusy(true);
      void cloudSignOut().finally(() => {
        setBusy(false);
        onClose();
        onSwitchAccount();
      });
      return;
    }
    onClose();
    onSwitchAccount();
  };

  const handleSignOut = () => {
    if (cloud) {
      setBusy(true);
      void cloudSignOut().finally(() => {
        setBusy(false);
        onSignOut();
      });
      return;
    }
    onSignOut();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Your account' : 'Tài khoản của bạn'}
        className="bg-white dark:bg-stone-900 w-full max-w-md rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 bg-stone-50/70 dark:bg-stone-800/40">
          <div className="min-w-0">
            <h2 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100 leading-tight truncate">
              {isEn ? 'Your account' : 'Tài khoản của bạn'}
            </h2>
            <span className="text-xs text-stone-500 block truncate">
              {isEn ? 'Session, profile & quick shortcuts' : 'Phiên đăng nhập, hồ sơ & lối tắt'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-2 shrink-0 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            title={isEn ? 'Close (ESC)' : 'Đóng cửa sổ (ESC)'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto custom-scrollbar space-y-4">
          {/* Active account card */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700/80">
            <div className="flex items-start gap-3.5">
              <EditableAvatar
                user={user}
                onUpdateUser={onUpdateUser}
                language={language}
                sizeClass="w-14 h-14 rounded-2xl ring-2 ring-amber-500/30"
                showActions={false}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100 break-words min-w-0">
                    {user.name}
                  </span>
                  {isAdmin ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider shadow-xs shrink-0 whitespace-nowrap">
                      Admin
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase shrink-0 whitespace-nowrap">
                      {isEn ? 'Member' : 'Thành viên'}
                    </span>
                  )}
                </div>
                <span className="text-xs text-stone-500 block break-all mt-0.5">{user.email}</span>
                {(user.phone || user.city) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                    {user.phone && <span className="tabular-nums">{user.phone}</span>}
                    {user.phone && user.city && <span aria-hidden="true">·</span>}
                    {user.city && <span>{user.city}</span>}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-xs text-stone-600 dark:text-stone-400 tabular-nums">
                  <span className="whitespace-nowrap">
                    <strong>{user.streakDays}</strong> {isEn ? 'day streak' : 'ngày chuỗi'}
                  </span>
                  <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">·</span>
                  <span className="whitespace-nowrap">
                    <strong>{safeXp}</strong> XP
                  </span>
                </div>
              </div>
            </div>

            {/* Mục 1: Tiến độ lên cấp & 4 chỉ số bếp nhanh */}
            <div className="mt-3.5 pt-3 border-t border-stone-200/80 dark:border-stone-700/80 space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600 dark:text-stone-300 tabular-nums mb-1">
                  <span>{isEn ? `Level ${userLevel}` : `Cấp ${userLevel}`}</span>
                  <span className="text-stone-500 dark:text-stone-400">
                    {xpInLevel} / {XP_PER_LEVEL} XP
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={xpInLevel}
                  aria-valuemin={0}
                  aria-valuemax={XP_PER_LEVEL}
                  aria-label={isEn ? 'Level progress' : 'Tiến độ lên cấp'}
                  className="h-1.5 w-full rounded-full bg-stone-200/90 dark:bg-stone-700/80 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-amber-600 transition-[width] duration-300"
                    style={{ width: `${xpPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {quickStats.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-white/80 dark:bg-stone-900/70 border border-stone-200/70 dark:border-stone-700/70 py-2 px-1 text-center"
                  >
                    <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 tabular-nums leading-tight">
                      {item.value}
                    </p>
                    <p className="text-[10px] font-semibold text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-stone-200/80 dark:border-stone-700/80 space-y-2">
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="w-full px-3.5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center shadow-md"
                >
                  {isEn ? 'Open my page' : 'Xem Trang Cá Nhân'}
                </button>
              )}
              {isAdmin && onNavigateToAdmin && (
                <>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 font-medium">
                    {isEn ? 'This account has full admin permissions.' : 'Tài khoản có toàn quyền quản trị hệ thống.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToAdmin();
                    }}
                    className="w-full px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center shadow-md"
                  >
                    {isEn ? 'Open Admin Dashboard' : 'Vào Trang Admin'}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Mục 2: Tóm tắt Hồ sơ căn bếp & Mục tiêu dinh dưỡng */}
          <div className="p-3.5 rounded-2xl border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                {isEn ? 'Kitchen profile & daily goal' : 'Hồ sơ bếp & Mục tiêu hôm nay'}
              </p>
              {onOpenKitchenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenKitchenProfile();
                  }}
                  className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline underline-offset-2 shrink-0"
                >
                  {dietary ? (isEn ? 'Edit kitchen' : 'Chỉnh hồ sơ bếp') : (isEn ? 'Set up now' : 'Thiết lập ngay')}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {dietary ? (
                <>
                  <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-700 text-stone-700 dark:text-stone-200 tabular-nums">
                    {isEn ? `${dietary.householdSize} people` : `${dietary.householdSize} người ăn`}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-700 text-stone-700 dark:text-stone-200">
                    {regionLabels[dietary.regionPreference] ?? regionLabels.all}
                  </span>
                  {budgetLabel && (
                    <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-700 text-stone-700 dark:text-stone-200 tabular-nums">
                      {budgetLabel}
                    </span>
                  )}
                </>
              ) : (
                <p className="text-[11px] font-normal text-stone-500 dark:text-stone-400 w-full">
                  {isEn
                    ? 'Set household size, region & budget for sharper meal picks.'
                    : 'Thiết lập số người ăn, khẩu vị vùng miền & ngân sách để gợi ý chuẩn hơn.'}
                </p>
              )}

              {onOpenNutrition ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNutrition();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/80 transition-colors tabular-nums"
                >
                  {goalText} · {targetKcal} {isEn ? 'kcal/day' : 'kcal/ngày'}
                </button>
              ) : (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 tabular-nums">
                  {goalText} · {targetKcal} {isEn ? 'kcal/day' : 'kcal/ngày'}
                </span>
              )}
            </div>
          </div>

          {/* Mục 3: Lưới lối tắt nhanh 2x2 */}
          {shortcuts.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {shortcuts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    item.onClick();
                  }}
                  className="p-3 rounded-2xl border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 hover:border-amber-400 dark:hover:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-stone-800 text-left transition-colors"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                      {item.title}
                    </p>
                    {item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold tabular-nums leading-none shrink-0">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5 tabular-nums">
                    {item.desc}
                  </p>
                </button>
              ))}
            </div>
          )}

          {/* Dedicated Account & Security Settings shortcut */}
          {!isGuestSession && onOpenAccountSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccountSettings();
              }}
              className="w-full p-3.5 rounded-2xl border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 hover:border-amber-400 dark:hover:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-stone-800 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Account & security settings' : 'Cài đặt tài khoản & bảo mật'}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                  {isEn
                    ? 'Name, phone, personal details & password'
                    : 'Đổi tên, số điện thoại, thông tin cá nhân, mật khẩu'}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
            </button>
          )}

          {/* Mục 4: Trạng thái lưu trữ, nguồn phiên đăng nhập & ngày tham gia */}
          <div
            className={`p-3 rounded-2xl border text-[11px] leading-snug space-y-1 ${
              cloud
                ? 'border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200'
                : 'border-stone-200 dark:border-stone-700/80 bg-stone-50/90 dark:bg-stone-800/50 text-stone-600 dark:text-stone-300'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5 font-bold text-stone-800 dark:text-stone-100">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${cloud ? 'bg-emerald-500' : 'bg-amber-500'}`}
                />
                {cloud
                  ? isEn ? 'Cloud synced' : 'Đang đồng bộ đám mây'
                  : isEn ? 'Saved on this device' : 'Lưu cục bộ trên thiết bị này'}
              </span>
              <span className="text-[10px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                {providerLabels[user.provider]}
                {joinedLabel ? ` · ${isEn ? 'Joined' : 'Tham gia'} ${joinedLabel}` : ''}
              </span>
            </div>
            <p>
              {cloud
                ? isEn
                  ? 'Signing out only clears this device; your recipes and history stay backed up.'
                  : 'Đăng xuất chỉ thoát trên thiết bị này, dữ liệu bếp vẫn được lưu an toàn.'
                : isEn
                  ? 'Stored in this browser. Export a backup anytime in Backup & data before switching devices.'
                  : 'Dữ liệu bếp được lưu trên trình duyệt này. Nên xuất sao lưu định kỳ trong Sao lưu & Dữ liệu.'}
            </p>
          </div>

          {/* Session actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSwitchAccountClick}
              className="px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors flex items-center justify-center disabled:opacity-60"
            >
              {isEn ? 'Switch account' : 'Đổi tài khoản'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs font-bold text-rose-700 dark:text-rose-300 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isEn ? 'Sign out' : 'Đăng xuất'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
