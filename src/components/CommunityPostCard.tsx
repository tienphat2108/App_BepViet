import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChefHat, Download, Flag, Globe, Heart, Lock, Megaphone, MessageCircle, MessageSquareText, MoreHorizontal, Share2, Trash2, X } from 'lucide-react';
import { Language, ReactionType, Recipe, SharedPost } from '../types';
import { handleRecipeImageError, localImageSrcSet, resolveLocalImage } from '../assets/images';
import { defaultAvatarDataUrl, SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { isPublicPost, postVisibilityLabel, getCulinaryBgPreset, isAdminRecipeAuthor, isNonRecipeCommunityPost } from '../utils/communityPosts';
import { formatCompactTimeAgo, formatExactDateTime, resolveRecipeTimestamp } from '../utils/time';
import { useLongPress } from '../hooks/useLongPress';
import { VerifiedBadge } from './VerifiedBadge';
import { getReactionMeta, ReactionPicker } from './ReactionPicker';

interface CommunityPostCardProps {
  recipe: Recipe;
  language: Language;
  isLiked: boolean;
  reaction?: ReactionType | null;
  isFavorite: boolean;
  isDownloaded: boolean;
  onToggleLike: (recipeId: string) => void;
  onSelectReaction?: (recipeId: string, reaction: ReactionType | null) => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onOpenPost: (recipe: Recipe) => void;
  onOpenComments: (recipe: Recipe) => void;
  onPreviewPost: (recipe: Recipe) => void;
  canHide?: boolean;
  onHide: (recipeId: string) => void;
  onReport: (recipe: Recipe) => void;
  onOpenAuthor?: (author: Recipe['author']) => void;
  sharedPost?: SharedPost;
  sharerName?: string;
  onUnshare?: (sharedId: string) => void;
  profileKindLabel?: { label: string; tone: 'share' | 'community-recipe' | 'community-post' | 'announcement' };
  canDelete?: boolean;
  onRevise?: () => void;
  onDelete?: (recipeId: string) => void;
  guestReadOnly?: boolean;
}

const stopPress = (e: React.SyntheticEvent) => e.stopPropagation();

export const CommunityPostCard: React.FC<CommunityPostCardProps> = ({
  recipe,
  language,
  isLiked,
  reaction,
  isFavorite,
  isDownloaded,
  onToggleLike,
  onSelectReaction,
  onToggleFavorite,
  onToggleDownload,
  onShare,
  onOpenPost,
  onOpenComments,
  onPreviewPost,
  canHide = true,
  onHide,
  onReport,
  onOpenAuthor,
  sharedPost,
  sharerName,
  onUnshare,
  profileKindLabel,
  canDelete = false,
  onRevise,
  onDelete,
  guestReadOnly = false,
}) => {
  const isEn = language === 'en';
  const isNonRecipe = isNonRecipeCommunityPost(recipe);
  const isAnnouncement = recipe.postType === 'announcement';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const hasImage = Boolean(recipe.image && recipe.image.trim());
  const meta = recipe.communityMeta;
  const bgPreset = !hasImage ? getCulinaryBgPreset(meta?.bgStyle) : undefined;
  const activeReaction: ReactionType | null = reaction ?? (isLiked ? 'like' : null);
  const activeReactionMeta = getReactionMeta(activeReaction);
  const likeCount = recipe.likesCount + (activeReaction ? 1 : 0);
  const commentCount = recipe.comments.length;
  const postedIso = resolveRecipeTimestamp(recipe);
  const postedTime = formatCompactTimeAgo(postedIso, isEn);
  const postedExact = formatExactDateTime(postedIso, isEn);
  const sharedTime = sharedPost ? formatCompactTimeAgo(sharedPost.sharedAt, isEn) : '';
  const sharedExact = sharedPost ? formatExactDateTime(sharedPost.sharedAt, isEn) : '';
  const canShare = isPublicPost(recipe);
  const visibilityLabel = postVisibilityLabel(recipe, isEn);
  const VisibilityIcon = canShare ? Globe : Lock;

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const press = useLongPress(
    () => onOpenPost(recipe),
    () => onPreviewPost(recipe)
  );

  const actionButton = (active: boolean, activeClass: string) =>
    `flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
      active
        ? activeClass
        : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
    }`;

  const menuItem =
    'w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors text-left';

  const isAdminAuthor = isAdminRecipeAuthor(recipe.author);
  // Bài viết của Admin hoặc thông báo hệ thống không cho phép ẩn (chỉ cho báo cáo).
  const showHideButton = canHide && !isAdminAuthor && !isAnnouncement;
  const authorAvatarSrc = isAdminAuthor
    ? SYSTEM_LOGO_AVATAR
    : recipe.author.avatar || defaultAvatarDataUrl(recipe.author.name);

  const authorCluster = (
    <>
      <img
        src={authorAvatarSrc}
        alt={recipe.author.name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
      />
      <span className="min-w-0 flex-1 block">
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-tight">
          <span className="inline-flex items-center gap-1 font-semibold text-stone-900 dark:text-stone-100 truncate max-w-full group-hover/author:text-amber-700 dark:group-hover/author:text-amber-400 transition-colors">
            {recipe.author.name}
            {recipe.author.isVerified && <VerifiedBadge kind={recipe.author.verification} language={language} />}
          </span>
          {meta?.feeling && (
            <span className="text-xs font-normal text-stone-600 dark:text-stone-300">
              {meta.feeling}
            </span>
          )}
          {meta?.location && (
            <span className="text-xs font-normal text-stone-600 dark:text-stone-300">
              {isEn ? 'at' : 'tại'}{' '}
              <span className="font-semibold text-stone-800 dark:text-stone-200">{meta.location}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 leading-none">
            {postedTime && (
              <>
                <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
                <time
                  dateTime={postedIso}
                  title={postedExact}
                  className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums leading-none"
                >
                  {postedTime}
                </time>
              </>
            )}
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
            <span
              title={visibilityLabel}
              aria-label={visibilityLabel}
              className="inline-flex items-center justify-center text-stone-400 dark:text-stone-500 leading-none"
            >
              <VisibilityIcon className="w-[11px] h-[11px]" strokeWidth={1.85} />
            </span>
          </span>
        </span>
        <span className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400 block truncate">
          {recipe.author.verification === 'restaurant'
            ? isEn ? 'Verified restaurant' : 'Nhà hàng đã xác minh'
            : recipe.author.badgeTitle || (isEn ? 'Home chef' : 'Bếp gia đình')}
          {!isNonRecipe && ` · ${recipe.country || 'Việt Nam'}`}
        </span>
      </span>
    </>
  );

  return (
    <article
      {...press}
      tabIndex={0}
      role="button"
      aria-label={isEn ? `Open post: ${title}. Hold to preview.` : `Mở bài: ${title}. Nhấn giữ để xem trước.`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onOpenPost(recipe);
      }}
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 shadow-xs hover:shadow-md transition-[color,background-color,border-color,box-shadow,transform] cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 active:scale-[0.995]"
    >
      {sharedPost ? (
        <div className="px-4 pt-3 flex items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
          <span className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
              <Share2 className="w-3 h-3 shrink-0" />
              <span>{profileKindLabel?.label || (isEn ? 'Shared post' : 'Bài chia sẻ')}</span>
            </span>
            <span className="font-semibold text-stone-800 dark:text-stone-100 truncate">
              {sharerName || (isEn ? 'You' : 'Bạn')}
            </span>
            {sharedTime && (
              <>
                <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
                <time
                  dateTime={sharedPost.sharedAt}
                  title={sharedExact}
                  className="font-medium text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap"
                >
                  {sharedTime}
                </time>
              </>
            )}
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                sharedPost.visibility === 'private'
                  ? 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {sharedPost.visibility === 'private' ? (
                <>
                  <Lock className="w-2.5 h-2.5" />
                  <span>{isEn ? 'Private' : 'Riêng tư'}</span>
                </>
              ) : (
                <>
                  <Globe className="w-2.5 h-2.5" />
                  <span>{isEn ? 'Public' : 'Công khai'}</span>
                </>
              )}
            </span>
          </span>
          {onUnshare && (
            <button
              onPointerDown={stopPress}
              onPointerUp={stopPress}
              onClick={(e) => {
                e.stopPropagation();
                onUnshare(sharedPost.id);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-stone-500 dark:text-stone-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-300 transition-colors shrink-0"
            >
              <X className="w-3 h-3" />
              <span>{isEn ? 'Unshare' : 'Bỏ chia sẻ'}</span>
            </button>
          )}
        </div>
      ) : profileKindLabel ? (
        <div className="px-4 pt-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                profileKindLabel.tone === 'community-recipe'
                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                  : profileKindLabel.tone === 'announcement'
                    ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200/80 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                    : 'bg-sky-50 dark:bg-sky-950/60 border-sky-200/80 dark:border-sky-800/60 text-sky-700 dark:text-sky-300'
              }`}
            >
              {profileKindLabel.tone === 'community-recipe' ? (
                <ChefHat className="w-3 h-3 shrink-0" />
              ) : profileKindLabel.tone === 'announcement' ? (
                <Megaphone className="w-3 h-3 shrink-0" />
              ) : (
                <MessageSquareText className="w-3 h-3 shrink-0" />
              )}
              <span>{profileKindLabel.label}</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {!recipe.isPrivate && recipe.moderationStatus === 'pending' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800/70">
                  {isEn ? 'Pending admin review' : 'Chờ Admin duyệt'}
                </span>
              )}
              {!recipe.isPrivate && recipe.moderationStatus === 'rejected' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300/70 dark:border-rose-800/70">
                  {isEn ? 'Rejected' : 'Bị từ chối'}
                </span>
              )}
              {(recipe.isPrivate || canShare) && <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                  recipe.isPrivate
                    ? 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {recipe.isPrivate ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                <span>{visibilityLabel}</span>
              </span>}
            </div>
          </div>
          {!recipe.isPrivate && recipe.moderationStatus === 'rejected' && recipe.moderationNote && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
              <span className="font-bold">{isEn ? 'Rejection reason:' : 'Lý do từ chối:'}</span>{' '}
              <span>{recipe.moderationNote}</span>
              {onRevise && (
                <button
                  type="button"
                  className="block min-h-11 text-sm font-semibold underline"
                  onPointerDown={stopPress}
                  onPointerUp={stopPress}
                  onClick={onRevise}
                >
                  {isEn ? 'Edit and resubmit' : 'Sửa và gửi lại'}
                </button>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Author row + post controls (⋯ menu, ✕ hide) */}
      <div className="p-4 pb-3 flex items-center gap-3">
        {onOpenAuthor ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAuthor(recipe.author);
            }}
            onPointerDown={stopPress}
            onPointerUp={stopPress}
            title={isEn ? `View profile of ${recipe.author.name}` : `Xem trang cá nhân của ${recipe.author.name}`}
            className="flex items-center gap-3 min-w-0 flex-1 text-left group/author focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 rounded-xl"
          >
            {authorCluster}
          </button>
        ) : (
          <span className="flex items-center gap-3 min-w-0 flex-1">{authorCluster}</span>
        )}
        {isAnnouncement ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/60 px-2.5 py-0.5 rounded-full shrink-0">
            <Megaphone className="w-3 h-3" />
            <span>{isEn ? 'Announcement' : 'Thông báo'}</span>
          </span>
        ) : !isNonRecipe ? (
          <span className="hidden sm:inline-block text-xs font-medium tabular-nums text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 px-2 py-0.5 rounded-md shrink-0">
            {recipe.calories} kcal
          </span>
        ) : null}

        <div
          ref={menuRef}
          onPointerDown={stopPress}
          onPointerUp={stopPress}
          className="relative flex items-center gap-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (guestReadOnly) {
                onOpenPost(recipe);
                return;
              }
              setMenuOpen((v) => !v);
            }}
            aria-haspopup={guestReadOnly ? undefined : 'menu'}
            aria-expanded={guestReadOnly ? undefined : menuOpen}
            aria-label={isEn ? 'Post options' : 'Tùy chọn bài viết'}
            title={isEn ? 'Post options' : 'Tùy chọn bài viết'}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
              menuOpen
                ? 'bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-100'
                : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <MoreHorizontal className="w-[18px] h-[18px]" />
          </button>
          {showHideButton && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                onHide(recipe.id);
              }}
              aria-label={isEn ? 'Hide this post' : 'Ẩn bài viết này'}
              title={isEn ? 'Hide this post' : 'Ẩn bài viết này'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            >
              <X className="w-[18px] h-[18px]" />
            </button>
          )}

          {menuOpen && (
            <div
              role="menu"
              aria-label={isEn ? 'Post options' : 'Tùy chọn bài viết'}
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full mt-1.5 z-30 w-60 max-w-[calc(100vw-3rem)] rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 shadow-xl overflow-hidden py-1 animate-in fade-in zoom-in-95 duration-150 origin-top-right"
            >
              {!isNonRecipe && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(recipe.id);
                      setMenuOpen(false);
                    }}
                    className={menuItem}
                  >
                    <Heart className={`w-4 h-4 shrink-0 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-stone-400'}`} />
                    <span>{isFavorite ? (isEn ? 'Remove from favorites' : 'Bỏ yêu thích') : isEn ? 'Save to favorites' : 'Yêu thích'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleDownload(recipe.id);
                      setMenuOpen(false);
                    }}
                    className={menuItem}
                  >
                    {isDownloaded ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Download className="w-4 h-4 shrink-0 text-stone-400" />
                    )}
                    <span>
                      {isDownloaded
                        ? isEn ? 'Remove download' : 'Bỏ tải xuống'
                        : isEn ? 'Download' : 'Tải xuống'}
                    </span>
                  </button>
                  <div className="my-1 h-px bg-stone-100 dark:bg-stone-700" />
                </>
              )}
              {canDelete && onDelete && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onDelete(recipe.id);
                    }}
                    className={`${menuItem} text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40`}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>{isEn ? 'Delete post' : 'Xóa bài viết'}</span>
                  </button>
                  <div className="my-1 h-px bg-stone-100 dark:bg-stone-700" />
                </>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onReport(recipe);
                }}
                className={`${menuItem} text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40`}
              >
                <Flag className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Report post' : 'Báo cáo bài viết'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Post text or FB-style colored culinary card */}
      {bgPreset ? (
        <div className="px-4 pb-3 space-y-2">
          {meta?.topic && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              #{meta.topic}
            </span>
          )}
          <div className={`${bgPreset.className} rounded-2xl px-6 py-10 min-h-[210px] flex items-center justify-center text-center shadow-inner`}>
            <p className="text-xl sm:text-2xl font-extrabold leading-snug whitespace-pre-line break-words">
              {description}
            </p>
          </div>
        </div>
      ) : (
        <div className="px-4 pb-3">
          {meta?.topic && (
            <span className="inline-flex items-center mb-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              #{meta.topic}
            </span>
          )}
          {title && (
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 leading-snug">{title}</h3>
          )}
          <p
            className={`${title ? 'mt-1.5' : ''} ${
              isNonRecipe && !hasImage
                ? 'text-sm sm:text-[15px] text-stone-800 dark:text-stone-100 leading-relaxed whitespace-pre-line'
                : 'text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-line line-clamp-5'
            }`}
          >
            {description}
          </p>
        </div>
      )}

      {/* Post image (optional for FB-style posts & announcements) */}
      {hasImage && (
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100 dark:bg-stone-800">
          <img
            src={resolveLocalImage(recipe.image)}
            srcSet={localImageSrcSet(recipe.image)}
            sizes="(min-width: 640px) 640px, 94vw"
            alt={title || description.slice(0, 60)}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => handleRecipeImageError(e, recipe)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Counts: chỉ hiển thị khi đã có lượt cảm xúc hoặc bình luận */}
      {(likeCount > 0 || commentCount > 0) && (
        <div className="px-4 py-2.5 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 border-b border-stone-100 dark:border-stone-800">
          {likeCount > 0 ? (
            <span className="flex items-center gap-1.5">
              <span
                className={`w-[20px] h-[20px] rounded-full ${activeReactionMeta.badgeBgClass} text-white flex items-center justify-center text-[11px] leading-none shadow-xs`}
              >
                {activeReactionMeta.emoji}
              </span>
              <span className="tabular-nums font-medium">{likeCount}</span>
            </span>
          ) : (
            <span />
          )}
          {commentCount > 0 && (
            <span className="tabular-nums">
              {commentCount} {isEn ? 'comments' : 'bình luận'}
            </span>
          )}
        </div>
      )}

      {/* FB-style action bar */}
      <div
        className={`grid ${
          isNonRecipe ? 'grid-cols-3' : 'grid-cols-4'
        } divide-x divide-stone-100 dark:divide-stone-800 border-t border-stone-100 dark:border-stone-800 rounded-b-2xl`}
      >
        {guestReadOnly ? (
          <button
            type="button"
            onPointerDown={stopPress}
            onPointerUp={stopPress}
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(recipe.id);
            }}
            className={`${actionButton(false, '')} rounded-bl-2xl`}
          >
            <Heart className="w-4 h-4" />
            <span>{isEn ? 'Like' : 'Thích'}</span>
          </button>
        ) : (
          <ReactionPicker
            reaction={activeReaction}
            language={language}
            buttonClassName="rounded-bl-2xl"
            onSelectReaction={(next) => {
              if (onSelectReaction) {
                onSelectReaction(recipe.id, next);
              } else {
                onToggleLike(recipe.id);
              }
            }}
          />
        )}
        <button
          onPointerDown={stopPress}
          onPointerUp={stopPress}
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments(recipe);
          }}
          className={actionButton(false, '')}
        >
          <MessageCircle className="w-4 h-4" />
          <span>{isEn ? 'Comment' : 'Bình luận'}</span>
        </button>
        <button
          onPointerDown={stopPress}
          onPointerUp={stopPress}
          disabled={!canShare}
          onClick={(e) => {
            e.stopPropagation();
            onShare(recipe);
          }}
          className={`disabled:opacity-50 ${actionButton(Boolean(sharedPost), 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40')} ${
            isNonRecipe ? 'rounded-br-2xl' : ''
          }`}
        >
          <Share2 className="w-4 h-4" />
          <span>{isEn ? 'Share' : 'Chia sẻ'}</span>
        </button>
        {!isNonRecipe && (
          <button
            onPointerDown={stopPress}
            onPointerUp={stopPress}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(recipe.id);
            }}
            aria-pressed={isFavorite}
            title={isEn ? 'Save to favorites' : 'Lưu vào yêu thích'}
            className={`${actionButton(isFavorite, 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40')} rounded-br-2xl`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            <span>{isEn ? 'Save' : 'Yêu thích'}</span>
          </button>
        )}
      </div>
    </article>
  );
};