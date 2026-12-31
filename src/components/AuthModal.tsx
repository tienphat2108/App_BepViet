import React, { useEffect, useState } from 'react';
import {
  X,
  Loader2,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import { User, Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  cloudSignOut,
  cloudErrorMessage,
  getCloudStatus,
  getPendingSyncKeys,
  isCloudConfigured,
  subscribeCloudStatus,
  SYNC_KEYS,
  type CloudStatus,
  type SyncKey,
} from '../services/cloudSync';
import { computeUserLevel, XP_PER_LEVEL } from '../utils/gamificationSync';
import { EditableAvatar } from './UserAvatar';
import { OrganicWaveBackdrop } from './ui/MotionPrimitives';

const SYNC_KEY_LABELS: Record<SyncKey, { vi: string; en: string }> = {
  [SYNC_KEYS.profile]: { vi: 'Hồ sơ', en: 'Profile' },
  [SYNC_KEYS.customRecipes]: { vi: 'Công thức tự tạo', en: 'Custom recipes' },
  [SYNC_KEYS.worldRecipes]: { vi: 'Món hằng ngày', en: 'Daily dishes' },
  [SYNC_KEYS.downloadedRecipes]: { vi: 'Món tải ngoại tuyến', en: 'Offline recipes' },
  [SYNC_KEYS.mealPlan]: { vi: 'Thực đơn ngày', en: 'Daily menu' },
  [SYNC_KEYS.weeklyMealPlan]: { vi: 'Thực đơn tuần', en: 'Weekly menu' },
  [SYNC_KEYS.shoppingList]: { vi: 'Đi chợ', en: 'Shopping list' },
  [SYNC_KEYS.pantry]: { vi: 'Tủ lạnh', en: 'Pantry' },
  [SYNC_KEYS.reminders]: { vi: 'Nhắc giờ', en: 'Reminders' },
  [SYNC_KEYS.foodLog]: { vi: 'Nhật ký calo', en: 'Calorie log' },
  [SYNC_KEYS.wellnessLog]: { vi: 'Sức khỏe & nước', en: 'Wellness log' },
  [SYNC_KEYS.prefs]: { vi: 'Tùy chọn', en: 'Preferences' },
  [SYNC_KEYS.kitchenFinance]: { vi: 'Chi tiêu bếp', en: 'Kitchen budget' },
  [SYNC_KEYS.familyKitchen]: { vi: 'Bếp gia đình', en: 'Family kitchen' },
  [SYNC_KEYS.quickMeals]: { vi: 'Bữa ăn nhanh', en: 'Quick meals' },
};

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
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>(() => getCloudStatus());
  const [pendingSignOut, setPendingSignOut] = useState<{
    action: 'sign-out' | 'switch';
    keys: SyncKey[];
  } | null>(null);
  const isGuestSession = user.provider === 'guest';

  useEffect(() => {
    if (!cloud) return;
    return subscribeCloudStatus(setCloudStatus);
  }, [cloud]);

  const currentPendingKeys = React.useMemo(
    () => (cloud ? getPendingSyncKeys() : []),
    [cloud, cloudStatus],
  );
  const hasSyncAttention = cloud && (Boolean(cloudStatus.error) || currentPendingKeys.length > 0);
  const connected = cloud && cloudStatus.signedIn;
  const formatSyncKeyList = (keys: SyncKey[]) =>
    keys.map((k) => SYNC_KEY_LABELS[k]?.[isEn ? 'en' : 'vi'] ?? k).join(', ');

  useModalA11y(true, () => { if (!busy) onClose(); });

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

  const runSessionExit = async (action: 'sign-out' | 'switch', force = false) => {
    if (!cloud) {
      const { unsubscribeWebPush } = await import('../services/webPush');
      await unsubscribeWebPush().catch(() => undefined);
      if (action === 'switch') {
        onClose();
        onSwitchAccount();
      } else {
        onSignOut();
      }
      return;
    }
    setBusy(true);
    try {
      const result = await cloudSignOut({ force, expectedOwnerId: user.id });
      if (!result.signedOut) {
        setPendingSignOut({ action, keys: result.pendingKeys });
        return;
      }
      setPendingSignOut(null);
      if (action === 'switch') {
        onClose();
        onSwitchAccount();
      } else {
        onSignOut();
      }
    } catch {
      setPendingSignOut({ action, keys: [] });
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchAccountClick = () => {
    void runSessionExit('switch', false);
  };

  const handleSignOut = () => {
    void runSessionExit('sign-out', false);
  };

  return (
    <div
      onClick={(e) => {
        if (!busy && e.target === e.currentTarget) onClose();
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
        {/* Header with harmonized Bếp Việt terracotta organic wave (Light & Dark aware) */}
        <div className="relative overflow-hidden px-4 sm:px-5 pt-4 pb-8 flex items-start justify-between gap-3 text-stone-900 dark:text-white transition-colors duration-500">
          <OrganicWaveBackdrop variant="account" bottomCut="card" />
          <div className="relative z-10 min-w-0 duet-title-wipe">
            <h2 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-white leading-tight truncate">
              {isEn ? 'Your account' : 'Tài khoản của bạn'}
            </h2>
            <span className="text-xs text-stone-700 dark:text-white/85 block truncate">
              {isEn ? 'Session, profile & quick shortcuts' : 'Phiên đăng nhập, hồ sơ & lối tắt'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={isEn ? 'Close account modal' : 'Đóng cửa sổ tài khoản'}
            className="relative z-10 min-w-11 min-h-11 flex items-center justify-center shrink-0 text-stone-700 dark:text-white/85 hover:text-stone-900 dark:hover:text-white rounded-full bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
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
              hasSyncAttention
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 text-amber-950 dark:text-amber-200'
                : connected
                  ? 'border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200'
                  : 'border-stone-200 dark:border-stone-700/80 bg-stone-50/90 dark:bg-stone-800/50 text-stone-600 dark:text-stone-300'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5 font-bold text-stone-800 dark:text-stone-100">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    connected && !hasSyncAttention ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {hasSyncAttention
                  ? isEn
                    ? currentPendingKeys.length > 0
                      ? `${currentPendingKeys.length} unsynced change${currentPendingKeys.length > 1 ? 's' : ''}`
                      : 'Cloud sync error'
                    : currentPendingKeys.length > 0
                      ? `Còn ${currentPendingKeys.length} mục chưa đồng bộ`
                      : 'Đồng bộ đám mây đang gặp lỗi'
                  : connected
                    ? cloudStatus.syncing
                      ? isEn ? 'Syncing' : 'Đang đồng bộ đám mây'
                      : isEn ? 'Cloud connected' : 'Đã kết nối đám mây'
                    : isEn ? 'Saved on this device' : 'Lưu cục bộ trên thiết bị này'}
              </span>
              <span className="text-[10px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                {providerLabels[user.provider]}
                {joinedLabel ? ` · ${isEn ? 'Joined' : 'Tham gia'} ${joinedLabel}` : ''}
              </span>
            </div>
            <p>
              {cloudStatus.error && !currentPendingKeys.length
                ? cloudErrorMessage(cloudStatus.error, language)
                : currentPendingKeys.length
                ? isEn
                  ? `Pending: ${formatSyncKeyList(currentPendingKeys)}. Keep this session open until synced.`
                  : `Chưa gửi lên mây: ${formatSyncKeyList(currentPendingKeys)}. Hãy giữ phiên đến khi đồng bộ xong.`
                : connected
                  ? isEn
                    ? 'Signing out clears local copies of synced data on this device.'
                    : 'Đăng xuất sẽ xóa bản sao dữ liệu đồng bộ trên thiết bị này.'
                  : isEn
                    ? 'Stored in this browser. Export a backup anytime in Backup & data before switching devices.'
                    : 'Dữ liệu bếp được lưu trên trình duyệt này. Nên xuất sao lưu định kỳ trong Sao lưu & Dữ liệu.'}
            </p>
          </div>

          {/* Cảnh báo bảo vệ dữ liệu chưa đồng bộ trước khi đăng xuất / đổi tài khoản */}
          {pendingSignOut && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/45 text-rose-950 dark:text-rose-100 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed space-y-1">
                  <p className="font-bold">
                    {pendingSignOut.keys.length === 0
                      ? isEn ? 'Could not finish signing out' : 'Chưa thể hoàn tất đăng xuất'
                      : isEn
                        ? `Unsynced data groups: ${pendingSignOut.keys.length}`
                        : `Còn ${pendingSignOut.keys.length} nhóm dữ liệu chưa đồng bộ`}
                  </p>
                  <p className="text-[11px] text-rose-900/90 dark:text-rose-200">
                    {pendingSignOut.keys.length > 0
                      ? isEn
                        ? `Unsynced: ${formatSyncKeyList(pendingSignOut.keys)}. Discarding will clear this device so accounts stay isolated.`
                        : `Chưa đồng bộ: ${formatSyncKeyList(pendingSignOut.keys)}. Nếu vẫn thoát, thay đổi trên máy này sẽ bị xóa để cách ly dữ liệu giữa các tài khoản.`
                      : isEn
                        ? 'Check your connection and the active account before trying again.'
                        : 'Hãy kiểm tra kết nối và tài khoản đang dùng trước khi thử lại.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runSessionExit(pendingSignOut.action, false)}
                  className="min-h-[44px] w-full px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isEn ? 'Retry sync' : 'Thử đồng bộ lại'}</span>
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPendingSignOut(null)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-bold text-stone-800 dark:text-stone-100 transition-colors disabled:opacity-60"
                  >
                    {isEn ? 'Stay signed in' : 'Ở lại tài khoản này'}
                  </button>
                  {pendingSignOut.keys.length > 0 && <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runSessionExit(pendingSignOut.action, true)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors disabled:opacity-60"
                  >
                    {pendingSignOut.action === 'switch'
                      ? isEn ? 'Discard & switch account' : 'Vẫn đổi tài khoản & bỏ thay đổi'
                      : isEn ? 'Discard & sign out' : 'Vẫn thoát & bỏ thay đổi'}
                  </button>}
                </div>
              </div>
            </div>
          )}

          {/* Session actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSwitchAccountClick}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors flex items-center justify-center disabled:opacity-60"
            >
              {isEn ? 'Switch account' : 'Đổi tài khoản'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs font-bold text-rose-700 dark:text-rose-300 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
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
