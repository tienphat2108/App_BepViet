import React, { useState } from 'react';
import { EyeOff, Hand, Plus, Users } from 'lucide-react';
import { Recipe, Language, User } from '../types';
import { getTranslation } from '../utils/i18n';
import { CommunityPostCard } from './CommunityPostCard';
import { HiddenPostsModal } from './CommunityPostModals';

interface CommunityFeedProps {
  recipes: Recipe[];
  user: User;
  downloadedRecipeIds: string[];
  onOpenCreateRecipe: () => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleLike: (recipeId: string) => void;
  onToggleDownload: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onOpenPost: (recipe: Recipe) => void;
  onOpenComments: (recipe: Recipe) => void;
  onPreviewPost: (recipe: Recipe) => void;
  onHide: (recipeId: string) => void;
  onUnhide: (recipeId: string) => void;
  onReport: (recipe: Recipe) => void;
  onOpenAuthor?: (author: Recipe['author']) => void;
  language: Language;
}

export const CommunityFeed: React.FC<CommunityFeedProps> = ({
  recipes,
  user,
  downloadedRecipeIds,
  onOpenCreateRecipe,
  onToggleFavorite,
  onToggleLike,
  onToggleDownload,
  onShare,
  onOpenPost,
  onOpenComments,
  onPreviewPost,
  onHide,
  onUnhide,
  onReport,
  onOpenAuthor,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const [showHidden, setShowHidden] = useState(false);

  const hiddenIds = user.hiddenPostIds ?? [];
  const communityRecipes = recipes
    .filter((r) => (r.isCommunityShared || r.isCustom) && !r.isPrivate && !hiddenIds.includes(r.id))
    .sort((a, b) => Number(Boolean(b.isCustom)) - Number(Boolean(a.isCustom)) || b.likesCount - a.likesCount);
  const hiddenRecipes = recipes.filter((r) => hiddenIds.includes(r.id));

  const likedIds = user.likedRecipeIds ?? [];
  const sharedPosts = user.sharedPosts ?? [];

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Community Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-xs uppercase tracking-wider mb-2">
            <Users className="w-4 h-4" />
            <span>{isEn ? 'Vietnamese Home Cooks Network' : 'Mạng Lưới Người Yêu Bếp Việt'}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100 tracking-tight">
            {t.communityTitle}
          </h2>
          <p className="mt-2 text-stone-600 dark:text-stone-300 text-xs sm:text-sm leading-relaxed">
            {t.communitySubtitle}.{' '}
            {isEn
              ? 'Share your own dishes or learn the secrets of home chefs across the country!'
              : 'Đăng bài chia sẻ món ngon của chính bạn hoặc khám phá bí quyết từ các đầu bếp gia đình trên cả nước!'}
          </p>
        </div>

        <button
          onClick={onOpenCreateRecipe}
          className="px-5 py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center gap-2 shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t.createRecipeBtn}</span>
        </button>
      </div>

      {/* Interaction hint + hidden-posts manager */}
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="flex items-center gap-2 text-[11px] font-medium text-stone-500 dark:text-stone-400 min-w-0">
          <Hand className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>
            {isEn
              ? 'Hold a post for a quick preview · tap to open the full post. Use ⋯ for favorites, offline and report; ✕ to hide.'
              : 'Nhấn giữ để xem trước · bấm để mở toàn bài. Nút ⋯ gồm yêu thích, tải ngoại tuyến, báo cáo; nút ✕ để ẩn bài.'}
          </span>
        </p>
        {hiddenIds.length > 0 && (
          <button
            onClick={() => setShowHidden(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>{isEn ? `Hidden (${hiddenIds.length})` : `Đã ẩn (${hiddenIds.length})`}</span>
          </button>
        )}
      </div>

      {/* FB-style post feed */}
      <div className="space-y-5">
        {communityRecipes.map((recipe) => (
          <CommunityPostCard
            key={recipe.id}
            recipe={recipe}
            language={language}
            isLiked={likedIds.includes(recipe.id)}
            isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
            isDownloaded={downloadedRecipeIds.includes(recipe.id)}
            onToggleLike={onToggleLike}
            onToggleFavorite={onToggleFavorite}
            onToggleDownload={onToggleDownload}
            onShare={onShare}
            onOpenPost={onOpenPost}
            onOpenComments={onOpenComments}
            onPreviewPost={onPreviewPost}
            onHide={onHide}
            onReport={onReport}
            onOpenAuthor={onOpenAuthor}
            sharedPost={sharedPosts.find((p) => p.recipeId === recipe.id)}
          />
        ))}
      </div>

      {showHidden && (
        <HiddenPostsModal
          hiddenRecipes={hiddenRecipes}
          language={language}
          onClose={() => setShowHidden(false)}
          onUnhide={onUnhide}
        />
      )}
    </div>
  );
};