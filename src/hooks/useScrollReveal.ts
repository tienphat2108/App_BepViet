import { useEffect } from 'react';

const SELECTOR = '[data-reveal], [data-reveal-group]';

function motionEnabled(): boolean {
  if (document.documentElement.dataset.motion === 'reduced') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reveals [data-reveal] blocks and [data-reveal-group] children when they
 * enter the viewport without forcing synchronous layout inside React commit.
 */
export function useScrollReveal(rescanKey: string): void {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !motionEnabled()) return;

    let observer: IntersectionObserver | null = null;

    const rafId = window.requestAnimationFrame(() => {
      const targets = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR)).filter(
        (el) => !el.classList.contains('reveal-in'),
      );
      if (!targets.length) return;

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target as HTMLElement;
            observer?.unobserve(el);
            el.classList.remove('reveal-pending');
            el.classList.add('reveal-in');
          }
        },
        { threshold: 0, rootMargin: '0px 0px 12% 0px' },
      );

      // Đọc vị trí trước khi đổi lớp CSS, chỉ đặt hướng trên khối chưa xuất hiện.
      const bounds = targets.map(el => el.getBoundingClientRect());
      for (const [index, el] of targets.entries()) {
        const rect = bounds[index];
        const alreadyVisible = rect.bottom > 0 && rect.top < window.innerHeight;
        if (alreadyVisible) {
          el.classList.remove('reveal-pending');
          continue;
        }
        el.dataset.scrollDir = rect.bottom <= 0 ? 'up' : 'down';
        el.classList.add('reveal-pending');
        observer.observe(el);
      }

    });

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [rescanKey]);
}
