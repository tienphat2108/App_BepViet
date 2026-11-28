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
  Trophy,
  ShieldCheck,
  Plus,
  MoreHorizontal,
  X,
  LogIn,
  UserPlus
} from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import { User, Language, ThemeMode } from '../types';
import { getTranslation } from '../utils/i18n';
import { prefersReducedMotion } from '../services/preferences';
import { UserAvatar } from './UserAvatar';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  user: User;
  authed: boolean;
  onOpenAuth: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenSettings: () => void;
  onOpenCreateRecipe: () => void;
  isAdmin: boolean;
  isOffline: boolean;
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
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
  onOpenCreateRecipe,
  isAdmin,
  isOffline,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  useModalA11y(isMoreOpen, () => setIsMoreOpen(false));

  const isSuperAdmin = user.role === 'super_admin';
  const isAdminSmall = user.role === 'admin';
  const hasAdminAccess = isSuperAdmin || isAdminSmall;

  const navItems = [
    { id: 'discover', label: t.navDiscover, short: isEn ? 'Explore' : 'Khám Phá', icon: Compass },
    { id: 'my-recipes', label: isEn ? 'My Recipes' : 'Sổ Tay Công Thức', short: isEn ? 'Vault' : 'Sổ Tay', icon: BookOpen },
    { id: 'daily-menu', label: t.navDailyMenu, short: isEn ? 'Menus' : 'Thực Đơn', icon: CalendarDays },
    { id: 'nutrition', label: t.navNutrition, short: isEn ? 'Health' : 'Dinh Dưỡng', icon: Heart },
    { id: 'shopping', label: t.navShopping, short: isEn ? 'Market' : 'Đi Chợ', icon: ShoppingCart },
    { id: 'community', label: t.navCommunity, short: isEn ? 'Community' : 'Cộng Đồng', icon: Users },
    { id: 'profile', label: isEn ? 'My Page' : 'Trang Cá Nhân', short: isEn ? 'My Page' : 'Cá Nhân', icon: UserIcon },
    { id: 'challenges', label: t.navChallenges, short: isEn ? 'Ranks' : 'Thử Thách', icon: Trophy },
    ...(hasAdminAccess ? [{
      id: 'admin',
      label: isSuperAdmin
        ? (isEn ? 'Super Admin' : 'Super Admin')
        : (isEn ? 'Admin Console' : 'Admin Nhỏ'),
      short: 'Admin',
      icon: ShieldCheck,
    }] : []),
  ];

  // Four destinations live in the bottom bar; the rest collapse into the
  // "More" sheet so every tab stays reachable without a scrolling chip row.
  // Labels are shortened because each column is only ~1/5 of a phone screen.
  const tabBarItems = [
    { id: 'discover', label: isEn ? 'Explore' : 'Khám Phá', icon: Compass },
    { id: 'my-recipes', label: isEn ? 'Vault' : 'Sổ Tay', icon: BookOpen },
    { id: 'daily-menu', label: isEn ? 'Menus' : 'Thực Đơn', icon: CalendarDays },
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
    <header className="safe-top sticky top-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 transition-colors animate-in slide-in-from-top-2 duration-300">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 sm:gap-4 h-16 min-w-0">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={() => onSelectTab('discover')}
              className="flex items-center gap-2 sm:gap-2.5 text-left group focus:outline-none min-w-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-gradient-to-tr from-amber-600 to-orange-500 flex items-center justify-center text-white shadow-sm shadow-amber-500/20 group-hover:scale-105 transition-transform">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-lg sm:text-xl font-bold tracking-tight text-stone-900 dark:text-stone-50 block leading-tight font-sans truncate">
                  {t.appName}
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400 hidden sm:block -mt-0.5 font-medium truncate">
                  {language === 'vi' ? 'Bếp ấm cơm ngon' : 'Smart Culinary Hub'}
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
            {/* Language Switch */}
            <button
              onClick={onToggleLanguage}
              title={language === 'vi' ? 'Chuyển sang tiếng Anh' : 'Switch to Vietnamese'}
              className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
            >
              <span>{language.toUpperCase()}</span>
            </button>

            {/* Theme Switch */}
            <button
              onClick={onToggleTheme}
              aria-label={isEn ? 'Switch light or dark theme' : 'Đổi giao diện Sáng hoặc Tối'}
              title="Đổi giao diện Sáng / Tối"
              className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Admin Console Access (Only visible when user has authenticated as Super Admin or Admin Nhỏ) */}
            {hasAdminAccess && (
              <button
                onClick={() => onSelectTab('admin')}
                title={isEn ? 'Admin Console' : (isSuperAdmin ? 'Trang Super Admin' : 'Trang Admin Nhỏ')}
                className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all ${
                  currentTab === 'admin'
                    ? 'ring-2 ring-rose-400 text-white'
                    : ''
                } ${
                  isSuperAdmin 
                    ? 'bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
              >
                <span>
                  {isSuperAdmin ? 'Super Admin' : (isEn ? 'Admin' : 'Admin Nhỏ')}
                </span>
              </button>
            )}

            {/* Settings */}
            <button
              onClick={onOpenSettings}
              aria-label={t.settings}
              title={t.settings}
              className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition-colors"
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
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                      {user.streakDays} {t.days} · Lvl {user.level}
                    </span>
                  </div>
                  <UserAvatar
                    name={user.name}
                    avatar={user.avatar}
                    seed={user.avatarSeed || user.id}
                    className="w-8 h-8 rounded-full ring-2 ring-amber-500/30"
                  />
                </button>
              </>
            ) : (
              /* Góc đăng nhập của khách: hai nút Đăng nhập / Đăng ký */
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onOpenLogin}
                  className="h-11 px-2.5 sm:px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-white/70 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors inline-flex items-center gap-1.5"
                >
                  <LogIn className="w-4 h-4 hidden sm:block" />
                  <span>{isEn ? 'Sign in' : 'Đăng nhập'}</span>
                </button>
                <button
                  onClick={onOpenRegister}
                  className="h-11 px-2.5 sm:px-3 rounded-lg bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-700 hover:to-orange-600 text-white text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4 hidden sm:block" />
                  <span>{isEn ? 'Register' : 'Đăng ký'}</span>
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
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  data-nav-id={item.id}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 lg:px-3.5 lg:py-2 lg:text-sm ${
                    isActive
                      ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300/60 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800/60 shadow-xs lg:font-semibold'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100'
                  }`}
                >
                  <Icon className="w-4 h-4 lg:hidden" />
                  <span className="lg:hidden">{item.short}</span>
                  <span className="hidden lg:inline">{item.label}</span>
                </button>
              );
            })}
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-white to-transparent dark:from-stone-900 lg:hidden" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-white to-transparent dark:from-stone-900 lg:hidden" />
        </nav>
      </div>
    </header>

    {/* Mobile Bottom Tab Bar */}
    <nav
      aria-label={isEn ? 'Primary sections' : 'Điều hướng chính'}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 dark:border-stone-800 bg-white/98 dark:bg-stone-900/98 backdrop-blur-md safe-bottom animate-in slide-in-from-bottom-3 duration-300"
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
              className={`flex flex-col items-center justify-center gap-1 py-2 min-h-14 text-[11px] font-medium transition-colors ${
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
          className={`flex flex-col items-center justify-center gap-1 py-2 min-h-14 text-[11px] font-medium transition-colors ${
            isMoreActive
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="leading-none">{isEn ? 'More' : 'Thêm'}</span>
        </button>
      </div>
    </nav>

    {/* Mobile "More" Sheet */}
    {isMoreOpen && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'More sections' : 'Thêm mục khác'}
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsMoreOpen(false);
        }}
        className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end scrim-in"
      >
        <div className="w-full bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 rounded-t-3xl shadow-2xl p-3 safe-bottom sheet-in">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-sm font-bold text-stone-900 dark:text-stone-50">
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
          <div className="grid grid-cols-3 gap-2">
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
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 min-h-[72px] rounded-2xl border text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                      : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-center leading-tight line-clamp-2">{item.label}</span>
                </button>
              );
            })}
            <button
              onClick={() => {
                onOpenCreateRecipe();
                setIsMoreOpen(false);
              }}
              className="flex flex-col items-center justify-center gap-1.5 p-3 min-h-[72px] rounded-2xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/40"
            >
              <Plus className="w-5 h-5" />
              <span className="text-center leading-tight">{isEn ? 'Post Dish' : 'Thêm Món'}</span>
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};
