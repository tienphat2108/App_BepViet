import { useLayoutEffect } from 'react';

const SELECTOR = '[data-reveal], [data-reveal-group]';

function motionEnabled(): boolean {
  if (document.documentElement.dataset.motion === 'reduced') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reveals [data-reveal] blocks and [data-reveal-group] children when they
 * enter the viewport. The slide follows the scroll direction: content glides
 * up while scrolling down and glides down while scrolling back up.
 */
export function useScrollReveal(rescanKey: string): void {
  useLayoutEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !motionEnabled()) return;

    const targets = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR)).filter(
      (el) => !el.classList.contains('reveal-in'),
    );
    if (!targets.length) return;

    let lastY = window.scrollY;
    const handleScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY;
      if (Math.abs(delta) < 6) return;
      const direction = delta > 0 ? 'down' : 'up';
      const root = document.documentElement;
      if (root.dataset.scrollDir !== direction) root.dataset.scrollDir = direction;
      lastY = y;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          observer.unobserve(el);
          el.classList.remove('reveal-pending');
          el.classList.add('reveal-in');
        }
      },
      // Positive bottom margin starts the glide before the block is on screen.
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

    return () => {
      window.removeEventListener('scroll', handleScroll);
      observer.disconnect();
    };
  }, [rescanKey]);
}
