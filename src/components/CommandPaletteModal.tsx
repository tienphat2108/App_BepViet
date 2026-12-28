import { timeLabel } from '../utils/mealDbReview';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Language, Recipe, ThemeMode } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';

export interface CommandPaletteAction {
  id: string;
  group: 'recipes' | 'navigation' | 'kitchen';
  title: string;
  subtitle?: string;
  shortcut?: string;
  keywords?: string;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  theme: ThemeMode;
  recipes: Recipe[];
  hasAdminAccess: boolean;
  onSelectRecipe: (recipe: Recipe) => void;
  onSelectTab: (tab: string) => void;
  onOpenCase: () => void;
  countryCount: number;
  onOpenWorldAtlas?: () => void;
  onOpenHandbook?: () => void;
  onOpenAcademy?: () => void;
  onOpenOnboarding: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}

function foldVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

/**
 * Bảng lệnh tìm kiếm nhanh (Command Palette - Ctrl+K / Cmd+K) chuẩn WAI-ARIA.
 * Cho phép tìm tức thì công thức, chuyển tab và kích hoạt công cụ bếp hoàn toàn bằng bàn phím.
 */
export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  language,
  theme,
  recipes,
  hasAdminAccess,
  onSelectRecipe,
  onSelectTab,
  onOpenCase,
  countryCount,
  onOpenWorldAtlas,
  onOpenHandbook,
  onOpenAcademy,
  onOpenOnboarding,
  onOpenSettings,
  onToggleTheme,
  onToggleLanguage,
}) => {
  const isEn = language === 'en';
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useModalA11y(open, onClose);

  useEffect(() => {
    if (open) {
      returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQuery('');
      setActiveIndex(0);
      const id = window.requestAnimationFrame(() => inputRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    }
    returnFocusRef.current?.focus();
    returnFocusRef.current = null;
  }, [open]);

  const navAndKitchenItems = useMemo<CommandPaletteAction[]>(() => {
    const run = (fn: () => void) => () => {
      onClose();
      fn();
    };

    const nav: CommandPaletteAction[] = [
      {
        id: 'nav-discover',
        group: 'navigation',
        title: isEn ? 'Discover Recipes' : 'Khám phá công thức',
        subtitle: isEn ? 'Browse catalog, seasonal picks and search' : 'Kho món ăn, gợi ý theo mùa và tìm kiếm',
        shortcut: '1',
        keywords: 'kham pha discover trang chu home',
        onSelect: run(() => onSelectTab('discover')),
      },
      {
        id: 'nav-daily-menu',
        group: 'navigation',
        title: isEn ? 'Daily & Weekly Meal Plan' : 'Thực đơn hôm nay & cả tuần',
        subtitle: isEn ? '7-day budget menu and one-trip grocery sync' : 'Lập mâm cơm 7 ngày theo ngân sách và đi chợ 1 lần',
        shortcut: '2',
        keywords: 'thuc don mam com tuan daily menu planner',
        onSelect: run(() => onSelectTab('daily-menu')),
      },
      {
        id: 'nav-nutrition',
        group: 'navigation',
        title: isEn ? 'Nutrition & Health' : 'Dinh dưỡng & Sức khỏe',
        subtitle: isEn ? 'BMI, TDEE, calorie tracker and 7-day workouts' : 'BMI, TDEE, nhật ký calo và lịch tập 7 ngày',
        shortcut: '3',
        keywords: 'dinh duong suc khoe bmi tdee calo nutrition health',
        onSelect: run(() => onSelectTab('nutrition')),
      },
      {
        id: 'nav-shopping',
        group: 'navigation',
        title: isEn ? 'Shopping List & Virtual Fridge' : 'Đi chợ & Tủ lạnh ảo',
        subtitle: isEn ? 'Grouped by aisle or dish with pantry expiry alerts' : 'Chia theo quầy chợ, theo món và cảnh báo hạn tủ lạnh',
        shortcut: '4',
        keywords: 'di cho tu lanh shopping pantry fridge',
        onSelect: run(() => onSelectTab('shopping')),
      },
      {
        id: 'nav-community',
        group: 'navigation',
        title: isEn ? 'Community Kitchen' : 'Cộng đồng Bếp Việt',
        subtitle: isEn ? 'Home cooking posts, tips and Cooksnaps' : 'Bài viết nấu ăn, chia sẻ mẹo bếp và ảnh thành phẩm',
        keywords: 'cong dong community feed',
        onSelect: run(() => onSelectTab('community')),
      },
      {
        id: 'nav-my-recipes',
        group: 'navigation',
        title: isEn ? 'My Recipe Vault' : 'Sổ tay công thức cá nhân',
        subtitle: isEn ? 'Saved favorites, folders and offline dishes' : 'Món yêu thích, bộ sưu tập và món đã lưu ngoại tuyến',
        keywords: 'so tay yeu thich vault cookbook',
        onSelect: run(() => onSelectTab('my-recipes')),
      },
    ];

    if (hasAdminAccess) {
      nav.push({
        id: 'nav-admin',
        group: 'navigation',
        title: isEn ? 'Admin Console' : 'Bảng quản trị',
        subtitle: isEn ? 'Moderation and system management' : 'Kiểm duyệt và quản lý hệ thống',
        keywords: 'admin quan tri',
        onSelect: run(() => onSelectTab('admin')),
      });
    }

    const kitchen: CommandPaletteAction[] = [
      ...(onOpenWorldAtlas
        ? [
            {
              id: 'act-world-atlas',
              group: 'kitchen' as const,
              title: isEn ? `World Food Atlas & Passport (${countryCount} countries)` : `Bản đồ & Hộ chiếu ẩm thực ${countryCount} quốc gia`,
              subtitle: isEn ? 'Explore dishes by continent and track stamped countries' : 'Khám phá món theo châu lục và mở khóa tem quốc gia đã nấu',
              keywords: 'ban do ho chieu the gioi quoc gia atlas passport world',
              onSelect: run(onOpenWorldAtlas),
            },
          ]
        : []),
      {
        id: 'act-random-case',
        group: 'kitchen',
        title: isEn ? 'What to eat today? (Lucky Spin)' : 'Hôm nay ăn gì? (Quay gợi ý ngẫu nhiên)',
        subtitle: isEn ? 'Pick a surprise dish instantly' : 'Quay chọn nhanh một món bất ngờ cho bữa tới',
        keywords: 'hom nay an gi quay ngau nhien random lucky',
        onSelect: run(onOpenCase),
      },
      ...(onOpenAcademy
        ? [
            {
              id: 'act-academy',
              group: 'kitchen' as const,
              title: isEn ? 'Cooking Academy & Skill Paths' : 'Học viện kỹ năng nấu ăn',
              subtitle: isEn
                ? 'Guided cooking lessons, quick quizzes and practice dishes'
                : 'Lộ trình học nấu ăn, quiz kiểm tra nhanh và món thực hành',
              keywords: 'hoc vien ky nang lo trinh bai hoc quiz academy skill learn',
              onSelect: run(onOpenAcademy),
            },
          ]
        : []),
      ...(onOpenHandbook
        ? [
            {
              id: 'act-handbook',
              group: 'kitchen' as const,
              title: isEn ? 'Kitchen Handbook, Rescue & Unit Converter' : 'Sổ tay mẹo bếp, cứu món & quy đổi',
              subtitle: isEn
                ? 'Unit converter, appliance adapter, emergency dish rescue and timers'
                : 'Quy đổi g/ml/chén, đổi thiết bị nấu, cứu món khẩn cấp và bấm giờ',
              keywords: 'so tay meo bep quy doi don vi gram ml nhiet do bam gio cuu mon thiet bi handbook converter rescue appliance',
              onSelect: run(onOpenHandbook),
            },
          ]
        : []),
      {
        id: 'act-onboarding',
        group: 'kitchen',
        title: isEn ? 'Kitchen Setup (60s)' : 'Thiết lập hồ sơ căn bếp (60 giây)',
        subtitle: isEn ? 'Household size, budget, allergies and region' : 'Số người ăn, ngân sách, dị ứng và khẩu vị vùng miền',
        keywords: 'thiet lap ho so bep onboarding',
        onSelect: run(onOpenOnboarding),
      },
      {
        id: 'act-theme',
        group: 'kitchen',
        title:
          theme === 'dark'
            ? isEn ? 'Switch to Light Mode' : 'Chuyển sang giao diện Sáng'
            : isEn ? 'Switch to Dark Mode' : 'Chuyển sang giao diện Tối',
        keywords: 'giao dien sang toi dark light theme',
        onSelect: run(onToggleTheme),
      },
      {
        id: 'act-lang',
        group: 'kitchen',
        title: isEn ? 'Switch language to Vietnamese (VI)' : 'Đổi ngôn ngữ sang Tiếng Anh (EN)',
        keywords: 'ngon ngu language vietnamese english',
        onSelect: run(onToggleLanguage),
      },
      {
        id: 'act-settings',
        group: 'kitchen',
        title: isEn ? 'Open Settings & Push Notifications' : 'Mở Cài đặt & Thông báo đẩy',
        keywords: 'cai dat thong bao push settings',
        onSelect: run(onOpenSettings),
      },
    ];

    return [...nav, ...kitchen];
  }, [
    isEn,
    theme,
    hasAdminAccess,
    onClose,
    onSelectTab,
    onOpenCase,
    countryCount,
    onOpenWorldAtlas,
    onOpenHandbook,
    onOpenAcademy,
    onOpenOnboarding,
    onOpenSettings,
    onToggleTheme,
    onToggleLanguage,
  ]);

  const filteredItems = useMemo<CommandPaletteAction[]>(() => {
    const folded = foldVietnamese(query);

    const matchedRecipes: CommandPaletteAction[] = recipes
      .filter((recipe) => {
        if (!folded) return false;
        const haystack = foldVietnamese(
          `${recipe.title} ${recipe.titleEn || ''} ${recipe.region || ''} ${recipe.ingredients.map((i) => i.name).join(' ')}`,
        );
        return haystack.includes(folded);
      })
      .slice(0, 6)
      .map((recipe) => ({
        id: `recipe-${recipe.id}`,
        group: 'recipes',
        title: isEn && recipe.titleEn ? recipe.titleEn : recipe.title,
        subtitle: `${recipe.calories} kcal · ${timeLabel(recipe, isEn)} · ${recipe.ingredients.length} ${isEn ? 'ingr' : 'ng.liệu'}`,
        onSelect: () => {
          onClose();
          onSelectRecipe(recipe);
        },
      }));

    if (!folded) {
      const quickFeatured = recipes.slice(0, 3).map<CommandPaletteAction>((recipe) => ({
        id: `recipe-${recipe.id}`,
        group: 'recipes',
        title: isEn && recipe.titleEn ? recipe.titleEn : recipe.title,
        subtitle: `${recipe.calories} kcal · ${timeLabel(recipe, isEn)}`,
        onSelect: () => {
          onClose();
          onSelectRecipe(recipe);
        },
      }));
      return [...quickFeatured, ...navAndKitchenItems];
    }

    const matchedActions = navAndKitchenItems.filter((item) => {
      const haystack = foldVietnamese(`${item.title} ${item.subtitle || ''} ${item.keywords || ''}`);
      return haystack.includes(folded);
    });

    return [...matchedRecipes, ...matchedActions];
  }, [query, recipes, navAndKitchenItems, isEn, onClose, onSelectRecipe]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, filteredItems.length - 1));

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      }
    } else if (event.key === 'Enter') {
      const chosen = filteredItems[safeActiveIndex];
      if (chosen) {
        event.preventDefault();
        chosen.onSelect();
      }
    }
  };

  const groups: Array<{ key: CommandPaletteAction['group']; label: string }> = [
    { key: 'recipes', label: isEn ? 'Recipes' : 'Công thức món ăn' },
    { key: 'navigation', label: isEn ? 'Navigation' : 'Điều hướng nhanh' },
    { key: 'kitchen', label: isEn ? 'Kitchen Actions' : 'Thao tác bếp' },
  ];

  let runningIdx = 0;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center pt-[10vh] px-4 bg-stone-950/55 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Quick command palette' : 'Bảng tìm kiếm và điều hướng nhanh'}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 shadow-2xl overflow-hidden"
      >
        {/* Command Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-stone-200 dark:border-stone-800">
          <Search className="w-4 h-4 text-stone-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="bepviet-command-listbox"
            aria-activedescendant={filteredItems[safeActiveIndex] ? `cmd-opt-${filteredItems[safeActiveIndex].id}` : undefined}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Search recipes, ingredients, tabs, or actions...'
                : 'Tìm món ăn, nguyên liệu, trang hoặc thao tác bếp...'
            }
            className="flex-1 bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-stone-700">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close command palette' : 'Đóng bảng lệnh nhanh'}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Listbox */}
        <div
          id="bepviet-command-listbox"
          role="listbox"
          className="max-h-[60vh] overflow-y-auto overscroll-contain p-2 space-y-3"
        >
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? `No recipes or actions matched "${query}".`
                : `Không tìm thấy món ăn hay thao tác khớp "${query}".`}
            </div>
          ) : (
            groups.map((grp) => {
              const items = filteredItems.filter((item) => item.group === grp.key);
              if (items.length === 0) return null;
              return (
                <div key={grp.key} className="space-y-1">
                  <p className="px-3 pt-1 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                    {grp.label}
                  </p>
                  {items.map((item) => {
                    const idx = runningIdx++;
                    const isActive = idx === safeActiveIndex;
                    return (
                      <button
                        key={item.id}
                        id={`cmd-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.onSelect}
                        className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                          isActive
                            ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                            : 'text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-xs sm:text-sm font-semibold truncate">{item.title}</span>
                          {item.subtitle && (
                            <span
                              className={`block text-[11px] truncate mt-0.5 tabular-nums ${
                                isActive ? 'text-stone-300 dark:text-stone-600' : 'text-stone-500 dark:text-stone-400'
                              }`}
                            >
                              {item.subtitle}
                            </span>
                          )}
                        </div>
                        {item.shortcut && (
                          <kbd
                            className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border tabular-nums ${
                              isActive
                                ? 'bg-white/15 dark:bg-stone-900/15 border-white/20 dark:border-stone-900/20 text-white dark:text-stone-900'
                                : 'bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            {item.shortcut}
                          </kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-stone-100 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-950/40 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
          <span>
            {isEn ? '↑↓ navigate · Enter open · Esc close' : '↑↓ chọn · Enter mở · Esc đóng'}
          </span>
          <span className="tabular-nums font-medium">
            {recipes.length} {isEn ? 'recipes indexed' : 'món sẵn sàng'}
          </span>
        </div>
      </div>
    </div>
  );
};
