import React from 'react';
import { Lock, ArrowRight, UserPlus } from 'lucide-react';
import { Language } from '../types';

interface GuestBannerProps {
  language: Language;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

/** Dải nhắc đăng nhập cho khách: ghim ngay dưới header (khối sticky trong App),
    luôn hiện khi cuộn lên/xuống lúc chưa có phiên. */
export const GuestBanner: React.FC<GuestBannerProps> = ({ language, onOpenLogin, onOpenRegister }) => {
  const isEn = language === 'en';
  return (
    <div className="z-30 border-b border-amber-200/70 dark:border-amber-900/60 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 dark:from-amber-950/95 dark:via-stone-900/95 dark:to-rose-950/95 backdrop-blur-md shadow-sm">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <span className="shrink-0 w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-sm">
            <Lock className="w-4 h-4" />
          </span>
          <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 leading-snug min-w-0">
            <strong className="font-bold text-stone-900 dark:text-stone-50">
              {isEn ? 'Browsing as guest.' : 'Bạn đang xem với tư cách khách.'}
            </strong>{' '}
            {isEn
              ? 'Sign in to open recipe details, cooking mode and save your own dishes.'
              : 'Đăng nhập để mở chi tiết công thức, chế độ nấu và lưu món ngon của riêng bạn.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 pl-10 sm:pl-0">
          <button
            type="button"
            onClick={onOpenLogin}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>{isEn ? 'Sign in' : 'Đăng nhập'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenRegister}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-white/70 dark:bg-stone-900/60 hover:bg-white dark:hover:bg-stone-800 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{isEn ? 'Register' : 'Đăng ký'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};