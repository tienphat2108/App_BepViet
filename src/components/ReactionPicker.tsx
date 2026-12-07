import React, { useEffect, useRef, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import type { Language, ReactionType } from '../types';

export interface ReactionMeta {
  id: ReactionType;
  emoji: string;
  labelVi: string;
  labelEn: string;
  textClass: string;
  activeBgClass: string;
  badgeBgClass: string;
}

export const REACTION_LIST: ReactionMeta[] = [
  {
    id: 'like',
    emoji: '👍',
    labelVi: 'Thích',
    labelEn: 'Like',
    textClass: 'text-sky-600 dark:text-sky-400',
    activeBgClass: 'bg-sky-50/80 dark:bg-sky-950/40',
    badgeBgClass: 'bg-sky-500',
  },
  {
    id: 'love',
    emoji: '❤️',
    labelVi: 'Yêu thích',
    labelEn: 'Love',
    textClass: 'text-rose-600 dark:text-rose-400',
    activeBgClass: 'bg-rose-50/80 dark:bg-rose-950/40',
    badgeBgClass: 'bg-rose-500',
  },
  {
    id: 'haha',
    emoji: '😂',
    labelVi: 'Haha',
    labelEn: 'Haha',
    textClass: 'text-amber-600 dark:text-amber-400',
    activeBgClass: 'bg-amber-50/80 dark:bg-amber-950/40',
    badgeBgClass: 'bg-amber-500',
  },
  {
    id: 'wow',
    emoji: '😮',
    labelVi: 'Wow',
    labelEn: 'Wow',
    textClass: 'text-amber-600 dark:text-amber-400',
    activeBgClass: 'bg-amber-50/80 dark:bg-amber-950/40',
    badgeBgClass: 'bg-amber-500',
  },
  {
    id: 'sad',
    emoji: '😢',
    labelVi: 'Khóc',
    labelEn: 'Sad',
    textClass: 'text-sky-600 dark:text-sky-400',
    activeBgClass: 'bg-sky-50/80 dark:bg-sky-950/40',
    badgeBgClass: 'bg-sky-500',
  },
  {
    id: 'angry',
    emoji: '😡',
    labelVi: 'Tức giận',
    labelEn: 'Angry',
    textClass: 'text-red-600 dark:text-red-400',
    activeBgClass: 'bg-red-50/80 dark:bg-red-950/40',
    badgeBgClass: 'bg-red-500',
  },
  {
    id: 'star',
    emoji: '⭐',
    labelVi: 'Ngôi sao',
    labelEn: 'Star',
    textClass: 'text-yellow-600 dark:text-yellow-400',
    activeBgClass: 'bg-yellow-50/80 dark:bg-yellow-950/40',
    badgeBgClass: 'bg-yellow-500',
  },
];

export const REACTION_BY_ID: Record<ReactionType, ReactionMeta> = REACTION_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ReactionType, ReactionMeta>
);

export function getReactionMeta(reaction?: ReactionType | null): ReactionMeta {
  return (reaction && REACTION_BY_ID[reaction]) || REACTION_BY_ID.like;
}

interface ReactionPickerProps {
  reaction?: ReactionType | null;
  language: Language;
  onSelectReaction: (reaction: ReactionType | null) => void;
  buttonClassName?: string;
  compact?: boolean;
}

const stopPropagation = (e: React.SyntheticEvent) => e.stopPropagation();

export const ReactionPicker: React.FC<ReactionPickerProps> = ({
  reaction,
  language,
  onSelectReaction,
  buttonClassName = '',
  compact = false,
}) => {
  const isEn = language === 'en';
  const [open, setOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<ReactionType | null>(null);
  const [pulse, setPulse] = useState(false);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const longPressRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (longPressRef.current !== null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!open) return;
    const onPointerOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHoveredId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setHoveredId(null);
      }
    };
    document.addEventListener('pointerdown', onPointerOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) return;
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, 110);
  };

  const handleMouseLeave = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setHoveredId(null);
    }, 240);
  };

  const choose = (next: ReactionType | null) => {
    clearTimers();
    setOpen(false);
    setHoveredId(null);
    onSelectReaction(next);
    if (next) {
      setPulse(true);
      window.setTimeout(() => setPulse(false), 320);
    }
  };

  const handleButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    choose(reaction ? null : 'like');
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    longPressedRef.current = false;
    longPressRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      setOpen(true);
    }, 360);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (longPressRef.current !== null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  const activeMeta = reaction ? REACTION_BY_ID[reaction] : null;
  const activeClasses = activeMeta
    ? `${activeMeta.textClass} ${activeMeta.activeBgClass}`
    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800';

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerDown={stopPropagation}
      onPointerUp={stopPropagation}
      onClick={stopPropagation}
      className="relative flex items-stretch w-full"
    >
      {open && (
        <div
          role="toolbar"
          aria-label={isEn ? 'Choose reaction' : 'Chọn cảm xúc'}
          className="reaction-dock absolute left-1 sm:left-2 bottom-full mb-2.5 z-40 flex items-center gap-0.5 sm:gap-1 px-2 py-1.5 rounded-full bg-white/95 dark:bg-stone-800/95 backdrop-blur-md border border-stone-200/90 dark:border-stone-700 shadow-2xl shadow-stone-950/20"
        >
          {/* Cầu nối vô hình giúp di chuột từ nút lên khay không bị tắt */}
          <span aria-hidden="true" className="absolute -bottom-3 left-0 right-0 h-3" />

          {REACTION_LIST.map((item, idx) => {
            const isHovered = hoveredId === item.id;
            const isSelected = reaction === item.id;
            const label = isEn ? item.labelEn : item.labelVi;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={label}
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  choose(isSelected ? null : item.id);
                }}
                style={{ animationDelay: `${idx * 26}ms` }}
                className={`reaction-item relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[21px] sm:text-[23px] leading-none cursor-pointer select-none transition-transform duration-150 ease-out will-change-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isHovered
                    ? 'scale-[1.38] -translate-y-2 z-10'
                    : isSelected
                      ? 'scale-110 bg-amber-50 dark:bg-amber-950/50'
                      : 'hover:scale-[1.38] hover:-translate-y-2'
                }`}
              >
                {isHovered && (
                  <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[10px] font-bold whitespace-nowrap shadow-md">
                    {label}
                  </span>
                )}
                <span aria-hidden="true">{item.emoji}</span>
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={handleButtonClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        aria-pressed={Boolean(reaction)}
        aria-haspopup="true"
        aria-expanded={open}
        className={`w-full flex items-center justify-center gap-1.5 ${
          compact ? 'py-2 rounded-xl text-xs font-bold' : 'py-2.5 text-xs font-semibold'
        } transition-colors select-none ${activeClasses} ${buttonClassName}`}
      >
        {activeMeta ? (
          <span
            aria-hidden="true"
            className={`inline-flex items-center justify-center text-[15px] leading-none transition-transform duration-200 ${
              pulse ? 'scale-125' : 'scale-100'
            }`}
          >
            {activeMeta.emoji}
          </span>
        ) : (
          <ThumbsUp className="w-4 h-4 shrink-0" />
        )}
        <span className="truncate">
          {activeMeta
            ? isEn
              ? activeMeta.labelEn
              : activeMeta.labelVi
            : isEn
              ? 'Like'
              : 'Thích'}
        </span>
      </button>
    </div>
  );
};
