import React from 'react';
import { X, Lock, ArrowRight, UserPlus, UtensilsCrossed } from 'lucide-react';
import { Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';

interface AuthRequiredModalProps {
  language: Language;
  messageVi: string;
  messageEn: string;
  onClose: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

/** Cổng chặn hành động cần tài khoản: giải thích lý do rồi dẫn tới đăng nhập / đăng ký. */
export const AuthRequiredModal: React.FC<AuthRequiredModalProps> = ({
  language,
  messageVi,
  messageEn,
  onClose,
  onOpenLogin,
  onOpenRegister,
}) => {
  const isEn = language === 'en';
  useModalA11y(true, onClose);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto overscroll-contain animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Sign in required' : 'Cần đăng nhập'}
        className="bg-white dark:bg-stone-900 w-full max-w-sm rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="relative p-6 pb-5 text-center bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/40 dark:to-stone-900">
          <button
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="absolute top-3 right-3 p-2 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <span className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/25">
            <Lock className="w-6 h-6" />
          </span>
          <h2 className="mt-3 text-lg font-extrabold text-stone-900 dark:text-stone-50 tracking-tight">
            {isEn ? 'Sign in to continue' : 'Cần đăng nhập để tiếp tục'}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
            {isEn ? messageEn : messageVi}
          </p>
        </div>

        <div className="p-5 pt-4 space-y-2">
          <button
            type="button"
            onClick={onOpenLogin}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2"
          >
            <ArrowRight className="w-4 h-4" />
            <span>{isEn ? 'Sign in' : 'Đăng nhập'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenRegister}
            className="w-full py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-sm font-bold transition-colors flex items-center justify-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isEn ? 'Create a free account' : 'Tạo tài khoản miễn phí'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs font-semibold text-stone-400 dark:text-stone-500 hover:text-stone-600 dark:hover:text-stone-300 transition-colors flex items-center justify-center gap-1.5"
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>{isEn ? 'Keep browsing as guest' : 'Tiếp tục xem với tư cách khách'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};