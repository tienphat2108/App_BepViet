import React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';

/**
 * Animate UI motion tokens (subtle tempo for daily kitchen app interactions).
 * Consistent spring and exponential ease-out curve across navigation and sheets.
 */
export const MOTION_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const AppMotionProvider: React.FC<{
  reducedMotion?: boolean;
  children: React.ReactNode;
}> = ({ reducedMotion = false, children }) => (
  <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
    {children}
  </MotionConfig>
);

export const AnimatedNavPill: React.FC<{
  layoutId?: string;
  className?: string;
}> = ({ layoutId = 'bepviet-active-nav', className = '' }) => (
  <motion.span
    layoutId={layoutId}
    transition={MOTION_SPRING}
    aria-hidden="true"
    className={`absolute inset-0 rounded-full bg-amber-100 ring-1 ring-amber-300/60 dark:bg-amber-950/75 dark:ring-amber-800/60 shadow-xs ${className}`}
  />
);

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
}) => (
  <AnimatePresence>
    {open && (
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16, ease: MOTION_EASE }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end"
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={MOTION_SPRING}
          className="w-full bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 rounded-t-3xl shadow-2xl p-3 safe-bottom"
        >
          {children}
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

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
}) => (
  <AnimatePresence>
    {open && (
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: MOTION_EASE }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.97 }}
          transition={MOTION_SPRING}
          className={`w-full ${maxWidthClass} modal-panel overflow-y-auto bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl`}
        >
          {children}
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

export const AnimatedPanel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.22, ease: MOTION_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);
