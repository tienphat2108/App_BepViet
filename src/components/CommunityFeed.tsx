import React, { useEffect, useMemo, useState } from 'react';
import {
  EyeOff,
  ImagePlus,
  Megaphone,
  MessageSquareText,
  Palette,
  Smile,
} from 'lucide-react';
import { Recipe, Language, ReactionType, User } from '../types';
import { getTranslation } from '../utils/i18n';
import { isAdminRole } from '../utils/roles';
import { isAdminRecipeAuthor, isPublicUserRecipe, isVisibleInCommunityFeed } from '../utils/communityPosts';
import { CommunityPostCard } from './CommunityPostCard';
import { ConfirmDeletePostModal, ConfirmHidePostModal, HiddenPostsModal } from './CommunityPostModals';
import {
  CreateCommunityPostModal,
  type CommunityPostDraftPayload,
  type ComposerInitialPanel,
} from './CreateCommunityPostModal';
import { UserAvatar } from './UserAvatar';

interface CommunityFeedProps {
  recipes: Recipe[];
  user: User;
  authed: boolean;
  downloadedRecipeIds: string[];
  onOpenCreateRecipe: () => void;
  onCreateCommunityPost: (payload: CommunityPostDraftPayload) => Promise<boolean>;
  onDeletePost?: (recipeId: string) => void;
  onRequireAuth?: (vi: string, en: string) => boolean;
  onToggleFavorite: (recipeId: string) => void;
  onToggleLike: (recipeId: string) => void;
  onSelectReaction?: (recipeId: string, reaction: ReactionType | null) => void;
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

type FeedFilter = 'all' | 'announcement' | 'status' | 'recipe';

export const CommunityFeed: React.FC<CommunityFeedProps> = ({
  recipes,
  user,
  authed,
  onOpenCreateRecipe,
  onCreateCommunityPost,
  onDeletePost,
  onRequireAuth,
  onToggleFavorite,
  onToggleLike,
  onSelectReaction,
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
  const isAdmin = authed && isAdminRole(user.role);

  const [showHidden, setShowHidden] = useState(false);
  const [pendingHideRecipe, setPendingHideRecipe] = useState<Recipe | null>(null);
  const [pendingDeleteRecipe, setPendingDeleteRecipe] = useState<Recipe | null>(null);
  const [visibleCount, setVisibleCount] = useState(12);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [composerModal, setComposerModal] = useState<{ open: boolean; panel: ComposerInitialPanel }>({
    open: false,
    panel: 'none',
  });

  const hiddenIds = user.hiddenPostIds ?? [];

  const getPostTimestamp = (r: Recipe): number => {
    const raw = r.createdAt || r.source?.addedAt || '';
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : 0;
  };

  // Cộng đồng chỉ hiện: Thông báo của Admin + Bài viết bình thường kiểu FB của Người dùng + Công thức công khai của Người dùng.
  // Công thức nấu ăn của Admin không hiển thị ở đây (chỉ hiển thị ở Khám Phá).
  const allCommunityPosts = useMemo(() => {
    return recipes
      .filter((r) => !hiddenIds.includes(r.id) && isVisibleInCommunityFeed(r))
      .sort((a, b) => {
        const timeDiff = getPostTimestamp(b) - getPostTimestamp(a);
        if (timeDiff !== 0) return timeDiff;
        const aAnn = a.postType === 'announcement' ? 1 : 0;
        const bAnn = b.postType === 'announcement' ? 1 : 0;
        return bAnn - aAnn;
      });
  }, [recipes, hiddenIds]);

  const filteredPosts = useMemo(() => {
    if (feedFilter === 'all') return allCommunityPosts;
    if (feedFilter === 'announcement') {
      return allCommunityPosts.filter((p) => p.postType === 'announcement');
    }
    if (feedFilter === 'status') {
      return allCommunityPosts.filter((p) => p.postType === 'status');
    }
    return allCommunityPosts.filter((p) => isPublicUserRecipe(p));
  }, [allCommunityPosts, feedFilter]);

  const displayedPosts = filteredPosts.slice(0, visibleCount);
  const hiddenRecipes = useMemo(
    () => recipes.filter((r) => hiddenIds.includes(r.id) && isVisibleInCommunityFeed(r)),
    [recipes, hiddenIds]
  );

  // Khi bài ẩn bị xóa hết, đóng modal và cập nhật biến mất ngay lập tức.
  useEffect(() => {
    if (showHidden && hiddenRecipes.length === 0) {
      setShowHidden(false);
    }
  }, [showHidden, hiddenRecipes.length]);

  const likedIds = user.likedRecipeIds ?? [];
  const reactionsMap = user.postReactions ?? {};
  const sharedPosts = user.sharedPosts ?? [];

  const openComposerModal = (panel: ComposerInitialPanel = 'none') => {
    if (!authed) {
      onRequireAuth?.(
        'Đăng nhập để đăng bài viết hoặc chia sẻ thông báo lên Cộng đồng.',
        'Sign in to publish posts or announcements to the Community.'
      );
      return;
    }
    setComposerModal({ open: true, panel });
  };

  const isOwnPost = (post: Recipe) => {
    if (!authed) return false;
    const sameId = Boolean(post.author.id && post.author.id === user.id);
    const sameEmail = Boolean(
      post.author.email && post.author.email.toLowerCase() === user.email.toLowerCase()
    );
    return sameId || sameEmail;
  };

  const canDeletePost = (post: Recipe) => {
    if (!authed || !onDeletePost) return false;
    return isAdmin || isOwnPost(post);
  };

  const canHidePost = (post: Recipe) => {
    if (isOwnPost(post)) return false;
    if (isAdminRecipeAuthor(post.author) || post.postType === 'announcement') return false;
    return true;
  };

  const filterChips: { id: FeedFilter; label: string }[] = [
    { id: 'all', label: isEn ? `All (${allCommunityPosts.length})` : `Tất cả (${allCommunityPosts.length})` },
    { id: 'announcement', label: isEn ? 'Announcements' : 'Thông báo Admin' },
    { id: 'status', label: isEn ? 'Posts' : 'Bài viết' },
    { id: 'recipe', label: isEn ? 'Member recipes' : 'Công thức thành viên' },
  ];

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Bếp Việt Editorial Quick-Compose Card -> Opens CreateCommunityPostModal */}
      <div className="bg-white dark:bg-[#211D1A] rounded-3xl border border-stone-200 dark:border-stone-700/75 shadow-[0_10px_30px_-14px_rgba(28,25,23,0.14)] overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center gap-3">
          <UserAvatar
            name={user.name}
            avatar={user.avatar}
            seed={user.avatarSeed || user.id}
            isAdmin={isAdmin}
            className="w-10 h-10 rounded-xl shrink-0 ring-1 ring-stone-900/10 dark:ring-white/15"
          />
          <button
            type="button"
            onClick={() => openComposerModal('none')}
            className="flex-1 min-w-0 h-10 text-left px-4 rounded-2xl bg-stone-50 dark:bg-[#171411] border border-stone-200/95 dark:border-stone-700/80 hover:border-amber-500/70 dark:hover:border-amber-500/60 text-xs sm:text-sm text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 transition-colors truncate"
          >
            {isAdmin
              ? isEn
                ? 'Write a new announcement for the community...'
                : 'Soạn thông báo mới gửi tới cộng đồng...'
              : isEn
                ? 'Share a kitchen story, tip, or dish review...'
                : 'Hôm nay gian bếp có gì mới? Chia sẻ cùng mọi người...'}
          </button>
          <button
            type="button"
            onClick={() => openComposerModal('none')}
            className={`hidden sm:inline-flex items-center justify-center h-10 px-4 rounded-xl text-xs font-semibold text-white transition-colors shrink-0 shadow-xs ${
              isAdmin
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            <span>{isAdmin ? (isEn ? 'Announce' : 'Soạn thông báo') : isEn ? 'Write post' : 'Viết bài'}</span>
          </button>
        </div>

        <div className="px-4 sm:px-5 py-3 bg-stone-50/80 dark:bg-[#191613] border-t border-stone-200/70 dark:border-stone-800 flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => openComposerModal('none')}
                className="sm:hidden inline-flex items-center justify-center h-8 px-3.5 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors"
              >
                <span>{isEn ? 'Announce' : 'Soạn thông báo'}</span>
              </button>
              <button
                type="button"
                onClick={() => openComposerModal('photo')}
                className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 bg-white dark:bg-[#231F1B] border border-stone-200/90 dark:border-stone-700/75 hover:border-amber-500/60 transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.75} />
                <span>{isEn ? 'Attach photo' : 'Đính kèm ảnh'}</span>
              </button>
              <button
                type="button"
                onClick={() => openComposerModal('card-style')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 bg-white dark:bg-[#231F1B] border border-stone-200/90 dark:border-stone-700/75 hover:border-amber-500/60 transition-colors"
              >
                <Palette className="w-3.5 h-3.5 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.75} />
                <span>{isEn ? 'Color card' : 'Thẻ màu'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openComposerModal('none')}
                className="sm:hidden inline-flex items-center justify-center min-h-11 px-3.5 rounded-xl text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 transition-colors"
              >
                <span>{isEn ? 'Write' : 'Viết bài'}</span>
              </button>
              <button
                type="button"
                onClick={() => openComposerModal('photo')}
                className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 bg-white dark:bg-[#231F1B] border border-stone-200/90 dark:border-stone-700/75 hover:border-amber-500/60 transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.75} />
                <span>{isEn ? 'Food photo' : 'Ảnh món ăn'}</span>
              </button>
              <button
                type="button"
                onClick={() => openComposerModal('feeling')}
                className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 bg-white dark:bg-[#231F1B] border border-stone-200/90 dark:border-stone-700/75 hover:border-amber-500/60 transition-colors"
              >
                <Smile className="w-3.5 h-3.5 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.75} />
                <span>{isEn ? 'Mood' : 'Trạng thái'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenCreateRecipe}
                className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors sm:ml-auto"
              >
                <span>{isEn ? 'Post recipe' : 'Đăng công thức'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter bar + Hidden posts manager */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = feedFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setFeedFilter(chip.id);
                  setVisibleCount(12);
                }}
                className={`min-h-11 sm:min-h-8 px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {hiddenRecipes.length > 0 && (
          <button
            onClick={() => setShowHidden(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>{isEn ? `Hidden (${hiddenRecipes.length})` : `Đã ẩn (${hiddenRecipes.length})`}</span>
          </button>
        )}
      </div>

      {/* FB-style post feed */}
      {displayedPosts.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-10 text-center space-y-3">
          {isAdmin ? (
            <Megaphone className="w-10 h-10 text-rose-500/70 mx-auto" />
          ) : (
            <MessageSquareText className="w-10 h-10 text-amber-600/70 mx-auto" />
          )}
          <p className="text-sm font-bold text-stone-800 dark:text-stone-100">
            {feedFilter === 'all'
              ? isEn ? 'No community posts yet' : 'Chưa có bài viết hay thông báo nào'
              : isEn ? 'No matching posts in this section' : 'Chưa có bài viết nào trong mục này'}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            {isAdmin
              ? isEn
                ? 'Publish the first announcement for the community.'
                : 'Hãy đăng thông báo đầu tiên tới cộng đồng.'
              : isEn
                ? 'Be the first to share a post or recipe with the community.'
                : 'Hãy là người đầu tiên chia sẻ bài viết hoặc công thức tới mọi người.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => openComposerModal('none')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold transition-colors ${
                isAdmin ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isAdmin ? <Megaphone className="w-3.5 h-3.5" /> : <MessageSquareText className="w-3.5 h-3.5" />}
              <span>
                {isAdmin
                  ? isEn ? 'Post Announcement' : 'Tạo thông báo mới'
                  : isEn ? 'Create Post' : 'Tạo bài viết'}
              </span>
            </button>
            {!isAdmin && (
              <button
                type="button"
                onClick={onOpenCreateRecipe}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold transition-colors"
              >
                <span>{t.createRecipeBtn}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {displayedPosts.map((recipe) => (
            <CommunityPostCard
              key={recipe.id}
              recipe={recipe}
              language={language}
              isLiked={likedIds.includes(recipe.id)}
              reaction={reactionsMap[recipe.id] ?? (likedIds.includes(recipe.id) ? 'like' : null)}
              isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
              isDownloaded={Boolean(recipe.isDownloadedOffline)}
              onToggleLike={onToggleLike}
              onSelectReaction={onSelectReaction}
              onToggleFavorite={onToggleFavorite}
              onToggleDownload={onToggleDownload}
              onShare={onShare}
              onOpenPost={onOpenPost}
              onOpenComments={onOpenComments}
              onPreviewPost={onPreviewPost}
              guestReadOnly={!authed}
              canHide={canHidePost(recipe)}
              onHide={() => {
                if (!authed) {
                  onRequireAuth?.(
                    'Đăng nhập để ẩn bài viết khỏi bảng tin.',
                    'Sign in to hide posts from your feed.',
                  );
                  return;
                }
                if (!canHidePost(recipe)) return;
                setPendingHideRecipe(recipe);
              }}
              onReport={onReport}
              onOpenAuthor={onOpenAuthor}
              sharedPost={sharedPosts.find((p) => p.recipeId === recipe.id)}
              sharerName={user.name}
              canDelete={canDeletePost(recipe)}
              onDelete={canDeletePost(recipe) ? () => setPendingDeleteRecipe(recipe) : undefined}
            />
          ))}

          {filteredPosts.length > visibleCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 12)}
                className="px-5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-amber-500 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors"
              >
                {isEn
                  ? `Load more posts (${filteredPosts.length - visibleCount} left)`
                  : `Xem thêm bài viết (còn ${filteredPosts.length - visibleCount} bài)`}
              </button>
            </div>
          )}
        </div>
      )}

      {composerModal.open && (
        <CreateCommunityPostModal
          user={user}
          language={language}
          initialPanel={composerModal.panel}
          onClose={() => setComposerModal({ open: false, panel: 'none' })}
          onSubmit={async (payload) => {
            const ok = await onCreateCommunityPost(payload);
            if (ok) setFeedFilter('all');
            return ok;
          }}
          onSwitchToCreateRecipe={!isAdmin ? onOpenCreateRecipe : undefined}
        />
      )}

      {showHidden && hiddenRecipes.length > 0 && (
        <HiddenPostsModal
          hiddenRecipes={hiddenRecipes}
          language={language}
          onClose={() => setShowHidden(false)}
          onUnhide={onUnhide}
        />
      )}

      {pendingHideRecipe && (
        <ConfirmHidePostModal
          recipe={pendingHideRecipe}
          language={language}
          onCancel={() => setPendingHideRecipe(null)}
          onConfirm={() => {
            const targetId = pendingHideRecipe.id;
            setPendingHideRecipe(null);
            onHide(targetId);
          }}
        />
      )}

      {pendingDeleteRecipe && onDeletePost && (
        <ConfirmDeletePostModal
          recipe={pendingDeleteRecipe}
          language={language}
          onCancel={() => setPendingDeleteRecipe(null)}
          onConfirm={() => {
            const targetId = pendingDeleteRecipe.id;
            setPendingDeleteRecipe(null);
            onDeletePost(targetId);
          }}
        />
      )}
    </div>
  );
};
