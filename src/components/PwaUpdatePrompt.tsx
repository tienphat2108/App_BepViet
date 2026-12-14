import React, { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Language } from '../types';

interface PwaUpdatePromptProps {
  language: Language;
}

/** Chỉ hiện khi service worker phát hiện bản mới; người dùng chủ động bấm
    "Cập nhật" mới tải lại trang, không tự reload giữa lúc đang nấu. */
export const PwaUpdatePrompt: React.FC<PwaUpdatePromptProps> = ({ language }) => {
  const isEn = language === 'en';
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });
  const [updating, setUpdating] = useState(false);

  if (!needRefresh) return null;

  const applyUpdate = async () => {
    setUpdating(true);
    try {
      await updateServiceWorker(true);
      window.setTimeout(() => window.location.reload(), 600);
    } catch {
      setUpdating(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-20 left-1/2 -translate-x-1/2 z-[65] w-[calc(100vw-24px)] sm:w-96 rounded-2xl border border-white/10 dark:border-stone-900/10 bg-stone-900/95 dark:bg-stone-100/95 text-white dark:text-stone-900 shadow-2xl backdrop-blur-md p-4 animate-in slide-in-from-top-3 motion-reduce:animate-none"
    >
      <div className="flex items-start gap-3">
        <span className="shrink-0 w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center">
          <RefreshCw className={`w-4 h-4 ${updating ? 'animate-spin motion-reduce:animate-none' : ''}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold leading-snug">
            {isEn ? 'A new version is ready' : 'Bếp Việt có bản cập nhật mới'}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-stone-300 dark:text-stone-600">
            {isEn
              ? 'Reload to get the latest recipes and fixes.'
              : 'Tải lại để nhận công thức và bản sửa lỗi mới nhất.'}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={applyUpdate}
              disabled={updating}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-wait text-white text-xs font-extrabold transition-colors"
            >
              {updating ? (isEn ? 'Updating...' : 'Đang cập nhật...') : isEn ? 'Update' : 'Cập nhật'}
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 dark:bg-stone-900/10 dark:hover:bg-stone-900/20 text-xs font-bold transition-colors"
            >
              {isEn ? 'Later' : 'Để sau'}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label={isEn ? 'Dismiss update notice' : 'Tắt thông báo cập nhật'}
          className="w-8 h-8 -m-1 rounded-lg flex items-center justify-center text-stone-400 hover:text-white dark:hover:text-stone-900 transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
