import React from 'react';
import { Compass } from 'lucide-react';
import { Language } from '../types';

interface GuestBannerProps {
  language: Language;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

/** Dải nhắc đăng nhập cho khách: gọn một dòng dưới header, phản ánh đúng quyền trải nghiệm mở. */
export const GuestBanner: React.FC<GuestBannerProps> = ({ language, onOpenLogin, onOpenRegister }) => {
  const isEn = language === 'en';
  return (
    <div className="z-30 border-b border-amber-200/70 dark:border-stone-800 bg-amber-50/95 dark:bg-stone-900/95 backdrop-blur-md">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Compass className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <p className="text-xs text-stone-700 dark:text-stone-300 leading-snug truncate">
            <strong className="font-semibold text-stone-900 dark:text-stone-100">
              {isEn ? 'Guest preview:' : 'Trải nghiệm khách:'}
            </strong>{' '}
            <span className="sm:hidden">
              {isEn ? 'Sign in to save & sync.' : 'Đăng nhập để lưu và đồng bộ.'}
            </span>
            <span className="hidden sm:inline">
              {isEn
                ? 'Browse full recipes and try cooking mode freely. Sign in to save your vault, streak, and cloud sync.'
                : 'Bạn có thể xem chi tiết công thức và dùng thử chế độ nấu ngay. Đăng nhập để lưu sổ tay, giữ chuỗi bếp và đồng bộ.'}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 sm:hidden">
          <button
            type="button"
            onClick={onOpenRegister}
            className="text-xs font-semibold text-amber-700 dark:text-amber-300 underline underline-offset-2 whitespace-nowrap"
          >
            {isEn ? 'Register' : 'Đăng ký'}
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenLogin}
          className="hidden sm:inline-flex text-xs font-semibold text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 underline underline-offset-2 shrink-0 whitespace-nowrap transition-colors"
        >
          {isEn ? 'Sign in now' : 'Đăng nhập ngay'}
        </button>
      </div>
    </div>
  );
};