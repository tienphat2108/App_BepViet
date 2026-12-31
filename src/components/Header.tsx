import React, { useState } from 'react';
import {
  ChefHat,
  Moon,
  Sun,
  Settings as SettingsIcon,
  WifiOff,
  User as UserIcon,
  BookOpen,
  Compass,
  CalendarDays,
  GraduationCap,
  Heart,
  Lock,
  ShoppingCart,
  Users,
  MessageCircle,
  Trophy,
  ShieldCheck,
  Plus,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import { User, Language, ThemeMode } from '../types';
import { getTranslation } from '../utils/i18n';
import { UserAvatar } from './UserAvatar';
import { AnimatedBottomSheet, BepVietAnimatedMark } from './ui/MotionPrimitives';
import { isAdminRole } from '../utils/roles';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  user: User;
  authed: boolean;
  onOpenAuth: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette?: () => void;
  onOpenAcademy?: () => void;
  onOpenAssistant: () => void;
  onOpenCreateRecipe: () => void;
  isAdmin: boolean;
  isOffline: boolean;
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  unreadMessages?: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  user,
  authed,
  onOpenAuth,
  onOpenLogin,
  onOpenRegister,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenAcademy,
  onOpenAssistant,
  onOpenCreateRecipe,
  isAdmin,
  isOffline,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  unreadMessages = 0,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  useModalA11y(isMoreOpen, () => setIsMoreOpen(false));

  const hasAdminAccess = isAdmin || isAdminRole(user.role);

  const navItems = [
    { id: 'discover', label: t.navDiscover, short: isEn ? 'Explore' : 'Khám Phá', icon: Compass },
    { id: 'my-recipes', label: isEn ? 'My Recipes' : 'Sổ Tay Công Thức', short: isEn ? 'Vault' : 'Sổ Tay', icon: BookOpen },
    { id: 'daily-menu', label: t.navDailyMenu, short: isEn ? 'Menus' : 'Thực Đơn', icon: CalendarDays },
    { id: 'nutrition', label: t.navNutrition, short: isEn ? 'Health' : 'Dinh Dưỡng', icon: Heart },
    { id: 'shopping', label: t.navShopping, short: isEn ? 'Market' : 'Đi Chợ', icon: ShoppingCart },
    { id: 'community', label: t.navCommunity, short: isEn ? 'Community' : 'Cộng Đồng', icon: Users },
    { id: 'messages', label: isEn ? 'Messages' : 'Tin Nhắn', short: isEn ? 'Chat' : 'Tin Nhắn', icon: MessageCircle, badge: unreadMessages },
    { id: 'profile', label: isEn ? 'My Page' : 'Trang Cá Nhân', short: isEn ? 'My Page' : 'Cá Nhân', icon: UserIcon },
    { id: 'challenges', label: t.navChallenges, short: isEn ? 'Ranks' : 'Thử Thách', icon: Trophy },
    ...(hasAdminAccess ? [{
      id: 'admin',
      label: 'Admin',
      short: 'Admin',
      icon: ShieldCheck,
    }] : []),
  ];

  // Four destinations live in the bottom bar; the rest collapse into the
  // "More" sheet so every tab stays reachable without a scrolling chip row.
  // Labels are shortened because each column is only ~1/5 of a phone screen.
  const tabBarItems = [
    { id: 'discover', label: isEn ? 'Explore' : 'Khám Phá', icon: Compass },
    { id: 'daily-menu', label: isEn ? 'Menus' : 'Thực Đơn', icon: CalendarDays },
    { id: 'shopping', label: isEn ? 'Market' : 'Đi Chợ', icon: ShoppingCart },
    { id: 'nutrition', label: isEn ? 'Health' : 'Dinh Dưỡng', icon: Heart },
  ];

  const moreItems = navItems.filter((item) => !tabBarItems.some((tab) => tab.id === item.id));
  const isMoreActive = moreItems.some((item) => item.id === currentTab);
  const currentNavLabel =
    currentTab === 'community'
      ? t.communityTitle
      : navItems.find((item) => item.id === currentTab)?.label || t.appName;

  return (
    <>
    <header className="safe-top sticky top-0 z-40 bg-[#FAF8F4]/95 dark:bg-[#161412]/95 backdrop-blur-md border-b border-stone-200/80 dark:border-stone-800/90 transition-colors">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 max-[359px]:px-1 sm:px-6 lg:px-8 max-lg:[&_button]:min-h-[44px] max-lg:[&_button]:min-w-[44px]">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-14 sm:h-16 min-w-0">
          {/* Trên màn hình lớn, logo đã có ở thanh bên. */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 max-lg:overflow-hidden lg:shrink-0">
            <button
              onClick={() => onSelectTab('discover')}
              aria-label={t.appName}
              className="lg:hidden flex items-center justify-center gap-2 sm:gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 rounded-xl shrink-0"
            >
              <BepVietAnimatedMark
                variant="static"
                className="w-10 h-10 shrink-0 transition-transform group-hover:scale-[1.03]"
              />
              <div className="min-w-0 hidden min-[420px]:block">
                <span className="block text-base sm:text-lg font-heading font-semibold tracking-tight text-stone-900 dark:text-stone-50 leading-tight whitespace-nowrap">
                  {t.appName}
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400 hidden sm:block -mt-0.5 font-medium whitespace-nowrap">
                  {language === 'vi' ? 'Bếp ấm cơm ngon' : 'Home Kitchen Companion'}
                </span>
              </div>
            </button>

            <span className="hidden lg:block text-xl font-sans not-italic font-bold text-stone-900 dark:text-stone-50 tracking-tight truncate">
              {currentNavLabel}
            </span>

            {isOffline && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300 rounded-md border border-amber-200 dark:border-amber-800/60">
                <WifiOff className="w-3.5 h-3.5" />
                {t.offlineMode}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 max-[359px]:gap-0 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAssistant}
              aria-label={isEn ? 'Open Bếp Việt Assistant' : 'Mở Trợ lý Bếp Việt'}
              className="sm:hidden w-9 h-9 rounded-xl bg-amber-600 text-white inline-flex items-center justify-center"
            >
              <ChefHat className="w-5 h-5" />
            </button>
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title={isEn ? 'Quick search & commands (Ctrl+K)' : 'Tìm nhanh & điều hướng (Ctrl+K)'}
                className="hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-medium text-stone-600 dark:text-stone-300 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
              >
                <span>{isEn ? 'Quick search' : 'Tìm nhanh'}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[10px] font-semibold text-stone-500 dark:text-stone-400">
                  Ctrl K
                </kbd>
              </button>
            )}

            <button
              onClick={onToggleLanguage}
              title={language === 'vi' ? 'Chuyển sang tiếng Anh' : 'Switch to Vietnamese'}
              className="h-9 min-w-9 px-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              <span>{language.toUpperCase()}</span>
            </button>

            <button
              onClick={onToggleTheme}
              aria-label={isEn ? 'Switch light or dark theme' : 'Đổi giao diện Sáng hoặc Tối'}
              title={isEn ? 'Switch light / dark theme' : 'Đổi giao diện Sáng / Tối'}
              className="w-9 h-9 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg inline-flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={onOpenSettings}
              aria-label={t.settings}
              title={t.settings}
              className="w-9 h-9 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg inline-flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              <SettingsIcon className="w-4 h-4" />
            </button>

            {authed ? (
              <>
                <button
                  onClick={onOpenCreateRecipe}
                  className="hidden sm:inline-flex h-11 items-center justify-center gap-1.5 px-3 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200/80 dark:border-amber-800/80 transition-colors"
                >
                  <span>{language === 'vi' ? 'Thêm Món' : 'Post Dish'}</span>
                </button>

                <button
                  onClick={onOpenAuth}
                  className="flex h-11 items-center justify-center gap-2 p-1 md:pl-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700/80 rounded-lg transition-colors"
                >
                  <div className="text-right hidden md:block min-w-0">
                    <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block truncate max-w-[120px] leading-tight">
                      {user.name}
                    </span>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium tabular-nums">
                      {user.xpPoints.toLocaleString()} XP · Lvl {user.level}
                    </span>
                  </div>
                  <UserAvatar
                    name={user.name}
                    avatar={user.avatar}
                    seed={user.avatarSeed || user.id}
                    isAdmin={hasAdminAccess}
                    className="w-8 h-8 rounded-full ring-2 ring-amber-500/30"
                  />
                </button>
              </>
            ) : (
              /* Góc đăng nhập của khách: hai nút Đăng nhập / Đăng ký */
              <div className="flex items-center gap-1.5 max-[359px]:[&_button]:px-1">
                <button
                  onClick={onOpenLogin}
                  className="h-9 sm:h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-200 transition-colors whitespace-nowrap"
                >
                  {isEn ? 'Sign in' : 'Đăng nhập'}
                </button>
                <button
                  onClick={onOpenRegister}
                  className="hidden sm:inline-flex h-10 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold shadow-xs transition-colors items-center whitespace-nowrap"
                >
                  {isEn ? 'Register' : 'Đăng ký'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>

    <nav
      data-mobile-bottom-nav="true"
      aria-label={isEn ? 'Primary sections' : 'Điều hướng chính'}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 dark:border-stone-800 bg-white/98 dark:bg-stone-900/98 backdrop-blur-md safe-bottom"
    >
      <div className="grid grid-cols-5 items-stretch h-14 w-full">
        {tabBarItems.map((item) => {
          const isActive = currentTab === item.id;
          const isGuestLocked = !authed && item.id !== 'discover' && item.id !== 'community';
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              data-guest-locked={isGuestLocked ? 'true' : undefined}
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 h-full w-full px-1 text-xs font-medium leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/40 ${
                isActive
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              <span className="relative inline-flex items-center justify-center w-5 h-5 shrink-0">
                <Icon className={`w-5 h-5 ${isActive ? 'text-amber-600 dark:text-amber-400' : ''}`} />
                {isGuestLocked && (
                  <Lock className="w-2.5 h-2.5 absolute -top-0.5 -right-1.5 text-stone-400 dark:text-stone-500" aria-hidden="true" />
                )}
              </span>
              <span className="leading-none text-center truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setIsMoreOpen(true)}
          aria-expanded={isMoreOpen}
          aria-haspopup="dialog"
          className={`flex flex-col items-center justify-center gap-1 h-full w-full px-1 text-xs font-medium leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/40 ${
            isMoreActive
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-600 dark:text-stone-300 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <span className="relative inline-flex items-center justify-center w-5 h-5 shrink-0">
            <MoreHorizontal className="w-5 h-5" />
            {unreadMessages > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </span>
          <span className="leading-none text-center truncate max-w-full">{isEn ? 'More' : 'Thêm'}</span>
        </button>
      </div>
    </nav>

    <AnimatedBottomSheet
      open={isMoreOpen}
      onClose={() => setIsMoreOpen(false)}
      ariaLabel={isEn ? 'More sections' : 'Thêm mục khác'}
    >
      <div className="flex items-center justify-between px-2 pb-2">
        <span className="text-sm font-semibold text-stone-900 dark:text-stone-50">
          {isEn ? 'More' : 'Thêm mục khác'}
        </span>
        <button
          onClick={() => setIsMoreOpen(false)}
          aria-label={isEn ? 'Close' : 'Đóng'}
          className="size-11 grid place-items-center rounded-lg text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 auto-rows-fr gap-2">
        {moreItems.map((item) => {
          const isActive = currentTab === item.id;
          const isGuestLocked = !authed && item.id !== 'discover' && item.id !== 'community';
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              data-guest-locked={isGuestLocked ? 'true' : undefined}
              onClick={() => {
                onSelectTab(item.id);
                setIsMoreOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-full flex flex-col items-center justify-center gap-1.5 p-3 min-h-[76px] rounded-2xl border text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                  : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              {isGuestLocked && (
                <Lock className="w-3 h-3 absolute top-2 right-2 text-stone-400 dark:text-stone-500" aria-hidden="true" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5 shrink-0" />
                {'badge' in item && item.badge ? (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </div>
              <span className="text-center leading-tight line-clamp-2">{item.label}</span>
            </button>
          );
        })}
        {onOpenAcademy && (
          <button
            type="button"
            data-guest-locked={!authed ? 'true' : undefined}
            onClick={() => {
              onOpenAcademy();
              setIsMoreOpen(false);
            }}
            className="relative h-full flex flex-col items-center justify-center gap-1.5 p-3 min-h-[76px] rounded-2xl border bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300 transition-colors hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            {!authed && (
              <Lock className="w-3 h-3 absolute top-2 right-2 text-stone-400 dark:text-stone-500" aria-hidden="true" />
            )}
            <GraduationCap className="w-5 h-5 shrink-0" />
            <span className="text-center leading-tight line-clamp-2">
              {isEn ? 'Cooking Academy' : 'Học viện kỹ năng'}
            </span>
          </button>
        )}
        <button
          onClick={() => {
            onOpenCreateRecipe();
            setIsMoreOpen(false);
          }}
          className="h-full flex flex-col items-center justify-center gap-1.5 p-3 min-h-[76px] rounded-2xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/40"
        >
          <Plus className="w-5 h-5 shrink-0" />
          <span className="text-center leading-tight">{isEn ? 'Post Dish' : 'Thêm Món'}</span>
        </button>
      </div>
    </AnimatedBottomSheet>
    </>
  );
};
