import { createPortal } from 'react-dom';
import React from 'react';

export type OrganicWaveVariant = 'login' | 'register' | 'recovery' | 'account';

interface OrganicWavePalette {
  base: string;
  back: string;
  mid: string;
  front: string;
  backTransform: string;
  midTransform: string;
  frontTransform: string;
}

const WAVE_PALETTES: Record<OrganicWaveVariant, OrganicWavePalette> = {
  login: {
    base: 'var(--wave-login-base)',
    back: 'var(--wave-login-back)',
    mid: 'var(--wave-login-mid)',
    front: 'var(--wave-login-front)',
    backTransform: 'translate3d(0px, 0px, 0) scale(1.04, 1)',
    midTransform: 'translate3d(-10px, 4px, 0) scale(1.06, 1)',
    frontTransform: 'translate3d(8px, 6px, 0) scale(1.05, 1)',
  },
  register: {
    base: 'var(--wave-register-base)',
    back: 'var(--wave-register-back)',
    mid: 'var(--wave-register-mid)',
    front: 'var(--wave-register-front)',
    backTransform: 'translate3d(14px, -6px, 0) scale(-1.05, 1.04)',
    midTransform: 'translate3d(-12px, -4px, 0) scale(-1.07, 1.02)',
    frontTransform: 'translate3d(10px, 2px, 0) scale(-1.04, 1)',
  },
  recovery: {
    base: 'var(--wave-recovery-base)',
    back: 'var(--wave-recovery-back)',
    mid: 'var(--wave-recovery-mid)',
    front: 'var(--wave-recovery-front)',
    backTransform: 'translate3d(-8px, -2px, 0) scale(1.04, 1.02)',
    midTransform: 'translate3d(10px, 2px, 0) scale(1.05, 1)',
    frontTransform: 'translate3d(-6px, 5px, 0) scale(1.03, 1)',
  },
  account: {
    base: 'var(--wave-account-base)',
    back: 'var(--wave-account-back)',
    mid: 'var(--wave-account-mid)',
    front: 'var(--wave-account-front)',
    backTransform: 'translate3d(0px, 0px, 0) scale(1.04, 1)',
    midTransform: 'translate3d(-8px, 3px, 0) scale(1.05, 1)',
    frontTransform: 'translate3d(6px, 4px, 0) scale(1.04, 1)',
  },
};

/**
 * Standalone monoline Vietnamese clay-pot culinary emblem (no letters):
 * Domed pot lid with ceramic knob, three rhythmic rising aroma curls,
 * simmering broth waves curling into a spiral, and a two-handled clay pot bowl.
 * Adapts automatically between Light (#5C3421) and Dark (#F5E4D5) via currentColor.
 */
export const BepVietAnimatedMark: React.FC<{
  className?: string;
  variant?: 'animated' | 'splash' | 'static';
}> = ({ className = 'w-9 h-9', variant = 'animated' }) => {
  const vesselClass =
    variant === 'splash' ? 'duet-splash-arc-a' : variant === 'animated' ? 'duet-logo-arc-a' : undefined;
  const motifClass =
    variant === 'splash' ? 'duet-splash-arc-b' : variant === 'animated' ? 'duet-logo-arc-b' : undefined;

  return (
    <svg
      viewBox="0 0 64 60"
      fill="none"
      aria-hidden="true"
      className={`text-[#5C3421] dark:text-[#F5E4D5] ${className}`}
    >
      {/* Domed clay pot lid + two-handled clay pot bowl */}
      <g className={vesselClass}>
        <circle cx="32" cy="6.2" r="2.4" fill="currentColor" />
        <path
          d="M13.6 25.2C15.8 13.4 23 8 32 8C41 8 48.2 13.4 50.4 25.2"
          stroke="currentColor"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
        <circle cx="7.4" cy="30.6" r="3.8" fill="currentColor" />
        <circle cx="56.6" cy="30.6" r="3.8" fill="currentColor" />
        <path
          d="M8 29.8H11.6C12.7 29.8 13.4 30.6 13.6 31.8C15.1 43.8 22.4 52.2 32 52.2C41.6 52.2 48.9 43.8 50.4 31.8C50.6 30.6 51.3 29.8 52.4 29.8H56C54.6 44.8 46.6 54.3 38.2 56.6C36.2 57.5 34.2 58 32 58C29.8 58 27.8 57.5 25.8 56.6C17.4 54.3 9.4 44.8 8 29.8Z"
          fill="currentColor"
        />
      </g>
      {/* Rising aroma curls + simmering spiral broth waves */}
      <g className={motifClass}>
        <path
          d="M24.2 26C22.8 23.6 23.4 20.9 25.1 19.1C26.2 17.9 26.4 16.3 25.4 14.9"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M32 24.8C30.4 22.1 31.1 19.1 33 17C34.3 15.6 34.5 13.7 33.4 12.1"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M39.8 26C38.4 23.6 39 20.9 40.7 19.1C41.8 17.9 42 16.3 41 14.9"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M15.8 33.4C21.4 36.8 26.4 29.8 33.2 31.2C38.8 32.3 43.2 35.6 47.4 33.4"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M17.2 39.2C22.4 42.2 27.6 35.6 34.4 37.2C39.2 38.3 42.8 41.2 46.2 39.4"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M20.6 44.6C25.2 47.2 29.6 41.6 34.8 43.4C37.6 44.4 38.4 47.2 36.2 48.2C34.6 48.9 33.1 47.8 33.6 46.3"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
};

/**
 * Full-screen Duet-inspired page-load intro:
 * 1) Dual-arc logo glides together at center (0-420ms)
 * 2) Mark shifts left while wordmark wipes in L->R (320-720ms)
 * 3) 3-layer terracotta/saffron organic wave curtain lifts off (740-1260ms)
 * Non-blocking (pointer-events-none) and skipped automatically under reduced motion.
 */
export const AppBootSplash: React.FC = () => {
  const [visible, setVisible] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const reducedMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const reducedPref = document.documentElement.dataset.motion === 'reduced';
    return !reducedMedia && !reducedPref;
  });

  React.useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), 1320);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      data-boot-splash="true"
      aria-hidden="true"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setVisible(false);
      }}
      className="duet-splash-curtain pointer-events-none fixed inset-0 z-[95] flex flex-col"
    >
      {/* Main warm terracotta/cream stage */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden"
        style={{ backgroundColor: 'var(--wave-login-base)' }}
      >
        <div className="duet-splash-brand relative z-10 flex items-center gap-3.5 px-6">
          <div className="duet-splash-mark shrink-0">
            <BepVietAnimatedMark variant="splash" className="w-16 h-16" />
          </div>
          <div className="duet-splash-wordmark">
            <span className="block font-heading font-semibold text-3xl sm:text-4xl tracking-tight text-stone-900 dark:text-white leading-none">
              Bếp Việt
            </span>
            <span className="block mt-1 text-xs sm:text-sm font-medium text-stone-700 dark:text-white/80">
              Bếp ấm cơm ngon
            </span>
          </div>
        </div>
      </div>

      {/* Trailing 3-layer organic wave edge that sweeps upward revealing the app */}
      <svg
        viewBox="0 0 400 96"
        preserveAspectRatio="none"
        className="w-full h-20 sm:h-24 -mt-px shrink-0 block"
      >
        <path
          d="M0 0 L400 0 L400 66 C 310 104, 180 34, 0 82 Z"
          style={{ fill: 'var(--wave-login-front)' }}
          fillOpacity="0.82"
        />
        <path
          d="M0 0 L400 0 L400 48 C 290 88, 155 20, 0 64 Z"
          style={{ fill: 'var(--wave-login-mid)' }}
        />
        <path
          d="M0 0 L400 0 L400 32 C 265 66, 130 12, 0 44 Z"
          style={{ fill: 'var(--wave-login-base)' }}
        />
      </svg>
    </div>
  );
};

/**
 * 3-layer morphing organic wave backdrop in Bếp Việt's terracotta/saffron palette.
 * Smoothly shifts curve phase and color across auth & account modes.
 */
export const OrganicWaveBackdrop: React.FC<{
  variant: OrganicWaveVariant;
  bottomCut?: 'card' | 'none';
  className?: string;
}> = ({ variant, bottomCut = 'card', className = '' }) => {
  const palette = WAVE_PALETTES[variant];

  return (
    <div
      aria-hidden="true"
      data-wave-variant={variant}
      className={`pointer-events-none absolute inset-0 overflow-hidden transition-colors duration-500 ${className}`}
      style={{ backgroundColor: palette.base }}
    >
      <svg
        viewBox="0 0 400 220"
        preserveAspectRatio="none"
        className="w-full h-full duet-wave-enter"
      >
        {/* Layer 1: deep back ribbon */}
        <path
          className="duet-wave-layer"
          d="M-30 92 C 65 24, 175 135, 290 54 C 345 18, 395 28, 435 46 L 435 240 L -30 240 Z"
          fill={palette.back}
          style={{ transform: palette.backTransform }}
        />
        {/* Layer 2: mid terracotta ribbon */}
        <path
          className="duet-wave-layer"
          d="M-30 132 C 85 58, 195 162, 315 88 C 365 58, 405 68, 435 84 L 435 240 L -30 240 Z"
          fill={palette.mid}
          style={{ transform: palette.midTransform }}
        />
        {/* Layer 3: sunlit saffron highlight ribbon */}
        <path
          className="duet-wave-layer"
          d="M-30 168 C 95 112, 225 188, 345 130 C 385 112, 412 118, 435 128 L 435 240 L -30 240 Z"
          fill={palette.front}
          fillOpacity="0.65"
          style={{ transform: palette.frontTransform }}
        />
        {/* Curved bottom transition into the card surface (matches Duet curved wave seam) */}
        {bottomCut === 'card' && (
          <path
            className="duet-wave-layer fill-white dark:fill-stone-900"
            d={
              variant === 'register'
                ? 'M-10 198 C 110 174, 275 218, 410 186 L 410 230 L -10 230 Z'
                : 'M-10 186 C 125 220, 285 170, 410 198 L 410 230 L -10 230 Z'
            }
          />
        )}
      </svg>
    </div>
  );
};

interface AnimatedBottomSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: React.ReactNode;
}

export const AnimatedBottomSheet: React.FC<AnimatedBottomSheetProps> = ({
  open,
  onClose,
  ariaLabel,
  children,
}) => {
  if (!open) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="lg:hidden fixed inset-0 z-[80] bg-black/50 backdrop-blur-[2px] flex items-end animate-in fade-in duration-150"
    >
      <div className="w-full max-h-[94dvh] overflow-y-auto overscroll-contain bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 rounded-t-3xl shadow-2xl p-3 safe-bottom animate-in slide-in-from-bottom-4 duration-200">
        {children}
      </div>
    </div>,
    document.body
  );
};

interface AnimatedDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const AnimatedDialog: React.FC<AnimatedDialogProps> = ({
  open,
  onClose,
  ariaLabel,
  maxWidthClass = 'max-w-xl',
  children,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        className={`w-full ${maxWidthClass} modal-panel overflow-y-auto bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in fade-in zoom-in-95 duration-200`}
      >
        {children}
      </div>
    </div>
  );
};
