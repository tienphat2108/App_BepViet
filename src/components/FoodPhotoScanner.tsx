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
  Sparkles,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import type { FoodItem, Language, Recipe } from '../types';
import { defaultAmount, inferCategory, recipeToFoodItem, searchFoods } from '../services/foodApi';
import {
  analyzeFoodPhoto,
  fetchFoodVisionStatus,
  FoodVisionError,
  prepareFoodImage,
  type FoodVisionAnalysis,
} from '../services/foodVision';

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

export const FoodPhotoScanner: React.FC<FoodPhotoScannerProps> = ({
  language,
  recipes,
  onPickFood,
  onOpenPrivacy,
}) => {
  const isEn = language === 'en';
  const isPhone = isPhoneLikeDevice();

  const [status, setStatus] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FoodVisionAnalysis | null>(null);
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
    let alive = true;
    fetchFoodVisionStatus().then((next) => {
      if (alive) setStatus(next.configured ? 'ready' : 'unavailable');
    });
    return () => {
      alive = false;
    };
  }, []);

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
    setError('');
    setConsent(false);
    setManualOpen(false);
    try {
      const prepared = await prepareFoodImage(file);
      setPhoto(prepared);
      if (status === 'unavailable') setManualOpen(true);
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
    try {
      const analysis = await analyzeFoodPhoto(photo, true);
      setResult(analysis);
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

  const useAnalysis = () => {
    if (!result || !photo) return;
    const grams = Math.max(1, Math.round(result.grams));
    const per100 = 100 / grams;
    const food: FoodItem = {
      id: `ai-photo-${Date.now()}`,
      name: result.dishName,
      nameEn: result.nameEn,
      category: inferCategory([], result.dishName),
      basis: '100g',
      calories: Math.round(result.calories * per100 * 10) / 10,
      protein: Math.round(result.protein * per100 * 10) / 10,
      carbs: Math.round(result.carbs * per100 * 10) / 10,
      fat: Math.round(result.fat * per100 * 10) / 10,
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
                ? 'AI identifies the dish and estimates the portion in your photo.'
                : 'AI nhận diện món và ước tính khẩu phần trong ảnh của bạn.'}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                {isPhone ? <Smartphone className="w-3 h-3" /> : <Monitor className="w-3 h-3" />}
                {isPhone
                  ? isEn ? 'Phone: camera + upload' : 'Điện thoại: chụp + tải ảnh'
                  : isEn ? 'PC: upload only' : 'Máy tính: chỉ tải ảnh'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                <Sparkles className="w-3 h-3" />
                {status === 'ready'
                  ? isEn ? 'AI ready' : 'AI sẵn sàng'
                  : status === 'checking'
                    ? isEn ? 'Checking AI…' : 'Đang kiểm tra AI…'
                    : isEn ? 'AI not connected' : 'Chưa nối AI'}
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
                        ? 'I agree to send this food photo to Google Gemini to estimate the dish nutrition. I will not send photos showing faces, documents or other sensitive information.'
                        : 'Tôi đồng ý gửi ảnh món ăn này tới Google Gemini để ước tính dinh dưỡng. Tôi không gửi ảnh có mặt người, giấy tờ hoặc thông tin nhạy cảm khác.'}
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
                      ? 'AI is not connected on this server yet. You can still upload a photo and pick the dish to get exact values from the nutrition table.'
                      : 'Máy chủ chưa nối dịch vụ AI. Bạn vẫn tải ảnh lên và chọn đúng món để lấy calo từ bảng dinh dưỡng chuẩn.'}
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
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {busy
                    ? isEn ? 'Analyzing photo…' : 'Đang phân tích ảnh…'
                    : status === 'ready'
                      ? isEn ? 'Analyze with AI' : 'Phân tích bằng AI'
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
                  {isEn ? 'The AI is reading the photo, usually 5-15 seconds.' : 'AI đang đọc ảnh, thường mất 5-15 giây.'}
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

        {result && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isEn ? 'AI result' : 'Kết quả AI'}
                </span>
                <h5 className="font-extrabold text-sm text-stone-900 dark:text-stone-100 leading-snug">
                  {isEn && result.nameEn ? result.nameEn : result.dishName}
                </h5>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  ≈ {result.grams} g · P {result.protein}g · C {result.carbs}g · F {result.fat}g
                </p>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${confiTone(result.confidence)}`}>
                {confiLabel(result.confidence, isEn)} · {Math.round(result.confidence * 100)}%
              </span>
            </div>

            <div className="flex items-end gap-1.5">
              <span className="text-3xl font-black tabular-nums text-stone-900 dark:text-stone-50">{Math.round(result.calories)}</span>
              <span className="text-xs font-bold text-stone-500 dark:text-stone-400 pb-1">kcal</span>
            </div>

            {result.note && (
              <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{result.note}</span>
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={useAnalysis}
                className="min-h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-colors inline-flex items-center gap-1.5"
              >
                <UtensilsCrossed className="w-4 h-4" />
                {isEn ? 'Adjust portion & log' : 'Chỉnh khẩu phần & ghi nhật ký'}
              </button>
              <button
                type="button"
                onClick={() => openManualPicker(result.dishName)}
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
                {manualItems.map((food) => (
                  <li key={food.id}>
                    <button
                      type="button"
                      onClick={() => pickManual(food)}
                      className="w-full text-left min-h-12 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-rose-400 dark:hover:border-rose-700 transition-colors"
                    >
                      <span className="block text-xs font-bold text-stone-800 dark:text-stone-100 truncate">
                        {isEn ? food.nameEn || food.name : food.name}
                      </span>
                      <span className="block text-[10px] text-rose-600 dark:text-rose-400 font-bold tabular-nums mt-0.5">
                        {food.calories} kcal/{food.basis === '100g' ? (food.category === 'do-uong' ? '100ml' : '100g') : isEn ? 'serving' : 'phần'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
