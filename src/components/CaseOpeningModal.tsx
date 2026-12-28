import { timeLabel, unverifiedDuration } from '../utils/mealDbReview';
import { resolveLocalImage } from '../assets/images';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type { Language, Recipe, RecipeCategory, RecipePantryMatch } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { estimateRecipeCostVnd } from '../utils/mealRandomizer';
import { matchesDietaryExclusions } from '../utils/cookingHelpers';
import {
  isCaseMuted,
  playCaseReveal,
  playCaseTick,
  preloadCaseSounds,
  setCaseMuted,
} from '../services/caseAudio';

const CARD_WIDTH = 132;
const CARD_GAP = 12;
const CELL_WIDTH = CARD_WIDTH + CARD_GAP;
const MIN_REEL_CARDS = 48;
const TAIL_CARDS = 10;
const SPIN_DURATION_MS = 6000;
const TICK_MIN_GAP_MS = 45;

const CATEGORY_META: Record<RecipeCategory, { vi: string; en: string; bar: string; pill: string }> = {
  man: {
    vi: 'Món mặn',
    en: 'Savory',
    bar: 'from-amber-400 via-orange-500 to-amber-600',
    pill: 'border-amber-400/30 bg-amber-500/20 text-amber-200',
  },
  canh: {
    vi: 'Món canh',
    en: 'Soup',
    bar: 'from-sky-400 via-cyan-500 to-sky-600',
    pill: 'border-sky-400/30 bg-sky-500/20 text-sky-200',
  },
  xao: {
    vi: 'Món xào',
    en: 'Stir-fry',
    bar: 'from-emerald-400 via-lime-500 to-emerald-600',
    pill: 'border-emerald-400/30 bg-emerald-500/20 text-emerald-200',
  },
  chay: {
    vi: 'Món chay',
    en: 'Plant-based',
    bar: 'from-lime-400 via-green-500 to-lime-600',
    pill: 'border-lime-400/30 bg-lime-500/20 text-lime-200',
  },
  sang: {
    vi: 'Món sáng',
    en: 'Breakfast',
    bar: 'from-yellow-300 via-amber-400 to-yellow-500',
    pill: 'border-yellow-300/30 bg-yellow-400/20 text-yellow-100',
  },
  trang_mieng: {
    vi: 'Tráng miệng',
    en: 'Dessert',
    bar: 'from-rose-400 via-pink-500 to-rose-600',
    pill: 'border-rose-400/30 bg-rose-500/20 text-rose-200',
  },
};

interface SpinData {
  reel: Recipe[];
  winner: Recipe;
  winnerIndex: number;
}

// Quét lần lượt từng món trong thực đơn rồi mới khựng lại ở món ngẫu nhiên;
// chừa thêm một đoạn băng sau thẻ trúng để hai bên vạch vàng vẫn có món.
function buildSpin(pool: Recipe[]): SpinData {
  const winner = pool[Math.floor(Math.random() * pool.length)];
  const passes = Math.max(1, Math.ceil(MIN_REEL_CARDS / pool.length));
  const reel: Recipe[] = [];
  for (let pass = 0; pass < passes; pass++) reel.push(...pool);
  const winnerIndex = reel.length;
  reel.push(winner);
  for (let tail = 0; tail < TAIL_CARDS; tail++) reel.push(pool[tail % pool.length]);
  return { reel, winner, winnerIndex };
}

interface CaseOpeningModalProps {
  recipes: Recipe[];
  language: Language;
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  excludedAllergens?: string[];
  onClose: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onAssignToTodayMenu?: (recipe: Recipe) => void;
  onOpenDailyMenu: () => void;
}

type CaseQuickFilter = 'vn' | 'all' | 'quick' | 'budget' | 'pantry';

export const CaseOpeningModal: React.FC<CaseOpeningModalProps> = ({
  recipes,
  language,
  pantryMatchMap,
  excludedAllergens = [],
  onClose,
  onSelectRecipe,
  onStartCooking,
  onAssignToTodayMenu,
  onOpenDailyMenu,
}) => {
  const isEn = language === 'en';
  const reducedMotion = useMemo(() => document.documentElement.dataset.motion === 'reduced', []);
  const [quickFilter, setQuickFilter] = useState<CaseQuickFilter>('vn');

  const filteredPool = useMemo(() => {
    const safe = recipes.filter(
      (r) =>
        !matchesDietaryExclusions(r, excludedAllergens)
    );
    const byMode = safe.filter((r) => {
      if (quickFilter === 'vn') return r.cuisineZone === 'vietnam' || r.countryCode === 'VN';
      if (quickFilter === 'quick') return !unverifiedDuration(r) && r.prepTimeMinutes + r.cookTimeMinutes <= 30;
      if (quickFilter === 'budget') return estimateRecipeCostVnd(r) <= 50000;
      if (quickFilter === 'pantry') return (pantryMatchMap?.get(r.id)?.pantryMatchedCount ?? 0) > 0;
      return true;
    });
    return byMode.length > 0 ? byMode : safe;
  }, [recipes, quickFilter, pantryMatchMap, excludedAllergens]);

  const [spin, setSpin] = useState<SpinData | null>(() => (filteredPool.length > 0 ? buildSpin(filteredPool) : null));
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'result'>('idle');
  const [muted, setMuted] = useState(() => isCaseMuted());
  const reelRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const targetOffsetRef = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const filterMountRef = useRef(true);

  useEffect(() => {
    if (filterMountRef.current) {
      filterMountRef.current = false;
      return;
    }
    setSpin(filteredPool.length > 0 ? buildSpin(filteredPool) : null);
    setPhase('idle');
  }, [quickFilter]);

  useModalA11y(true, onClose);

  useEffect(() => {
    closeButtonRef.current?.focus();
    preloadCaseSounds();
  }, []);

  // Tự động kích hoạt quay mỗi khi vào trạng thái idle (lúc mở modal hoặc sau khi đổi bộ lọc).
  useEffect(() => {
    if (phase !== 'idle' || !spin) return;
    const timer = window.setTimeout(() => {
      setPhase((current) => (current === 'idle' ? 'spinning' : current));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [phase, spin]);

  useEffect(() => {
    if (phase !== 'spinning' || !spin) return;
    const reel = reelRef.current;
    const viewport = viewportRef.current;
    if (!reel || !viewport) return;

    const viewportWidth = viewport.clientWidth;
    const jitter = (Math.random() - 0.5) * CARD_WIDTH * 0.3;
    const winnerCard = reel.children[spin.winnerIndex] as HTMLElement | undefined;
    const firstCard = reel.children[0] as HTMLElement | undefined;
    const secondCard = reel.children[1] as HTMLElement | undefined;
    const cellWidth =
      firstCard && secondCard ? secondCard.offsetLeft - firstCard.offsetLeft : CELL_WIDTH;
    const winnerCenter = winnerCard
      ? winnerCard.offsetLeft + winnerCard.offsetWidth / 2
      : spin.winnerIndex * CELL_WIDTH + CARD_WIDTH / 2;
    const target = winnerCenter - viewportWidth / 2 + jitter;
    targetOffsetRef.current = target;

    reel.style.transition = 'none';
    reel.style.transform = 'translate3d(0, 0, 0)';
    void reel.offsetWidth;

    let confettiTimer: number | undefined;
    const land = () => {
      setPhase('result');
      if (reducedMotion) return;
      playCaseReveal();
      const gold = ['#f59e0b', '#fbbf24', '#f97316', '#fde68a', '#ffffff'];
      confetti({
        particleCount: 110,
        spread: 75,
        startVelocity: 42,
        origin: { x: 0.5, y: 0.55 },
        colors: gold,
        ticks: 170,
        disableForReducedMotion: reducedMotion,
      });
      confettiTimer = window.setTimeout(() => {
        confetti({ angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, particleCount: 55, colors: gold, disableForReducedMotion: reducedMotion });
        confetti({ angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, particleCount: 55, colors: gold, disableForReducedMotion: reducedMotion });
      }, 180);
    };

    if (reducedMotion) {
      reel.style.transform = `translate3d(${-target}px, 0, 0)`;
      land();
      return () => {
        if (confettiTimer !== undefined) window.clearTimeout(confettiTimer);
      };
    }

    let raf = 0;
    const start = performance.now();
    let lastCell = -1;
    let lastTickAt = 0;

    const frame = (now: number) => {
      const progress = Math.min(1, (now - start) / SPIN_DURATION_MS);
      const eased =
        progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      const x = -target * eased;
      reel.style.transform = `translate3d(${x}px, 0, 0)`;

      const centeredCell = Math.floor((-x + viewportWidth / 2) / cellWidth);
      if (centeredCell !== lastCell) {
        lastCell = centeredCell;
        if (now - lastTickAt >= TICK_MIN_GAP_MS) {
          playCaseTick();
          lastTickAt = now;
        }
      }

      if (progress < 1) {
        raf = requestAnimationFrame(frame);
      } else {
        land();
      }
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      if (confettiTimer !== undefined) window.clearTimeout(confettiTimer);
    };
  }, [phase, spin, reducedMotion]);

  const winnerTitle = spin ? (isEn && spin.winner.titleEn ? spin.winner.titleEn : spin.winner.title) : '';

  const handleRespin = () => {
    if (!filteredPool.length) return;
    setSpin(buildSpin(filteredPool));
    setPhase('spinning');
    playCaseTick();
  };

  const handleInstantReveal = () => {
    if (!spin) return;
    const reel = reelRef.current;
    const viewport = viewportRef.current;
    if (reel && viewport) {
      const target =
        targetOffsetRef.current ??
        spin.winnerIndex * CELL_WIDTH + CARD_WIDTH / 2 - viewport.clientWidth / 2;
      reel.style.transition = 'none';
      reel.style.transform = `translate3d(${-target}px, 0, 0)`;
    }
    setPhase('result');
    playCaseReveal();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setCaseMuted(next);
    if (!next) playCaseTick();
  };

  const handleViewRecipe = () => {
    if (!spin) return;
    onClose();
    onSelectRecipe(spin.winner);
  };

  const handleCook = () => {
    if (!spin) return;
    onClose();
    onStartCooking(spin.winner);
  };

  const handleDailyMenu = () => {
    onClose();
    onOpenDailyMenu();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto overscroll-contain bg-stone-950/95 p-3 backdrop-blur-md animate-in fade-in duration-200 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Lucky dish case' : 'Rương món ngon'}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 8%, rgba(245,158,11,0.18), transparent 55%), radial-gradient(ellipse at 50% 100%, rgba(249,115,22,0.12), transparent 60%)',
        }}
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={handleToggleMute}
        aria-pressed={muted}
        aria-label={muted ? (isEn ? 'Unmute case sounds' : 'Bật tiếng rương') : isEn ? 'Mute case sounds' : 'Tắt tiếng rương'}
        title={muted ? (isEn ? 'Unmute case sounds' : 'Bật tiếng rương') : isEn ? 'Mute case sounds' : 'Tắt tiếng rương'}
        className={`absolute right-16 top-3 z-30 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border transition-colors ${
          muted
            ? 'border-white/10 bg-white/5 text-stone-400 hover:bg-white/15 hover:text-stone-200'
            : 'border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
        }`}
      >
        {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>

      <button
        ref={closeButtonRef}
        type="button"
        onClick={onClose}
        aria-label={isEn ? 'Close' : 'Đóng'}
        className="absolute right-3 top-3 z-30 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/10 bg-white/10 text-stone-200 transition-colors hover:bg-white/20 hover:text-white"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative z-10 my-auto w-full max-w-4xl">
        {/* Quick pre-spin filters */}
        <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
          {([
            { id: 'vn', vi: 'Món Việt', en: 'Vietnamese' },
            { id: 'quick', vi: 'Nhanh <= 30p', en: 'Quick <= 30m' },
            { id: 'budget', vi: 'Dưới 50k', en: 'Under 50k' },
            { id: 'pantry', vi: 'Từ Tủ Lạnh', en: 'From Fridge' },
            { id: 'all', vi: 'Tất cả món', en: 'All dishes' },
          ] as const).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setQuickFilter(pill.id)}
              className={`h-8 px-3 rounded-full border text-xs font-medium transition-colors ${
                quickFilter === pill.id
                  ? 'border-amber-400 bg-amber-500 text-stone-950 font-semibold'
                  : 'border-white/15 bg-white/5 text-stone-300 hover:bg-white/10'
              }`}
            >
              {isEn ? pill.en : pill.vi}
            </button>
          ))}
          {phase === 'spinning' && (
            <button
              type="button"
              onClick={handleInstantReveal}
              className="h-8 px-3 rounded-full border border-emerald-400/40 bg-emerald-500/20 text-emerald-200 text-xs font-semibold hover:bg-emerald-500/30 transition-colors"
            >
              {isEn ? 'Skip spin' : 'Hiện ngay'}
            </button>
          )}
        </div>
        <div>
          <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-300">
            {isEn ? 'Lucky Dish Case' : 'Rương Món Ngon'}
          </span>
          <h2 className="mt-2 text-2xl font-heading font-semibold tracking-tight text-white sm:text-3xl">
            {isEn ? 'What to Cook Today?' : 'Hôm Nay Ăn Gì?'}
          </h2>
          <p className="mt-1 text-xs text-stone-300 sm:text-sm">
            {isEn
              ? 'Open the case and let the kitchen pick your dish.'
              : 'Quay rương chọn món - để nhà bếp quyết định thay bạn.'}
          </p>
        </div>

        {!spin ? (
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-8 text-center">
            <p className="text-sm font-semibold text-stone-200">
              {isEn ? 'No dishes available to spin yet.' : 'Chưa có món nào để quay.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-500 px-5 text-sm font-bold text-stone-950 hover:bg-amber-400"
            >
              {isEn ? 'Close' : 'Đóng'}
            </button>
          </div>
        ) : (
          <>
            <div
              ref={viewportRef}
              className="relative mt-4 h-[200px] overflow-hidden rounded-2xl border border-white/10 bg-stone-900/70 shadow-[inset_0_0_40px_rgba(0,0,0,0.6)] sm:mt-5 sm:h-[228px]"
            >
              <div
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-stone-950 to-transparent sm:w-16"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-stone-950 to-transparent sm:w-16"
                aria-hidden="true"
              />

              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
                aria-hidden="true"
              >
                <div className="h-0 w-0 border-x-[9px] border-t-[12px] border-x-transparent border-t-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]" />
                <div className="w-[3px] flex-1 bg-gradient-to-b from-amber-400 via-amber-200 to-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.9)]" />
                <div className="h-0 w-0 border-x-[9px] border-b-[12px] border-x-transparent border-b-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]" />
              </div>

              {phase === 'result' && !reducedMotion && (
                <div
                  className="pointer-events-none absolute inset-0 z-10 animate-[case-flash_750ms_ease-out_forwards] bg-amber-200/70"
                  aria-hidden="true"
                />
              )}

              <div ref={reelRef} className="absolute inset-y-0 left-0 flex items-center gap-3 will-change-transform">
                {spin.reel.map((dish, index) => {
                  const meta = CATEGORY_META[dish.category];
                  const isWinner = index === spin.winnerIndex && phase === 'result';
                  return (
                    <div
                      key={`${dish.id}-${index}`}
                      className={`flex h-[172px] w-[132px] shrink-0 flex-col rounded-xl border bg-stone-800/90 p-2 transition-[color,background-color,border-color,box-shadow,transform] duration-300 ${
                        isWinner
                          ? 'scale-[1.06] border-amber-300 bg-stone-800 shadow-[0_0_34px_rgba(251,191,36,0.55)] ring-2 ring-amber-300/80'
                          : 'border-white/10'
                      }`}
                    >
                      <div className="h-[88px] overflow-hidden rounded-lg bg-stone-700">
                        <img
                          src={resolveLocalImage(dish.image)}
                          alt=""
                          loading="eager"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className={`mt-1.5 h-1 rounded-full bg-gradient-to-r ${meta.bar}`} />
                      <h4 className="mt-1 line-clamp-2 text-[11px] font-bold leading-tight text-white">
                        {isEn && dish.titleEn ? dish.titleEn : dish.title}
                      </h4>
                      <div className="mt-auto flex items-center justify-between pt-1 text-[10px] font-medium text-stone-400 tabular-nums">
                        <span>{dish.calories} kcal</span>
                        <span>
                          {timeLabel(dish, isEn)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {phase !== 'result' ? (
              <p className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-amber-200" role="status">
                <RotateCw className={`h-4 w-4 ${phase === 'spinning' ? 'animate-spin' : ''}`} />
                {phase === 'spinning'
                  ? isEn
                    ? 'Opening the case…'
                    : 'Đang quay rương…'
                  : isEn
                    ? 'Getting ready…'
                    : 'Chuẩn bị quay…'}
              </p>
            ) : (
              <div
                className="mt-4 rounded-2xl border border-amber-400/30 bg-white/5 p-4 shadow-2xl backdrop-blur-sm animate-in fade-in slide-in-from-bottom-3 duration-300 sm:p-5"
                role="status"
                aria-live="polite"
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="relative shrink-0">
                    <img
                      src={resolveLocalImage(spin.winner.image)}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 rounded-xl border border-amber-300/40 object-cover sm:h-24 sm:w-24"
                    />
                    <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-stone-950">
                      {isEn ? 'Winner' : 'Trúng rồi'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${CATEGORY_META[spin.winner.category].pill}`}
                    >
                      {isEn ? CATEGORY_META[spin.winner.category].en : CATEGORY_META[spin.winner.category].vi}
                    </span>
                    <h3 className="mt-1.5 line-clamp-2 text-lg font-heading font-semibold leading-snug text-white sm:text-2xl">
                      {winnerTitle}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-300 tabular-nums">
                      <span>{spin.winner.calories} kcal</span>
                      <span aria-hidden="true" className="text-stone-500">·</span>
                      <span>
                        {timeLabel(spin.winner, isEn)}
                      </span>
                      <span aria-hidden="true" className="text-stone-500">·</span>
                      <span>
                        {spin.winner.servings} {isEn ? 'servings' : 'phần'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleViewRecipe}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 transition-colors hover:bg-amber-400"
                  >
                    {isEn ? 'View recipe' : 'Xem công thức'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCook}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/20"
                  >
                    {isEn ? 'Cook now' : 'Nấu ngay'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onAssignToTodayMenu && spin) {
                        onAssignToTodayMenu(spin.winner);
                      }
                      handleDailyMenu();
                    }}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
                  >
                    {isEn ? 'Assign to today menu' : 'Gắn vào mâm cơm hôm nay'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRespin}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2.5 text-sm font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
                  >
                    <RotateCw className="h-4 w-4" />
                    {isEn ? 'Spin again' : 'Quay lại'}
                  </button>
                </div>
              </div>
            )}

            <p className="mt-3 text-center text-[11px] text-stone-500">
              {isEn ? 'Just for fun - a random pick, not a bet.' : 'Chỉ để vui - quay ngẫu nhiên, không phải cá cược.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
};
