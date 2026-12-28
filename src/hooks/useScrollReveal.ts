import { useEffect } from 'react';

const SELECTOR = '[data-reveal], [data-reveal-group]';

function motionEnabled(): boolean {
  if (document.documentElement.dataset.motion === 'reduced') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reveals [data-reveal] blocks and [data-reveal-group] children when they
 * enter the viewport using IntersectionObserver only (zero synchronous layout reads).
 */
export function useScrollReveal(rescanKey: string): void {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !motionEnabled()) return;

    const targets = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR)).filter(
      (el) => !el.classList.contains('reveal-in'),
    );
    if (!targets.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            observer.unobserve(el);
            if (el.classList.contains('reveal-pending')) {
              el.classList.remove('reveal-pending');
              el.classList.add('reveal-in');
            } else {
              // Already visible on first observation: mark done without jumping or re-animating.
              el.classList.add('reveal-in');
            }
            continue;
          }
          if (!el.classList.contains('reveal-pending')) {
            el.dataset.scrollDir = entry.boundingClientRect.bottom <= 0 ? 'up' : 'down';
            el.classList.add('reveal-pending');
          }
        }
      },
      { threshold: 0, rootMargin: '0px 0px 12% 0px' },
    );

    for (const el of targets) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [rescanKey]);
}
