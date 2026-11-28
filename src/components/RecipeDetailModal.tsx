import React, { useState } from 'react';
import { 
  X, 
  Clock, 
  Flame, 
  Heart, 
  Share2, 
  ShoppingCart, 
  ChefHat, 
  Play, 
  Pause, 
  Star, 
  MessageSquare, 
  Check, 
  Send,
  Video,
  Camera,
  Download,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import { Recipe, Language, ShoppingItem, RecipeComment } from '../types';
import { getTranslation } from '../utils/i18n';
import { localImageSrcSet } from '../assets/images';
import { scaleAmount, scaleFactor } from '../utils/servings';

import { useModalA11y } from '../hooks/useModalA11y';

interface RecipeDetailModalProps {
  recipe: Recipe;
  onClose: () => void;
  isFavorite: boolean;
  isDownloaded?: boolean;
  isImageCached?: boolean;
  onToggleFavorite: (id: string) => void;
  onToggleDownload?: (recipe: Recipe, action?: 'remove' | 'download') => void | Promise<boolean | undefined>;
  onStartCooking: (recipe: Recipe) => void;
  onOpenPhotoVerification?: (recipe: Recipe) => void;
  onAddShoppingItem: (item: ShoppingItem) => void;
  onAddAllIngredientsToShopping: (items: ShoppingItem[]) => void;
  onAddComment: (recipeId: string, comment: RecipeComment) => void;
  language: Language;
  defaultServings?: number;
}

export const RecipeDetailModal: React.FC<RecipeDetailModalProps> = ({
  recipe,
  onClose,
  isFavorite,
  isDownloaded,
  isImageCached,
  onToggleFavorite,
  onToggleDownload,
  onStartCooking,
  onOpenPhotoVerification,
  onAddShoppingItem,
  onAddAllIngredientsToShopping,
  onAddComment,
  language,
  defaultServings,
}) => {
  useModalA11y(true, onClose);

  const t = getTranslation(language);
  const isEn = language === 'en';

  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [downloadNoticeTone, setDownloadNoticeTone] = useState<'info' | 'success' | 'warning'>('info');
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentRating, setCommentRating] = useState(5);
  const [addedAllSuccess, setAddedAllSuccess] = useState(false);
  const [servings, setServings] = useState(() => Math.min(12, Math.max(1, defaultServings ?? recipe.servings)));
  const factor = scaleFactor(servings, recipe.servings);
  const scaled = (amount: string) => scaleAmount(amount, factor);

  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;

  const handleDownload = async (retryMissingPhoto = false) => {
    if (!onToggleDownload || downloadBusy) return;
    if (isDownloaded && !retryMissingPhoto) {
      void onToggleDownload(recipe, 'remove');
      setDownloadNoticeTone('success');
      setDownloadNotice(
        isEn ? 'Removed this recipe from offline downloads.' : 'Đã gỡ công thức khỏi danh sách lưu ngoại tuyến.'
      );
      setTimeout(() => setDownloadNotice(null), 3000);
      return;
    }

    setDownloadBusy(true);
    setDownloadNoticeTone('info');
    setDownloadNotice(isEn ? 'Saving recipe and dish photo…' : 'Đang lưu công thức và ảnh món…');
    try {
      const imageCached = await onToggleDownload(recipe, 'download');
      if (imageCached === undefined) {
        setDownloadNoticeTone('warning');
        setDownloadNotice(
          isEn
            ? 'Could not save this recipe. Sign in again and retry.'
            : 'Không lưu được công thức. Hãy đăng nhập lại và thử tiếp.'
        );
      } else if (imageCached === false) {
        setDownloadNoticeTone('warning');
        setDownloadNotice(
          isEn
            ? 'Recipe saved. The dish photo could not be cached yet; open it once with internet to finish.'
            : 'Đã lưu công thức. Ảnh món chưa lưu được; hãy mở lại khi có mạng để hoàn tất.'
        );
      } else {
        setDownloadNoticeTone('success');
        setDownloadNotice(
          isEn
            ? 'Recipe and dish photo are saved for offline use.'
            : 'Đã lưu công thức và ảnh món để xem ngoại tuyến.'
        );
      }
    } catch {
      setDownloadNoticeTone('warning');
      setDownloadNotice(
        isEn ? 'Could not save this recipe for offline use.' : 'Không lưu được công thức để xem ngoại tuyến.'
      );
    } finally {
      setDownloadBusy(false);
      setTimeout(() => setDownloadNotice(null), 5000);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(
      `Cùng nấu món "${title}" với ứng dụng Bếp Việt! Nguyên liệu thơm ngon, công thức chuẩn vị.`
    );
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2500);
  };

  const handleAddAllIngredients = () => {
    const items: ShoppingItem[] = recipe.ingredients.map((ing) => ({
      id: `shop-${recipe.id}-${ing.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: ing.name,
      nameEn: ing.nameEn,
      quantity: `${scaled(ing.amount)} ${ing.unit}`,
      aisle: ing.aisle,
      checked: false,
      recipeOrigin: recipe.title,
      estimatedPriceVnd: 15000,
    }));
    onAddAllIngredientsToShopping(items);
    setAddedAllSuccess(true);
    setTimeout(() => setAddedAllSuccess(false), 2500);
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const newComment: RecipeComment = {
      id: `comment-${Date.now()}`,
      userName: 'Bạn',
      userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
      content: commentText.trim(),
      createdAt: 'Vừa xong',
      rating: commentRating,
    };
    onAddComment(recipe.id, newComment);
    setCommentText('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain">
      <div role="dialog" aria-modal="true" aria-label="Chi tiết công thức" className="bg-white dark:bg-stone-900 w-full max-w-4xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Top Bar */}
        <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full bg-stone-900 overflow-hidden shrink-0">
          {recipe.videoPreviewUrl && isPlayingVideo ? (
            <video
              src={recipe.videoPreviewUrl}
              autoPlay
              controls
              loop
              className="w-full h-full object-cover"
            />
          ) : (
            <img loading="eager" decoding="async"
              src={recipe.image}
              srcSet={localImageSrcSet(recipe.image)}
              sizes="(min-width: 896px) 896px, 100vw"
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-90"
            />
          )}

          {/* Scrim Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/30 pointer-events-none" />

          {/* Close & Action Buttons */}
          <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
            {/* Download Offline Button */}
            {onToggleDownload && (
              <button
                onClick={() => void handleDownload()}
                disabled={downloadBusy}
                aria-busy={downloadBusy}
                aria-label={
                  isDownloaded
                    ? isEn ? 'Remove offline download' : 'Gỡ công thức khỏi bộ nhớ ngoại tuyến'
                    : isEn ? 'Download recipe photo for offline use' : 'Tải ảnh công thức để xem ngoại tuyến'
                }
                aria-pressed={Boolean(isDownloaded)}
                className={`p-2.5 rounded-full backdrop-blur-md transition-colors disabled:cursor-wait ${
                  isDownloaded
                    ? 'bg-emerald-600 text-white'
                    : 'bg-black/40 hover:bg-black/60 text-white'
                }`}
                title={isDownloaded ? 'Gỡ đánh dấu ngoại tuyến' : 'Tải ảnh xuống để xem ngoại tuyến'}
              >
                {downloadBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                ) : isDownloaded ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              onClick={() => onToggleFavorite(recipe.id)}
              aria-label={
                isFavorite
                  ? isEn ? 'Remove from favorites' : 'Bỏ khỏi món yêu thích'
                  : isEn ? 'Add to favorites' : 'Thêm vào món yêu thích'
              }
              aria-pressed={isFavorite}
              className={`p-2.5 rounded-full backdrop-blur-md transition-colors ${
                isFavorite
                  ? 'bg-rose-500 text-white'
                  : 'bg-black/40 hover:bg-black/60 text-white'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>

            <button
              onClick={handleShare}
              aria-label={t.shareRecipe}
              className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition-colors"
              title={t.shareRecipe}
            >
              <Share2 className="w-4 h-4" />
            </button>

            <button
              onClick={onClose}
              aria-label={isEn ? 'Close recipe' : 'Đóng công thức'}
              className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Video Toggle Button if available */}
          {recipe.videoPreviewUrl && (
            <button
              onClick={() => setIsPlayingVideo(!isPlayingVideo)}
              className="absolute bottom-4 right-4 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-2 shadow-lg transition-all"
            >
              {isPlayingVideo ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlayingVideo ? 'Dừng Video' : 'Xem Video Hướng Dẫn'}</span>
            </button>
          )}

          {/* Title on Scrim */}
          <div className="absolute bottom-4 left-4 sm:left-6 right-36 text-white">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-bold text-xs tracking-wide">
                {recipe.country || 'Việt Nam'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-white/90 font-medium text-xs">
                {recipe.category === 'man' ? 'Món Mặn' : recipe.category === 'canh' ? 'Món Canh' : recipe.category === 'xao' ? 'Món Xào' : 'Món Ăn'}
              </span>
              {isDownloaded && isImageCached && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-600/90 text-white font-semibold text-[11px] flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>Đã lưu ngoại tuyến</span>
                </span>
              )}
              {isDownloaded && !isImageCached && (
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-600/90 text-white font-semibold text-[11px]">
                    {isEn ? 'Photo not saved' : 'Chưa lưu ảnh'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDownload(true)}
                    disabled={downloadBusy}
                    className="px-2.5 py-1 rounded-full bg-white/95 text-stone-900 text-[11px] font-bold disabled:opacity-60"
                  >
                    {isEn ? 'Retry photo' : 'Tải lại ảnh'}
                  </button>
                </div>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight drop-shadow-sm line-clamp-1">
              {title}
            </h1>
            <div className="flex items-center gap-3 text-xs sm:text-sm text-stone-200 mt-1">
              <span>{recipe.author.name}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{recipe.prepTimeMinutes + recipe.cookTimeMinutes} phút</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{recipe.calories} kcal</span>
            </div>
          </div>
        </div>

        {downloadNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`p-3 text-white text-xs font-semibold text-center animate-in fade-in motion-reduce:animate-none flex items-center justify-center gap-2 ${
              downloadNoticeTone === 'warning'
                ? 'bg-amber-600'
                : downloadNoticeTone === 'info'
                  ? 'bg-stone-700'
                  : 'bg-emerald-600'
            }`}
          >
            {downloadBusy ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin motion-reduce:animate-none" />
            ) : downloadNoticeTone === 'warning' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 shrink-0" />
            )}
            <span>{downloadNotice}</span>
          </div>
        )}

        {copiedShare && (
          <div className="p-2.5 bg-amber-500 text-white text-xs font-semibold text-center">
            Đã sao chép nội dung chia sẻ công thức vào bộ nhớ tạm!
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="p-6 sm:p-8 flex-1 overflow-y-auto overscroll-contain space-y-8">
          {/* Description & Macro Strip */}
          <div>
            <p className="text-stone-700 dark:text-stone-300 text-sm sm:text-base leading-relaxed">
              {description}
            </p>

            {recipe.source?.catalog === 'shared' && (
              <div className="mt-3 space-y-1 text-xs text-stone-600 dark:text-stone-300 break-words">
                <a href={recipe.source.url} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-10 items-center underline underline-offset-2">
                  {isEn ? 'Recipe source: TheMealDB' : 'Nguồn công thức: TheMealDB'}
                </a>
                <p>{isEn ? 'Nutrition per serving, entered during review: ' : 'Dinh dưỡng mỗi khẩu phần, nhập khi duyệt: '}{recipe.source.nutritionReference}</p>
              </div>
            )}

            {/* Nutrition Macro Strip */}
            <div className="mt-4 grid grid-cols-4 gap-2.5 p-3.5 bg-stone-50 dark:bg-stone-800/80 rounded-2xl text-center">
              <div>
                <span className="text-[11px] text-stone-500 block">Calo</span>
                <span className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                  {recipe.calories}
                </span>
                <span className="text-[10px] text-stone-400">kcal</span>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block">Đạm (Protein)</span>
                <span className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {recipe.protein}g
                </span>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block">Tinh bột (Carb)</span>
                <span className="text-sm sm:text-base font-extrabold text-stone-800 dark:text-stone-200 tabular-nums">
                  {recipe.carbs}g
                </span>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block">Chất béo (Fat)</span>
                <span className="text-sm sm:text-base font-extrabold text-stone-800 dark:text-stone-200 tabular-nums">
                  {recipe.fat}g
                </span>
              </div>
            </div>
          </div>

          {/* Ingredients Section */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <span>{t.ingredientsHeader}</span>
              </h3>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-stone-100 dark:bg-stone-800" role="group" aria-label={isEn ? 'Servings' : 'Số người ăn'}>
                  <button
                    type="button"
                    onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                    aria-label={isEn ? 'Fewer servings' : 'Giảm số người ăn'}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-100 font-black shadow-xs"
                  >
                    −
                  </button>
                  <span className="min-w-14 text-center text-xs font-black tabular-nums text-stone-800 dark:text-stone-100">
                    {servings} {isEn ? 'servings' : 'người'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setServings((prev) => Math.min(12, prev + 1))}
                    aria-label={isEn ? 'More servings' : 'Tăng số người ăn'}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-100 font-black shadow-xs"
                  >
                    +
                  </button>
                </div>
                <button
                  onClick={handleAddAllIngredients}
                  className="px-3.5 min-h-10 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors flex items-center gap-1.5"
                >
                  {addedAllSuccess ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                  <span>{addedAllSuccess ? (isEn ? 'Added to grocery!' : 'Đã thêm vào đi chợ!') : isEn ? 'Add all to grocery' : 'Thêm tất cả vào đi chợ'}</span>
                </button>
              </div>
            </div>
            {factor !== 1 && (
              <p className="mb-3 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {isEn
                  ? `Scaled from the base recipe for ${recipe.servings} servings (×${factor.toFixed(2)}).`
                  : `Đã nhân từ công thức gốc ${recipe.servings} người (×${factor.toFixed(2)}).`}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recipe.ingredients.map((ing, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200/60 dark:border-stone-700/60 flex items-center justify-between text-xs sm:text-sm"
                >
                  <span className="font-medium text-stone-800 dark:text-stone-200">
                    {ing.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {scaled(ing.amount)} {ing.unit}
                    </span>
                    <button
                      onClick={() =>
                        onAddShoppingItem({
                          id: `shop-${recipe.id}-${ing.name}-${Date.now()}`,
                          name: ing.name,
                          quantity: `${scaled(ing.amount)} ${ing.unit}`,
                          aisle: ing.aisle,
                          checked: false,
                          recipeOrigin: recipe.title,
                          estimatedPriceVnd: 15000,
                        })
                      }
                      title="Thêm nguyên liệu này vào đi chợ"
                      className="p-1 hover:bg-stone-200 dark:hover:bg-stone-700 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cooking Steps */}
          <div>
            <h3 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 mb-4">
              {t.instructionsHeader}
            </h3>

            <div className="space-y-4">
              {recipe.steps.map((st) => (
                <div
                  key={st.stepNumber}
                  className="p-4 bg-white dark:bg-stone-800/80 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 flex gap-4"
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white font-black text-sm flex items-center justify-center shrink-0">
                    {st.stepNumber}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed font-medium">
                      {isEn ? st.instructionEn : st.instruction}
                    </p>
                    {st.tip && (
                      <p className="text-xs text-amber-700 dark:text-amber-400 italic">
                        Mẹo: {st.tip}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Comments & Reviews Section */}
          <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
            <h3 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-amber-500" />
              <span>Đánh Giá & Nhận Xét ({recipe.comments.length})</span>
            </h3>

            {/* Submit Comment Form */}
            <form onSubmit={handleSubmitComment} className="mb-6 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-stone-500 font-medium">Chấm điểm:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      onClick={() => setCommentRating(star)}
                      className="p-1 focus:outline-none"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          star <= commentRating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-stone-300 dark:text-stone-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Chia sẻ cảm nhận sau khi nấu món này..."
                  className="flex-1 px-4 py-2.5 text-xs sm:text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi</span>
                </button>
              </div>
            </form>

            {/* Comment List */}
            {recipe.comments.length > 0 ? (
              <div className="space-y-3">
                {recipe.comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 bg-stone-50 dark:bg-stone-800/50 rounded-xl border border-stone-100 dark:border-stone-800 flex items-start gap-3"
                  >
                    <img loading="lazy" decoding="async"
                      src={c.userAvatar}
                      alt={c.userName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-stone-900 dark:text-stone-100">
                          {c.userName}
                        </span>
                        <div className="flex items-center">
                          {[...Array(c.rating)].map((_, i) => (
                            <Star key={i} className="w-3 h-3 text-amber-400 fill-amber-400" />
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-stone-600 dark:text-stone-300 mt-1">
                        {c.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-400 italic">
                Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nhận!
              </p>
            )}
          </div>
        </div>

        {/* Modal Bottom CTA Bar */}
        <div className="p-4 sm:p-6 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/40 flex items-center justify-between gap-4">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
          >
            Đóng
          </button>

          <div className="flex items-center gap-2">
            {onOpenPhotoVerification && (
              <button
                onClick={() => {
                  onClose();
                  onOpenPhotoVerification(recipe);
                }}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 border border-stone-200 dark:border-stone-700"
              >
                <Camera className="w-4 h-4 text-amber-500" />
                <span>{isEn ? 'Submit Photo for Review' : 'Gửi Ảnh Duyệt Điểm'}</span>
              </button>
            )}

            <button
              onClick={() => {
                onClose();
                onStartCooking(recipe);
              }}
              className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center gap-2"
            >
              <ChefHat className="w-4 h-4" />
              <span>{t.startCooking}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
