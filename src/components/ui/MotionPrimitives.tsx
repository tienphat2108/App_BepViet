import React from 'react';

/**
 * Motion curve tokens shared by lazy-loaded interactive modals.
 * Keep this module free of motion/react so initial page load stays lightweight.
 */
export const MOTION_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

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
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="lg:hidden fixed inset-0 z-50 bg-black/50 flex items-end animate-in fade-in duration-150"
    >
      <div className="w-full bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 rounded-t-3xl shadow-2xl p-3 safe-bottom animate-in slide-in-from-bottom-4 duration-200">
        {children}
      </div>
    </div>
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
      className="fixed inset-0 z-50 bg-stone-950/55 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        className={`w-full ${maxWidthClass} modal-panel overflow-y-auto bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in fade-in zoom-in-95 duration-200`}
      >
        {children}
      </div>
    </div>
  );
};
