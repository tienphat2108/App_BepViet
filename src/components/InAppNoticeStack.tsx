import React from 'react';
import { X } from 'lucide-react';
import type { InAppNotice, Language } from '../types';

interface InAppNoticeStackProps {
  notices: InAppNotice[];
  language: Language;
  onDismiss: (id: string) => void;
}

/** Ngăn xếp thông báo nổi trong ứng dụng (hiển thị ngay cả khi trình duyệt chặn Notification). */
export const InAppNoticeStack: React.FC<InAppNoticeStackProps> = ({
  notices,
  language,
  onDismiss,
}) => (
  <div
    aria-live="polite"
    className="fixed bottom-24 lg:bottom-6 right-3 sm:right-6 z-[70] flex flex-col items-end gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)]"
  >
    {notices.map((notice) => {
      const handleNoticeClick = () => {
        if (!notice.action) return;
        notice.action.onClick();
        onDismiss(notice.id);
      };
      return (
        <div
          key={notice.id}
          data-notice-category={notice.category}
          onClick={notice.action ? handleNoticeClick : undefined}
          role={notice.action ? 'button' : undefined}
          tabIndex={notice.action ? 0 : undefined}
          onKeyDown={
            notice.action
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNoticeClick();
                  }
                }
              : undefined
          }
          className={`pointer-events-auto w-80 max-w-full rounded-2xl bg-stone-900/95 dark:bg-stone-100/95 backdrop-blur-md text-white dark:text-stone-900 shadow-2xl border border-white/10 dark:border-stone-900/10 p-3.5 flex items-start gap-2.5 sheet-in ${
            notice.action ? 'cursor-pointer hover:bg-stone-800 dark:hover:bg-white transition-colors' : ''
          }`}
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold leading-snug">{notice.title}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-stone-300 dark:text-stone-600">{notice.body}</p>
            {notice.action && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNoticeClick();
                }}
                className="mt-2 px-3 py-1 rounded-lg bg-white dark:bg-stone-900 text-stone-900 dark:text-white text-[11px] font-bold transition-colors"
              >
                {notice.action.label}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss(notice.id);
            }}
            aria-label={language === 'en' ? 'Dismiss notification' : 'Tắt thông báo'}
            className="w-8 h-8 -m-1 rounded-lg flex items-center justify-center text-stone-400 hover:text-white dark:hover:text-stone-900 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    })}
  </div>
);
