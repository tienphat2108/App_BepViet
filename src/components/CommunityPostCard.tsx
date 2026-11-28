import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Flag, Heart, MessageCircle, MoreHorizontal, Share2, ThumbsUp, X } from 'lucide-react';
import { Language, Recipe, SharedPost } from '../types';
import { localImageSrcSet } from '../assets/images';
import { defaultAvatarDataUrl } from '../utils/avatar';
import { formatTimeAgo } from '../utils/time';
import { useLongPress } from '../hooks/useLongPress';
import { VerifiedBadge } from './VerifiedBadge';

interface CommunityPostCardProps {
  recipe: Recipe;
  language: Language;
  isLiked: boolean;
  isFavorite: boolean;
  isDownloaded: boolean;
  onToggleLike: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onOpenPost: (recipe: Recipe) => void;
  onOpenComments: (recipe: Recipe) => void;
  onPreviewPost: (recipe: Recipe) => void;
  onHide: (recipeId: string) => void;
  onReport: (recipe: Recipe) => void;
  onOpenAuthor?: (author: Recipe['author']) => void;
  sharedPost?: SharedPost;
  onUnshare?: (sharedId: string) => void;
}

const stopPress = (e: React.SyntheticEvent) => e.stopPropagation();

export const CommunityPostCard: React.FC<CommunityPostCardProps> = ({
  recipe,
  language,
  isLiked,
  isFavorite,
  isDownloaded,
  onToggleLike,
  onToggleFavorite,
  onToggleDownload,
  onShare,
  onOpenPost,
  onOpenComments,
  onPreviewPost,
  onHide,
  onReport,
  onOpenAuthor,
  sharedPost,
  onUnshare,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const likeCount = recipe.likesCount + (isLiked ? 1 : 0);
  const commentCount = recipe.comments.length;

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

  const authorCluster = (
    <>
      <img
        src={recipe.author.avatar || defaultAvatarDataUrl(recipe.author.name)}
        alt={recipe.author.name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
      />
      <span className="min-w-0 flex-1 block">
        <span className="flex items-center gap-1 text-sm font-bold text-stone-900 dark:text-stone-100 truncate group-hover/author:text-amber-700 dark:group-hover/author:text-amber-400 transition-colors">
          {recipe.author.name}
          {recipe.author.isVerified && <VerifiedBadge kind={recipe.author.verification} language={language} />}
        </span>
        <span className="text-[11px] text-stone-500 dark:text-stone-400 block truncate">
          {recipe.author.verification === 'restaurant'
            ? isEn ? 'Verified restaurant' : 'Nhà hàng đã xác minh'
            : recipe.author.badgeTitle || (isEn ? 'Home chef' : 'Bếp gia đình')}{' '}
          · {recipe.country || 'Việt Nam'}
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
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 overflow-hidden shadow-xs hover:shadow-md transition-all cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 active:scale-[0.995]"
    >
      {sharedPost && (
        <div className="px-4 pt-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5" />
            <span>
              {isEn ? 'You shared this' : 'Bạn đã chia sẻ'} · {formatTimeAgo(sharedPost.sharedAt, isEn)}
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
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-stone-500 dark:text-stone-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-300 transition-colors"
            >
              <X className="w-3 h-3" />
              <span>{isEn ? 'Unshare' : 'Bỏ chia sẻ'}</span>
            </button>
          )}
        </div>
      )}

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
        <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 px-2 py-1 rounded-md shrink-0">
          {recipe.calories} kcal
        </span>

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
              setMenuOpen((v) => !v);
            }}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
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

          {menuOpen && (
            <div
              role="menu"
              aria-label={isEn ? 'Post options' : 'Tùy chọn bài viết'}
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full mt-1.5 z-30 w-60 max-w-[calc(100vw-3rem)] rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 shadow-xl overflow-hidden py-1 animate-in fade-in zoom-in-95 duration-150 origin-top-right"
            >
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

      {/* Post text */}
      <div className="px-4 pb-3">
        <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 leading-snug">{title}</h3>
        <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3">
          {description}
        </p>
      </div>

      {/* Post image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100 dark:bg-stone-800">
        <img
          src={recipe.image}
          srcSet={localImageSrcSet(recipe.image)}
          sizes="(min-width: 640px) 640px, 94vw"
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      {/* Counts */}
      <div className="px-4 py-2.5 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 border-b border-stone-100 dark:border-stone-800">
        <span className="flex items-center gap-1.5">
          <span className="w-[18px] h-[18px] rounded-full bg-sky-500 text-white flex items-center justify-center">
            <ThumbsUp className="w-2.5 h-2.5 fill-current" />
          </span>
          <span className="tabular-nums">{likeCount}</span>
        </span>
        <span className="tabular-nums">
          {commentCount} {isEn ? 'comments' : 'bình luận'}
        </span>
      </div>

      {/* FB-style action bar */}
      <div className="grid grid-cols-4 divide-x divide-stone-100 dark:divide-stone-800">
        <button
          onPointerDown={stopPress}
          onPointerUp={stopPress}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike(recipe.id);
          }}
          aria-pressed={isLiked}
          className={actionButton(isLiked, 'text-sky-600 dark:text-sky-400 bg-sky-50/70 dark:bg-sky-950/40')}
        >
          <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          <span>{isEn ? 'Like' : 'Thích'}</span>
        </button>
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
          onClick={(e) => {
            e.stopPropagation();
            onShare(recipe);
          }}
          className={actionButton(Boolean(sharedPost), 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40')}
        >
          <Share2 className="w-4 h-4" />
          <span>{isEn ? 'Share' : 'Chia sẻ'}</span>
        </button>
        <button
          onPointerDown={stopPress}
          onPointerUp={stopPress}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(recipe.id);
          }}
          aria-pressed={isFavorite}
          title={isEn ? 'Save to favorites' : 'Lưu vào yêu thích'}
          className={actionButton(isFavorite, 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40')}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          <span>{isEn ? 'Save' : 'Yêu thích'}</span>
        </button>
      </div>
    </article>
  );
};