import React from 'react';
import { X, ShieldCheck, CalendarClock } from 'lucide-react';
import type { Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  LEGAL_OWNER,
  PRIVACY_CONTACT,
  PRIVACY_SECTIONS,
  PRIVACY_UPDATED,
  PRIVACY_VERSION,
} from '../data/privacy';

interface PrivacyPolicyModalProps {
  language: Language;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ language, onClose }) => {
  const isEn = language === 'en';
  useModalA11y(true, onClose);

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-200"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-policy-title"
        className="bg-white dark:bg-stone-900 w-full max-w-3xl max-h-[92dvh] rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex items-start justify-between gap-3 bg-stone-50/70 dark:bg-stone-800/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="privacy-policy-title" className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 leading-tight">
                {isEn ? 'Privacy Policy' : 'Chính sách riêng tư'}
              </h2>
              <span className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <CalendarClock className="w-3.5 h-3.5" />
                {isEn ? `Updated ${PRIVACY_UPDATED}` : `Cập nhật ${PRIVACY_UPDATED}`} · v{PRIVACY_VERSION}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close privacy policy' : 'Đóng chính sách riêng tư'}
            className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 flex-1 overflow-y-auto space-y-6 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">
            <p className="font-bold">
              {isEn ? `Controller: ${LEGAL_OWNER} · Contact: ${PRIVACY_CONTACT}` : `Chủ quản: ${LEGAL_OWNER} · Liên hệ: ${PRIVACY_CONTACT}`}
            </p>
            <p className="mt-1">
              {isEn
                ? 'You can use all recipes and the calorie calculator without an account. Data is only synced after you sign in and tick the consent box.'
                : 'Bạn dùng được toàn bộ công thức và máy tính calo mà không cần tài khoản. Dữ liệu chỉ được đồng bộ sau khi bạn đăng nhập và tích ô đồng ý.'}
            </p>
          </div>

          {PRIVACY_SECTIONS.map((section) => (
            <section key={section.id} id={`privacy-${section.id}`} className="scroll-mt-4">
              <h3 className="font-extrabold text-stone-900 dark:text-stone-100 text-sm sm:text-base mb-2">
                {isEn ? section.titleEn : section.titleVi}
              </h3>
              <ul className="space-y-2">
                {(isEn ? section.bodyEn : section.bodyVi).map((paragraph) => (
                  <li key={paragraph} className="pl-4 relative">
                    <span aria-hidden="true" className="absolute left-0 top-2 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {paragraph}
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? `Version ${PRIVACY_VERSION} · ${PRIVACY_UPDATED}` : `Phiên bản ${PRIVACY_VERSION} · ${PRIVACY_UPDATED}`}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-bold transition-colors"
            >
              {isEn ? 'Close' : 'Đóng'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
