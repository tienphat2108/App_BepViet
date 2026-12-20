import { createPortal } from 'react-dom';
import React from 'react';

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
      className="lg:hidden fixed inset-0 z-[80] bg-black/50 flex items-end animate-in fade-in duration-150"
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
