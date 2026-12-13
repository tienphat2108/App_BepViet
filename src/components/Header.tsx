import React, { useEffect, useRef, useState } from 'react';
import {
  UtensilsCrossed,
  Moon,
  Sun,
  Settings as SettingsIcon,
  WifiOff,
  User as UserIcon,
  BookOpen,
  Compass,
  CalendarDays,
  Heart,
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
import { prefersReducedMotion } from '../services/preferences';
import { UserAvatar } from './UserAvatar';
import { AnimatedBottomSheet, AnimatedNavPill } from './ui/MotionPrimitives';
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

  // Thanh nav luôn hiển thị ở mọi khổ màn hình; tự cuộn tab đang chọn vào giữa.
  const navScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const btn = el.querySelector<HTMLElement>(`[data-nav-id="${currentTab}"]`);
    if (!btn) return;
    const target = btn.offsetLeft - (el.clientWidth - btn.clientWidth) / 2;
    el.scrollTo({
      left: Math.max(0, target),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, [currentTab]);

  return (
    <>
    <header className="safe-top sticky top-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 transition-colors">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-16 min-w-0">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <button
              onClick={() => onSelectTab('discover')}
              className="flex items-center gap-2 sm:gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 rounded-xl shrink-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-amber-600 flex items-center justify-center text-white shadow-xs transition-colors group-hover:bg-amber-700">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-base sm:text-xl font-heading font-semibold tracking-tight text-stone-900 dark:text-stone-50 block leading-tight whitespace-nowrap">
                  {t.appName}
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400 hidden sm:block -mt-0.5 font-medium whitespace-nowrap">
                  {language === 'vi' ? 'Bếp ấm cơm ngon' : 'Home Kitchen Companion'}
                </span>
              </div>
            </button>

            {isOffline && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300 rounded-md border border-amber-200 dark:border-amber-800/60">
                <WifiOff className="w-3.5 h-3.5" />
                {t.offlineMode}
              </span>
            )}
          </div>

          {/* Zone 2: Controls & Primary Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick Command Palette Trigger (Ctrl+K) */}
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

            {/* Language Switch */}
            <button
              onClick={onToggleLanguage}
              title={language === 'vi' ? 'Chuyển sang tiếng Anh' : 'Switch to Vietnamese'}
              className="h-9 min-w-9 px-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              <span>{language.toUpperCase()}</span>
            </button>

            {/* Theme Switch */}
            <button
              onClick={onToggleTheme}
              aria-label={isEn ? 'Switch light or dark theme' : 'Đổi giao diện Sáng hoặc Tối'}
              title="Đổi giao diện Sáng / Tối"
              className="w-9 h-9 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg inline-flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Settings */}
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
                {/* Create Recipe Action */}
                <button
                  onClick={onOpenCreateRecipe}
                  className="hidden sm:inline-flex h-11 items-center justify-center gap-1.5 px-3 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200/80 dark:border-amber-800/80 transition-colors"
                >
                  <span>{language === 'vi' ? 'Thêm Món' : 'Post Dish'}</span>
                </button>

                {/* User Profile / Auth Button */}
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
              <div className="flex items-center gap-1.5">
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

        {/* Navigation row: chỉ hiện từ lg trở lên. Trên điện thoại đã có thanh tab
            dưới đáy + ngăn "Thêm" nên bỏ hàng chip này để tránh trùng lặp. */}
        <nav
          aria-label={isEn ? 'Primary navigation' : 'Điều hướng chính'}
          className="relative border-t border-stone-200 dark:border-stone-800 hidden lg:block"
        >
          <div
            ref={navScrollRef}
            className="nav-scroll relative flex items-center gap-1 lg:gap-1.5 overflow-x-auto px-1 lg:px-0 py-2 lg:py-2.5"
          >
            {navItems.map((item) => {
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  data-nav-id={item.id}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
                    isActive
                      ? 'text-white dark:text-stone-900'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100'
                  }`}
                >
                  {isActive && <AnimatedNavPill />}
                  <span className="relative z-10">{item.label}</span>
                  {'badge' in item && item.badge ? (
                    <span className="relative z-10 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </header>

    {/* Mobile Bottom Tab Bar */}
    <nav
      data-mobile-bottom-nav="true"
      aria-label={isEn ? 'Primary sections' : 'Điều hướng chính'}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 dark:border-stone-800 bg-white/98 dark:bg-stone-900/98 backdrop-blur-md safe-bottom"
    >
      <div className="grid grid-cols-5">
        {tabBarItems.map((item) => {
          const isActive = currentTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 py-2 min-h-14 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/40 ${
                isActive
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-amber-600 dark:text-amber-400' : ''}`} />
              <span className="leading-tight text-center line-clamp-2 px-1">{item.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setIsMoreOpen(true)}
          aria-expanded={isMoreOpen}
          aria-haspopup="dialog"
          className={`flex flex-col items-center justify-center gap-1 py-2 min-h-14 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/40 ${
            isMoreActive
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <div className="relative">
            <MoreHorizontal className="w-5 h-5" />
            {unreadMessages > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </div>
          <span className="leading-tight text-center line-clamp-2 px-1">{isEn ? 'More' : 'Thêm'}</span>
        </button>
      </div>
    </nav>

    {/* Mobile "More" Sheet */}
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
          className="p-2 rounded-lg text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 auto-rows-fr gap-2">
        {moreItems.map((item) => {
          const isActive = currentTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                setIsMoreOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`h-full flex flex-col items-center justify-center gap-1.5 p-3 min-h-[76px] rounded-2xl border text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                  : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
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
