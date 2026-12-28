import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, X } from 'lucide-react';
import { paths } from '../data/cookingAcademy';
import { CORE_VIETNAMESE_RECIPES } from '../data/coreRecipes';
import { resolveLocalImage, handleRecipeImageError } from '../assets/images';
import { useModalA11y } from '../hooks/useModalA11y';
import { level, loadProgress, percent, saveAnswer } from '../services/academyProgress';
import type { Language, Recipe } from '../types';

interface Props {
  open: boolean;
  language: Language;
  userId?: string;
  recipes?: Recipe[];
  onClose: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
}

type BaseLesson = (typeof paths)[number]['lessons'][number];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const EMPTY_PROGRESS: Record<string, number> = {};

const DIFFICULTY_META: Record<
  BaseLesson['difficulty'],
  { vi: string; en: string; cls: string }
> = {
  basic: {
    vi: 'Nền tảng',
    en: 'Core',
    cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
  },
  intermediate: {
    vi: 'Vận dụng',
    en: 'Applied',
    cls: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  practical: {
    vi: 'Thực chiến',
    en: 'Kitchen Pro',
    cls: 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

export function CookingAcademyModal(props: Props) {
  useModalA11y(props.open, props.onClose);
  return props.open ? <Academy key={props.userId ?? 'guest'} {...props} /> : null;
}

function Academy({
  language: lang,
  userId,
  recipes = CORE_VIETNAMESE_RECIPES,
  onClose,
  onSelectRecipe,
}: Props) {
  const en = lang === 'en';
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(() => loadProgress(userId));
  const [error, setError] = useState(false);
  const mobileTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const desktopTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const statusRefs = useRef<Record<string, HTMLParagraphElement | null>>({});

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
    orientation: 'horizontal' | 'vertical'
  ) => {
    const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
    const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
    let targetIdx: number | null = null;
    if (e.key === nextKey) targetIdx = (idx + 1) % paths.length;
    else if (e.key === prevKey) targetIdx = (idx - 1 + paths.length) % paths.length;
    else if (e.key === 'Home') targetIdx = 0;
    else if (e.key === 'End') targetIdx = paths.length - 1;
    if (targetIdx === null) return;
    e.preventDefault();
    setActiveIndex(targetIdx);
    const refs = orientation === 'vertical' ? desktopTabRefs : mobileTabRefs;
    refs.current[targetIdx]?.focus();
  };

  const data = progress ?? EMPTY_PROGRESS;
  const recipeById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const activePath = paths[activeIndex] ?? paths[0];
  const activePathPct = percent(activePath.lessons, data);

  const overall = useMemo(() => {
    const allLessons = paths.flatMap((p) => p.lessons);
    const completed = allLessons.filter((l) => data[l.id] === l.answer).length;
    const total = allLessons.length;
    return {
      completed,
      total,
      pct: total > 0 ? Math.round((completed / total) * 100) : 0,
      currentLevel: level(data),
      maxLevel: paths.length + 1,
    };
  }, [data]);

  const activeDoneCount = activePath.lessons.filter((l) => data[l.id] === l.answer).length;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end lg:items-center justify-center bg-stone-950/60 backdrop-blur-[2px] p-0 lg:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="academy-title"
        className="flex flex-col lg:flex-row w-full lg:max-w-5xl h-[92dvh] lg:h-[84vh] lg:max-h-[820px] rounded-t-3xl lg:rounded-3xl bg-[#FAF8F4] dark:bg-[#161412] text-stone-900 dark:text-stone-100 border-t lg:border border-stone-200/90 dark:border-stone-800 shadow-2xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="lg:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700" />
        </div>

        {/* Desktop Sidebar / Mobile Header + Path Strip */}
        <aside className="lg:w-[296px] shrink-0 lg:border-r border-b lg:border-b-0 border-stone-200/85 dark:border-stone-800 bg-[#F2EEE7]/80 dark:bg-[#1A1714] flex flex-col">
          {/* Brand & Overall Progress */}
          <div className="px-4 sm:px-5 pt-2 pb-3.5 lg:p-5 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="min-w-0">
                <h2
                  id="academy-title"
                  className="text-lg lg:text-xl font-heading font-semibold tracking-tight text-stone-900 dark:text-stone-50 leading-tight truncate"
                >
                  {en ? 'Cooking Academy' : 'Học viện kỹ năng'}
                </h2>
                <p className="text-xs font-medium text-stone-600 dark:text-stone-400 tabular-nums mt-0.5">
                  {en ? 'Level' : 'Cấp'} {overall.currentLevel} / {overall.maxLevel} ·{' '}
                  {overall.completed}/{overall.total} {en ? 'lessons' : 'bài'}
                </p>
              </div>

              <div className="space-y-1">
                <div
                  role="progressbar"
                  aria-label={en ? 'Academy completion progress' : 'Tiến độ toàn học viện'}
                  aria-valuenow={overall.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 w-full rounded-full bg-stone-200/90 dark:bg-stone-800 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-amber-600 dark:bg-amber-500 transition-[width] duration-300"
                    style={{ width: `${overall.pct}%` }}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={en ? 'Close' : 'Đóng'}
              className="lg:hidden min-w-11 min-h-11 rounded-xl text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Horizontal Path Pills */}
          <div
            role="tablist"
            aria-label={en ? 'Skill paths' : 'Danh sách lộ trình kỹ năng'}
            className="lg:hidden flex items-center gap-2 overflow-x-auto px-4 pb-3.5 no-scrollbar"
          >
            {paths.map((item, idx) => {
              const pct = percent(item.lessons, data);
              const selected = idx === activeIndex;
              const finished = pct === 100;
              return (
                <button
                  key={item.title.vi}
                  ref={(el) => {
                    mobileTabRefs.current[idx] = el;
                  }}
                  id={`academy-mobile-tab-${idx}`}
                  aria-controls="academy-tabpanel"
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx, 'horizontal')}
                  className={`min-h-11 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-2 border transition-colors shrink-0 ${
                    selected
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-900 dark:border-stone-100'
                      : 'bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700'
                  }`}
                >
                  {finished && (
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${
                        selected ? 'text-emerald-300 dark:text-emerald-700' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    />
                  )}
                  <span>{item.title[lang]}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      selected ? 'opacity-80' : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {pct}%
                  </span>
                </button>
              );
            })}
          </div>

          {/* Desktop Vertical Path List */}
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label={en ? 'Skill paths' : 'Danh sách lộ trình kỹ năng'}
            className="hidden lg:flex flex-col gap-1.5 px-3 pb-4 flex-1 overflow-y-auto"
          >
            <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-500 dark:text-stone-400">
              {en ? 'Skill Paths' : 'Lộ trình học'}
            </p>
            {paths.map((item, idx) => {
              const pct = percent(item.lessons, data);
              const doneCount = item.lessons.filter((l) => data[l.id] === l.answer).length;
              const selected = idx === activeIndex;
              const finished = pct === 100;
              return (
                <button
                  key={item.title.vi}
                  ref={(el) => {
                    desktopTabRefs.current[idx] = el;
                  }}
                  id={`academy-desktop-tab-${idx}`}
                  aria-controls="academy-tabpanel"
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx, 'vertical')}
                  className={`w-full text-left p-3 rounded-2xl border transition-colors space-y-2 ${
                    selected
                      ? 'bg-white dark:bg-[#231F1B] border-amber-300 dark:border-amber-700/70 shadow-xs'
                      : 'bg-transparent border-transparent hover:bg-white/60 dark:hover:bg-stone-800/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="block text-sm font-semibold text-stone-900 dark:text-stone-100 leading-snug">
                        {item.title[lang]}
                      </span>
                    </div>
                    {finished ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <span className="text-xs font-semibold text-stone-500 dark:text-stone-400 tabular-nums shrink-0 mt-0.5">
                        {doneCount}/{item.lessons.length}
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        finished ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-amber-600 dark:bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Lesson Workspace */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Desktop Path Header */}
          <header className="hidden lg:flex items-center justify-between gap-4 px-6 py-4 border-b border-stone-200/80 dark:border-stone-800 bg-[#FAF8F4] dark:bg-[#161412] shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h3 className="text-xl font-heading font-semibold text-stone-900 dark:text-stone-50 truncate">
                  {activePath.title[lang]}
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-stone-200/75 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                  {activeDoneCount}/{activePath.lessons.length} · {activePathPct}%
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {en
                  ? 'Master each technique, pass the kitchen check, then cook the paired dish.'
                  : 'Nắm vững nguyên lý, vượt qua câu hỏi thực chiến rồi vào bếp thực hành món đi kèm.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? 'Close' : 'Đóng'}
              className="min-w-11 min-h-11 rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/60 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          {(error || !progress) && (
            <div className="px-4 sm:px-6 pt-3 shrink-0">
              <p
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200"
              >
                {en
                  ? 'Cannot save progress on this device.'
                  : 'Không thể lưu tiến độ trên thiết bị này.'}
              </p>
            </div>
          )}

          {/* Lessons Stream */}
          <div
            key={activeIndex}
            id="academy-tabpanel"
            role="tabpanel"
            aria-label={activePath.title[lang]}
            className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 safe-bottom"
          >
            {activePath.lessons.map((lesson, i) => {
              const result = data[lesson.id];
              const done = result === lesson.answer;
              const wrongAttempt = result !== undefined && !done;
              const diff = lesson.difficulty ? DIFFICULTY_META[lesson.difficulty] : null;
              const matchedRecipes = lesson.recipeIds
                .map((id) => recipeById.get(id))
                .filter((r): r is Recipe => Boolean(r));

              return (
                <article
                  key={lesson.id}
                  className={`rounded-2xl bg-white dark:bg-[#1E1B18] border transition-colors ${
                    done
                      ? 'border-emerald-300/90 dark:border-emerald-800/70'
                      : 'border-stone-200/90 dark:border-stone-800'
                  }`}
                >
                  {/* Lesson Header */}
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full text-xs font-bold tabular-nums inline-flex items-center justify-center shrink-0 mt-0.5 ${
                            done
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                          }`}
                        >
                          {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-50 leading-snug">
                            {lesson.title[lang]}
                          </h3>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {diff && (
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${diff.cls}`}>
                            {en ? diff.en : diff.vi}
                          </span>
                        )}
                        {done && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                            {en ? 'Done' : 'Đã xong'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Core Technique & Common Mistake (flat editorial hierarchy, no nested cards) */}
                    <p className="text-sm text-stone-700 dark:text-stone-200 leading-relaxed">
                      {lesson.theory[lang]}
                    </p>

                    <div className="pl-3 border-l-2 border-amber-500/80 text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        {en ? 'Common mistake: ' : 'Lỗi thường gặp: '}
                      </span>
                      {lesson.mistake[lang]}
                    </div>
                  </div>

                  {/* Quiz Check Section */}
                  <div className="px-4 sm:px-5 py-4 border-t border-stone-100 dark:border-stone-800/80 space-y-3">
                    {lesson.scenario && (
                      <div className="pl-3 border-l-2 border-stone-400 dark:border-stone-600 text-xs sm:text-sm text-stone-700 dark:text-stone-300 italic">
                        <span className="not-italic font-semibold text-stone-900 dark:text-stone-100">
                          {en ? 'Kitchen scenario: ' : 'Tình huống bếp: '}
                        </span>
                        {lesson.scenario[lang]}
                      </div>
                    )}

                    <fieldset className="space-y-2.5">
                      <legend className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {lesson.question[lang]}
                      </legend>

                      <div className="grid gap-2 grid-cols-1 sm:grid-cols-2"
                      >
                        {lesson.options.map((option, n) => {
                          const isPicked = result === n;
                          const isCorrectPicked = isPicked && done;
                          const isWrongPicked = isPicked && wrongAttempt;
                          const letter = OPTION_LETTERS[n] ?? String(n + 1);

                          return (
                            <button
                              key={n}
                              type="button"
                              disabled={done}
                              aria-pressed={isPicked}
                              aria-label={option[lang]}
                              onClick={() => {
                                const next = saveAnswer(userId, lesson, n);
                                setError(!next);
                                if (next) {
                                  setProgress(next);
                                  if (n === lesson.answer) {
                                    // Giữ focus trong bài học khi nút đáp án chuyển sang disabled để người dùng bàn phím đi tiếp tới nút thực hành.
                                    window.requestAnimationFrame(() => {
                                      statusRefs.current[lesson.id]?.focus();
                                    });
                                  }
                                }
                              }}
                              className={`min-h-11 w-full text-left px-3.5 py-2.5 rounded-xl border text-sm font-medium flex items-center gap-2.5 transition-colors disabled:cursor-default ${
                                isCorrectPicked
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                                  : isWrongPicked
                                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                                    : 'bg-[#FAF8F4] dark:bg-[#161412] border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-amber-500 dark:hover:border-amber-500'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-6 h-6 rounded-lg text-xs font-bold inline-flex items-center justify-center shrink-0 ${
                                  isCorrectPicked
                                    ? 'bg-emerald-600 text-white'
                                    : isWrongPicked
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-stone-200/85 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                                }`}
                              >
                                {letter}
                              </span>
                              <span className="flex-1 leading-snug">{option[lang]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    <p
                      ref={(el) => {
                        statusRefs.current[lesson.id] = el;
                      }}
                      tabIndex={-1}
                      role="status"
                      className={`text-xs font-semibold min-h-[1rem] focus:outline-none ${
                        done
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : wrongAttempt
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-stone-500 dark:text-stone-400'
                      }`}
                    >
                      {done
                        ? en
                          ? 'Correct! Lesson complete.'
                          : 'Đúng rồi! Đã hoàn thành bài.'
                        : wrongAttempt
                          ? en
                            ? 'Not quite right. Review the principle and try again.'
                            : 'Chưa đúng, thử lại nhé.'
                          : ''}
                    </p>

                    {lesson.explanation && done && (
                      <p className="pt-1 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                        <strong className="text-stone-900 dark:text-stone-100">
                          {en ? 'Why it works: ' : 'Giải thích: '}
                        </strong>
                        {lesson.explanation[lang]}
                      </p>
                    )}
                  </div>

                  {/* Paired Practice Dish Bar */}
                  {matchedRecipes.length > 0 && (
                    <div className="px-4 sm:px-5 py-3 border-t border-stone-100 dark:border-stone-800/80 bg-[#FAF8F4]/70 dark:bg-[#161412]/50 rounded-b-2xl space-y-2">
                      {matchedRecipes.map((recipe) => {
                        const dishTitle = en && recipe.titleEn ? recipe.titleEn : recipe.title;
                        const totalMins = (recipe.prepTimeMinutes || 0) + (recipe.cookTimeMinutes || 0);
                        return (
                          <button
                            key={recipe.id}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectRecipe(recipe);
                            }}
                            className="w-full min-h-12 flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-white dark:hover:bg-[#231F1B] border border-transparent hover:border-stone-200 dark:hover:border-stone-700 text-left transition-colors group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={resolveLocalImage(recipe.image)}
                                alt=""
                                loading="lazy"
                                onError={(e) => handleRecipeImageError(e, recipe)}
                                className="w-11 h-11 rounded-lg object-cover bg-stone-200 dark:bg-stone-800 shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                  {en ? 'Practice this dish' : 'Thực hành món này'}
                                </span>
                                <span className="block text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {dishTitle}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-xs text-stone-500 dark:text-stone-400">
                              {totalMins > 0 && (
                                <span className="hidden sm:inline tabular-nums">
                                  {totalMins} {en ? 'min' : 'phút'}
                                </span>
                              )}
                              <span className="w-8 h-8 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 inline-flex items-center justify-center group-hover:bg-amber-600 dark:group-hover:bg-amber-400 transition-colors">
                                <ArrowUpRight className="w-4 h-4" />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
