import React from 'react';
import {
  BookOpen,
  CalendarDays,
  Compass,
  Globe2,
  GraduationCap,
  Heart,
  Lock,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Ruler,
  ShieldCheck,
  ShoppingCart,
  Trophy,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { Language, User } from '../types';
import { getTranslation } from '../utils/i18n';
import { isAdminRole } from '../utils/roles';
import { BepVietAnimatedMark } from './ui/MotionPrimitives';

interface AppSidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  countryCount: number;
  onOpenWorldAtlas: () => void;
  onOpenHandbook: () => void;
  onOpenAcademy?: () => void;
  authed: boolean;
  user: User;
  isAdmin: boolean;
  unreadMessages?: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  language: Language;
}

interface NavEntry {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
  action?: () => void;
}

/** Thanh điều hướng bên trái dạng danh mục phân nhóm cho màn hình máy tính (lg+). */
export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentTab,
  onSelectTab,
  countryCount,
  onOpenWorldAtlas,
  onOpenHandbook,
  onOpenAcademy,
  authed,
  user,
  isAdmin,
  unreadMessages = 0,
  collapsed,
  onToggleCollapsed,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const hasAdminAccess = isAdmin || isAdminRole(user.role);

  const groups: Array<{ title: string; items: NavEntry[] }> = [
    {
      title: isEn ? 'Kitchen' : 'Bếp nhà',
      items: [
        { id: 'discover', label: t.navDiscover, icon: Compass },
        { id: 'daily-menu', label: t.navDailyMenu, icon: CalendarDays },
        { id: 'shopping', label: t.navShopping, icon: ShoppingCart },
        { id: 'my-recipes', label: isEn ? 'My Recipes' : 'Sổ Tay Công Thức', icon: BookOpen },
      ],
    },
    {
      title: isEn ? 'Wellness & Tools' : 'Sức khỏe & Công cụ',
      items: [
        { id: 'nutrition', label: t.navNutrition, icon: Heart },
        ...(onOpenAcademy
          ? [{ id: 'tool-academy', label: isEn ? 'Cooking Academy' : 'Học viện kỹ năng', icon: GraduationCap, action: onOpenAcademy }]
          : []),
        { id: 'tool-atlas', label: isEn ? `World Atlas (${countryCount})` : `Bản đồ ${countryCount} quốc gia`, icon: Globe2, action: onOpenWorldAtlas },
        { id: 'tool-handbook', label: isEn ? 'Kitchen Handbook' : 'Sổ tay quy đổi', icon: Ruler, action: onOpenHandbook },
      ],
    },
    {
      title: isEn ? 'Community' : 'Cộng đồng',
      items: [
        { id: 'community', label: t.navCommunity, icon: Users },
        { id: 'messages', label: isEn ? 'Messages' : 'Tin Nhắn', icon: MessageCircle, badge: unreadMessages },
        { id: 'challenges', label: t.navChallenges, icon: Trophy },
        { id: 'profile', label: isEn ? 'My Page' : 'Trang Cá Nhân', icon: UserIcon },
        ...(hasAdminAccess
          ? [{ id: 'admin', label: 'Admin', icon: ShieldCheck }]
          : []),
      ],
    },
  ];

  return (
    <aside
      aria-label={isEn ? 'Primary sidebar navigation' : 'Điều hướng thanh bên'}
      className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen border-r border-stone-200/85 dark:border-stone-800/90 bg-[#FAF8F4] dark:bg-[#161412] transition-[width] duration-200 ${
        collapsed ? 'w-[74px]' : 'w-[244px]'
      }`}
    >
      {/* Brand header */}
      <div className={`h-16 px-3.5 border-b border-stone-200/75 dark:border-stone-800/80 flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-2'}`}>
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          className="flex items-center gap-2.5 text-left min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/40 rounded-xl"
        >
          <BepVietAnimatedMark variant="static" className="w-10 h-10 shrink-0" />
          {!collapsed && (
            <div className="min-w-0">
              <span className="block text-base font-heading font-semibold tracking-tight text-stone-900 dark:text-stone-50 leading-tight truncate">
                {t.appName}
              </span>
              <span className="block text-[11px] text-stone-500 dark:text-stone-400 truncate">
                {isEn ? 'Home Kitchen Studio' : 'Bếp ấm cơm ngon'}
              </span>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={isEn ? 'Collapse sidebar' : 'Thu gọn thanh bên'}
            title={isEn ? 'Collapse sidebar' : 'Thu gọn thanh bên'}
            className="w-8 h-8 rounded-lg text-stone-500 hover:bg-stone-200/60 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Grouped navigation */}
      <nav
        aria-label={isEn ? 'Primary navigation' : 'Điều hướng chính'}
        className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
      >
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-400 dark:text-stone-500">
                {group.title}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = !item.action && currentTab === item.id;
              const isGuestLocked = !authed && item.id !== 'discover' && item.id !== 'community';
              return (
                <button
                  key={item.id}
                  type="button"
                  data-nav-id={item.id}
                  data-guest-locked={isGuestLocked ? 'true' : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={() => {
                    if (item.action) {
                      item.action();
                    } else {
                      onSelectTab(item.id);
                    }
                  }}
                  className={`w-full flex items-center ${collapsed ? 'justify-center px-0' : 'justify-between px-3'} h-10 rounded-xl text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/40 ${
                    isActive
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold'
                      : isGuestLocked
                        ? 'text-stone-500 dark:text-stone-500 hover:bg-stone-200/55 dark:hover:bg-stone-800/80 hover:text-stone-800 dark:hover:text-stone-200'
                        : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/55 dark:hover:bg-stone-800/80 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.1 : 1.75} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && isGuestLocked ? (
                    <Lock className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 shrink-0" aria-hidden="true" />
                  ) : !collapsed && item.badge ? (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Expand button when collapsed */}
      {collapsed && (
        <div className="p-2.5 border-t border-stone-200/75 dark:border-stone-800/80 flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={isEn ? 'Expand sidebar' : 'Mở rộng thanh bên'}
            title={isEn ? 'Expand sidebar' : 'Mở rộng thanh bên'}
            className="w-10 h-10 rounded-xl text-stone-500 hover:bg-stone-200/60 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}
    </aside>
  );
};
