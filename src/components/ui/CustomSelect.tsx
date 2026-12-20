import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface CustomSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  title?: string;
  disabled?: boolean;
  placeholder?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  menuMinWidth?: number;
  className?: string;
  buttonClassName?: string;
}

interface MenuCoords {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

/** Dropdown tùy biến chuẩn hóa giao diện Sáng/Tối, tự lật hướng và render qua Portal để không bị cắt trong modal. */
export function CustomSelect<T extends string = string>({
  value,
  onChange,
  options,
  id,
  ariaLabel,
  ariaLabelledBy,
  title,
  disabled = false,
  placeholder,
  size = 'md',
  align = 'left',
  menuMinWidth,
  className = '',
  buttonClassName,
}: CustomSelectProps<T>) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const width = Math.min(viewportW - 16, Math.max(rect.width, menuMinWidth ?? 160));
    const estimatedHeight = Math.min(264, options.length * 38 + 16);
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    let left = align === 'right' ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(viewportW - width - 8, left));

    if (openUp) {
      setCoords({
        left,
        bottom: viewportH - rect.top + 6,
        width,
        maxHeight: Math.max(120, Math.min(272, spaceAbove)),
        placement: 'top',
      });
    } else {
      setCoords({
        left,
        top: rect.bottom + 6,
        width,
        maxHeight: Math.max(120, Math.min(272, spaceBelow)),
        placement: 'bottom',
      });
    }
  }, [align, menuMinWidth, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const startIdx = selectedIndex >= 0 ? selectedIndex : Math.max(0, options.findIndex((o) => !o.disabled));
    setActiveIndex(startIdx);
    const frame = window.requestAnimationFrame(() => {
      const menu = menuRef.current;
      const optEl = optionRefs.current[startIdx];
      if (!menu || !optEl) return;
      const top = optEl.offsetTop;
      const bottom = top + optEl.offsetHeight;
      if (top < menu.scrollTop) menu.scrollTop = Math.max(0, top - 6);
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight + 6;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, selectedIndex, options]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onResize = () => updatePosition();
    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      // Layout changes above a focused trigger can also dispatch scroll events.
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect || rect.bottom <= 0 || rect.top >= window.innerHeight) setOpen(false);
      else updatePosition();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, updatePosition]);

  const findNextEnabled = (from: number, step: 1 | -1): number => {
    const count = options.length;
    if (count === 0) return -1;
    let idx = from;
    for (let i = 0; i < count; i += 1) {
      idx = (idx + step + count) % count;
      if (!options[idx]?.disabled) return idx;
    }
    return from;
  };

  const commitSelection = (opt: SelectOption<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = findNextEnabled(activeIndex, 1);
      setActiveIndex(next);
      optionRefs.current[next]?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = findNextEnabled(activeIndex, -1);
      setActiveIndex(prev);
      optionRefs.current[prev]?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) {
        setActiveIndex(first);
        optionRefs.current[first]?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i].disabled) {
          setActiveIndex(i);
          optionRefs.current[i]?.scrollIntoView({ block: 'nearest' });
          break;
        }
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const target = options[activeIndex];
      if (target) commitSelection(target);
    }
  };

  const defaultButtonStyle =
    size === 'sm'
      ? 'h-9 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600 text-xs font-semibold text-stone-800 dark:text-stone-100'
      : 'min-h-10 px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600 text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100';

  const activeOptionId = open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        data-value={value}
        title={title}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full inline-flex items-center justify-between gap-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 disabled:opacity-50 disabled:cursor-not-allowed ${
          buttonClassName ?? defaultButtonStyle
        } ${open ? 'border-amber-500/80 dark:border-amber-500/70 ring-2 ring-amber-500/20' : ''}`}
      >
        <span className="truncate">{selectedOption?.label ?? placeholder ?? ''}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-3.5 h-3.5 shrink-0 text-stone-400 dark:text-stone-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              left: coords.left,
              top: coords.top,
              bottom: coords.bottom,
              width: coords.width,
              maxHeight: coords.maxHeight,
            }}
            className={`z-[95] overflow-y-auto overscroll-contain custom-scrollbar rounded-2xl bg-white dark:bg-[#1c1a17] border border-stone-200/90 dark:border-[#302c27] p-1.5 shadow-[0_0_0_1px_rgba(27,24,21,0.06),0_14px_34px_-10px_rgba(27,24,21,0.22)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_18px_44px_-12px_rgba(0,0,0,0.6)] animate-in fade-in duration-100 ${
              coords.placement === 'top' ? 'slide-in-from-bottom-1' : 'slide-in-from-top-1'
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => commitSelection(opt)}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold'
                      : isActive
                        ? 'bg-stone-100 dark:bg-stone-800/80 text-stone-900 dark:text-stone-100 font-medium'
                        : 'text-stone-700 dark:text-stone-200 font-medium hover:bg-stone-100 dark:hover:bg-stone-800/80'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="block text-[10px] font-normal text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {opt.description}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Check
                      aria-hidden="true"
                      className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
