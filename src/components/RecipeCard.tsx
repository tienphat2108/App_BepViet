import { timeLabel } from '../utils/mealDbReview';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, ChefHat, Download, Check } from 'lucide-react';
import { Recipe, Language, RecipePantryMatch } from '../types';
import { DISH_PLACEHOLDER_IMAGE, getFallbackDishImage, localImageSrcSet, resolveLocalImage } from '../assets/images';
import { defaultAvatarDataUrl } from '../utils/avatar';
import {
  getRecipeKeyIngredientsPreview,
  getRecipePracticalTags,
  PRACTICAL_MEAL_TAG_OPTIONS,
  recipeHasAllergen,
} from '../utils/cookingHelpers';

interface RecipeCardProps {
  recipe: Recipe;
  isFavorite: boolean;
  isDownloaded?: boolean;
  isOfflineMarked?: boolean;
  isCompared?: boolean;
  pantryMatch?: RecipePantryMatch;
  hasPantryItems?: boolean;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload?: (recipe: Recipe) => void;
  onToggleCompare?: (recipeId: string) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onRepairImage?: (recipe: Recipe) => Promise<string | null>;
  language: Language;
}

const CATEGORY_LABELS_VI: Record<string, string> = {
  man: 'Món Mặn',
  canh: 'Món Canh',
  xao: 'Món Xào',
  chay: 'Món Chay',
  sang: 'Ăn Sáng',
  trang_mieng: 'Tráng Miệng',
};

const CATEGORY_LABELS_EN: Record<string, string> = {
  man: 'Savory Braised',
  canh: 'Soup',
  xao: 'Stir-fry',
  chay: 'Vegetarian',
  sang: 'Breakfast',
  trang_mieng: 'Dessert',
};

const DIFFICULTY_LABELS_VI: Record<string, string> = {
  easy: 'Dễ',
  medium: 'Vừa',
  hard: 'Kỳ công',
};

const DIFFICULTY_LABELS_EN: Record<string, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Master',
};

export const RecipeCard: React.FC<RecipeCardProps> = React.memo(({
  recipe,
  isFavorite,
  isDownloaded,
  isOfflineMarked,
  isCompared = false,
  pantryMatch,
  hasPantryItems = false,
  onToggleFavorite,
  onToggleDownload,
  onToggleCompare,
  onSelectRecipe,
  onStartCooking,
  onRepairImage,
  language,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const fallbackImage = getFallbackDishImage(recipe);
  const resolvedImage = resolveLocalImage(recipe.image) || fallbackImage;
  const [useFallbackImg, setUseFallbackImg] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const card = useRef<HTMLElement>(null);
  const [nearby, setNearby] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (nearby || !card.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNearby(true);
    }, { rootMargin: '480px 0px' });
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [nearby]);

  const repairAttemptKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!nearby || !onRepairImage) return;
    if (recipe.image && resolvedImage !== DISH_PLACEHOLDER_IMAGE) return;
    const key = `${recipe.id}|${recipe.image || 'empty'}`;
    if (repairAttemptKeyRef.current === key) return;
    repairAttemptKeyRef.current = key;
    void onRepairImage(recipe);
  }, [nearby, onRepairImage, recipe, resolvedImage]);

  useEffect(() => {
    setUseFallbackImg(false);
    setImgFailed(false);
  }, [resolvedImage]);

  const activeImageSrc = useFallbackImg ? fallbackImage : resolvedImage;
  const activeImageSrcSet = useFallbackImg ? localImageSrcSet(fallbackImage) : localImageSrcSet(recipe.image);

  const { keyIngredients, practicalTags, primaryPractical } = useMemo(() => {
    const tags = getRecipePracticalTags(recipe);
    return {
      keyIngredients: getRecipeKeyIngredientsPreview(recipe, language, 4),
      practicalTags: tags,
      primaryPractical: PRACTICAL_MEAL_TAG_OPTIONS.find((opt) => opt.id === tags[0]),
    };
  }, [recipe, language]);

  const categoryLabels = isEn ? CATEGORY_LABELS_EN : CATEGORY_LABELS_VI;
  const difficultyLabels = isEn ? DIFFICULTY_LABELS_EN : DIFFICULTY_LABELS_VI;

  return (
    <article ref={card} className="group card-interactive recipe-card-cv bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 overflow-hidden hover:shadow-lg hover:border-stone-300/90 dark:hover:border-stone-700 flex flex-col">
      {/* Visual Image Slot */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-stone-800 cursor-pointer" onClick={() => onSelectRecipe(recipe)}>
        {!nearby ? null : !imgFailed && activeImageSrc ? (
          <img loading="lazy" decoding="async"
            src={activeImageSrc}
            srcSet={activeImageSrcSet}
            sizes="(min-width: 1280px) 290px, (min-width: 1024px) 400px, (min-width: 640px) 340px, 92vw"
            alt={title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
            onError={() => {
              if (!useFallbackImg && activeImageSrc !== fallbackImage) {
                setUseFallbackImg(true);
                if (onRepairImage) {
                  const key = `${recipe.id}|err|${activeImageSrc}`;
                  if (repairAttemptKeyRef.current !== key) {
                    repairAttemptKeyRef.current = key;
                    void onRepairImage(recipe);
                  }
                }
              } else {
                setImgFailed(true);
              }
            }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-tr from-stone-800 to-stone-700 flex flex-col items-center justify-center text-white p-4 text-center">
            <ChefHat className="w-10 h-10 mb-2 opacity-80" />
            <span className="font-semibold text-sm line-clamp-2">{title}</span>
          </div>
        )}

        {/* Offline Download Button */}
        {onToggleDownload && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleDownload(recipe);
            }}
            aria-label={
              isDownloaded
                ? isEn ? 'Saved for offline use' : 'Đã lưu ngoại tuyến'
                : isOfflineMarked
                  ? isEn ? 'Offline photo missing - tap to retry' : 'Thiếu ảnh ngoại tuyến - bấm để tải lại'
                  : isEn ? 'Download for offline use' : 'Tải xuống ngoại tuyến'
            }
            title={
              isDownloaded
                ? isEn ? 'Saved for offline use' : 'Đã lưu xem ngoại tuyến (Không cần mạng)'
                : isOfflineMarked
                  ? isEn ? 'Offline photo missing - tap to download again' : 'Thiếu ảnh ngoại tuyến - bấm để tải lại'
                  : isEn ? 'Download to view offline' : 'Tải xuống để xem khi không có internet'
            }
            className={`absolute top-3 right-12 max-lg:right-[calc(0.75rem+48px)] grid place-items-center p-2 rounded-full transition-colors ${
              isDownloaded
                ? 'bg-emerald-600 text-white shadow-sm'
                : isOfflineMarked
                  ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                  : 'bg-black/45 hover:bg-black/65 text-white'
            }`}
          >
            {isDownloaded ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
          </button>
        )}

        {/* Favorite Heart Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(recipe.id);
          }}
          aria-label={isEn ? (isFavorite ? 'Remove favorite' : 'Add favorite') : (isFavorite ? 'Bỏ yêu thích' : 'Thêm vào yêu thích')}
          className={`absolute top-3 right-3 grid place-items-center p-2 rounded-full transition-colors ${
            isFavorite
              ? 'bg-rose-500 text-white shadow-sm'
              : 'bg-black/45 hover:bg-black/65 text-white'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        {/* Video guide badge if available */}
        {recipe.videoPreviewUrl && (
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/70 text-white text-[11px] font-medium">
            <span>Video</span>
          </div>
        )}

        {/* Single clean category chip on image (country shown in metadata below) */}
        <div className="absolute top-3 left-3">
          <span className="px-2.5 py-0.5 rounded-md bg-stone-900/80 text-white/95 text-[11px] font-medium">
            {recipe.category === 'chay' && recipeHasAllergen(recipe, 'eggs')
              ? (isEn ? 'Vegetarian · Eggs' : 'Chay có trứng')
              : categoryLabels[recipe.category] || recipe.category}
          </span>
        </div>
      </div>

      {/* Content Area */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Allow long time labels to wrap on narrow cards */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-stone-500 dark:text-stone-400 mb-2">
            <span className="font-semibold text-amber-700 dark:text-amber-400 truncate">
              {(recipe.country || 'Việt Nam').replace(/\s*\([^)]*\)$/, '')}
            </span>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">·</span>
            <span className="tabular-nums shrink-0">{timeLabel(recipe, isEn)}</span>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">·</span>
            <span className="tabular-nums shrink-0">{recipe.calories} kcal</span>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">·</span>
            <span className="shrink-0">{difficultyLabels[recipe.difficulty]}</span>
          </div>

          <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 leading-snug">
            <button
              type="button"
              onClick={() => onSelectRecipe(recipe)}
              className="flex items-start w-full min-h-11 text-left hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              <span className="line-clamp-2">{title}</span>
            </button>
          </h3>

          <p className="mt-1.5 text-xs sm:text-sm text-stone-600 dark:text-stone-300 line-clamp-2 leading-relaxed">
            {description}
          </p>

          {keyIngredients.length > 0 && (
            <p className="mt-2 text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
              <span className="font-semibold text-stone-700 dark:text-stone-300">
                {isEn ? 'Key:' : 'Nguyên liệu:'}
              </span>{' '}
              {keyIngredients.join(', ')}
            </p>
          )}

          {primaryPractical && (
            <p className="mt-2 text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate">
              {isEn ? primaryPractical.shortEn : primaryPractical.shortVi}
              {practicalTags.includes('one_pot') && primaryPractical.id !== 'one_pot'
                ? ` · ${isEn ? 'One-pot' : 'Nấu 1 nồi'}`
                : ''}
            </p>
          )}

          {hasPantryItems && pantryMatch && pantryMatch.totalCount > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                    pantryMatch.matchPercent >= 80
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : pantryMatch.pantryMatchedCount > 0
                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                  }`}
                >
                  {isEn
                    ? `${pantryMatch.matchedCount}/${pantryMatch.totalCount} ready`
                    : `Đủ ${pantryMatch.matchedCount}/${pantryMatch.totalCount}`}
                </span>
                {pantryMatch.usesExpiringItems && (
                  <span
                    title={pantryMatch.expiringItemNames.join(', ')}
                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300"
                  >
                    {isEn ? 'Uses expiring' : 'Dùng đồ sắp hết hạn'}
                  </span>
                )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img loading="lazy" decoding="async"
              src={recipe.author.avatar || defaultAvatarDataUrl(recipe.author.name)}
              alt={recipe.author.name}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover shrink-0"
            />
            <span className="text-xs text-stone-500 dark:text-stone-400 truncate">
              {recipe.author.name}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleCompare && (
              <button
                type="button"
                aria-pressed={isCompared}
                onClick={() => onToggleCompare(recipe.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  isCompared
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                    : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {isCompared ? (isEn ? 'Selected' : 'Đã chọn') : (isEn ? 'Compare' : 'So sánh')}
              </button>
            )}
            <button
              onClick={() => onStartCooking(recipe)}
              className="px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <span>{isEn ? 'Cook' : 'Nấu ngay'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});
RecipeCard.displayName = 'RecipeCard';
