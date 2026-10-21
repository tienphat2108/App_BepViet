import React from 'react';
import { Clock, Flame, Heart, Play, ChefHat, Download, Check } from 'lucide-react';
import { Recipe, Language } from '../types';

interface RecipeCardProps {
  recipe: Recipe;
  isFavorite: boolean;
  isDownloaded?: boolean;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload?: (recipe: Recipe) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  language: Language;
}

export const RecipeCard: React.FC<RecipeCardProps> = ({
  recipe,
  isFavorite,
  isDownloaded,
  onToggleFavorite,
  onToggleDownload,
  onSelectRecipe,
  onStartCooking,
  language,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;

  const categoryLabels: Record<string, string> = {
    man: isEn ? 'Savory Braised' : 'Món Mặn',
    canh: isEn ? 'Soup' : 'Món Canh',
    xao: isEn ? 'Stir-fry' : 'Món Xào',
    chay: isEn ? 'Vegetarian' : 'Món Chay',
    sang: isEn ? 'Breakfast' : 'Ăn Sáng',
    trang_mieng: isEn ? 'Dessert' : 'Tráng Miệng',
  };

  const difficultyLabels: Record<string, string> = {
    easy: isEn ? 'Easy' : 'Dễ',
    medium: isEn ? 'Medium' : 'Vừa',
    hard: isEn ? 'Master' : 'Kỳ công',
  };

  return (
    <div className="group bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 overflow-hidden hover:shadow-lg transition-all duration-300 flex flex-col">
      {/* Visual Image Slot */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-stone-800 cursor-pointer" onClick={() => onSelectRecipe(recipe)}>
        <img
          src={recipe.image}
          alt={title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          onError={(e) => {
            // Elegant fallback container
            const target = e.currentTarget;
            target.style.display = 'none';
            if (target.parentElement) {
              const fallback = target.parentElement.querySelector('.img-fallback');
              if (fallback) fallback.classList.remove('hidden');
            }
          }}
        />
        <div className="img-fallback hidden absolute inset-0 bg-gradient-to-tr from-amber-700 to-orange-500 flex flex-col items-center justify-center text-white p-4 text-center">
          <ChefHat className="w-10 h-10 mb-2 opacity-80" />
          <span className="font-semibold text-sm line-clamp-2">{title}</span>
        </div>

        {/* Offline Download Button */}
        {onToggleDownload && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleDownload(recipe);
            }}
            aria-label={isDownloaded ? 'Đã lưu ngoại tuyến' : 'Tải xuống ngoại tuyến'}
            title={isDownloaded ? 'Đã lưu xem ngoại tuyến (Không cần mạng)' : 'Tải xuống để xem khi không có internet'}
            className={`absolute top-3 right-12 p-2 rounded-full backdrop-blur-md transition-colors ${
              isDownloaded
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-black/30 hover:bg-black/50 text-white'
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
          aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
          className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-colors ${
            isFavorite
              ? 'bg-rose-500 text-white shadow-sm'
              : 'bg-black/30 hover:bg-black/50 text-white'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        {/* Video guide badge if available */}
        {recipe.videoPreviewUrl && (
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/60 backdrop-blur-md text-white text-[11px] font-medium">
            <Play className="w-3 h-3 fill-current text-amber-400" />
            <span>Video</span>
          </div>
        )}

        {/* Country & Category indicators */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded bg-stone-900/80 backdrop-blur-sm text-amber-300 text-[11px] font-bold tracking-wide">
            {recipe.country || 'Việt Nam'}
          </span>
          <span className="px-2 py-0.5 rounded bg-black/50 backdrop-blur-sm text-white/90 text-[11px] font-medium tracking-wide">
            {categoryLabels[recipe.category] || recipe.category}
          </span>
        </div>
      </div>

      {/* Content Area */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Metadata: Unboxed text with subtle typographic separators */}
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-2">
            <span className="font-bold text-amber-600 dark:text-amber-400">
              {recipe.country || 'Việt Nam'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{recipe.prepTimeMinutes + recipe.cookTimeMinutes} {isEn ? 'mins' : 'phút'}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              <span className="tabular-nums">{recipe.calories} kcal</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{difficultyLabels[recipe.difficulty]}</span>
          </div>

          <h3 
            onClick={() => onSelectRecipe(recipe)}
            className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 line-clamp-1 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
          >
            {title}
          </h3>

          <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-300 line-clamp-2 leading-relaxed">
            {description}
          </p>
        </div>

        {/* Footer Actions */}
        <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={recipe.author.avatar}
              alt={recipe.author.name}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover shrink-0"
            />
            <span className="text-xs text-stone-500 dark:text-stone-400 truncate">
              {recipe.author.name}
            </span>
          </div>

          <button
            onClick={() => onStartCooking(recipe)}
            className="shrink-0 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <ChefHat className="w-3.5 h-3.5" />
            <span>{isEn ? 'Cook' : 'Nấu ngay'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
