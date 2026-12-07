import { useEffect, useMemo, useRef, useState } from 'react';
import type { Recipe } from '../types';

function resolveResponsivePageSize(): number {
  if (typeof window === 'undefined') return 12;
  if (window.innerWidth >= 1024) return 12;
  if (window.innerWidth >= 640) return 8;
  return 6;
}

export function useDiscoverPagination(recipes: Recipe[]) {
  const [pageSize, setPageSize] = useState<number>(() => resolveResponsivePageSize());
  const [currentPage, setCurrentPage] = useState<number>(1);
  const topAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const next = resolveResponsivePageSize();
      setPageSize((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const totalPages = Math.max(1, Math.ceil(recipes.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  // Khi bộ lọc/từ khóa thay đổi danh sách kết quả, tự đưa về trang 1.
  const listSignature = `${recipes.length}:${recipes[0]?.id ?? ''}:${recipes[recipes.length - 1]?.id ?? ''}`;
  const prevSignatureRef = useRef(listSignature);
  useEffect(() => {
    if (prevSignatureRef.current !== listSignature) {
      prevSignatureRef.current = listSignature;
      setCurrentPage(1);
    }
  }, [listSignature]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const pagedRecipes = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return recipes.slice(start, start + pageSize);
  }, [recipes, safePage, pageSize]);

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    setCurrentPage(clamped);
    topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return {
    currentPage: safePage,
    totalPages,
    pageSize,
    pagedRecipes,
    goToPage,
    topAnchorRef,
  };
}
