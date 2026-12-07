import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { Language } from '../types';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  language: Language;
}

/** Tạo danh sách số trang thông minh có dấu "..." cho desktop. */
export function buildPageRange(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  language,
}) => {
  if (totalPages <= 1) return null;
  const isEn = language === 'en';
  const startIndex = (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, currentPage * pageSize);
  const desktopPages = buildPageRange(currentPage, totalPages);

  return (
    <nav
      aria-label={isEn ? 'Recipe pagination' : 'Phân trang danh sách món ăn'}
      className="mt-8 pt-5 border-t border-stone-200/80 dark:border-stone-800/80 flex flex-col gap-3"
    >
      {/* Mobile layout: nút bấm chạm rộng, dễ thao tác 1 tay */}
      <div className="flex sm:hidden items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label={isEn ? 'Previous page' : 'Trang trước'}
          className="min-h-11 px-3.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-[color,background-color,border-color,transform] inline-flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{isEn ? 'Prev' : 'Trước'}</span>
        </button>

        <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300">
          <select
            aria-label={isEn ? 'Jump to page' : 'Chọn nhanh trang'}
            value={currentPage}
            onChange={(e) => onPageChange(Number(e.target.value))}
            className="min-h-11 px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          >
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
              <option key={page} value={page}>
                {isEn ? `Page ${page} / ${totalPages}` : `Trang ${page} / ${totalPages}`}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label={isEn ? 'Next page' : 'Trang sau'}
          className="min-h-11 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-[color,background-color,border-color,transform] inline-flex items-center gap-1 shadow-xs"
        >
          <span>{isEn ? 'Next' : 'Sau'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* PC / Tablet layout: phân trang đầy đủ với số trang và nút đầu/cuối */}
      <div className="hidden sm:flex items-center justify-between gap-4">
        <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
          {isEn ? (
            <>
              Showing <strong className="text-stone-800 dark:text-stone-200">{startIndex}-{endIndex}</strong> of{' '}
              <strong className="text-stone-800 dark:text-stone-200">{totalItems}</strong> recipes
            </>
          ) : (
            <>
              Hiển thị <strong className="text-stone-800 dark:text-stone-200">{startIndex}-{endIndex}</strong> /{' '}
              <strong className="text-stone-800 dark:text-stone-200">{totalItems}</strong> món ăn
            </>
          )}
        </p>

        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={currentPage <= 1}
            aria-label={isEn ? 'First page' : 'Trang đầu'}
            title={isEn ? 'First page' : 'Trang đầu'}
            className="w-9 h-9 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label={isEn ? 'Previous page' : 'Trang trước'}
            className="h-9 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isEn ? 'Prev' : 'Trước'}</span>
          </button>

          <div className="flex items-center gap-1 mx-1">
            {desktopPages.map((entry, idx) =>
              entry === 'ellipsis' ? (
                <span
                  key={`ellipsis-${idx}`}
                  aria-hidden="true"
                  className="w-8 text-center text-xs font-bold text-stone-400 dark:text-stone-500 select-none"
                >
                  ...
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  onClick={() => onPageChange(entry)}
                  aria-current={entry === currentPage ? 'page' : undefined}
                  className={`min-w-9 h-9 px-2.5 rounded-xl text-xs font-bold tabular-nums transition-colors ${
                    entry === currentPage
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
                  }`}
                >
                  {entry}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label={isEn ? 'Next page' : 'Trang sau'}
            className="h-9 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
          >
            <span>{isEn ? 'Next' : 'Sau'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={currentPage >= totalPages}
            aria-label={isEn ? 'Last page' : 'Trang cuối'}
            title={isEn ? 'Last page' : 'Trang cuối'}
            className="w-9 h-9 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile summary count */}
      <p className="sm:hidden text-center text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
        {isEn
          ? `Showing ${startIndex}-${endIndex} of ${totalItems} recipes`
          : `Hiển thị ${startIndex}-${endIndex} / ${totalItems} món ăn`}
      </p>
    </nav>
  );
};
