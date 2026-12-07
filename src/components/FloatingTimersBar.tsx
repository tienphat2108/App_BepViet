import React, { useState } from 'react';
import { Timer, Play, Pause, Plus, X, RotateCcw, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { KitchenTimer, Language } from '../types';
import { MOTION_EASE, MOTION_SPRING } from './ui/MotionPrimitives';

interface FloatingTimersBarProps {
  timers: KitchenTimer[];
  language: Language;
  onToggleTimer: (id: string) => void;
  onAdjustTimer: (id: string, deltaSeconds: number) => void;
  onResetTimer: (id: string) => void;
  onRemoveTimer: (id: string) => void;
  onAddCustomTimer: (label: string, minutes: number) => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FloatingTimersBar: React.FC<FloatingTimersBarProps> = ({
  timers,
  language,
  onToggleTimer,
  onAdjustTimer,
  onResetTimer,
  onRemoveTimer,
  onAddCustomTimer,
}) => {
  const isEn = language === 'en';
  const [expanded, setExpanded] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customMinutes, setCustomMinutes] = useState(10);

  if (timers.length === 0) return null;

  const runningCount = timers.filter((t) => t.isRunning && !t.completed).length;
  const completedCount = timers.filter((t) => t.completed).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.min(180, Math.max(1, Number(customMinutes) || 5));
    onAddCustomTimer(customLabel.trim() || (isEn ? `Timer ${mins}m` : `Nồi ${mins} phút`), mins);
    setCustomLabel('');
    setCustomMinutes(10);
    setShowAdd(false);
  };

  return (
    <motion.aside
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={MOTION_SPRING}
      aria-label={isEn ? 'Active kitchen timers' : 'Đồng hồ hẹn giờ bếp đang chạy'}
      className="fixed left-3 sm:left-5 bottom-20 lg:bottom-5 z-40 w-[calc(100vw-24px)] max-w-sm rounded-2xl bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-stone-200 dark:border-stone-700 shadow-xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800/80 border-b border-stone-200 dark:border-stone-700">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left min-w-0 flex-1"
        >
          <Timer className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
            {isEn ? 'Kitchen Timers' : 'Hẹn giờ đa luồng'}
          </span>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 tabular-nums">
            {completedCount > 0
              ? isEn ? `${completedCount} done` : `${completedCount} xong`
              : isEn ? `${runningCount}/${timers.length} active` : `${runningCount}/${timers.length} chạy`}
          </span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setShowAdd((v) => !v);
            }}
            aria-label={isEn ? 'Add timer' : 'Thêm đồng hồ mới'}
            className="w-7 h-7 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 inline-flex items-center justify-center transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? (isEn ? 'Collapse' : 'Thu gọn') : (isEn ? 'Expand' : 'Mở rộng')}
            className="w-7 h-7 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 inline-flex items-center justify-center transition-colors"
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: MOTION_EASE }}
            className="p-2.5 space-y-2 max-h-64 overflow-y-auto"
          >
            {showAdd && (
              <form
                onSubmit={handleCreate}
                className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder={isEn ? 'e.g. Simmer soup' : 'VD: Ninh canh'}
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
                />
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value))}
                  className="w-16 h-8 px-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-center tabular-nums"
                />
                <button
                  type="submit"
                  className="h-8 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
                >
                  {isEn ? 'Add' : 'Thêm'}
                </button>
              </form>
            )}

            {timers.map((timer) => (
              <div
                key={timer.id}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                  timer.completed
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-stone-800 dark:text-stone-100 truncate">
                    {timer.label}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {timer.completed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isEn ? 'Time is up' : 'Đã hết giờ'}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        {formatClock(timer.remainingSeconds)}
                      </span>
                    )}
                    {!timer.completed && (
                      <button
                        type="button"
                        onClick={() => onAdjustTimer(timer.id, 60)}
                        className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-[10px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 tabular-nums"
                      >
                        +1p
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!timer.completed && (
                    <button
                      type="button"
                      onClick={() => onToggleTimer(timer.id)}
                      aria-label={timer.isRunning ? (isEn ? 'Pause' : 'Tạm dừng') : (isEn ? 'Start' : 'Chạy')}
                      className="w-8 h-8 rounded-lg bg-amber-600 hover:bg-amber-700 text-white inline-flex items-center justify-center transition-colors"
                    >
                      {timer.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onResetTimer(timer.id)}
                    aria-label={isEn ? 'Reset' : 'Đặt lại'}
                    className="w-8 h-8 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveTimer(timer.id)}
                    aria-label={isEn ? 'Remove' : 'Xóa'}
                    className="w-8 h-8 rounded-lg text-stone-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
};
