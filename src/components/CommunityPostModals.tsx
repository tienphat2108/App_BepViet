import React, { useEffect, useRef, useState } from 'react';
import {
  Beef,
  ChefHat,
  Droplets,
  EyeOff,
  Flag,
  Flame,
  Heart,
  MessageCircle,
  RotateCcw,
  Send,
  Share2,
  ThumbsUp,
  Wheat,
  X,
} from 'lucide-react';
import { Language, Recipe, RecipeComment, User } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { defaultAvatarDataUrl } from '../utils/avatar';
import { formatTimeAgo } from '../utils/time';
import { UserAvatar } from './UserAvatar';
import { VerifiedBadge } from './VerifiedBadge';

interface PostPreviewModalProps {
  recipe: Recipe;
  language: Language;
  isLiked: boolean;
  onClose: () => void;
  onToggleLike: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onOpenFull: (recipe: Recipe) => void;
}

/** Xem trước thu nhỏ khi nhấn giữ bài viết. */
export const PostPreviewModal: React.FC<PostPreviewModalProps> = ({
  recipe,
  language,
  isLiked,
  onClose,
  onToggleLike,
  onShare,
  onOpenFull,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const likeCount = recipe.likesCount + (isLiked ? 1 : 0);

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
        <div className="relative h-40 bg-stone-100 dark:bg-stone-800">
          <img
            src={recipe.image}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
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

        <div className="p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <img
              src={recipe.author.avatar || defaultAvatarDataUrl(recipe.author.name)}
              alt={recipe.author.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover bg-stone-200 dark:bg-stone-700"
            />
            <span className="text-xs font-bold text-stone-800 dark:text-stone-200 truncate flex items-center gap-1">
              {recipe.author.name}
              {recipe.author.isVerified && <VerifiedBadge kind={recipe.author.verification} language={language} />}
            </span>
          </div>
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">{title}</h3>
          <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-2">{description}</p>
          <div className="flex items-center gap-3 text-[11px] text-stone-500 dark:text-stone-400">
            <span className="flex items-center gap-1 tabular-nums">
              <ThumbsUp className="w-3 h-3 text-sky-500" /> {likeCount}
            </span>
            <span className="flex items-center gap-1 tabular-nums">
              <MessageCircle className="w-3 h-3" /> {recipe.comments.length}
            </span>
            <span className="flex items-center gap-1 tabular-nums">
              <Flame className="w-3 h-3 text-amber-500" /> {recipe.calories} kcal
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => onToggleLike(recipe.id)}
              aria-pressed={isLiked}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                isLiked
                  ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
              <span>{isLiked ? (isEn ? 'Liked' : 'Đã thích') : isEn ? 'Like' : 'Thích'}</span>
            </button>
            <button
              onClick={() => onShare(recipe)}
              className="py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 flex items-center justify-center gap-1.5 transition-colors"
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
  isFavorite: boolean;
  focusComments?: boolean;
  onClose: () => void;
  onToggleLike: (recipeId: string) => void;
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
  isFavorite,
  focusComments = false,
  onClose,
  onToggleLike,
  onToggleFavorite,
  onShare,
  onAddComment,
  onOpenRecipe,
}) => {
  const isEn = language === 'en';
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;
  const likeCount = recipe.likesCount + (isLiked ? 1 : 0);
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
    { icon: Flame, label: `${recipe.calories} kcal`, tint: 'text-amber-600 dark:text-amber-400' },
    { icon: Beef, label: `${recipe.protein} g ${isEn ? 'protein' : 'đạm'}`, tint: 'text-rose-600 dark:text-rose-400' },
    { icon: Wheat, label: `${recipe.carbs} g ${isEn ? 'carbs' : 'tinh bột'}`, tint: 'text-emerald-600 dark:text-emerald-400' },
    { icon: Droplets, label: `${recipe.fat} g ${isEn ? 'fat' : 'béo'}`, tint: 'text-sky-600 dark:text-sky-400' },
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
            src={recipe.author.avatar || defaultAvatarDataUrl(recipe.author.name)}
            alt={recipe.author.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
          />
          <div className="min-w-0 flex-1">
            <span className="flex items-center gap-1 text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
              {recipe.author.name}
              {recipe.author.isVerified && <VerifiedBadge kind={recipe.author.verification} language={language} />}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400 block truncate">
              {recipe.author.verification === 'restaurant'
                ? isEn ? 'Verified restaurant' : 'Nhà hàng đã xác minh'
                : recipe.author.badgeTitle || (isEn ? 'Home chef' : 'Bếp gia đình')}{' '}
              · {recipe.country || 'Việt Nam'}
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
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 tracking-tight leading-snug">
              {title}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{description}</p>
          </div>

          <div className="rounded-2xl overflow-hidden aspect-[16/10] bg-stone-100 dark:bg-stone-800">
            <img
              src={recipe.image}
              alt={title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {macroChips.map((chip) => (
              <span
                key={chip.label}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-300"
              >
                <chip.icon className={`w-3.5 h-3.5 ${chip.tint}`} />
                <span className="tabular-nums">{chip.label}</span>
              </span>
            ))}
          </div>

          {/* Counts + action bar */}
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="px-4 py-2 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 border-b border-stone-100 dark:border-stone-800">
              <span className="flex items-center gap-1.5 tabular-nums">
                <ThumbsUp className="w-3.5 h-3.5 text-sky-500 fill-current" />
                {likeCount} {isEn ? 'likes' : 'lượt thích'}
              </span>
              <span className="tabular-nums">
                {recipe.comments.length} {isEn ? 'comments' : 'bình luận'}
              </span>
            </div>
            <div className="grid grid-cols-4 divide-x divide-stone-100 dark:divide-stone-800">
              <button
                onClick={() => onToggleLike(recipe.id)}
                aria-pressed={isLiked}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  isLiked
                    ? 'text-sky-600 dark:text-sky-400 bg-sky-50/70 dark:bg-sky-950/40'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                <span>{isEn ? 'Like' : 'Thích'}</span>
              </button>
              <button
                onClick={() => commentsRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' })}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isEn ? 'Comment' : 'Bình luận'}</span>
              </button>
              <button
                onClick={() => onShare(recipe)}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                <span>{isEn ? 'Share' : 'Chia sẻ'}</span>
              </button>
              <button
                onClick={() => onToggleFavorite(recipe.id)}
                aria-pressed={isFavorite}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  isFavorite
                    ? 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                <span>{isEn ? 'Save' : 'Yêu thích'}</span>
              </button>
            </div>
          </div>

          <button
            onClick={() => onOpenRecipe(recipe)}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md transition-colors flex items-center justify-center gap-2"
          >
            <ChefHat className="w-4 h-4" />
            <span>{isEn ? 'View full recipe & cook' : 'Xem công thức đầy đủ & nấu ngay'}</span>
          </button>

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
                  className="p-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md transition-colors"
                >
                  <Send className="w-4 h-4" />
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
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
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
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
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
                src={r.image}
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