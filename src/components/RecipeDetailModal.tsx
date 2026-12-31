import { publishedMeals } from '../utils/mealDbSources';
import { COUNTRIES } from '../data/countries';
import { timeLabel } from '../utils/mealDbReview';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  X, 
  Heart, 
  Share2, 
  ShoppingCart, 
  Play, 
  Pause, 
  Star, 
  Check, 
  Download,
  Loader2,
  AlertTriangle,
  ArrowLeftRight,
  FolderPlus,
  FolderHeart,
  ImagePlus
} from 'lucide-react';
import { Recipe, Language, ShoppingItem, RecipeComment, RecipePantryMatch, RecipeCollection, User, UserHealthProfile, Region } from '../types';
import { applyRegionalTaste } from '../utils/recipeCustomization';
import { getTranslation } from '../utils/i18n';
import { DISH_PLACEHOLDER_IMAGE, getFallbackDishImage, handleRecipeImageError, localImageSrcSet, resolveLocalImage } from '../assets/images';
import { recipeSourceUrl } from '../services/worldCatalog';
import { centralSources } from '../data/centralSources';
import { CookJournalSection } from './CookJournalSection';
import { scaleAmount, scaleFactor, scaleInstructionText, scaledGrams } from '../utils/servings';
import {
  estimateIngredientPriceVnd,
  formatKitchenMeasure,
  type MeasurementSystem,
} from '../utils/shopping';
import {
  extractStepCookware,
  extractStepIngredients,
  getIngredientSubstitution,
  recipeHasAllergen,
  ALLERGEN_OPTIONS,
  incompleteIngredients,
} from '../utils/cookingHelpers';
import { formatScaledMeasure, missingAmountsNotice } from '../utils/recipeLocalization';
import { buildRecipeShareUrl } from '../utils/recipeShareUrl';
import {
  buildRecipePrintHtml,
  exportRecipeCardPng,
  printHtmlDocument,
} from '../utils/exportPrintAndCard';
import { buildDishPairings } from '../utils/dishPairings';
import { getRecipeFamilyNotices } from '../utils/dietaryGuard';
import {
  compressCooksnapImage,
  COOKSNAP_REWARD_XP,
  getCollectionsForRecipe,
  SUGGESTED_COLLECTION_NAMES,
} from '../utils/collections';
import { UserAvatar } from './UserAvatar';
import {
  computeRecipeGoalMatch,
  estimateRecipeGlycemicIndex,
} from '../utils/recipeNutritionInsights';
import type { PantryDeductionInput } from '../utils/pantry';

import { useModalA11y } from '../hooks/useModalA11y';

interface RecipeDetailModalProps {
  excludedAllergens?: string[];
  recipe: Recipe;
  onClose: () => void;
  isFavorite: boolean;
  isDownloaded?: boolean;
  isImageCached?: boolean;
  pantryMatch?: RecipePantryMatch;
  hasPantryItems?: boolean;
  onDeductPantry?: (deductions: PantryDeductionInput[]) => void;
  onToggleFavorite: (id: string) => void;
  onToggleDownload?: (recipe: Recipe, action?: 'remove' | 'download') => void | Promise<boolean | undefined>;
  onStartCooking: (recipe: Recipe, servings?: number) => void;
  onQuickFinishCook?: (recipe: Recipe, servings: number, logCalories: boolean) => void;
  onForkRecipe?: (recipe: Recipe) => void;
  existingCustomFork?: Recipe;
  onOpenCustomFork?: (fork: Recipe) => void;
  onAddToMealPlan?: (recipe: Recipe, slot?: 'breakfast' | 'lunch.man' | 'dinner.man') => void;
  allRecipes?: Recipe[];
  onSelectRelatedRecipe?: (recipe: Recipe) => void;
  onApplyTrioToMealPlan?: (trio: { man: Recipe; canh: Recipe; xao: Recipe }, meal: 'lunch' | 'dinner') => void;
  personalNote?: string;
  onSavePersonalNote?: (recipeId: string, note: string) => void;
  onOpenPhotoVerification?: (recipe: Recipe) => void;
  onAddShoppingItem: (item: ShoppingItem) => void;
  onAddAllIngredientsToShopping: (items: ShoppingItem[]) => void;
  onAddComment: (recipeId: string, comment: RecipeComment) => void;
  currentUser?: User;
  healthProfile?: UserHealthProfile;
  collections?: RecipeCollection[];
  onCreateCollection?: (name: string, initialRecipeId?: string) => void;
  onToggleRecipeInCollection?: (collectionId: string, recipeId: string) => void;
  onRepairImage?: (recipe: Recipe, force?: boolean) => Promise<string | null>;
  detailLoadFailed?: boolean;
  onRetryDetailLoad?: (recipe: Recipe) => void;
  language: Language;
  defaultServings?: number;
}

export const RecipeDetailModal: React.FC<RecipeDetailModalProps> = ({
  excludedAllergens = [],
  recipe,
  onClose,
  isFavorite,
  isDownloaded,
  isImageCached,
  pantryMatch,
  hasPantryItems = false,
  onDeductPantry,
  onToggleFavorite,
  onToggleDownload,
  onStartCooking,
  onQuickFinishCook,
  onForkRecipe,
  existingCustomFork,
  onOpenCustomFork,
  onAddToMealPlan,
  allRecipes,
  onSelectRelatedRecipe,
  onApplyTrioToMealPlan,
  personalNote = '',
  onSavePersonalNote,
  onOpenPhotoVerification,
  onAddShoppingItem,
  onAddAllIngredientsToShopping,
  onAddComment,
  currentUser,
  healthProfile,
  collections = [],
  onCreateCollection,
  onToggleRecipeInCollection,
  onRepairImage,
  detailLoadFailed = false,
  onRetryDetailLoad,
  language,
  defaultServings,
}) => {
  useModalA11y(true, onClose);
  const preview = recipe.isPrivate && recipe.id.startsWith("shared-");
  if (preview) onRepairImage = undefined;

  const t = getTranslation(language);
  const isEn = language === 'en';
  const conflicts = ALLERGEN_OPTIONS.filter(a => excludedAllergens.includes(a.id) && recipeHasAllergen(recipe, a.id));
  const glycemicInsight = useMemo(() => estimateRecipeGlycemicIndex(recipe), [recipe]);
  const familyNotices = useMemo(() => getRecipeFamilyNotices(recipe), [recipe]);
  const goalMatchInsight = useMemo(
    () => computeRecipeGoalMatch(recipe, healthProfile ?? currentUser?.healthProfile),
    [recipe, healthProfile, currentUser?.healthProfile]
  );

  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [repairingCover, setRepairingCover] = useState(false);
  const [repairFeedback, setRepairFeedback] = useState<string | null>(null);
  const coverRepairAttemptRef = useRef<string | null>(null);
  const resolvedCoverImage = resolveLocalImage(recipe.image) || getFallbackDishImage(recipe);
  const isCoverPlaceholder = !recipe.image || resolvedCoverImage === DISH_PLACEHOLDER_IMAGE;

  useEffect(() => {
    setCoverFailed(false);
    setRepairFeedback(null);
  }, [recipe.id, recipe.image]);

  useEffect(() => {
    if (!onRepairImage || !isCoverPlaceholder) return;
    const key = `${recipe.id}|${recipe.image || 'empty'}`;
    if (coverRepairAttemptRef.current === key) return;
    coverRepairAttemptRef.current = key;
    setRepairingCover(true);
    void onRepairImage(recipe, false).finally(() => setRepairingCover(false));
  }, [isCoverPlaceholder, onRepairImage, recipe]);

  const handleManualRepairCover = async () => {
    if (!onRepairImage || repairingCover) return;
    setRepairingCover(true);
    setRepairFeedback(null);
    try {
      const updated = await onRepairImage(recipe, true);
      setRepairFeedback(
        updated
          ? isEn ? 'Dish photo updated.' : 'Đã cập nhật ảnh món.'
          : isEn ? 'No matching dish photo found yet.' : 'Chưa tìm thấy ảnh khớp tên món.'
      );
      if (updated) setCoverFailed(false);
    } finally {
      setRepairingCover(false);
    }
  };
  const [shareMessage, setShareMessage] = useState('');
  const [shareFallbackLink, setShareFallbackLink] = useState('');
  const [exportingCard, setExportingCard] = useState(false);
  const [appliedTrioMsg, setAppliedTrioMsg] = useState<string | null>(null);

  const pairing = useMemo(
    () => (allRecipes && allRecipes.length >= 3 ? buildDishPairings(recipe, allRecipes) : null),
    [recipe, allRecipes],
  );
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [downloadNoticeTone, setDownloadNoticeTone] = useState<'info' | 'success' | 'warning'>('info');
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentRating, setCommentRating] = useState(0);
  const [isCooksnapMode, setIsCooksnapMode] = useState(false);
  const [cooksnapPhoto, setCooksnapPhoto] = useState<string | null>(null);
  const [variationNote, setVariationNote] = useState('');
  const [cooksnapNotice, setCooksnapNotice] = useState<string | null>(null);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [addedAllSuccess, setAddedAllSuccess] = useState(false);
  const [addedMissingSuccess, setAddedMissingSuccess] = useState(false);
  const [deductedSuccess, setDeductedSuccess] = useState(false);
  const [openSubIndices, setOpenSubIndices] = useState<number[]>([]);
  const [unitSystem, setUnitSystem] = useState<MeasurementSystem>('metric');
  const [tasteRegion, setTasteRegion] = useState<Region>('all');
  const [noteDraft, setNoteDraft] = useState(personalNote);
  useEffect(() => {
    setNoteDraft(personalNote);
  }, [recipe.id, personalNote]);
  useEffect(() => {
    setTasteRegion('all');
  }, [recipe.id]);

  const displayedIngredients = useMemo(
    () => applyRegionalTaste(recipe.ingredients, tasteRegion),
    [recipe.ingredients, tasteRegion],
  );

  const familyNoteTags = isEn
    ? ['Family twist', "Mom's version", 'Kid-friendly', 'Lighter version']
    : ['Bếp nhà mình', 'Công thức Mẹ làm', 'Ít cay cho bé', 'Bản ăn kiêng'];

  const toggleFamilyNoteTag = (tag: string) => {
    const prefix = `[${tag}] `;
    setNoteDraft((prev) => {
      const stripped = prev.replace(/^\[[^\]]+\]\s*/, '');
      return prev.startsWith(prefix) ? stripped : `${prefix}${stripped}`;
    });
  };
  const [noteSaved, setNoteSaved] = useState(false);
  const [addedToPlanLabel, setAddedToPlanLabel] = useState<string | null>(null);
  const [quickCookedDone, setQuickCookedDone] = useState(false);

  const toggleSubTip = (idx: number) => {
    setOpenSubIndices((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };
  const [servings, setServings] = useState(() => Math.min(12, Math.max(1, defaultServings ?? recipe.servings)));
  const isMealDb = !recipe.isCustom && recipe.source?.provider === 'themealdb' && recipe.source.catalog !== 'shared';
  const published = isMealDb ? publishedMeals[recipe.source?.id || ''] : undefined;
  const central = !recipe.isCustom && Object.hasOwn(centralSources, recipe.id) && centralSources[recipe.id];
  const referenceServings = isMealDb && recipe.source?.id !== '52810' && !published?.servings;
  const factor = scaleFactor(servings, recipe.servings);
  const displayDecimals = (value: string) => isEn ? value : value.replace(/(\d)\.(?=\d)/g, '$1,');
  const factorLabel = displayDecimals(factor.toFixed(2));
  const noAmounts = missingAmountsNotice(recipe, language);
  const scaled = (amount: string, unit: string) => scaleAmount(amount, factor, unit);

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
      resetLater(setDownloadNotice, null, 3000);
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
      resetLater(setDownloadNotice, null, 5000);
    }
  };

  const shareRequestRef = useRef(0);
  const noticeTimers = useRef<Map<unknown, number> | null>(null);
  useEffect(() => {
    const timers = new Map<unknown, number>();
    noticeTimers.current = timers;
    return () => {
      for (const id of timers.values()) window.clearTimeout(id);
      noticeTimers.current = null;
      shareRequestRef.current++;
    };
  }, [recipe.id]);

  function resetLater<T>(set: (value: T) => void, value: T, delay: number) {
    const timers = noticeTimers.current;
    if (!timers) return;
    window.clearTimeout(timers.get(set));
    timers.set(set, window.setTimeout(() => set(value), delay));
  }

  const handleShare = async () => {
    const reqId = ++shareRequestRef.current;
    window.clearTimeout(noticeTimers.current?.get(setShareMessage));
    const link = buildRecipeShareUrl(recipe);
    if (!link) {
      setShareFallbackLink('');
      setShareMessage(isEn ? 'This recipe cannot be shared by link.' : 'Không thể tạo liên kết cho công thức này.');
      resetLater(setShareMessage, '', 3000);
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      if (reqId !== shareRequestRef.current) return;
      setShareFallbackLink('');
      setShareMessage(isEn ? 'Recipe link copied.' : 'Đã sao chép liên kết công thức.');
      resetLater(setShareMessage, '', 3000);
    } catch {
      if (reqId !== shareRequestRef.current) return;
      setShareFallbackLink(link);
      setShareMessage(
        isEn
          ? 'Automatic copy was blocked. Select and copy the link below:'
          : 'Trình duyệt chặn sao chép tự động. Chạm ô bên dưới để chép liên kết:'
      );
    }
  };

  const formatDisplayMeasure = (amount: string, unit: string, name: string): string => {
    if (unitSystem === 'kitchen') {
      const grams = scaledGrams(amount, unit, factor);
      const converted = grams === null
        ? formatKitchenMeasure(scaled(amount, unit), unit, name, language)
        : formatKitchenMeasure(grams.toFixed(3), 'g', name, language);
      if (converted.converted) return displayDecimals(converted.text);
    }
    return formatScaledMeasure(amount, unit, factor, language);
  };

  const handleAddAllIngredients = () => {
    const items: ShoppingItem[] = displayedIngredients.map((ing) => {
      const quantity = `${scaled(ing.amount, ing.unit)} ${ing.unit}`;
      return {
        id: `shop-${recipe.id}-${ing.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: ing.name,
        nameEn: ing.nameEn,
        quantity,
        aisle: ing.aisle,
        checked: false,
        recipeOrigin: recipe.title,
        estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, quantity, ing.aisle),
      };
    });
    onAddAllIngredientsToShopping(items);
    setAddedAllSuccess(true);
    resetLater(setAddedAllSuccess, false, 2500);
  };

  const handleAddMissingIngredients = () => {
    if (!pantryMatch || pantryMatch.missingIngredients.length === 0) return;
    const items: ShoppingItem[] = applyRegionalTaste(pantryMatch.missingIngredients, tasteRegion).map((ing) => {
      const quantity = `${scaled(ing.amount, ing.unit)} ${ing.unit}`;
      return {
        id: `shop-missing-${recipe.id}-${ing.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: ing.name,
        nameEn: ing.nameEn,
        quantity,
        aisle: ing.aisle,
        checked: false,
        recipeOrigin: recipe.title,
        estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, quantity, ing.aisle),
      };
    });
    onAddAllIngredientsToShopping(items);
    setAddedMissingSuccess(true);
    resetLater(setAddedMissingSuccess, false, 2500);
  };

  const handleDeductMatchedPantry = () => {
    if (!pantryMatch || !onDeductPantry || pantryMatch.pantryMatchedCount === 0) return;
    const deductions: PantryDeductionInput[] = [];
    const seen = new Set<string>();
    for (const entry of pantryMatch.ingredientStatuses) {
      if (entry.status !== 'pantry' || !entry.matchedPantryItem) continue;
      if (seen.has(entry.matchedPantryItem.id)) continue;
      seen.add(entry.matchedPantryItem.id);
      deductions.push({
        pantryItemId: entry.matchedPantryItem.id,
        usedQuantity: `${scaled(entry.ingredient.amount, entry.ingredient.unit)} ${entry.ingredient.unit}`.trim(),
      });
    }
    if (deductions.length === 0) return;
    onDeductPantry(deductions);
    setDeductedSuccess(true);
    resetLater(setDeductedSuccess, false, 3000);
  };

  const handleCooksnapFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressCooksnapImage(file, 720);
      setCooksnapPhoto(compressed);
      setIsCooksnapMode(true);
    } catch {
      // Bỏ qua nếu không đọc được tệp ảnh.
    }
    e.target.value = '';
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() && !cooksnapPhoto) return;
    const isSnap = Boolean(isCooksnapMode && cooksnapPhoto);
    const newComment: RecipeComment = {
      id: `comment-${Date.now()}`,
      userName: currentUser?.name || (isEn ? 'You' : 'Bạn'),
      userAvatar: currentUser?.avatar || '',
      content:
        commentText.trim() ||
        (isEn ? 'I cooked this dish!' : 'Mình đã nấu thành công món này!'),
      createdAt: isEn ? 'Just now' : 'Vừa xong',
      rating: commentRating,
      ...(isSnap ? { isCooksnap: true, cooksnapPhotoUrl: cooksnapPhoto || undefined } : {}),
      ...(variationNote.trim() ? { variationNote: variationNote.trim() } : {}),
    };
    onAddComment(recipe.id, newComment);
    setCommentText('');
    setCommentRating(0);
    setVariationNote('');
    setCooksnapPhoto(null);
    setIsCooksnapMode(false);
    if (isSnap) {
      setCooksnapNotice(
        isEn
          ? `Cooksnap shared! You earned +${COOKSNAP_REWARD_XP} XP.`
          : `Đã chia sẻ ảnh thành phẩm Cooksnap! Bạn nhận +${COOKSNAP_REWARD_XP} XP.`
      );
      resetLater(setCooksnapNotice, null, 4000);
    }
  };

  const recipeCollections = getCollectionsForRecipe(collections, recipe.id);
  const cooksnapComments = recipe.comments.filter((c) => Boolean(c.cooksnapPhotoUrl));

  return (
    <div className="recipe-detail-overlay fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-clip overscroll-contain">
      <div role="dialog" aria-modal="true" aria-label="Chi tiết công thức" className="bg-white dark:bg-stone-900 w-full max-w-5xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Top Bar */}
        <div className="recipe-detail-cover relative aspect-[16/9] sm:aspect-[21/9] w-full bg-stone-900 overflow-hidden shrink-0">
          {recipe.videoPreviewUrl && isPlayingVideo ? (
            <video
              src={recipe.videoPreviewUrl}
              autoPlay
              controls
              loop
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              key={resolvedCoverImage}
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              src={resolvedCoverImage}
              srcSet={localImageSrcSet(recipe.image)}
              sizes="(min-width: 896px) 896px, 100vw"
              alt={title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                handleRecipeImageError(e, recipe);
                setCoverFailed(true);
                if (onRepairImage) {
                  const key = `${recipe.id}|err|${resolvedCoverImage}`;
                  if (coverRepairAttemptRef.current !== key) {
                    coverRepairAttemptRef.current = key;
                    setRepairingCover(true);
                    void onRepairImage(recipe, false).finally(() => setRepairingCover(false));
                  }
                }
              }}
              className="w-full h-full object-cover opacity-100"
            />
          )}

          {/* Scrim Overlay: tập trung ở mép dưới để giữ ảnh món sáng rõ */}
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/82 via-stone-950/15 to-transparent pointer-events-none" />

          {/* Close & Action Buttons */}
          <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
            {/* Download Offline Button */}
            {!preview && onToggleDownload && (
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

            {!preview && (<button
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
            </button>)}

            {!preview && onToggleRecipeInCollection && onCreateCollection && (
              <button
                type="button"
                onClick={() => setShowFolderPicker((prev) => !prev)}
                aria-expanded={showFolderPicker}
                aria-label={isEn ? 'Save to personal folder' : 'Lưu vào thư mục sưu tập'}
                title={isEn ? 'Save to personal folder' : 'Lưu vào thư mục sưu tập cá nhân'}
                className={`p-2.5 rounded-full backdrop-blur-md transition-colors ${
                  recipeCollections.length > 0 || showFolderPicker
                    ? 'bg-amber-600 text-white'
                    : 'bg-black/40 hover:bg-black/60 text-white'
                }`}
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            )}

            {!recipe.isPrivate && (
              <button
                onClick={handleShare}
                aria-label={t.shareRecipe}
                className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition-colors"
                title={t.shareRecipe}
              >
                <Share2 className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={onClose}
              aria-label={isEn ? 'Close recipe' : 'Đóng công thức'}
              className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Video Toggle & Image Repair Controls (top-left so they never collide with hero title/meta on 390px mobile) */}
          {onRepairImage && (isCoverPlaceholder || coverFailed || repairingCover || repairFeedback) && (
            <div
              className={`absolute ${recipe.videoPreviewUrl ? 'top-16' : 'top-4'} left-4 flex flex-wrap items-center gap-2 z-10`}
            >
              <button
                type="button"
                onClick={() => void handleManualRepairCover()}
                disabled={repairingCover}
                aria-busy={repairingCover}
                className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-xl bg-stone-950/75 hover:bg-stone-900/90 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md backdrop-blur-sm border border-white/15 transition-colors disabled:opacity-70"
              >
                {repairingCover ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {repairingCover
                    ? isEn ? 'Finding dish photo...' : 'Đang tìm ảnh món...'
                    : isEn ? 'Find dish photo' : 'Tìm lại ảnh món'}
                </span>
              </button>
              {repairFeedback && (
                <span
                  role="status"
                  className="px-2.5 py-1 rounded-xl bg-stone-950/80 text-white/95 text-[11px] font-medium backdrop-blur-sm"
                >
                  {repairFeedback}
                </span>
              )}
            </div>
          )}
          {recipe.videoPreviewUrl && (
            <button
              type="button"
              onClick={() => setIsPlayingVideo(!isPlayingVideo)}
              className="absolute top-4 left-4 px-3 py-1.5 rounded-xl bg-amber-600/95 hover:bg-amber-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md backdrop-blur-sm transition-colors"
            >
              {isPlayingVideo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlayingVideo ? (isEn ? 'Stop video' : 'Dừng video') : (isEn ? 'Video' : 'Xem video')}</span>
            </button>
          )}

          {/* Title on Scrim */}
          <div className="absolute bottom-4 left-4 sm:left-6 right-4 sm:right-6 text-white">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-bold text-xs tracking-wide">
                {isEn
                  ? COUNTRIES.find(country => country.code === recipe.countryCode)?.nameEn || recipe.country || 'Vietnam'
                  : (recipe.country || 'Việt Nam').replace(/\s*\([^)]*\)$/, '')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-white/90 font-medium text-xs">
                {recipe.category === 'man'
                  ? (isEn ? 'Main' : 'Món Mặn')
                  : recipe.category === 'canh'
                    ? (isEn ? 'Soup' : 'Món Canh')
                    : recipe.category === 'xao'
                      ? (isEn ? 'Stir-fry' : 'Món Xào')
                      : recipe.category === 'chay'
                        ? recipeHasAllergen(recipe, 'eggs') ? (isEn ? 'Vegetarian · Eggs' : 'Chay có trứng') : (isEn ? 'Vegetarian' : 'Món Chay')
                        : recipe.category === 'sang'
                          ? (isEn ? 'Breakfast' : 'Bữa Sáng')
                          : recipe.category === 'trang_mieng'
                            ? (isEn ? 'Dessert' : 'Tráng Miệng')
                            : (isEn ? 'Dish' : 'Món Ăn')}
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
                    {isEn ? 'Offline copy pending' : 'Chưa tải bản ngoại tuyến'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDownload(true)}
                    disabled={downloadBusy}
                    className="px-2.5 py-1 rounded-full bg-white/95 text-stone-900 text-[11px] font-bold disabled:opacity-60"
                  >
                    {isEn ? 'Save offline' : 'Lưu ngoại tuyến'}
                  </button>
                </div>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-heading font-semibold tracking-tight drop-shadow-sm line-clamp-1">
              {title}
            </h1>
            <div className="flex items-center gap-3 text-xs sm:text-sm text-stone-200 mt-1">
              <span>{recipe.author.name}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{timeLabel(recipe, isEn)}</span>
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

        {preview && (
          <p className="px-4 py-2 text-sm text-center">
            {isEn ? "Preview only. Customize to save a copy." : "Bản xem trước. Chọn Tùy chỉnh để lưu bản sao vào sổ tay."}
          </p>
        )}
        {(shareMessage || shareFallbackLink) && (
          <div role="status" className="p-3 bg-amber-800 text-white text-sm font-semibold text-center space-y-2">
            {shareMessage && <p>{shareMessage}</p>}
            {shareFallbackLink && (
              <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl mx-auto">
                <input
                  type="text"
                  readOnly
                  value={shareFallbackLink}
                  aria-label={isEn ? 'Shareable recipe link' : 'Liên kết công thức để sao chép'}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.currentTarget.select()}
                  className="min-h-11 flex-1 min-w-[200px] rounded-xl bg-white px-3 text-xs font-normal text-stone-900 select-all"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShareFallbackLink('');
                    setShareMessage('');
                  }}
                  className="min-h-11 rounded-xl bg-stone-900 px-3.5 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  {isEn ? 'Close' : 'Đóng'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="recipe-detail-body p-6 sm:p-8 flex-1 overflow-y-auto overscroll-contain space-y-8">
          {(excludedAllergens.length > 0 || incompleteIngredients(recipe)) && (
            <p role="alert" className="rounded-xl p-3 text-sm font-semibold bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
              {conflicts.length > 0 && (isEn ? 'Allergy warning: ' : 'Cảnh báo dị ứng: ') + conflicts.map(a => isEn ? a.labelEn : a.labelVi).join(', ') + '. '}
              {incompleteIngredients(recipe) && (isEn ? 'Incomplete ingredient list. ' : 'Danh sách nguyên liệu chưa đầy đủ. ')}
              {isEn ? 'Check ingredients, sauces and labels before cooking.' : 'Bộ lọc không bảo đảm an toàn. Kiểm tra nguyên liệu, nước sốt và nhãn sản phẩm trước khi nấu.'}
            </p>
          )}
          {recipe.id === 'ca-hap-gung-hanh' && recipe.image.includes('/ca-phi-le-hap-') && (
            <p className="text-sm leading-5 text-stone-700 dark:text-stone-300">
              <a className="underline" href="https://commons.wikimedia.org/wiki/File:Steamed_Halibut_Filet_with_Green_Onion_and_Fresh_Ginger_1.jpg" target="_blank" rel="noreferrer">
                {isEn ? 'Steamed halibut photo' : 'Ảnh minh họa phi lê cá bơn hấp'} · Célestine M.C. Leroy
              </a>{' · '}
              <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>
              {isEn ? ' (resized, WebP)' : ' (đổi kích thước và định dạng WebP)'}
            </p>
          )}
          {/* Personal Collection Folder Picker */}
          {showFolderPicker && onToggleRecipeInCollection && onCreateCollection && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <FolderHeart className="w-4 h-4" />
                  <span>{isEn ? 'Save to My Collections' : 'Lưu vào thư mục sưu tập cá nhân'}</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowFolderPicker(false)}
                  className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                >
                  {isEn ? 'Done' : 'Xong'}
                </button>
              </div>

              {collections.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {collections.map((col) => {
                    const saved = col.recipeIds.includes(recipe.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        aria-pressed={saved}
                        onClick={() => onToggleRecipeInCollection(col.id, recipe.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                          saved
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-400'
                        }`}
                      >
                        {saved && <Check className="w-3.5 h-3.5" />}
                        <span>{col.name}</span>
                        <span className="text-[10px] opacity-80 tabular-nums">({col.recipeIds.length})</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_COLLECTION_NAMES.map((preset) => (
                    <button
                      key={preset.vi}
                      type="button"
                      onClick={() => onCreateCollection(isEn ? preset.en : preset.vi, recipe.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-dashed border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100/60 dark:hover:bg-amber-950/60 transition-colors"
                    >
                      + {isEn ? preset.en : preset.vi}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newFolderName.trim()) return;
                  onCreateCollection(newFolderName.trim(), recipe.id);
                  setNewFolderName('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={isEn ? 'New folder name (e.g. Weekend Specials)...' : 'Tạo thư mục mới (vd: Món cuối tuần, Đãi khách)...'}
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                <button
                  type="submit"
                  disabled={!newFolderName.trim()}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold transition-colors shrink-0"
                >
                  {isEn ? 'Create & Save' : 'Tạo & Lưu'}
                </button>
              </form>
            </div>
          )}
          {/* Description & Macro Strip */}
          <div>
            {/* Lineage / Existing Personal Fork Strip */}
            {recipe.forkedFromTitle && (
              <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-700 dark:text-stone-200 flex flex-wrap items-center gap-2">
                <span>
                  {isEn ? 'Personal version customized from:' : 'Bản tùy chỉnh cá nhân từ:'}{' '}
                  <strong className="text-stone-900 dark:text-stone-50">{recipe.forkedFromTitle}</strong>
                </span>
                {(recipe.customAdjustments?.length ?? 0) > 0 &&
                  recipe.customAdjustments!.map((adj, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-[11px] font-medium"
                    >
                      {adj}
                    </span>
                  ))}
              </div>
            )}

            {!recipe.forkedFromTitle && (existingCustomFork || onForkRecipe) && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-600 dark:text-stone-300">
                  {existingCustomFork
                    ? isEn
                      ? `You saved a custom version: "${existingCustomFork.title}"`
                      : `Bạn đã lưu bản tùy chỉnh riêng: "${existingCustomFork.title}"`
                    : isEn
                      ? 'Want less oil, less sugar, or your family seasoning? Save your own private copy.'
                      : 'Muốn giảm dầu, bớt đường hoặc nêm theo khẩu vị nhà mình? Lưu bản riêng vào Sổ tay.'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {existingCustomFork && onOpenCustomFork && (
                    <button
                      type="button"
                      onClick={() => onOpenCustomFork(existingCustomFork)}
                      className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 font-semibold transition-colors"
                    >
                      {isEn ? 'Open my version' : 'Mở bản nhà mình'}
                    </button>
                  )}
                  {onForkRecipe && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onForkRecipe(recipe);
                      }}
                      className={`h-8 px-3 rounded-lg font-semibold transition-colors ${
                        existingCustomFork
                          ? 'border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                          : 'bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900'
                      }`}
                    >
                      {isEn ? 'Customize for my kitchen' : 'Tùy chỉnh theo vị nhà mình'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <p className="text-stone-700 dark:text-stone-300 text-sm sm:text-base leading-relaxed">
              {description}
            </p>

            {!preview && (<CookJournalSection key={JSON.stringify([currentUser?.id, recipe.id])}
              userId={currentUser?.id} recipeId={recipe.id} servings={servings} language={language} />)}

            {recipe.source?.catalog === 'shared' && (() => {
              const safeSourceUrl = recipeSourceUrl(recipe.source.url);
              return (
                <div className="mt-3 space-y-1 text-xs text-stone-600 dark:text-stone-300 break-words">
                  {safeSourceUrl && (
                    <a href={safeSourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-10 items-center underline underline-offset-2">
                      {isEn ? 'Recipe source: TheMealDB' : 'Nguồn công thức: TheMealDB'}
                    </a>
                  )}
                  <p>{isEn ? 'Nutrition per serving, entered during review: ' : 'Dinh dưỡng mỗi khẩu phần, nhập khi duyệt: '}{recipe.source.nutritionReference}</p>
                </div>
              );
            })()}

            {/* Nutrition Macro Strip */}
            {central && (
              <div className="mt-3 text-sm leading-relaxed text-stone-700 dark:text-stone-300 break-words">
                <a className="underline" href={central.recipe} target="_blank" rel="noreferrer">
                  {isEn ? 'Original recipe' : 'Công thức gốc'}
                </a>
                {' · '}{isEn ? 'Photo (WebP) by ' : 'Ảnh (WebP) của '}
                <a className="underline" href={central.photo} target="_blank" rel="noreferrer">{central.author}</a>
                {central.terms && <> · <a className="underline" href={central.terms} target="_blank" rel="noreferrer">{central.license}</a></>}
                <p>{central.nutrition ? (
                  <a className="underline" href={central.nutrition} target="_blank" rel="noreferrer">
                    {isEn ? 'Nutrition estimate for a similar serving' : 'Dinh dưỡng tham khảo từ một khẩu phần tương tự'}
                  </a>
                ) : (isEn ? 'Nutrition estimated by the recipe author.' : 'Dinh dưỡng ước tính theo tác giả công thức.')}</p>
              </div>
            )}
            <div className="mt-4 grid grid-cols-4 gap-2.5 p-3.5 bg-stone-50 dark:bg-stone-800/80 rounded-2xl text-center">
              <div>
                <span className="text-[11px] text-stone-500 block">{isEn ? 'Calories' : 'Calo'}</span>
                <span className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                  {recipe.calories}
                </span>
                <span className="text-[10px] text-stone-400">kcal</span>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block">{isEn ? 'Protein' : 'Đạm (Protein)'}</span>
                <span className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {recipe.protein}g
                </span>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block">{isEn ? 'Carbs' : 'Tinh bột (Carb)'}</span>
                <span className="text-sm sm:text-base font-extrabold text-stone-800 dark:text-stone-200 tabular-nums">
                  {recipe.carbs}g
                </span>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block">{isEn ? 'Fat' : 'Chất béo (Fat)'}</span>
                <span className="text-sm sm:text-base font-extrabold text-stone-800 dark:text-stone-200 tabular-nums">
                  {recipe.fat}g
                </span>
              </div>
            </div>

            {/* Glycemic Index (GI) & Personal Goal Match Line (minimal monochrome) */}
            <div className="mt-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1.5 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold text-[11px]">
                    {isEn ? glycemicInsight.labelEn : glycemicInsight.labelVi}
                  </span>
                  <span className="text-stone-600 dark:text-stone-300">
                    {isEn ? glycemicInsight.hintEn : glycemicInsight.hintVi}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                    {isEn ? goalMatchInsight.labelEn : goalMatchInsight.labelVi} {goalMatchInsight.percent}%
                  </span>
                  <div className="w-16 h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                    <div
                      style={{ width: `${goalMatchInsight.percent}%` }}
                      className="h-full bg-stone-900 dark:bg-stone-100 rounded-full transition-[width] duration-300"
                    />
                  </div>
                </div>
              </div>

              {familyNotices.length > 0 && (
                <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 px-3.5 py-2.5 space-y-1 text-xs text-stone-700 dark:text-stone-200">
                  {familyNotices.map((notice, idx) => (
                    <p key={`${notice.mode}-${idx}`}>
                      <strong className="text-amber-800 dark:text-amber-300">
                        {isEn ? 'Family note: ' : 'Lưu ý gia đình: '}
                      </strong>
                      {isEn ? notice.textEn : notice.textVi}
                    </p>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isEn ? goalMatchInsight.reasonEn : goalMatchInsight.reasonVi}{' '}
                <span className="text-stone-400 dark:text-stone-500">
                  ({isEn ? 'Reference estimate only, not medical advice.' : 'Ước tính tham khảo, không thay thế tư vấn y khoa.'})
                </span>
              </p>
            </div>
          </div>

          {/* Desktop Split View: sticky Ingredients rail (left 5 cols) + independent Cooking Steps (right 7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Ingredients Section */}
          <div className="recipe-detail-ingredients lg:col-span-5 lg:sticky lg:top-0 lg:max-h-[calc(85vh-14rem)] lg:overflow-y-auto lg:pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <span>{t.ingredientsHeader}</span>
              </h3>

              <div className="flex flex-wrap items-center gap-2">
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

                {/* Smart Unit Converter: Metric (g/ml) <-> Kitchen (spoons/cups/lang) */}
                <div
                  role="tablist"
                  aria-label={isEn ? 'Measurement units' : 'Hệ đơn vị đo'}
                  className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={unitSystem === 'metric'}
                    onClick={() => setUnitSystem('metric')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      unitSystem === 'metric'
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {isEn ? 'Metric (g/ml where possible)' : 'Chuẩn (ưu tiên g/ml)'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={unitSystem === 'kitchen'}
                    onClick={() => setUnitSystem('kitchen')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      unitSystem === 'kitchen'
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {isEn ? 'Home (spoons/cups)' : 'Bếp nhà (muỗng / chén)'}
                  </button>
                </div>

                {hasPantryItems &&
                  pantryMatch &&
                  pantryMatch.missingIngredients.length > 0 &&
                  pantryMatch.missingIngredients.length < recipe.ingredients.length && (
                    <button
                      type="button"
                      onClick={handleAddMissingIngredients}
                      className="px-3.5 min-h-10 rounded-xl text-xs font-semibold bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 transition-colors"
                    >
                      {addedMissingSuccess
                        ? isEn
                          ? 'Missing added'
                          : 'Đã thêm phần thiếu'
                        : isEn
                          ? `Add ${pantryMatch.missingIngredients.length} missing`
                          : `Thêm ${pantryMatch.missingIngredients.length} món còn thiếu`}
                    </button>
                  )}

                <button
                  type="button"
                  onClick={handleAddAllIngredients}
                  className="px-3.5 min-h-10 rounded-xl text-xs font-semibold border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 transition-colors"
                >
                  {addedAllSuccess ? (isEn ? 'Added to grocery' : 'Đã thêm vào đi chợ') : isEn ? 'Add all to grocery' : 'Thêm tất cả vào đi chợ'}
                </button>
              </div>
            </div>

            {hasPantryItems && pantryMatch && pantryMatch.totalCount > 0 && (
              <div className="mb-3 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-stone-800 dark:text-stone-100">
                    {isEn
                      ? `Fridge match: ${pantryMatch.matchedCount}/${pantryMatch.totalCount} (${pantryMatch.matchPercent}%)`
                      : `Khớp tủ lạnh: ${pantryMatch.matchedCount}/${pantryMatch.totalCount} nguyên liệu (${pantryMatch.matchPercent}%)`}
                  </span>
                  {pantryMatch.usesExpiringItems && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
                      {isEn
                        ? `Uses expiring: ${pantryMatch.expiringItemNames.join(', ')}`
                        : `Dùng đồ sắp hết hạn: ${pantryMatch.expiringItemNames.join(', ')}`}
                    </span>
                  )}
                </div>

                {pantryMatch.pantryMatchedCount > 0 && onDeductPantry && (
                  <button
                    type="button"
                    onClick={handleDeductMatchedPantry}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-emerald-500 text-stone-700 dark:text-stone-200 flex items-center gap-1.5 transition-colors"
                  >
                    {deductedSuccess && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    <span>
                      {deductedSuccess
                        ? isEn
                          ? 'Deducted from fridge!'
                          : 'Đã trừ khỏi tủ lạnh!'
                        : isEn
                          ? 'Cooked - deduct from fridge'
                          : 'Đã nấu - trừ khỏi tủ lạnh'}
                    </span>
                  </button>
                )}
              </div>
            )}

            {isMealDb && recipe.source && recipe.source.id !== '52810' && (
              <p className="mb-3 text-sm leading-5 text-stone-700 dark:text-stone-200">
                {published?.servings ? (isEn ? 'Published serving size.' : 'Khẩu phần theo nguồn.') : recipe.source.id === '52843' ? (isEn ? 'Source serves 4-6. Scaling uses 4.' : 'Nguồn ghi 4-6 người. Ứng dụng lấy mốc 4 người để quy đổi.') : isEn ? 'Servings are an app reference. Check quantities against the source, especially non-numeric measures.' :
                  'Số người ăn là mốc quy đổi của ứng dụng. Hãy đối chiếu các lượng không ghi bằng số với công thức gốc.'}{' '}
                <a className="underline" target="_blank" rel="noreferrer" href={published?.url || 'https://www.themealdb.com/meal/' + encodeURIComponent(recipe.source.id || '')}>{isEn ? 'Source recipe' : 'Xem công thức gốc'}</a>
              </p>
            )}
            {noAmounts && <p className="mb-3 text-sm">{noAmounts}</p>}
            {!noAmounts && factor !== 1 && (
              <p className="mb-3 text-base leading-6 font-semibold text-stone-900 dark:text-stone-100">
                {referenceServings ? (isEn ? `Scaled from a reference of ${recipe.servings} servings (×${factorLabel}).` : `Đã điều chỉnh theo mốc ${recipe.servings} người (×${factorLabel}).`) : isEn
                  ? `Scaled from the base recipe for ${recipe.servings} servings (×${factorLabel}).`
                  : `Đã điều chỉnh từ công thức cho ${recipe.servings} người (×${factorLabel}).`}
              </p>
            )}

            {recipe.detailLoaded === false && recipe.ingredients.length === 0 && (
              <div
                role="status"
                aria-live="polite"
                className={`mb-3 rounded-xl border px-3.5 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  detailLoadFailed
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                    : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 text-stone-600 dark:text-stone-300'
                }`}
              >
                <span>
                  {detailLoadFailed
                    ? isEn
                      ? 'Could not load full ingredients and steps right now. Check your connection and try again.'
                      : 'Chưa tải được đầy đủ nguyên liệu và các bước nấu. Hãy kiểm tra mạng và thử lại.'
                    : isEn
                      ? 'Loading full ingredients and cooking steps from the recipe catalog...'
                      : 'Đang tải đầy đủ nguyên liệu và các bước nấu từ kho công thức...'}
                </span>
                {detailLoadFailed && onRetryDetailLoad && (
                  <button
                    type="button"
                    onClick={() => onRetryDetailLoad(recipe)}
                    className="min-h-8 px-3 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-semibold transition-colors shrink-0"
                  >
                    {isEn ? 'Retry' : 'Thử tải lại'}
                  </button>
                )}
              </div>
            )}

            {recipe.ingredients.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700/80">
                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  {isEn ? 'Regional seasoning:' : 'Khẩu vị 3 miền:'}
                </span>
                <div role="group" aria-label={isEn ? 'Regional taste seasoning' : 'Điều chỉnh khẩu vị 3 miền'} className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'all', vi: 'Gốc', en: 'Original' },
                      { id: 'bac', vi: 'Miền Bắc', en: 'North' },
                      { id: 'trung', vi: 'Miền Trung', en: 'Central' },
                      { id: 'nam', vi: 'Miền Nam', en: 'South' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={tasteRegion === opt.id}
                      onClick={() => setTasteRegion(opt.id)}
                      className={`min-h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        tasteRegion === opt.id
                          ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      {isEn ? opt.en : opt.vi}
                    </button>
                  ))}
                </div>
                {tasteRegion !== 'all' && (
                  <p className="w-full text-[11px] text-stone-500 dark:text-stone-400">
                    {isEn
                      ? 'Seasoning suggestion calculated from original amounts. Select Original to reset.'
                      : 'Gợi ý điều chỉnh độ ngọt/cay từ định lượng gốc. Chọn "Gốc" để đặt lại.'}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-2.5">
              {displayedIngredients.map((ing, idx) => {
                const matchEntry = hasPantryItems ? pantryMatch?.ingredientStatuses[idx] : undefined;
                const status = matchEntry?.status;
                const subTip = getIngredientSubstitution(ing.name, language);
                const subOpen = openSubIndices.includes(idx);
                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border flex flex-col gap-1.5 text-xs sm:text-sm ${
                      status === 'pantry'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                        : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200/60 dark:border-stone-700/60'
                    }`}
                  >
                    <div className="flex flex-col gap-1 text-sm leading-5">
                      <div className="min-w-0">
                        <span className="font-medium text-stone-800 dark:text-stone-200 block">
                          {isEn && ing.nameEn ? ing.nameEn : ing.name}
                        </span>
                        {status === 'pantry' && matchEntry?.matchedPantryItem && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 mt-0.5">
                            <Check className="w-3 h-3" />
                            {isEn
                              ? `In fridge (${matchEntry.matchedPantryItem.quantity})`
                              : `Có trong tủ (${matchEntry.matchedPantryItem.quantity})`}
                          </span>
                        )}
                        {status === 'staple' && (
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 block mt-0.5">
                            {isEn ? 'Basic pantry staple' : 'Gia vị cơ bản sẵn có'}
                          </span>
                        )}
                        {status === 'missing' && (
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 block mt-0.5">
                            {isEn ? 'Missing' : 'Còn thiếu'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                          {formatDisplayMeasure(ing.amount, ing.unit, ing.name)}
                        </span>
                        {subTip && (
                          <button
                            type="button"
                            onClick={() => toggleSubTip(idx)}
                            aria-expanded={subOpen}
                            title={isEn ? 'View substitute ingredient' : 'Xem gợi ý nguyên liệu thay thế'}
                            className={`p-1 rounded transition-colors ${
                              subOpen
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                : 'text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700 hover:text-stone-700 dark:hover:text-stone-200'
                            }`}
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const quantity = `${scaled(ing.amount, ing.unit)} ${ing.unit}`;
                            onAddShoppingItem({
                              id: `shop-${recipe.id}-${ing.name}-${Date.now()}`,
                              name: ing.name,
                              nameEn: ing.nameEn,
                              quantity,
                              aisle: ing.aisle,
                              checked: false,
                              recipeOrigin: recipe.title,
                              estimatedPriceVnd: estimateIngredientPriceVnd(ing.name, quantity, ing.aisle),
                            });
                          }}
                          title={isEn ? 'Add this ingredient to shopping list' : 'Thêm nguyên liệu này vào đi chợ'}
                          className="p-1 hover:bg-stone-200 dark:hover:bg-stone-700 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {subTip && subOpen && (
                      <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50 rounded-lg px-2.5 py-1.5">
                        <strong>{isEn ? 'Substitute: ' : 'Thay thế: '}</strong>
                        {subTip}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cooking Steps */}
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                {t.instructionsHeader}
              </h3>
              {!noAmounts && factor !== 1 && (
                <span className="text-sm font-semibold text-amber-950 dark:text-amber-100 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-xl border border-amber-200/70 dark:border-amber-800/50">
                  {isEn ? `Step quantities scaled ×${factorLabel}` : `Đã điều chỉnh định lượng trong các bước nấu (×${factorLabel})`}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {recipe.steps.map((st) => {
                const stepIngredients = extractStepIngredients(st, displayedIngredients);
                const stepCookware = extractStepCookware(st);
                return (
                  <div
                    key={st.stepNumber}
                    className="p-4 bg-white dark:bg-stone-800/80 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 flex gap-4"
                  >
                    <div className="w-8 h-8 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                      {st.stepNumber}
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed font-medium">
                        {displayDecimals(scaleInstructionText(isEn ? st.instructionEn : st.instruction, factor))}
                      </p>

                      {(stepIngredients.length > 0 || stepCookware.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {stepIngredients.map((ing, idx) => (
                            <span
                              key={`step-${st.stepNumber}-ing-${idx}`}
                              className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-800 dark:text-stone-200 tabular-nums"
                            >
                              {isEn && ing.nameEn ? ing.nameEn : ing.name} ·{' '}
                              <span className="font-semibold">
                                {formatDisplayMeasure(ing.amount, ing.unit, ing.name)}
                              </span>
                            </span>
                          ))}
                          {stepCookware.map((tool) => (
                            <span
                              key={`step-${st.stepNumber}-tool-${tool.id}`}
                              className="px-2 py-0.5 rounded-md border border-dashed border-stone-300 dark:border-stone-600 text-[11px] text-stone-500 dark:text-stone-400"
                            >
                              {isEn ? tool.labelEn : tool.labelVi}
                            </span>
                          ))}
                        </div>
                      )}

                      {st.tip && (
                        <p className="text-xs text-stone-600 dark:text-stone-400">
                          <span className="font-semibold text-stone-800 dark:text-stone-200">
                            {isEn ? 'Tip: ' : 'Mẹo: '}
                          </span>
                          {st.tip}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>

          <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-5">
            {!preview && <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                {isEn
                  ? `Cooksnaps & Reviews (${recipe.comments.length})`
                  : `Cooksnap & Đánh Giá (${recipe.comments.length})`}
              </h3>
              {cooksnapComments.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                  {isEn
                    ? `${cooksnapComments.length} Cooksnap photo${cooksnapComments.length > 1 ? 's' : ''}`
                    : `${cooksnapComments.length} ảnh thành phẩm Cooksnap`}
                </span>
              )}
            </div>

            {cooksnapNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{cooksnapNotice}</span>
              </div>
            )}

            {/* Cooksnap Gallery Strip */}
            {cooksnapComments.length > 0 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {cooksnapComments.map((snap) => (
                  <div
                    key={`snap-${snap.id}`}
                    className="w-28 shrink-0 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800"
                  >
                    <img
                      src={snap.cooksnapPhotoUrl}
                      alt={snap.userName}
                      className="w-28 h-20 object-cover"
                    />
                    <span className="block px-2 py-1 text-[10px] font-semibold text-stone-700 dark:text-stone-300 truncate">
                      {snap.userName}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Submit Comment / Cooksnap Form */}
            <form onSubmit={handleSubmitComment} className="space-y-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-stone-500 font-medium">{isEn ? 'Rating:' : 'Chấm điểm:'}</span>
                  <div className="flex items-center gap-1" role="group" aria-label={isEn ? 'Star rating' : 'Đánh giá sao'}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setCommentRating((prev) => (prev === star ? 0 : star))}
                        aria-label={isEn ? `Rate ${star} out of 5 stars` : `Chấm ${star} trên 5 sao`}
                        aria-pressed={commentRating > 0 && star === commentRating}
                        className="min-w-9 min-h-9 inline-flex items-center justify-center rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 transition-colors"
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
                    <span className="text-xs font-medium text-stone-400 tabular-nums ml-1" data-rating-value={commentRating}>
                      {commentRating}/5
                    </span>
                  </div>
                </div>

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? `I cooked this! (+${COOKSNAP_REWARD_XP} XP)`
                      : `Tôi đã nấu món này! (+${COOKSNAP_REWARD_XP} XP)`}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCooksnapFileChange}
                    className="sr-only"
                  />
                </label>
              </div>

              {cooksnapPhoto && (
                <div className="flex flex-col sm:flex-row items-start gap-3 p-3 rounded-xl bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800/70">
                  <div className="relative shrink-0">
                    <img
                      src={cooksnapPhoto}
                      alt={isEn ? 'Cooksnap preview' : 'Ảnh thành phẩm'}
                      className="w-24 h-20 rounded-xl object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCooksnapPhoto(null);
                        setIsCooksnapMode(false);
                      }}
                      aria-label={isEn ? 'Remove photo' : 'Gỡ ảnh'}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-stone-900 text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex-1 w-full space-y-1.5">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 block">
                      {isEn
                        ? `Cooksnap ready! Attach your twist note (+${COOKSNAP_REWARD_XP} XP on post):`
                        : `Đã đính kèm ảnh Cooksnap! Ghi thêm biến tấu của bạn (nhận +${COOKSNAP_REWARD_XP} XP khi gửi):`}
                    </span>
                    <input
                      type="text"
                      value={variationNote}
                      onChange={(e) => setVariationNote(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Optional twist (e.g. less sugar, added roasted garlic)...'
                          : 'Ghi chú biến tấu (vd: giảm bớt 1 muỗng đường, thêm hành phi)...'
                      }
                      className="w-full px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    isCooksnapMode
                      ? isEn
                        ? 'Share how your dish turned out...'
                        : 'Chia sẻ cảm nhận về thành phẩm bạn vừa nấu...'
                      : isEn
                        ? 'Share your review after cooking this dish...'
                        : 'Chia sẻ cảm nhận sau khi nấu món này...'
                  }
                  className="flex-1 px-4 py-2.5 text-xs sm:text-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim() && !cooksnapPhoto}
                  className="px-4 py-2.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-50 text-white dark:text-stone-900 rounded-xl text-xs font-bold transition-colors"
                >
                  {cooksnapPhoto ? (isEn ? 'Post Cooksnap' : 'Gửi Cooksnap') : (isEn ? 'Post' : 'Gửi')}
                </button>
              </div>
            </form>

            {/* Comment List */}
            {recipe.comments.length > 0 ? (
              <div className="space-y-3">
                {recipe.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                      c.isCooksnap
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/60'
                        : 'bg-stone-50 dark:bg-stone-800/50 border-stone-100 dark:border-stone-800'
                    }`}
                  >
                    <UserAvatar
                      name={c.userName}
                      avatar={c.userAvatar}
                      seed={c.userName}
                      className="w-8 h-8 rounded-full shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-stone-900 dark:text-stone-100">
                            {c.userName}
                          </span>
                          {c.isCooksnap && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                              {isEn ? 'Cooked it!' : 'Đã nấu món này'}
                            </span>
                          )}
                        </div>
                        {c.rating > 0 && (
                          <div className="flex items-center">
                            {[...Array(c.rating)].map((_, i) => (
                              <Star key={i} className="w-3 h-3 text-amber-400 fill-amber-400" />
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                        {c.content}
                      </p>
                      {c.variationNote && (
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50 rounded-lg px-2.5 py-1.5">
                          <strong>{isEn ? 'My twist: ' : 'Biến tấu: '}</strong>
                          {c.variationNote}
                        </p>
                      )}
                      {c.cooksnapPhotoUrl && (
                        <img
                          loading="lazy"
                          decoding="async"
                          src={c.cooksnapPhotoUrl}
                          alt={`${c.userName} Cooksnap`}
                          className="mt-1.5 max-h-52 rounded-xl object-cover border border-stone-200 dark:border-stone-700"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-500 dark:text-stone-400 italic">
                {isEn
                  ? 'No comments yet. Be the first to share your thoughts or a Cooksnap photo!'
                  : 'Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nhận hoặc ảnh Cooksnap!'}
              </p>
            )}
            </>}
            {pairing && pairing.companions.length > 0 && (
              <section
                aria-label={isEn ? 'Suggested side dishes and drink pairing' : 'Gợi ý ghép mâm 3 món và đồ uống'}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-50">
                      {isEn ? 'Suggested 3-dish pairing & drink' : 'Gợi ý ghép mâm 3 món & đồ uống hợp vị'}
                    </h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                      {isEn
                        ? `Balanced meal combo: ~${pairing.trioCalories} kcal / serving`
                        : `Mâm 3 món cân bằng: ~${pairing.trioCalories} kcal / khẩu phần`}
                    </p>
                  </div>
                  {appliedTrioMsg && (
                    <span role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {appliedTrioMsg}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pairing.companions.map((comp) => {
                    const compTitle = isEn && comp.recipe.titleEn ? comp.recipe.titleEn : comp.recipe.title;
                    return (
                      <button
                        key={comp.recipe.id}
                        type="button"
                        onClick={() => onSelectRelatedRecipe?.(comp.recipe)}
                        className="text-left p-3 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 hover:border-stone-400 dark:hover:border-stone-600 transition-colors flex items-start gap-3"
                      >
                        <img
                          src={resolveLocalImage(comp.recipe.image)}
                          srcSet={localImageSrcSet(comp.recipe.image)}
                          sizes="56px"
                          alt={compTitle}
                          loading="lazy"
                          onError={(e) => handleRecipeImageError(e, comp.recipe)}
                          className="w-14 h-14 rounded-lg object-cover shrink-0 bg-stone-200 dark:bg-stone-800"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <span className="block text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            {isEn ? comp.roleLabelEn : comp.roleLabelVi}
                          </span>
                          <span className="block text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 line-clamp-1">
                            {compTitle}
                          </span>
                          <span className="block text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2">
                            {isEn ? comp.reasonEn : comp.reasonVi}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                    {isEn ? 'Drink pairing: ' : 'Đồ uống hợp vị: '}
                  </span>
                  <span className="text-stone-700 dark:text-stone-200">
                    {isEn ? pairing.drink.nameEn : pairing.drink.nameVi}
                  </span>
                  <span className="block text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {isEn ? pairing.drink.reasonEn : pairing.drink.reasonVi}
                  </span>
                </div>

                {pairing.trio && onApplyTrioToMealPlan && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTrioToMealPlan(pairing.trio!, 'dinner');
                        setAppliedTrioMsg(isEn ? 'Applied to tonight dinner' : 'Đã ghép vào mâm Tối hôm nay');
                        resetLater(setAppliedTrioMsg, null, 3000);
                      }}
                      className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                    >
                      {isEn ? 'Apply 3-dish combo to Dinner' : 'Ghép mâm Tối hôm nay (3 món)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTrioToMealPlan(pairing.trio!, 'lunch');
                        setAppliedTrioMsg(isEn ? 'Applied to today lunch' : 'Đã ghép vào mâm Trưa hôm nay');
                        resetLater(setAppliedTrioMsg, null, 3000);
                      }}
                      className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      {isEn ? 'Apply to Lunch' : 'Ghép mâm Trưa'}
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Personal Private Kitchen Note + Quick Actions (Fork / Add to Today Menu) */}
            {(onSavePersonalNote || onForkRecipe || onAddToMealPlan) && (
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/80 space-y-3">
                {!preview && onSavePersonalNote && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                        {isEn ? 'Family seasoning note (only visible to you)' : 'Bản nêm riêng của nhà mình (chỉ mình bạn thấy)'}
                      </label>
                      {noteSaved && (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          {isEn ? 'Saved' : 'Đã lưu'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {familyNoteTags.map((tag) => {
                        const active = noteDraft.startsWith(`[${tag}] `);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleFamilyNoteTag(tag)}
                            className={`h-8 px-2.5 rounded-full text-[11px] font-semibold border transition-colors ${
                              active
                                ? 'bg-amber-700 border-amber-700 text-white'
                                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-400'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder={isEn ? 'e.g. Less fish sauce, simmer 10 mins longer...' : 'VD: Nhà ăn nhạt hơn 1 thìa mắm, kho thêm 10 phút...'}
                        className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onSavePersonalNote(recipe.id, noteDraft.trim());
                          setNoteSaved(true);
                          resetLater(setNoteSaved, false, 2000);
                        }}
                        className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity shrink-0"
                      >
                        {isEn ? 'Save note' : 'Lưu bản nêm'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {onForkRecipe && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onForkRecipe(recipe);
                      }}
                      className="h-8 px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-amber-400 inline-flex items-center transition-colors"
                    >
                      <span>{isEn ? 'Fork & customize' : 'Nhân bản để biến tấu'}</span>
                    </button>
                  )}

                  {!preview && onAddToMealPlan && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddToMealPlan(recipe);
                        setAddedToPlanLabel(isEn ? 'Added to today menu' : 'Đã đưa vào Thực đơn hôm nay');
                        resetLater(setAddedToPlanLabel, null, 2500);
                      }}
                      className="h-8 px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-emerald-400 inline-flex items-center transition-colors"
                    >
                      <span>{addedToPlanLabel || (isEn ? 'Add to today menu' : 'Đưa vào Thực đơn hôm nay')}</span>
                    </button>
                  )}

                  {!preview && onQuickFinishCook && (
                    <button
                      type="button"
                      disabled={quickCookedDone}
                      onClick={() => {
                        onQuickFinishCook(recipe, servings, true);
                        setQuickCookedDone(true);
                      }}
                      className="h-8 px-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-xs font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center transition-colors disabled:opacity-60"
                    >
                      <span>{quickCookedDone ? (isEn ? 'Logged meal & streak' : 'Đã ghi bữa nấu & chuỗi') : (isEn ? 'Done cooking + log 1 serving' : 'Đã nấu xong + ghi calo')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Bottom CTA Bar */}
        <div className="p-4 sm:p-5 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
            >
              {isEn ? 'Close' : 'Đóng'}
            </button>
            <button
              type="button"
              disabled={exportingCard}
              onClick={async () => {
                setExportingCard(true);
                try {
                  await exportRecipeCardPng(recipe, { servings, language });
                } finally {
                  setExportingCard(false);
                }
              }}
              className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-medium text-stone-700 dark:text-stone-200 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {exportingCard
                ? (isEn ? 'Exporting...' : 'Đang xuất...')
                : (isEn ? 'Save PNG card' : 'Tải thẻ ảnh')}
            </button>
            <button
              type="button"
              onClick={() => printHtmlDocument(buildRecipePrintHtml(recipe, { servings, language }))}
              className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-medium text-stone-700 dark:text-stone-200 transition-colors whitespace-nowrap"
            >
              {isEn ? 'Print A4' : 'In bản A4'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {!preview && onOpenPhotoVerification && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPhotoVerification(recipe);
                }}
                className="flex-1 sm:flex-none justify-center px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold transition-colors flex items-center border border-stone-200 dark:border-stone-700 whitespace-nowrap"
              >
                <span>{isEn ? 'Submit Photo' : 'Gửi ảnh duyệt'}</span>
              </button>
            )}

            {!preview && (<button
              type="button"
              onClick={() => {
                onClose();
                onStartCooking(recipe, servings);
              }}
              className="flex-1 sm:flex-none justify-center px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors flex items-center whitespace-nowrap"
            >
              <span>{t.startCooking}</span>
            </button>)}
          </div>
        </div>
      </div>
    </div>
  );
};
