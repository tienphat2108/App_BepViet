import React from 'react';
import type { Language } from '../types';
import { getTranslation } from '../utils/i18n';
import { IS_LEGAL_OWNER_CONFIGURED, LEGAL_OWNER, PRIVACY_CONTACT } from '../data/privacy';

interface AppFooterProps {
  language: Language;
  hasAdminAccess: boolean;
  onSelectTab: (tab: string) => void;
  onOpenPolicy: () => void;
}

/** Chân trang chính kèm liên kết điều hướng nhanh, Chính sách riêng tư và thông tin chủ quản. */
export const AppFooter: React.FC<AppFooterProps> = ({
  language,
  hasAdminAccess,
  onSelectTab,
  onOpenPolicy,
}) => {
  const t = getTranslation(language);

  return (
    <footer className="mt-16 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 pt-8 pb-24 lg:pb-8 text-xs text-stone-500 dark:text-stone-400">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-center sm:text-left">
          <div className="w-6 h-6 rounded-lg bg-amber-600 text-white flex items-center justify-center font-semibold text-xs shrink-0">
            BV
          </div>
          <span className="font-semibold text-stone-800 dark:text-stone-200 whitespace-nowrap">
            {t.appName} &copy; 2026
          </span>
          <span className="text-stone-500 dark:text-stone-400">
            {language === 'en' ? 'Home cooking & family nutrition' : 'Cẩm nang ẩm thực & dinh dưỡng gia đình'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-2 max-lg:[&_button]:min-h-[44px] max-lg:[&_button]:min-w-[44px]">
          <button onClick={() => onSelectTab('discover')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
            {t.navDiscover}
          </button>
          <button onClick={() => onSelectTab('daily-menu')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
            {t.navDailyMenu}
          </button>
          <button onClick={() => onSelectTab('nutrition')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
            {t.navNutrition}
          </button>
          <button onClick={() => onSelectTab('shopping')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
            {t.navShopping}
          </button>
          <button
            onClick={onOpenPolicy}
            className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
          >
            {language === 'vi' ? 'Chính sách riêng tư' : 'Privacy policy'}
          </button>
          {hasAdminAccess && (
            <button
              onClick={() => onSelectTab('admin')}
              className="text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors font-medium"
              title="Bảng Quản Trị Hệ Thống"
            >
              Admin
            </button>
          )}
        </div>
      </div>
      {IS_LEGAL_OWNER_CONFIGURED && <p className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 mt-4 text-xs text-stone-600 dark:text-stone-300">
        {language === 'vi' ? 'Chủ quản: ' : 'Controller: '}
        <span className="font-semibold text-stone-600 dark:text-stone-300">{LEGAL_OWNER}</span>
        <span className="mx-1.5" aria-hidden="true">·</span>
        {language === 'vi' ? 'Đầu mối dữ liệu: ' : 'Data contact: '}
        <a href={`mailto:${PRIVACY_CONTACT}`} className="underline underline-offset-2 hover:text-emerald-700 dark:hover:text-emerald-400">
          {PRIVACY_CONTACT}
        </a>
      </p>}
    </footer>
  );
};
