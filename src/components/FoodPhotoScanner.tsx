import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Info,
  Loader2,
  Monitor,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  ScanLine,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import type { FoodItem, Language, Recipe } from '../types';
import { defaultAmount, inferCategory, recipeToFoodItem, searchFoods } from '../services/foodApi';
import { resolveFoodFallbackImage } from '../data/foods';
import {
  analyzeFoodPhoto,
  fetchFoodVisionStatus,
  FoodVisionError,
  prepareFoodImage,
  type FoodVisionAnalysis,
} from '../services/foodVision';
import { updateConsentPurposes } from '../data/privacy';

interface FoodPhotoScannerProps {
  language: Language;
  recipes: Recipe[];
  onPickFood: (food: FoodItem, amount: number) => void;
  onOpenPrivacy?: () => void;
}

/** Điện thoại/máy tính bảng mới hiện nút chụp; PC chỉ tải ảnh. */
export function isPhoneLikeDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini|Mobile/i.test(ua);
  const coarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return mobileUa || (coarse && navigator.maxTouchPoints > 1);
}

const confiLabel = (confidence: number, isEn: boolean) => {
  if (confidence >= 0.7) return isEn ? 'High confidence' : 'Độ tin cậy cao';
  if (confidence >= 0.4) return isEn ? 'Medium confidence' : 'Độ tin cậy trung bình';
  return isEn ? 'Low confidence' : 'Độ tin cậy thấp';
};

const confiTone = (confidence: number) => {
  if (confidence >= 0.7) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300';
  if (confidence >= 0.4) return 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300';
  return 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300';
};

interface ReviewDraft {
  dishName: string;
  grams: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

const formatDraftNumber = (value: number) =>
  Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);

const draftFromAnalysis = (analysis: FoodVisionAnalysis, isEn: boolean): ReviewDraft => ({
  dishName: isEn && analysis.nameEn ? analysis.nameEn : analysis.dishName,
  grams: String(Math.max(1, Math.round(analysis.grams))),
  calories: formatDraftNumber(analysis.calories),
  protein: formatDraftNumber(analysis.protein),
  carbs: formatDraftNumber(analysis.carbs),
  fat: formatDraftNumber(analysis.fat),
});

const readDraftNumber = (value: string): number => {
  const parsed = Number(value.replace(',', '.').trim());
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export const FoodPhotoScanner: React.FC<FoodPhotoScannerProps> = ({
  language,
  recipes,
  onPickFood,
  onOpenPrivacy,
}) => {
  const isEn = language === 'en';
  const isPhone = isPhoneLikeDevice();

  const [status, setStatus] = useState<'idle' | 'checking' | 'ready' | 'unavailable'>('idle');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FoodVisionAnalysis | null>(null);
  const [review, setReview] = useState<ReviewDraft | null>(null);
  const [consent, setConsent] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [manualItems, setManualItems] = useState<FoodItem[]>([]);
  const [manualSearching, setManualSearching] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const recipeFoods = React.useMemo(() => recipes.map(recipeToFoodItem), [recipes]);

  useEffect(() => {
    if (!photo) {
      setStatus('idle');
      return;
    }
    let alive = true;
    setStatus('checking');
    fetchFoodVisionStatus().then((next) => {
      if (!alive) return;
      setStatus(next.configured ? 'ready' : 'unavailable');
      if (!next.configured) setManualOpen(true);
    });
    return () => {
      alive = false;
    };
  }, [photo]);

  useEffect(() => {
    if (!manualOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setManualSearching(true);
      searchFoods(manualQuery, {
        signal: controller.signal,
        limit: 8,
        skipLive: true,
        extraFoods: recipeFoods,
      })
        .then((outcome) => {
          if (!controller.signal.aborted) setManualItems(outcome.items);
        })
        .catch(() => {
          /* giữ kết quả cũ khi bị hủy */
        })
        .finally(() => {
          if (!controller.signal.aborted) setManualSearching(false);
        });
    }, manualQuery.trim() ? 280 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [manualOpen, manualQuery, recipeFoods]);

  const resetPhoto = () => {
    setPhoto('');
    setResult(null);
    setReview(null);
    setError('');
    setConsent(false);
    setManualOpen(false);
    setManualQuery('');
    setManualItems([]);
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setResult(null);
    setReview(null);
    setError('');
    setConsent(false);
    setManualOpen(false);
    try {
      const prepared = await prepareFoodImage(file);
      setPhoto(prepared);

    } catch (err) {
      const message =
        err instanceof FoodVisionError
          ? err.message
          : isEn
            ? 'Could not read this photo. Try another one.'
            : 'Không đọc được ảnh này. Thử ảnh khác.';
      setError(message);
    }
  };

  const openManualPicker = (prefill = '') => {
    setManualOpen(true);
    setManualQuery(prefill);
    window.setTimeout(() => manualInputRef.current?.focus(), 50);
  };

  const handleAnalyze = async () => {
    if (!photo || busy) return;
    if (status === 'ready' && !consent) {
      setError(
        isEn
          ? 'Tick the consent box before sending the photo to the AI service.'
          : 'Hãy tích ô đồng ý trước khi gửi ảnh tới dịch vụ AI.',
      );
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    setReview(null);
    try {
      updateConsentPurposes({ aiPhotoAnalysis: true });
      const analysis = await analyzeFoodPhoto(photo, true);
      setResult(analysis);
      setReview(draftFromAnalysis(analysis, isEn));
    } catch (err) {
      const code = err instanceof FoodVisionError ? err.code : 'server';
      const message =
        err instanceof FoodVisionError
          ? err.message
          : isEn
            ? 'Could not analyze this photo.'
            : 'Không phân tích được ảnh này.';
      setError(message);
      if (code === 'not_configured') setStatus('unavailable');
      setManualOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const reviewNumbers = review
    ? {
        grams: readDraftNumber(review.grams),
        calories: readDraftNumber(review.calories),
        protein: readDraftNumber(review.protein),
        carbs: readDraftNumber(review.carbs),
        fat: readDraftNumber(review.fat),
      }
    : null;

  const reviewError = (() => {
    if (!review || !reviewNumbers) return '';
    if (!review.dishName.trim()) {
      return isEn ? 'Enter a dish name before saving.' : 'Hãy nhập tên món trước khi lưu.';
    }
    if (!Number.isFinite(reviewNumbers.grams) || reviewNumbers.grams < 1 || reviewNumbers.grams > 5000) {
      return isEn ? 'Portion weight must be between 1 and 5000 g.' : 'Khối lượng phải từ 1 đến 5000 g.';
    }
    if (!Number.isFinite(reviewNumbers.calories) || reviewNumbers.calories < 0 || reviewNumbers.calories > 5000) {
      return isEn ? 'Calories must be a number between 0 and 5000.' : 'Calo phải là số từ 0 đến 5000.';
    }
    const macros = [reviewNumbers.protein, reviewNumbers.carbs, reviewNumbers.fat];
    if (macros.some((value) => !Number.isFinite(value) || value < 0 || value > 1000)) {
      return isEn
        ? 'Protein, carbs and fat must be numbers between 0 and 1000.'
        : 'Đạm, bột đường và chất béo phải là số từ 0 đến 1000.';
    }
    return '';
  })();

  const aiDraft = result ? draftFromAnalysis(result, isEn) : null;
  const reviewDirty = Boolean(
    review &&
      aiDraft &&
      (review.dishName !== aiDraft.dishName ||
        review.grams !== aiDraft.grams ||
        review.calories !== aiDraft.calories ||
        review.protein !== aiDraft.protein ||
        review.carbs !== aiDraft.carbs ||
        review.fat !== aiDraft.fat),
  );

  const restoreAiReview = () => {
    if (result) setReview(draftFromAnalysis(result, isEn));
  };

  const confirmAnalysis = () => {
    if (!result || !photo || !review || !reviewNumbers || reviewError) return;
    const grams = Math.max(1, Math.round(reviewNumbers.grams));
    const per100 = 100 / grams;
    const name = review.dishName.trim();
    const food: FoodItem = {
      id: `ai-photo-${Date.now()}`,
      name,
      nameEn: name,
      category: inferCategory([], name),
      basis: '100g',
      calories: Math.round(reviewNumbers.calories * per100 * 10) / 10,
      protein: Math.round(reviewNumbers.protein * per100 * 10) / 10,
      carbs: Math.round(reviewNumbers.carbs * per100 * 10) / 10,
      fat: Math.round(reviewNumbers.fat * per100 * 10) / 10,
      fiber: 0,
      servingGrams: grams,
      servingLabelVi: '1 phần trong ảnh',
      servingLabelEn: 'Portion in the photo',
      image: photo,
      source: 'ai',
    };
    onPickFood(food, grams);
  };

  const pickManual = (food: FoodItem) => {
    onPickFood(food, defaultAmount(food));
  };

  const fileInputs = (
    <>
      {isPhone && (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFile}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />
      )}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFile}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
    </>
  );

  return (
    <section
      aria-labelledby="food-photo-title"
      className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden shadow-xs"
    >
      {fileInputs}

      <div className="bg-gradient-to-br from-rose-600 via-rose-500 to-orange-500 p-4 sm:p-5 text-white">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 id="food-photo-title" className="font-extrabold text-sm sm:text-base leading-tight">
              {isEn ? 'Photograph a dish, get its calories' : 'Chụp ảnh món, biết ngay calo'}
            </h4>
            <p className="text-[11px] sm:text-xs text-white/85 mt-0.5">
              {isEn
                ? 'Automatically identifies the dish and estimates the portion in your photo.'
                : 'Tự động nhận diện món ăn và ước tính khẩu phần trong ảnh của bạn.'}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                {isPhone
                  ? isEn ? 'Phone: camera + upload' : 'Điện thoại: chụp + tải ảnh'
                  : isEn ? 'PC: upload only' : 'Máy tính: chỉ tải ảnh'}
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                {isEn ? 'AI analysis' : 'Phân tích bằng AI'}
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                {status === 'idle' ? (isEn ? 'Choose a photo' : 'Chọn ảnh') : status === 'ready'
                  ? isEn ? 'Ready' : 'Sẵn sàng'
                  : status === 'checking'
                    ? isEn ? 'Checking…' : 'Đang kiểm tra…'
                    : isEn ? 'Manual lookup' : 'Chọn món thủ công'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {!photo ? (
          <>
            <div className={`grid gap-2.5 ${isPhone ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {isPhone && (
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-24 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors flex flex-col items-center justify-center gap-1.5 p-3"
                >
                  <span className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center">
                    <Camera className="w-5 h-5" />
                  </span>
                  <span className="text-xs font-bold text-stone-800 dark:text-stone-100">
                    {isEn ? 'Take a photo' : 'Chụp ảnh món'}
                  </span>
                  <span className="text-[10px] text-stone-500 dark:text-stone-400 text-center">
                    {isEn ? 'Opens the phone camera' : 'Mở camera điện thoại'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="min-h-24 rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors flex flex-col items-center justify-center gap-1.5 p-3"
              >
                <span className="w-10 h-10 rounded-xl bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </span>
                <span className="text-xs font-bold text-stone-800 dark:text-stone-100">
                  {isEn ? 'Upload a photo' : 'Tải ảnh từ máy'}
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 text-center">
                  {isEn ? 'Choose an existing photo' : 'Chọn ảnh có sẵn trong máy'}
                </span>
              </button>
            </div>

            {!isPhone && (
              <p className="flex items-start gap-1.5 text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                <Monitor className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? 'PC only supports uploading a photo. Open Bếp Việt on your phone to use the camera directly.'
                    : 'Máy tính chỉ hỗ trợ tải ảnh lên. Mở Bếp Việt trên điện thoại để chụp trực tiếp bằng camera.'}
                </span>
              </p>
            )}
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,180px)_1fr] gap-3 sm:gap-4 items-start">
            <div className="relative aspect-[4/3] sm:aspect-square rounded-2xl overflow-hidden bg-stone-900 border border-stone-200 dark:border-stone-800">
              <img src={photo} alt={isEn ? 'Dish to analyze' : 'Ảnh món cần phân tích'} className="w-full h-full object-cover" />
            </div>

            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap gap-1.5">
                {isPhone && (
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-10 px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isEn ? 'Retake' : 'Chụp lại'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="min-h-10 px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors inline-flex items-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {isEn ? 'Another photo' : 'Đổi ảnh khác'}
                </button>
                <button
                  type="button"
                  onClick={resetPhoto}
                  className="min-h-10 px-3 rounded-xl text-[11px] font-bold text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                >
                  {isEn ? 'Remove' : 'Bỏ ảnh'}
                </button>
              </div>

              {status === 'ready' && (
                <div className="space-y-1.5">
                  <label className="flex items-start gap-2 text-[11px] leading-relaxed text-stone-600 dark:text-stone-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(event) => setConsent(event.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-rose-600"
                    />
                    <span>
                      {isEn
                        ? 'I agree to send this food photo for AI analysis to estimate the dish nutrition. I will not send photos showing faces, documents or other sensitive information.'
                        : 'Tôi đồng ý gửi ảnh món ăn này để phân tích bằng AI và ước tính dinh dưỡng. Tôi không gửi ảnh có mặt người, giấy tờ hoặc thông tin nhạy cảm khác.'}
                    </span>
                  </label>
                  {onOpenPrivacy && (
                    <button
                      type="button"
                      onClick={onOpenPrivacy}
                      className="inline-flex items-center gap-1 min-h-6 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 underline underline-offset-2 hover:no-underline"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {isEn ? 'Privacy Policy' : 'Chính sách riêng tư'}
                    </button>
                  )}
                </div>
              )}

              {status === 'unavailable' && (
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? 'Automatic photo recognition is currently unavailable. You can still upload a photo and pick the dish to get values from the nutrition table.'
                      : 'Tính năng nhận diện ảnh tự động hiện chưa bật. Bạn vẫn có thể tải ảnh lên và chọn tên món để lấy calo từ bảng dinh dưỡng chuẩn.'}
                  </span>
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={status === 'ready' ? handleAnalyze : () => openManualPicker()}
                  disabled={busy || (status === 'ready' && !consent)}
                  className="min-h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold shadow-md transition-colors inline-flex items-center justify-center gap-2"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
                  {busy
                    ? isEn ? 'Analyzing photo…' : 'Đang phân tích ảnh…'
                    : status === 'ready'
                      ? isEn ? 'Analyze photo' : 'Phân tích ảnh'
                      : isEn ? 'Pick the dish' : 'Chọn món trong ảnh'}
                </button>
                {status === 'ready' && !result && (
                  <button
                    type="button"
                    onClick={() => openManualPicker()}
                    className="min-h-11 px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                  >
                    {isEn ? 'Pick manually' : 'Chọn món thủ công'}
                  </button>
                )}
              </div>

              {busy && (
                <p role="status" className="text-[11px] text-stone-500 dark:text-stone-400">
                  {isEn ? 'Analyzing your photo, usually 5-15 seconds.' : 'Đang phân tích ảnh món ăn, thường mất 5-15 giây.'}
                </p>
              )}

              <p className="text-[10px] text-stone-400 leading-relaxed">
                {isEn
                  ? 'Calories from a photo are estimates, not medical measurements. Adjust the portion before logging.'
                  : 'Calo từ ảnh là ước tính, không phải số đo y tế. Hãy chỉnh lại khẩu phần trước khi ghi nhật ký.'}
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result && review && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isEn ? 'AI estimate - review before saving' : 'Kết quả do AI ước tính - xem lại trước khi lưu'}
                </span>
                <p id="ai-review-hint" className="text-[11px] text-stone-600 dark:text-stone-300 mt-1 leading-relaxed">
                  {isEn
                    ? 'Check the dish name, portion and nutrition. Your corrections are used for the log.'
                    : 'Kiểm tra tên món, khẩu phần và dinh dưỡng. Số bạn sửa sẽ được dùng khi ghi nhật ký.'}
                </p>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${confiTone(result.confidence)}`}>
                {confiLabel(result.confidence, isEn)} · {Math.round(result.confidence * 100)}%
              </span>
            </div>

            <div className="space-y-2.5">
              <label className="block">
                <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                  {isEn ? 'Dish name' : 'Tên món'}
                </span>
                <input
                  type="text"
                  value={review.dishName}
                  maxLength={120}
                  onChange={(event) => setReview({ ...review, dishName: event.target.value })}
                  aria-describedby="ai-review-hint"
                  className="w-full min-h-10 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <label className="block">
                  <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                    {isEn ? 'Portion (g)' : 'Khối lượng (g)'}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={5000}
                    step={1}
                    value={review.grams}
                    onChange={(event) => setReview({ ...review, grams: event.target.value })}
                    aria-describedby="ai-review-hint"
                    className="w-full min-h-10 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                  />
                </label>
                <label className="block">
                  <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                    {isEn ? 'Calories (kcal)' : 'Calo (kcal)'}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={5000}
                    step="0.1"
                    value={review.calories}
                    onChange={(event) => setReview({ ...review, calories: event.target.value })}
                    aria-describedby="ai-review-hint"
                    className="w-full min-h-10 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                  />
                </label>
                <label className="block">
                  <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                    {isEn ? 'Protein (g)' : 'Đạm (g)'}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1000}
                    step="0.1"
                    value={review.protein}
                    onChange={(event) => setReview({ ...review, protein: event.target.value })}
                    aria-describedby="ai-review-hint"
                    className="w-full min-h-10 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                  />
                </label>
                <label className="block">
                  <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                    {isEn ? 'Carbs (g)' : 'Bột đường (g)'}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1000}
                    step="0.1"
                    value={review.carbs}
                    onChange={(event) => setReview({ ...review, carbs: event.target.value })}
                    aria-describedby="ai-review-hint"
                    className="w-full min-h-10 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                  />
                </label>
                <label className="block col-span-2 sm:col-span-1">
                  <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                    {isEn ? 'Fat (g)' : 'Chất béo (g)'}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1000}
                    step="0.1"
                    value={review.fat}
                    onChange={(event) => setReview({ ...review, fat: event.target.value })}
                    aria-describedby="ai-review-hint"
                    className="w-full min-h-10 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                  />
                </label>
              </div>
            </div>

            {reviewError && (
              <p role="alert" className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{reviewError}</span>
              </p>
            )}

            {result.note && (
              <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{result.note}</span>
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={confirmAnalysis}
                disabled={Boolean(reviewError)}
                className="min-h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md transition-colors inline-flex items-center gap-1.5"
              >
                <UtensilsCrossed className="w-4 h-4" />
                {isEn ? 'Use result & log' : 'Dùng kết quả & ghi nhật ký'}
              </button>
              {reviewDirty && (
                <button
                  type="button"
                  onClick={restoreAiReview}
                  className="min-h-11 px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 inline-block mr-1" />
                  {isEn ? 'Restore estimate' : 'Khôi phục ước tính'}
                </button>
              )}
              <button
                type="button"
                onClick={() => openManualPicker(review.dishName)}
                className="min-h-11 px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 transition-colors"
              >
                {isEn ? 'Pick a different dish' : 'Chọn món khác'}
              </button>
            </div>
          </div>
        )}

        {manualOpen && (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-800/40 p-3.5 space-y-2.5">
            <span className="text-[11px] font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-rose-500" />
              {isEn ? 'Pick the dish in the photo' : 'Chọn đúng món trong ảnh'}
            </span>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
              <input
                ref={manualInputRef}
                type="search"
                value={manualQuery}
                onChange={(event) => setManualQuery(event.target.value)}
                placeholder={isEn ? 'Type "cơm tấm", "phở bò"...' : 'Gõ "cơm tấm", "phở bò"...'}
                aria-label={isEn ? 'Search dish' : 'Tìm món ăn'}
                className="w-full min-h-11 pl-9 pr-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-rose-500"
              />
            </div>
            {manualSearching && manualItems.length === 0 ? (
              <p role="status" className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {isEn ? 'Searching…' : 'Đang tìm món…'}
              </p>
            ) : manualItems.length === 0 ? (
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isEn ? 'No match. Try another keyword.' : 'Không tìm thấy món khớp. Thử từ khóa khác.'}
              </p>
            ) : (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {manualItems.map((food) => {
                  const fallback = resolveFoodFallbackImage(food);
                  return (
                    <li key={food.id}>
                      <button
                        type="button"
                        onClick={() => pickManual(food)}
                        className="w-full text-left min-h-12 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-rose-400 dark:hover:border-rose-700 transition-colors flex items-center gap-2.5"
                      >
                        <img
                          src={food.image || fallback}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          onError={(event) => {
                            if (event.currentTarget.dataset.fallbackApplied) return;
                            event.currentTarget.dataset.fallbackApplied = '1';
                            event.currentTarget.src = fallback;
                          }}
                          className="w-9 h-9 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 object-cover shrink-0"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-bold text-stone-800 dark:text-stone-100 truncate">
                            {isEn ? food.nameEn || food.name : food.name}
                          </span>
                          <span className="block text-[10px] text-rose-600 dark:text-rose-400 font-bold tabular-nums mt-0.5">
                            {food.calories} kcal/{food.basis === '100g' ? (food.category === 'do-uong' ? '100ml' : '100g') : isEn ? 'serving' : 'phần'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
