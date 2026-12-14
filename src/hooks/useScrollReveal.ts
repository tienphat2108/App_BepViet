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
    let handleScroll: (() => void) | null = null;

    const rafId = window.requestAnimationFrame(() => {
      const targets = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR)).filter(
        (el) => !el.classList.contains('reveal-in'),
      );
      if (!targets.length) return;

      let lastY = window.scrollY;
      handleScroll = () => {
        const y = window.scrollY;
        const delta = y - lastY;
        if (Math.abs(delta) < 6) return;
        const direction = delta > 0 ? 'down' : 'up';
        const root = document.documentElement;
        if (root.dataset.scrollDir !== direction) root.dataset.scrollDir = direction;
        lastY = y;
      };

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

      for (const el of targets) {
        const rect = el.getBoundingClientRect();
        const alreadyVisible = rect.bottom > 0 && rect.top < window.innerHeight;
        if (alreadyVisible) continue;
        el.classList.add('reveal-pending');
        observer.observe(el);
      }

      window.addEventListener('scroll', handleScroll, { passive: true });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (handleScroll) window.removeEventListener('scroll', handleScroll);
      observer?.disconnect();
    };
  }, [rescanKey]);
}
