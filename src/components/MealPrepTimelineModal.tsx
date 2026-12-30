import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import type { Language, Recipe } from '../types';
import { buildMultiDishTimeline } from '../utils/mealTimeline';
import { AnimatedDialog } from './ui/MotionPrimitives';

function formatElapsedClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface MealPrepTimelineModalProps {
  open: boolean;
  mealLabel: string;
  dishes: Recipe[];
  language: Language;
  onStartTimer: (label: string, seconds: number, recipeTitle?: string, reminders?: import('../types').KitchenTimer['reminders']) => void;
  onClose: () => void;
}

export const MealPrepTimelineModal: React.FC<MealPrepTimelineModalProps> = ({
  open,
  mealLabel,
  dishes,
  language,
  onStartTimer,
  onClose,
}) => {
  const isEn = language === 'en';
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [liveActive, setLiveActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [voiceGuide, setVoiceGuide] = useState(true);
  const spokenPhaseIdsRef = useRef<Set<string>>(new Set());
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  useModalA11y(open, onClose);

  const timelineKey = `${mealLabel}|${dishes.map((d) => d.id).join(',')}`;
  useEffect(() => {
    setCheckedIds([]);
    setLiveActive(false);
    setElapsedSeconds(0);
    spokenPhaseIdsRef.current = new Set();
  }, [timelineKey]);

  const timeline = useMemo(() => buildMultiDishTimeline(dishes), [dishes]);
  const totalPlannedSeconds = Math.max(60, timeline.totalParallelMinutes * 60);
  const elapsedMinutes = elapsedSeconds / 60;

  useEffect(() => {
    if (!open || !liveActive) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, liveActive]);

  useEffect(() => {
    if (!open || !liveActive) {
      void wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
      return;
    }
    let cancelled = false;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      void nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (cancelled) {
            void sentinel.release().catch(() => {});
          } else {
            wakeLockRef.current = sentinel;
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      void wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [open, liveActive]);

  useEffect(() => {
    if (!open && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [open]);

  const remainingPhases = useMemo(
    () => timeline.phases.filter((item) => !checkedIds.includes(item.id)),
    [timeline.phases, checkedIds],
  );
  const activePhase = useMemo(() => {
    if (remainingPhases.length === 0) return null;
    const due = remainingPhases.filter((item) => item.minuteMark <= elapsedMinutes);
    return due[due.length - 1] ?? remainingPhases[0];
  }, [remainingPhases, elapsedMinutes]);
  const nextPhase = useMemo(
    () => (activePhase ? remainingPhases.find((item) => item.id !== activePhase.id) ?? null : null),
    [remainingPhases, activePhase],
  );

  // Tự đọc bước khi đồng hồ nấu song song chạm mốc phút của bước đó.
  useEffect(() => {
    if (!open || !liveActive || !voiceGuide || !activePhase) return;
    if (activePhase.minuteMark > elapsedMinutes) return;
    if (spokenPhaseIdsRef.current.has(activePhase.id)) return;
    spokenPhaseIdsRef.current.add(activePhase.id);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const dishName = isEn ? activePhase.recipeTitleEn : activePhase.recipeTitle;
    const text = isEn ? activePhase.instructionEn : activePhase.instructionVi;
    const utterance = new SpeechSynthesisUtterance(`${dishName}: ${text}`);
    utterance.lang = isEn ? 'en-US' : 'vi-VN';
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  }, [open, liveActive, voiceGuide, activePhase, elapsedMinutes, isEn]);

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleResetLive = () => {
    setLiveActive(false);
    setElapsedSeconds(0);
    spokenPhaseIdsRef.current = new Set();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const progressPct = Math.min(100, Math.round((elapsedSeconds / totalPlannedSeconds) * 100));

  return (
    <AnimatedDialog
      open={open}
      onClose={onClose}
      ariaLabel={isEn ? 'Multi-dish cooking timeline' : 'Lộ trình nấu song song cả mâm cơm'}
      maxWidthClass="max-w-2xl"
    >
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50">
              {isEn ? `Parallel cooking plan: ${mealLabel}` : `Nấu song song cả mâm: ${mealLabel}`}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums mt-0.5">
              {isEn
                ? `Estimated ${timeline.totalParallelMinutes} mins total (saves ~${timeline.savedMinutes} mins vs cooking one by one)`
                : `Ước tính ${timeline.totalParallelMinutes} phút xong cả mâm (tiết kiệm ~${timeline.savedMinutes} phút so với nấu từng món)`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="min-h-11 min-w-11 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dishes summary strip */}
        <div className="flex flex-wrap gap-2">
          {timeline.dishes.map((dish) => (
            <span
              key={dish.id}
              className="inline-flex items-center px-3 py-1.5 rounded-full bg-stone-100 dark:bg-stone-800 text-xs font-medium text-stone-700 dark:text-stone-200"
            >
              {isEn ? dish.titleEn || dish.title : dish.title}
            </span>
          ))}
        </div>

        {/* Live Parallel Kitchen Conductor */}
        {timeline.phases.length > 0 && (
          <div
            data-parallel-live={liveActive ? 'running' : 'idle'}
            className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLiveActive((prev) => !prev)}
                  className="min-h-11 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {liveActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {liveActive
                    ? isEn ? 'Pause cooking' : 'Tạm dừng mâm'
                    : elapsedSeconds > 0
                      ? isEn ? 'Resume cooking' : 'Tiếp tục nấu'
                      : isEn ? 'Start parallel cooking' : 'Bắt đầu nấu cả mâm'}
                </button>
                {elapsedSeconds > 0 && (
                  <button
                    type="button"
                    onClick={handleResetLive}
                    aria-label={isEn ? 'Reset parallel clock' : 'Đặt lại đồng hồ mâm cơm'}
                    className="min-h-11 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isEn ? 'Reset' : 'Đặt lại'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setVoiceGuide((prev) => !prev)}
                  aria-pressed={voiceGuide}
                  className="min-h-11 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {voiceGuide ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  {isEn ? 'Auto-read' : 'Đọc khi tới bước'}
                </button>
              </div>
              <div className="text-right tabular-nums text-xs text-stone-500 dark:text-stone-400">
                <span data-parallel-clock className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  {formatElapsedClock(elapsedSeconds)}
                </span>{' '}/ {formatElapsedClock(totalPlannedSeconds)}
              </div>
            </div>

            <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
              <div style={{ width: `${progressPct}%` }} className="h-full bg-amber-700 rounded-full" />
            </div>

            {(liveActive || elapsedSeconds > 0) && activePhase && (
              <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
                    {isEn ? 'Do right now' : 'Đang làm ngay lúc này'} · {isEn ? activePhase.recipeTitleEn : activePhase.recipeTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleChecked(activePhase.id)}
                    className="h-9 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-semibold"
                  >
                    {isEn ? 'Mark done' : 'Xong bước này'}
                  </button>
                </div>
                <p className="text-xs sm:text-sm font-medium text-stone-800 dark:text-stone-100 leading-relaxed">
                  {isEn ? activePhase.instructionEn : activePhase.instructionVi}
                </p>
                {nextPhase && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    {isEn ? 'Up next' : 'Tiếp theo'} (+{nextPhase.minuteMark}{isEn ? 'm' : 'p'}):{' '}
                    <strong className="text-stone-700 dark:text-stone-200">
                      {isEn ? nextPhase.recipeTitleEn : nextPhase.recipeTitle}
                    </strong>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Shared Prep Callout */}
        {timeline.sharedPrepItems.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60">
            <div className="text-xs text-emerald-900 dark:text-emerald-200">
              <span className="font-semibold">
                {isEn ? 'Prep once for all dishes: ' : 'Sơ chế chung 1 lần cho cả mâm: '}
              </span>
              <span>{timeline.sharedPrepItems.join(', ')}</span>
            </div>
          </div>
        )}

        {/* Parallel Phases Timeline */}
        <ol className="space-y-2.5">
          {timeline.phases.map((item) => {
            const done = checkedIds.includes(item.id);
            const isCurrent = (liveActive || elapsedSeconds > 0) && activePhase?.id === item.id;
            const phaseLabel =
              item.phase === 'prep'
                ? isEn ? 'Prep' : 'Sơ chế'
                : item.phase === 'finish'
                  ? isEn ? 'Finish hot' : 'Chốt nóng'
                  : isEn ? 'Cook' : 'Bắt bếp';
            return (
              <li
                key={item.id}
                data-phase-active={isCurrent ? 'true' : 'false'}
                className={`p-3.5 rounded-2xl border transition-colors ${
                  done
                    ? 'bg-stone-50 dark:bg-stone-900/50 border-stone-200 dark:border-stone-800 opacity-65'
                    : isCurrent
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                      : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    aria-pressed={done}
                    onClick={() => toggleChecked(item.id)}
                    aria-label={isEn ? 'Mark step done' : 'Đánh dấu hoàn thành bước'}
                    className="-ml-2 -mt-2 min-h-11 min-w-11 inline-flex items-center justify-center shrink-0 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                        done
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-stone-300 dark:border-stone-600'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        +{item.minuteMark}{isEn ? 'm' : 'p'} → +{item.minuteMark + item.durationMinutes}{isEn ? 'm' : 'p'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-medium">
                        {phaseLabel}
                      </span>
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        {isEn ? item.recipeTitleEn : item.recipeTitle}
                      </span>
                    </div>
                    <p className={`mt-1 text-xs leading-relaxed ${done ? 'line-through text-stone-400' : 'text-stone-700 dark:text-stone-300'}`}>
                      {isEn ? item.instructionEn : item.instructionVi}
                    </p>
                    {item.reminders?.map(r => (
                      <p key={r.atSeconds} className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                        {isEn ? 'Reminder after' : 'Nhắc sau'} {r.atSeconds / 60} {isEn ? 'min' : 'phút'} · {r.action}
                      </p>
                    ))}
                  </div>

                  {item.timerSeconds && item.timerSeconds >= 60 && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartTimer(
                          `${isEn ? item.recipeTitleEn : item.recipeTitle} (${Math.round(item.timerSeconds! / 60)}p)`,
                          item.timerSeconds!,
                          item.recipeTitle, item.reminders
                        )
                      }
                      className="shrink-0 min-h-11 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors tabular-nums"
                    >
                      {isEn ? `Timer ${Math.round(item.timerSeconds / 60)}m` : `Hẹn ${Math.round(item.timerSeconds / 60)}p`}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </AnimatedDialog>
  );
};
