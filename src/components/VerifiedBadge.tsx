import React from 'react';
import { BadgeCheck, Store } from 'lucide-react';
import { Language, VerificationKind } from '../types';

interface VerifiedBadgeProps {
  kind?: VerificationKind;
  language: Language;
  size?: 'sm' | 'md';
}

/**
 * Huy hiệu xác minh: đầu bếp dùng tích xanh, nhà hàng dùng nhãn "Nhà hàng".
 * Huy hiệu quản trị (Crown/ShieldCheck) vẫn nằm ở nơi khác.
 */
export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ kind, language, size = 'sm' }) => {
  const isEn = language === 'en';

  if (kind === 'restaurant') {
    return (
      <span
        title={isEn ? 'Verified restaurant page' : 'Trang nhà hàng đã xác minh'}
        className={`inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 font-bold text-amber-700 dark:text-amber-300 shrink-0 ${
          size === 'md' ? 'px-2 py-0.5 text-[11px]' : 'px-1.5 py-0.5 text-[10px]'
        }`}
      >
        <Store className={size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
        {isEn ? 'Restaurant' : 'Nhà hàng'}
      </span>
    );
  }

  return (
    <span
      title={isEn ? 'Verified chef' : 'Đầu bếp đã xác minh'}
      aria-label={isEn ? 'Verified chef' : 'Đầu bếp đã xác minh'}
      className="inline-flex shrink-0"
    >
      <BadgeCheck className={`${size === 'md' ? 'w-5 h-5' : 'w-4 h-4'} text-sky-500`} />
    </span>
  );
};
