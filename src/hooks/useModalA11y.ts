import { useLayoutEffect, useRef } from 'react';

interface ModalEntry {
  id: number;
  close: () => void;
}

const stack: ModalEntry[] = [];
let nextId = 1;
let savedRootOverflow = '';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function topDialog(): HTMLElement | null {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
  return dialogs[dialogs.length - 1] ?? null;
}

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.getClientRects().length > 0 &&
      !element.closest('[aria-hidden="true"]') &&
      element.getAttribute('tabindex') !== '-1',
  );
}

/**
 * Escape-to-close, focus containment and focus restore for dialogs, plus a
 * reference-counted background scroll lock for stacked dialogs.
 */
export function useModalA11y(isOpen: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    if (!isOpen) return;

    const entry: ModalEntry = { id: nextId++, close: () => closeRef.current() };
    if (stack.length === 0) savedRootOverflow = document.documentElement.style.overflow;
    stack.push(entry);
    const isTop = () => stack[stack.length - 1]?.id === entry.id;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // html có overflow-x: clip nên phải khóa trên documentElement mới chặn được cuộn viewport mà không làm nhảy khối sticky.
    document.documentElement.style.overflow = 'hidden';

    const focusFirst = () => {
      if (!isTop()) return;
      const dialog = topDialog();
      if (!dialog || dialog.contains(document.activeElement)) return;
      const preferred = dialog.querySelector<HTMLElement>('[autofocus]');
      const target =
        preferred && preferred.getClientRects().length > 0 ? preferred : focusableIn(dialog)[0];
      target?.focus();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTop()) return;

      if (event.key === 'Escape') {
        if (event.defaultPrevented) return;
        event.preventDefault();
        entry.close();
        return;
      }

      if (event.key !== 'Tab') return;
      const dialog = topDialog();
      if (!dialog) return;
      const focusable = focusableIn(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = active instanceof HTMLElement && dialog.contains(active);

      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const frame = window.requestAnimationFrame(focusFirst);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
      const index = stack.findIndex((item) => item.id === entry.id);
      if (index !== -1) stack.splice(index, 1);
      if (stack.length === 0) document.documentElement.style.overflow = savedRootOverflow;

      if (previousFocus && document.contains(previousFocus)) {
        window.requestAnimationFrame(() => {
          if (document.contains(previousFocus)) previousFocus.focus();
        });
      }
    };
  }, [isOpen]);
}
