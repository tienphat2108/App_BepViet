import { handleRecipeImageError, resolveLocalImage } from '../assets/images';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  EyeOff,
  Flag,
  Globe,
  Heart,
  Link2,
  Lock,
  Megaphone,
  MessageCircle,
  RotateCcw,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { Language, ReactionType, Recipe, RecipeComment, SharedPost, User } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { defaultAvatarDataUrl, SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { formatCompactTimeAgo, formatExactDateTime, formatTimeAgo, resolveRecipeTimestamp } from '../utils/time';
import { UserAvatar } from './UserAvatar';
import { VerifiedBadge } from './VerifiedBadge';
import { getReactionMeta, ReactionPicker } from './ReactionPicker';
import { isPublicPost, postVisibilityLabel, getCulinaryBgPreset, isNonRecipeCommunityPost } from '../utils/communityPosts';

function resolvePostAuthorAvatar(author: Recipe['author']): string {
  const isAdminAuthor =
    author.id === 'user-admin' ||
    author.email?.toLowerCase() === 'admin@bepviet.vn' ||
    author.badgeTitle === 'Quản Trị Viên';
  return isAdminAuthor ? SYSTEM_LOGO_AVATAR : author.avatar || defaultAvatarDataUrl(author.name);
}

export function buildPostShareUrl(recipeId: string): string {
  if (typeof window === 'undefined') return `?post=${encodeURIComponent(recipeId)}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('post', recipeId);
  return url.toString();
}

interface PostPreviewModalProps {
  recipe: Recipe;
  language: Language;
  isLiked: boolean;
  reaction?: ReactionType | null;
  onClose: () => void;
  onToggleLike: (recipeId: string) => void;
  onSelectReaction?: (recipeId: string, reaction: ReactionType | null) => void;
  onShare: (recipe: Recipe) => void;
  onOpenFull: (recipe: Recipe) => void;
}

/** Xem trước thu nhỏ khi nhấn giữ bài viết. */
export const PostPreviewModal: React.FC<PostPreviewModalProps> = ({
  recipe,
  language,
  isLiked,
  reaction,
  onClose,
  onToggleLike,
  onSelectReaction,
  onShare,
  onOpenFull,
}) => {
  const isEn = language === 'en';
  const isNonRecipe = isNonRecipeCommunityPost(recipe);
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const hasImage = Boolean(recipe.image && recipe.image.trim());
  const meta = recipe.communityMeta;
  const detailBgPreset = !hasImage ? getCulinaryBgPreset(meta?.bgStyle) : undefined;
  const activeReaction: ReactionType | null = reaction ?? (isLiked ? 'like' : null);
  const activeReactionMeta = getReactionMeta(activeReaction);
  const likeCount = recipe.likesCount + (activeReaction ? 1 : 0);
  const postedIso = resolveRecipeTimestamp(recipe);
  const postedTime = formatCompactTimeAgo(postedIso, isEn);
  const postedExact = formatExactDateTime(postedIso, isEn);
  const canShare = isPublicPost(recipe);
  const visibilityLabel = postVisibilityLabel(recipe, isEn);
  const VisibilityIcon = canShare ? Globe : Lock;

  useModalA11y(true, onClose);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? `Quick preview: ${title}` : `Xem trước: ${title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-2xl overflow-hidden zoom-in-95 animate-in duration-150"
      >
        {hasImage ? (
          <div className="relative h-40 bg-stone-100 dark:bg-stone-800">
            <img
              src={resolveLocalImage(recipe.image)}
              alt={title || description.slice(0, 60)}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => handleRecipeImageError(e, recipe)}
              className="w-full h-full object-cover"
            />
            <button
              onClick={onClose}
              aria-label={isEn ? 'Close preview' : 'Đóng xem trước'}
              className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/50 hover:bg-black/70 text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/60 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              {isEn ? 'Quick preview' : 'Xem trước nhanh'}
            </span>
          </div>
        ) : (
          <div className="px-4 pt-3.5 flex items-center justify-between">
            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              {isEn ? 'Quick preview' : 'Xem trước nhanh'}
            </span>
            <button
              onClick={onClose}
              aria-label={isEn ? 'Close preview' : 'Đóng xem trước'}
              className="p-1.5 rounded-full text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="p-4 space-y-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={resolvePostAuthorAvatar(recipe.author)}
              alt={recipe.author.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover bg-stone-200 dark:bg-stone-700 shrink-0"
            />
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs min-w-0">
              <span className="inline-flex items-center gap-1 font-semibold text-stone-800 dark:text-stone-200 truncate">
                {recipe.author.name}
                {recipe.author.isVerified && <VerifiedBadge kind={recipe.author.verification} language={language} />}
              </span>
              {postedTime && (
                <>
                  <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
                  <time
                    dateTime={postedIso}
                    title={postedExact}
                    className="text-[11px] font-medium text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap"
                  >
                    {postedTime}
                  </time>
                </>
              )}
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
              <span
                title={visibilityLabel}
                aria-label={visibilityLabel}
                className="inline-flex items-center justify-center text-stone-400 dark:text-stone-500 shrink-0 leading-none"
              >
                <VisibilityIcon className="w-[11px] h-[11px]" strokeWidth={1.85} />
              </span>
            </span>
          </div>
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">{title}</h3>
          <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-2">{description}</p>
          <div className="flex items-center gap-3 text-[11px] text-stone-500 dark:text-stone-400">
            {likeCount > 0 && (
              <span className="flex items-center gap-1 tabular-nums">
                <span>{activeReactionMeta.emoji}</span> {likeCount}
              </span>
            )}
            {recipe.comments.length > 0 && (
              <span className="flex items-center gap-1 tabular-nums">
                <MessageCircle className="w-3 h-3" /> {recipe.comments.length}
              </span>
            )}
            {!isNonRecipe && (
              <span className="flex items-center gap-1 tabular-nums">
                {recipe.calories} kcal
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <ReactionPicker
              reaction={activeReaction}
              language={language}
              compact
              buttonClassName={
                activeReaction
                  ? ''
                  : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700'
              }
              onSelectReaction={(next) => {
                if (onSelectReaction) onSelectReaction(recipe.id, next);
                else onToggleLike(recipe.id);
              }}
            />
            <button
              disabled={!canShare}
              onClick={() => onShare(recipe)}
              className="disabled:opacity-50 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Share' : 'Chia sẻ'}</span>
            </button>
          </div>
          <button
            onClick={() => onOpenFull(recipe)}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md transition-colors"
          >
            {isEn ? 'Open full post' : 'Mở toàn bộ bài viết'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface PostDetailModalProps {
  recipe: Recipe;
  user: User;
  language: Language;
  isLiked: boolean;
  reaction?: ReactionType | null;
  isFavorite: boolean;
  focusComments?: boolean;
  onClose: () => void;
  onToggleLike: (recipeId: string) => void;
  onSelectReaction?: (recipeId: string, reaction: ReactionType | null) => void;
  onToggleFavorite: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onAddComment: (recipeId: string, comment: RecipeComment) => void;
  onOpenRecipe: (recipe: Recipe) => void;
}

/** Toàn bộ bài viết: thích, bình luận, chia sẻ như Facebook. */
export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  recipe,
  user,
  language,
  isLiked,
  reaction,
  isFavorite,
  focusComments = false,
  onClose,
  onToggleLike,
  onSelectReaction,
  onToggleFavorite,
  onShare,
  onAddComment,
  onOpenRecipe,
}) => {
  const isEn = language === 'en';
  const isNonRecipe = isNonRecipeCommunityPost(recipe);
  const isAnnouncement = recipe.postType === 'announcement';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const hasImage = Boolean(recipe.image && recipe.image.trim());
  const meta = recipe.communityMeta;
  const detailBgPreset = !hasImage ? getCulinaryBgPreset(meta?.bgStyle) : undefined;
  const activeReaction: ReactionType | null = reaction ?? (isLiked ? 'like' : null);
  const activeReactionMeta = getReactionMeta(activeReaction);
  const likeCount = recipe.likesCount + (activeReaction ? 1 : 0);
  const postedIso = resolveRecipeTimestamp(recipe);
  const postedTime = formatCompactTimeAgo(postedIso, isEn);
  const postedExact = formatExactDateTime(postedIso, isEn);
  const canShare = isPublicPost(recipe);
  const visibilityLabel = postVisibilityLabel(recipe, isEn);
  const VisibilityIcon = canShare ? Globe : Lock;
  const [draft, setDraft] = useState('');
  const commentsRef = useRef<HTMLDivElement>(null);

  useModalA11y(true, onClose);

  useEffect(() => {
    if (!focusComments) return;
    const timer = window.setTimeout(() => {
      commentsRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusComments]);

  const submitComment = () => {
    const content = draft.trim();
    if (!content) return;
    onAddComment(recipe.id, {
      id: `cmt-${Date.now()}`,
      userName: user.name,
      userAvatar: user.avatar || defaultAvatarDataUrl(user.avatarSeed || user.id),
      content,
      createdAt: new Date().toISOString(),
      rating: 5,
    });
    setDraft('');
  };

  const macroChips = [
    `${recipe.calories} kcal`,
    `${recipe.protein} g ${isEn ? 'protein' : 'đạm'}`,
    `${recipe.carbs} g ${isEn ? 'carbs' : 'tinh bột'}`,
    `${recipe.fat} g ${isEn ? 'fat' : 'béo'}`,
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? `Post: ${title}` : `Bài viết: ${title}`}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-stone-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Author header */}
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-center gap-3 bg-stone-50/70 dark:bg-stone-800/40">
          <img
            src={resolvePostAuthorAvatar(recipe.author)}
            alt={recipe.author.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
          />
          <div className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-tight">
              <span className="inline-flex items-center gap-1 font-semibold text-stone-900 dark:text-stone-100 truncate">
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
              {postedTime && (
                <>
                  <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
                  <time
                    dateTime={postedIso}
                    title={postedExact}
                    className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap"
                  >
                    {postedTime}
                  </time>
                </>
              )}
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-500">·</span>
              <span
                title={visibilityLabel}
                aria-label={visibilityLabel}
                className="inline-flex items-center justify-center text-stone-400 dark:text-stone-500 shrink-0 leading-none"
              >
                <VisibilityIcon className="w-[11px] h-[11px]" strokeWidth={1.85} />
              </span>
            </span>
            <span className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400 block truncate">
              {recipe.author.verification === 'restaurant'
                ? isEn ? 'Verified restaurant' : 'Nhà hàng đã xác minh'
                : recipe.author.badgeTitle || (isEn ? 'Home chef' : 'Bếp gia đình')}
              {!isNonRecipe && ` · ${recipe.country || 'Việt Nam'}`}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label={isEn ? 'Close post' : 'Đóng bài viết'}
            className="p-2 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              {isAnnouncement && (
                <span className="inline-flex items-center gap-1 mb-2 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  <Megaphone className="w-3 h-3" />
                  <span>{isEn ? 'Official Announcement' : 'Thông báo từ Quản trị viên'}</span>
                </span>
              )}
              {meta?.topic && (
                <span className="inline-flex items-center mb-2 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  #{meta.topic}
                </span>
              )}
            </div>
            {detailBgPreset ? (
              <div className={`${detailBgPreset.className} rounded-2xl px-6 py-10 min-h-[200px] flex items-center justify-center text-center shadow-inner`}>
                <p className="text-xl sm:text-2xl font-extrabold leading-snug whitespace-pre-line break-words">
                  {description}
                </p>
              </div>
            ) : (
              <>
                {title && (
                  <h2 className="text-lg sm:text-xl font-heading font-semibold text-stone-900 dark:text-stone-100 tracking-tight leading-snug">
                    {title}
                  </h2>
                )}
                <p
                  className={`${title ? 'mt-2' : ''} text-xs sm:text-sm text-stone-700 dark:text-stone-200 leading-relaxed whitespace-pre-line`}
                >
                  {description}
                </p>
              </>
            )}
          </div>

          {hasImage && (
            <div className="rounded-2xl overflow-hidden aspect-[16/10] bg-stone-100 dark:bg-stone-800">
              <img
                src={resolveLocalImage(recipe.image)}
                alt={title || description.slice(0, 60)}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {!isNonRecipe && (
            <div className="flex flex-wrap gap-2">
              {macroChips.map((chip) => (
                <span
                  key={chip}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-300"
                >
                  <span className="tabular-nums">{chip}</span>
                </span>
              ))}
            </div>
          )}

          {/* Counts + action bar */}
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800">
            {(likeCount > 0 || recipe.comments.length > 0) && (
              <div className="px-4 py-2 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 border-b border-stone-100 dark:border-stone-800">
                {likeCount > 0 ? (
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <span
                      className={`w-[18px] h-[18px] rounded-full ${activeReactionMeta.badgeBgClass} text-white flex items-center justify-center text-[10px] leading-none`}
                    >
                      {activeReactionMeta.emoji}
                    </span>
                    <span>{likeCount}</span>
                  </span>
                ) : (
                  <span />
                )}
                {recipe.comments.length > 0 && (
                  <span className="tabular-nums">
                    {recipe.comments.length} {isEn ? 'comments' : 'bình luận'}
                  </span>
                )}
              </div>
            )}
            <div className={`grid ${isNonRecipe ? 'grid-cols-3' : 'grid-cols-4'} divide-x divide-stone-100 dark:divide-stone-800`}>
              <ReactionPicker
                reaction={activeReaction}
                language={language}
                buttonClassName="rounded-bl-2xl"
                onSelectReaction={(next) => {
                  if (onSelectReaction) onSelectReaction(recipe.id, next);
                  else onToggleLike(recipe.id);
                }}
              />
              <button
                onClick={() => commentsRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' })}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isEn ? 'Comment' : 'Bình luận'}</span>
              </button>
              <button
                disabled={!canShare}
                onClick={() => onShare(recipe)}
                className={`disabled:opacity-50 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors ${
                  isNonRecipe ? 'rounded-br-2xl' : ''
                }`}
              >
                <Share2 className="w-4 h-4" />
                <span>{isEn ? 'Share' : 'Chia sẻ'}</span>
              </button>
              {!isNonRecipe && (
                <button
                  onClick={() => onToggleFavorite(recipe.id)}
                  aria-pressed={isFavorite}
                  className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors rounded-br-2xl ${
                    isFavorite
                      ? 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                  <span>{isEn ? 'Save' : 'Yêu thích'}</span>
                </button>
              )}
            </div>
          </div>

          {!isNonRecipe && (
            <button
              onClick={() => onOpenRecipe(recipe)}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md transition-colors flex items-center justify-center gap-2"
            >
              <span>{isEn ? 'View full recipe & cook' : 'Xem công thức đầy đủ & nấu ngay'}</span>
            </button>
          )}

          {/* Comments thread */}
          <div ref={commentsRef} className="space-y-3 scroll-mt-4">
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {isEn ? `Comments (${recipe.comments.length})` : `Bình luận (${recipe.comments.length})`}
            </h3>

            {recipe.comments.length === 0 && (
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {isEn ? 'No comments yet. Be the first to share your thoughts!' : 'Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nhận!'}
              </p>
            )}

            <div className="space-y-3">
              {recipe.comments.map((comment) => (
                <div key={comment.id} className="flex items-start gap-2.5">
                  <UserAvatar
                    name={comment.userName}
                    avatar={comment.userAvatar}
                    seed={comment.userName}
                    className="w-8 h-8 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="inline-block max-w-full rounded-2xl rounded-tl-sm bg-stone-100 dark:bg-stone-800 px-3 py-2">
                      <span className="block text-xs font-bold text-stone-900 dark:text-stone-100">{comment.userName}</span>
                      <span className="block text-xs text-stone-700 dark:text-stone-300 leading-relaxed break-words">
                        {comment.content}
                      </span>
                    </div>
                    <span className="block mt-0.5 ml-1 text-[10px] text-stone-400">
                      {formatTimeAgo(comment.createdAt, isEn)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Composer */}
            <div className="flex items-start gap-2.5 pt-1">
              <UserAvatar
                name={user.name}
                avatar={user.avatar}
                seed={user.avatarSeed || user.id}
                className="w-8 h-8 rounded-full"
              />
              <div className="flex-1 flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submitComment();
                    }
                  }}
                  rows={2}
                  placeholder={isEn ? 'Write a comment…' : 'Viết bình luận…'}
                  className="flex-1 resize-none rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <button
                  onClick={submitComment}
                  disabled={!draft.trim()}
                  aria-label={isEn ? 'Post comment' : 'Đăng bình luận'}
                  className="px-3.5 py-2.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-stone-900 text-xs font-bold shadow-sm transition-colors shrink-0"
                >
                  {isEn ? 'Post' : 'Gửi'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const REPORT_REASONS: { id: string; vi: string; en: string }[] = [
  { id: 'spam', vi: 'Spam / quảng cáo', en: 'Spam or advertising' },
  { id: 'inappropriate', vi: 'Nội dung phản cảm', en: 'Inappropriate content' },
  { id: 'misleading', vi: 'Hình ảnh / thông tin sai sự thật', en: 'Misleading photo or information' },
  { id: 'harassment', vi: 'Quấy rối / xúc phạm', en: 'Harassment or abuse' },
  { id: 'other', vi: 'Lý do khác', en: 'Other reason' },
];

interface ReportPostModalProps {
  recipe: Recipe;
  language: Language;
  onClose: () => void;
  onSubmit: (reason: string, note: string) => void;
}

/** Gửi báo cáo bài viết tới hàng chờ kiểm duyệt của cộng đồng. */
export const ReportPostModal: React.FC<ReportPostModalProps> = ({ recipe, language, onClose, onSubmit }) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');

  useModalA11y(true, onClose);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? `Report post: ${title}` : `Báo cáo bài: ${title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-2xl overflow-hidden modal-panel-compact flex flex-col animate-in zoom-in-95 duration-150"
      >
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <Flag className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
              {isEn ? 'Report this post' : 'Báo cáo bài viết'}
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">{title}</p>
          </div>
          <button
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            {isEn
              ? 'Help keep the community safe. Choose the reason that best describes the problem.'
              : 'Giúp cộng đồng an toàn hơn. Chọn lý do mô tả đúng nhất vấn đề của bài viết.'}
          </p>
          <div role="radiogroup" aria-label={isEn ? 'Report reason' : 'Lý do báo cáo'} className="space-y-1.5">
            {REPORT_REASONS.map((r) => (
              <label
                key={r.id}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                  reason === r.id
                    ? 'border-rose-400 dark:border-rose-700 bg-rose-50/70 dark:bg-rose-950/40'
                    : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r.id}
                  checked={reason === r.id}
                  onChange={() => setReason(r.id)}
                  className="w-4 h-4 accent-rose-600"
                />
                <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">{isEn ? r.en : r.vi}</span>
              </label>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder={isEn ? 'Add details (optional)…' : 'Thêm mô tả chi tiết (không bắt buộc)…'}
            className="w-full resize-none rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
          />
        </div>

        <div className="p-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            {isEn ? 'Cancel' : 'Hủy'}
          </button>
          <button
            onClick={() => reason && onSubmit(reason, note.trim())}
            disabled={!reason}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md transition-colors flex items-center gap-1.5"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{isEn ? 'Send report' : 'Gửi báo cáo'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface HiddenPostsModalProps {
  hiddenRecipes: Recipe[];
  language: Language;
  onClose: () => void;
  onUnhide: (recipeId: string) => void;
}

/** Danh sách bài đã ẩn để người dùng hiện lại bất cứ lúc nào. */
export const HiddenPostsModal: React.FC<HiddenPostsModalProps> = ({ hiddenRecipes, language, onClose, onUnhide }) => {
  const isEn = language === 'en';

  useModalA11y(true, onClose);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Hidden posts' : 'Bài đã ẩn'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-2xl overflow-hidden modal-panel-compact flex flex-col animate-in zoom-in-95 duration-150"
      >
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0">
            <EyeOff className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
              {isEn ? 'Hidden posts' : 'Bài đã ẩn'}
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn ? `${hiddenRecipes.length} posts hidden from your feed` : `${hiddenRecipes.length} bài đang ẩn khỏi bảng tin của bạn`}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
          {hiddenRecipes.length === 0 && (
            <p className="text-xs text-stone-500 dark:text-stone-400 text-center py-8">
              {isEn ? 'You have not hidden any posts.' : 'Bạn chưa ẩn bài viết nào.'}
            </p>
          )}
          {hiddenRecipes.map((r) => (
            <div
              key={r.id}
              className="flex items-center gap-3 p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60"
            >
              <img
                src={resolveLocalImage(r.image)}
                alt={isEn && r.titleEn ? r.titleEn : r.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-lg object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
              />
              <span className="min-w-0 flex-1 text-xs font-semibold text-stone-800 dark:text-stone-200 line-clamp-2">
                {isEn && r.titleEn ? r.titleEn : r.title}
              </span>
              <button
                onClick={() => onUnhide(r.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shadow-sm transition-colors shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isEn ? 'Unhide' : 'Hiện lại'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface SharePostModalProps {
  recipe: Recipe;
  existingShared?: SharedPost;
  language: Language;
  onClose: () => void;
  onConfirmShare: (recipe: Recipe, visibility: 'public' | 'private', note: string) => void;
  onUpdateShareVisibility?: (sharedId: string, visibility: 'public' | 'private') => void;
  onUnshare?: (sharedId: string) => void;
}

/** Chia sẻ bài viết về Trang Cá Nhân (tối đa 1 lần, chọn Công khai/Riêng tư) + Sao chép liên kết. */
export const SharePostModal: React.FC<SharePostModalProps> = ({
  recipe,
  existingShared,
  language,
  onClose,
  onConfirmShare,
  onUpdateShareVisibility,
  onUnshare,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const shareUrl = buildPostShareUrl(recipe.id);
  const [visibility, setVisibility] = useState<'public' | 'private'>(existingShared?.visibility ?? 'public');
  const [note, setNote] = useState(existingShared?.note ?? '');
  const [copied, setCopied] = useState(false);

  useModalA11y(true, onClose);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? `Share post: ${title}` : `Chia sẻ bài viết: ${title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
      >
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                {isEn ? 'Share Post' : 'Chia sẻ bài viết'}
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* 1. Chia sẻ về Trang Cá Nhân (tối đa 1 lần) */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-100">
                {isEn ? 'Share to My Page' : 'Chia sẻ về Trang Cá Nhân'}
              </span>
              <span className="text-[10px] font-semibold text-stone-500 dark:text-stone-400">
                {existingShared
                  ? isEn ? 'Shared (1/1)' : 'Đã chia sẻ (1/1 lần)'
                  : isEn ? 'Max 1 time' : 'Tối đa 1 lần'}
              </span>
            </div>

            {/* Chọn chế độ Công khai / Riêng tư */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setVisibility('public');
                  if (existingShared && onUpdateShareVisibility) {
                    onUpdateShareVisibility(existingShared.id, 'public');
                  }
                }}
                className={`p-2.5 rounded-xl border text-left transition-colors flex items-center gap-2 ${
                  visibility === 'public'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Globe className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight">{isEn ? 'Public' : 'Công khai'}</p>
                  <p className="text-[10px] opacity-75 truncate">{isEn ? 'Everyone sees it' : 'Ai cũng xem được'}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisibility('private');
                  if (existingShared && onUpdateShareVisibility) {
                    onUpdateShareVisibility(existingShared.id, 'private');
                  }
                }}
                className={`p-2.5 rounded-xl border text-left transition-colors flex items-center gap-2 ${
                  visibility === 'private'
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-800 dark:text-amber-200'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight">{isEn ? 'Private' : 'Riêng tư'}</p>
                  <p className="text-[10px] opacity-75 truncate">{isEn ? 'Only you see it' : 'Chỉ mình bạn thấy'}</p>
                </div>
              </button>
            </div>

            {existingShared ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn
                      ? 'Already shared on your page. You can switch privacy above or remove the share.'
                      : 'Bài viết đã có trên Trang Cá Nhân của bạn (chỉ chia sẻ 1 lần). Bạn có thể đổi quyền ở trên hoặc bỏ chia sẻ.'}
                  </span>
                </div>
                {onUnshare && (
                  <button
                    type="button"
                    onClick={() => {
                      onUnshare(existingShared.id);
                      onClose();
                    }}
                    className="w-full py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition-colors"
                  >
                    {isEn ? 'Remove from My Page' : 'Bỏ chia sẻ khỏi Trang Cá Nhân'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={180}
                  placeholder={isEn ? 'Add a short note (optional)...' : 'Thêm ghi chú ngắn (không bắt buộc)...'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                <button
                  type="button"
                  onClick={() => {
                    onConfirmShare(recipe, visibility, note.trim());
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>
                    {visibility === 'private'
                      ? isEn ? 'Share Privately to My Page' : 'Chia sẻ riêng tư về Trang Cá Nhân'
                      : isEn ? 'Share Publicly to My Page' : 'Chia sẻ công khai về Trang Cá Nhân'}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* 2. Sao chép liên kết gửi cho người khác */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-2">
            <span className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{isEn ? 'Copy link to send to others' : 'Sao chép liên kết gửi cho người khác'}</span>
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label={isEn ? 'Post link' : 'Liên kết bài viết'}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px] font-mono text-stone-600 dark:text-stone-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isEn ? 'Copied' : 'Đã chép') : isEn ? 'Copy link' : 'Sao chép'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ConfirmHidePostModalProps {
  recipe: Recipe;
  language: Language;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Hỏi lại người dùng trước khi ẩn bài viết khi nhấn nút X. */
export const ConfirmHidePostModal: React.FC<ConfirmHidePostModalProps> = ({
  recipe,
  language,
  onCancel,
  onConfirm,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;

  useModalA11y(true, onCancel);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Confirm hide post' : 'Xác nhận ẩn bài viết'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <EyeOff className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
              {isEn ? 'Hide this post?' : 'Bạn có chắc muốn ẩn bài viết này không?'}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 line-clamp-2">
              "{title}"
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors"
          >
            {isEn ? 'No' : 'Không'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            {isEn ? 'Yes, hide' : 'Có'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ConfirmDeletePostModalProps {
  recipe: Recipe;
  language: Language;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Hỏi xác nhận lại người dùng trước khi xóa vĩnh viễn bài viết. */
export const ConfirmDeletePostModal: React.FC<ConfirmDeletePostModalProps> = ({
  recipe,
  language,
  onCancel,
  onConfirm,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const desc = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const previewText = (title || desc || '').trim().slice(0, 120);

  useModalA11y(true, onCancel);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Confirm delete post' : 'Xác nhận xóa bài viết'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
              {isEn ? 'Are you sure you want to delete this post?' : 'Bạn có chắc muốn xóa bài viết này không?'}
            </h3>
            {previewText && (
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 line-clamp-2">
                "{previewText}"
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors"
          >
            {isEn ? 'No' : 'Không'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            {isEn ? 'Yes, delete' : 'Có, xóa'}
          </button>
        </div>
      </div>
    </div>
  );
};
