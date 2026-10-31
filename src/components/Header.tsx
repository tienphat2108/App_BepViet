import React from 'react';
import { 
  UtensilsCrossed, 
  Moon, 
  Sun, 
  Globe, 
  Settings as SettingsIcon, 
  WifiOff, 
  User as UserIcon,
  Plus,
  ShieldCheck,
  BookOpen,
  Crown
} from 'lucide-react';
import { User, Language, ThemeMode } from '../types';
import { getTranslation } from '../utils/i18n';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  user: User;
  onOpenAuth: () => void;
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
  onOpenAuth,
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

  const isSuperAdmin = user.role === 'super_admin';
  const isAdminSmall = user.role === 'admin';
  const hasAdminAccess = isSuperAdmin || isAdminSmall;

  const navItems = [
    { id: 'discover', label: t.navDiscover },
    { id: 'my-recipes', label: isEn ? 'My Recipes' : 'Sổ Tay Công Thức' },
    { id: 'daily-menu', label: t.navDailyMenu },
    { id: 'nutrition', label: t.navNutrition },
    { id: 'shopping', label: t.navShopping },
    { id: 'community', label: t.navCommunity },
    { id: 'challenges', label: t.navChallenges },
    ...(hasAdminAccess ? [{ 
      id: 'admin', 
      label: isSuperAdmin 
        ? (isEn ? 'Super Admin' : 'Super Admin') 
        : (isEn ? 'Admin Console' : 'Admin Nhỏ') 
    }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-6 h-16">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button 
              onClick={() => onSelectTab('discover')} 
              className="flex items-center gap-2.5 text-left group focus:outline-none"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-orange-500 flex items-center justify-center text-white shadow-sm shadow-amber-500/20 group-hover:scale-105 transition-transform">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-50 block leading-tight font-sans">
                  {t.appName}
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400 block -mt-0.5 font-medium">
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

          {/* Zone 2: Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7">
            {navItems.map((item) => {
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`relative text-sm font-medium transition-colors whitespace-nowrap py-1 ${
                    isActive
                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-600 dark:bg-amber-400 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Controls & Primary Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Language Switch */}
            <button
              onClick={onToggleLanguage}
              title={language === 'vi' ? 'Chuyển sang tiếng Anh' : 'Switch to Vietnamese'}
              className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
            >
              <Globe className="w-4 h-4" />
              <span>{language.toUpperCase()}</span>
            </button>

            {/* Theme Switch */}
            <button
              onClick={onToggleTheme}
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
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all ${
                  currentTab === 'admin'
                    ? 'ring-2 ring-rose-400 text-white'
                    : ''
                } ${
                  isSuperAdmin 
                    ? 'bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
              >
                {isSuperAdmin ? <Crown className="w-3.5 h-3.5 text-amber-200" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">
                  {isSuperAdmin ? 'Super Admin' : (isEn ? 'Admin' : 'Admin Nhỏ')}
                </span>
              </button>
            )}

            {/* My Recipe Vault Quick Access */}
            <button
              onClick={() => onSelectTab('my-recipes')}
              title={isEn ? 'My Recipe Vault' : 'Sổ Tay Công Thức Của Tôi'}
              className={`p-2 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold ${
                currentTab === 'my-recipes'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="hidden xl:inline">{isEn ? 'Vault' : 'Sổ Tay'}</span>
            </button>

            {/* Settings */}
            <button
              onClick={onOpenSettings}
              title={t.settings}
              className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition-colors"
            >
              <SettingsIcon className="w-4 h-4" />
            </button>

            {/* Create Recipe Action */}
            <button
              onClick={onOpenCreateRecipe}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200/80 dark:border-amber-800/80 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'vi' ? 'Thêm Món' : 'Post Dish'}</span>
            </button>

            {/* User Profile / Auth Button */}
            <button
              onClick={onOpenAuth}
              className="flex items-center gap-2 p-1 pl-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700/80 rounded-lg transition-colors"
            >
              <div className="text-right hidden md:block">
                <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block truncate max-w-[120px] leading-tight">
                  {user.name}
                </span>
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                  {user.streakDays} {t.days} · Lvl {user.level}
                </span>
              </div>
              <img
                src={user.avatar}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-500/30"
              />
            </button>
          </div>
        </div>

        {/* Mobile Sub-Navigation Bar */}
        <div className="lg:hidden flex items-center gap-2 overflow-x-auto py-2.5 border-t border-stone-200 dark:border-stone-800 custom-scrollbar text-xs">
          {navItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap font-medium transition-colors ${
                  isActive
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
