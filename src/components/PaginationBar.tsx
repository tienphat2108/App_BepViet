import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language } from '../types';
import { CustomSelect } from './ui/CustomSelect';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  language: Language;
  itemLabelVi?: string;
  itemLabelEn?: string;
  className?: string;
}

/** Tạo danh sách số trang cố định tối đa 7 vị trí, luôn hiện trang liền kề để bấm trực tiếp. */
export function buildPageRange(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis', total];
  }
  if (current >= total - 3) {
    return [1, 'ellipsis', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  language,
  itemLabelVi = 'món ăn',
  itemLabelEn = 'recipes',
  className = 'mt-8 pt-5 border-t border-stone-200/80 dark:border-stone-800/80',
}) => {
  if (totalPages <= 1) return null;
  const isEn = language === 'en';
  const startIndex = (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, currentPage * pageSize);
  const pageItems = buildPageRange(currentPage, totalPages);

  const renderPageItems = (compact: boolean) =>
    pageItems.map((entry, idx) =>
      entry === 'ellipsis' ? (
        <span
          key={`ellipsis-${idx}`}
          aria-hidden="true"
          className={`${compact ? 'w-4 text-[11px]' : 'w-6 text-xs'} text-center font-medium text-stone-400 dark:text-stone-500 select-none shrink-0`}
        >
          ...
        </span>
      ) : (
        <button
          key={entry}
          type="button"
          onClick={() => onPageChange(entry)}
          aria-current={entry === currentPage ? 'page' : undefined}
          className={`${compact ? 'min-w-8 h-9 px-1.5' : 'min-w-9 h-9 px-2.5'} rounded-xl text-xs font-semibold tabular-nums transition-colors ${
            entry === currentPage
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          {entry}
        </button>
      ),
    );

  const jumpSelect = totalPages > 7 ? (
    <CustomSelect
      ariaLabel={isEn ? 'Jump to page' : 'Chọn nhanh trang'}
      size="sm"
      menuMinWidth={132}
      value={String(currentPage)}
      onChange={(next) => onPageChange(Number(next))}
      options={Array.from({ length: totalPages }, (_, idx) => {
        const page = idx + 1;
        return {
          value: String(page),
          label: isEn ? `Page ${page}/${totalPages}` : `Trang ${page}/${totalPages}`,
        };
      })}
      buttonClassName="bg-stone-100/90 dark:bg-stone-800/80 hover:bg-stone-200/80 dark:hover:bg-stone-700/80 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-stone-600 dark:text-stone-300 tabular-nums border border-transparent"
    />
  ) : null;

  return (
    <nav
      aria-label={isEn ? `Pagination for ${itemLabelEn}` : `Phân trang danh sách ${itemLabelVi}`}
      className={`${className} flex flex-col gap-3`}
    >
      {/* Mobile: thanh viên thuốc liền khối, đủ các số trang liền kề không để trống */}
      <div className="flex sm:hidden flex-col items-center gap-2.5">
        <div className="w-full max-w-sm flex items-center justify-between gap-1 p-1.5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-xs">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label={isEn ? 'Previous page' : 'Trang trước'}
            className="w-8 h-9 shrink-0 rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed active:scale-95 transition-[color,background-color,transform] inline-flex items-center justify-center"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200/80 dark:bg-stone-800 shrink-0" />

          <div className="flex flex-wrap items-center justify-center gap-0.5 flex-1 min-w-0">
            {renderPageItems(true)}
          </div>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200/80 dark:bg-stone-800 shrink-0" />

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label={isEn ? 'Next page' : 'Trang sau'}
            className="w-8 h-9 shrink-0 rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed active:scale-95 transition-[color,background-color,transform] inline-flex items-center justify-center"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
          <span>
            {isEn ? `${startIndex}-${endIndex} of ${totalItems} ${itemLabelEn}` : `Hiển thị ${startIndex}-${endIndex} / ${totalItems} ${itemLabelVi}`}
          </span>
          {jumpSelect}
        </div>
      </div>

      {/* PC / Tablet: bố cục biên tập cân bằng, thanh số trang liền khối tinh gọn */}
      <div className="hidden sm:flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
          <p>
            {isEn ? (
              <>
                Showing <strong className="text-stone-800 dark:text-stone-200 font-semibold">{startIndex}-{endIndex}</strong> of{' '}
                <strong className="text-stone-800 dark:text-stone-200 font-semibold">{totalItems}</strong> {itemLabelEn}
              </>
            ) : (
              <>
                Hiển thị <strong className="text-stone-800 dark:text-stone-200 font-semibold">{startIndex}-{endIndex}</strong> /{' '}
                <strong className="text-stone-800 dark:text-stone-200 font-semibold">{totalItems}</strong> {itemLabelVi}
              </>
            )}
          </p>
          {jumpSelect}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-xs">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label={isEn ? 'Previous page' : 'Trang trước'}
            className="h-9 px-3 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isEn ? 'Prev' : 'Trước'}</span>
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200/80 dark:bg-stone-800 mx-0.5 shrink-0" />

          <div className="flex items-center gap-0.5">
            {renderPageItems(false)}
          </div>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200/80 dark:bg-stone-800 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label={isEn ? 'Next page' : 'Trang sau'}
            className="h-9 px-3 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
          >
            <span>{isEn ? 'Next' : 'Sau'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
};
