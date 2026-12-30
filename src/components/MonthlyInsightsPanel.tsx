import React, { useEffect, useMemo, useState } from 'react';
import type { Language, Recipe, User } from '../types';
import { loadFoodLog } from '../services/foodApi';
import { loadWellnessLog } from '../services/wellnessLog';
import type { KitchenFinanceStore } from '../services/kitchenFinance';
import {
  deleteMemory,
  kitchenRecap,
  loadMemories,
  saveMemory,
  type KitchenMemory,
} from '../services/kitchenStories';
import { resolveLocalImage } from '../assets/images';
import {
  buildMonthlyKitchenInsights,
  exportMonthlyInsightsCardPng,
} from '../utils/monthlyInsights';
import { exportKitchenRecapPng } from '../utils/exportPrintAndCard';

const MAX_PHOTO_BYTES = 600 * 1024;
const MAX_AUDIO_BYTES = 1024 * 1024;
const PHOTO_MIME_RE = /^image\/(jpeg|png|webp)$/;
const AUDIO_MIME_RE = /^audio\/(webm|mp4|ogg|mpeg|wav)$/;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('invalid')));
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  });
}

interface MonthlyInsightsPanelProps {
  user: User;
  recipes: Recipe[];
  kitchenFinance?: KitchenFinanceStore;
  language: Language;
  onSelectRecipe?: (recipe: Recipe) => void;
}

export const MonthlyInsightsPanel: React.FC<MonthlyInsightsPanelProps> = ({
  user,
  recipes,
  kitchenFinance,
  language,
  onSelectRecipe,
}) => {
  const isEn = language === 'en';
  const [downloaded, setDownloaded] = useState(false);
  const [recapPeriod, setRecapPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [recapExportStatus, setRecapExportStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [memories, setMemories] = useState<KitchenMemory[] | null>(() => loadMemories(user.id));
  const [showMemoryForm, setShowMemoryForm] = useState(false);
  const [memTitle, setMemTitle] = useState('');
  const [memRecipeId, setMemRecipeId] = useState('');
  const [memNote, setMemNote] = useState('');
  const [memPhoto, setMemPhoto] = useState<string | undefined>(undefined);
  const [memAudio, setMemAudio] = useState<string | undefined>(undefined);
  const [readingMediaCount, setReadingMediaCount] = useState(0);
  const [memError, setMemError] = useState<string | null>(null);

  // Xóa sạch bản nháp ảnh/âm thanh khi đổi tài khoản để không mang dữ liệu sang người khác.
  useEffect(() => {
    setMemories(loadMemories(user.id));
    setShowMemoryForm(false);
    setMemTitle('');
    setMemRecipeId('');
    setMemNote('');
    setMemPhoto(undefined);
    setMemAudio(undefined);
    setMemError(null);
    setReadingMediaCount(0);
  }, [user.id]);

  const recap = useMemo(() => kitchenRecap(user, recapPeriod), [user, recapPeriod]);

  const insights = useMemo(() => {
    const foodLog = loadFoodLog();
    const wellness = loadWellnessLog();
    return buildMonthlyKitchenInsights({
      user,
      recipes,
      finance: kitchenFinance,
      foodLog,
      wellness,
    });
  }, [user, recipes, kitchenFinance]);

  const recipeById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const topRecapRecipe = recap.topRecipeId ? recipeById.get(recap.topRecipeId) ?? null : null;

  const handleMediaPick = async (file: File | undefined, kind: 'photo' | 'audio') => {
    setMemError(null);
    if (!file) return;
    const isPhoto = kind === 'photo';
    const mimeRe = isPhoto ? PHOTO_MIME_RE : AUDIO_MIME_RE;
    const maxBytes = isPhoto ? MAX_PHOTO_BYTES : MAX_AUDIO_BYTES;
    if (!mimeRe.test(file.type)) {
      setMemError(
        isPhoto
          ? isEn ? 'Only JPEG, PNG, or WebP images are supported.' : 'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.'
          : isEn ? 'Only WebM, MP4, OGG, MP3, or WAV audio is supported.' : 'Chỉ hỗ trợ âm thanh WebM, MP4, OGG, MP3 hoặc WAV.',
      );
      return;
    }
    if (file.size > maxBytes) {
      setMemError(
        isPhoto
          ? isEn ? 'Photo must be under 600 KB.' : 'Ảnh kỷ niệm cần nhỏ hơn 600 KB.'
          : isEn ? 'Audio note must be under 1 MB.' : 'Ghi âm kỷ niệm cần nhỏ hơn 1 MB.',
      );
      return;
    }
    setReadingMediaCount((c) => c + 1);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (isPhoto) setMemPhoto(dataUrl);
      else setMemAudio(dataUrl);
    } catch {
      setMemError(isEn ? 'Could not read the selected file.' : 'Không đọc được tệp vừa chọn.');
    } finally {
      setReadingMediaCount((c) => Math.max(0, c - 1));
    }
  };

  const handleExportPeriodRecap = async () => {
    const ok = await exportKitchenRecapPng(recap, topRecapRecipe, language);
    setRecapExportStatus(ok ? 'ok' : 'err');
    window.setTimeout(() => setRecapExportStatus('idle'), 3000);
  };

  const handleSaveMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (readingMediaCount > 0) return;
    setMemError(null);
    const title = memTitle.trim();
    const note = memNote.trim();
    if (!title) {
      setMemError(isEn ? 'Enter a title for this kitchen memory.' : 'Vui lòng nhập tiêu đề cho ký ức bếp.');
      return;
    }
    if (!note && !memPhoto && !memAudio) {
      setMemError(isEn ? 'Add a short note, photo, or voice memo.' : 'Thêm ít nhất một ghi chú, ảnh hoặc đoạn ghi âm.');
      return;
    }
    const next = saveMemory(user.id, {
      recipeId: memRecipeId,
      title,
      note,
      photo: memPhoto,
      audio: memAudio,
    });
    if (!next) {
      setMemError(isEn ? 'Could not save memory (check storage or limits).' : 'Không thể lưu ký ức (kiểm tra giới hạn tệp hoặc bộ nhớ trình duyệt).');
      return;
    }
    setMemories(next);
    setMemTitle('');
    setMemRecipeId('');
    setMemNote('');
    setMemPhoto(undefined);
    setMemAudio(undefined);
    setShowMemoryForm(false);
  };

  const handleDeleteMemory = (id: string) => {
    const next = deleteMemory(user.id, id);
    if (next) setMemories(next);
  };

  return (
    <section
      aria-label={isEn ? 'Monthly kitchen insights' : 'Tổng kết căn bếp hàng tháng'}
      className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-400 tabular-nums">
            {isEn ? `Monthly Wrapped · ${insights.monthKey}` : `Tổng kết tháng · ${insights.monthKey}`}
          </p>
          <h3 className="mt-1 text-lg sm:text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {isEn ? 'Your Kitchen & Nutrition Report' : 'Báo Cáo Bếp Nhà & Dinh Dưỡng 30 Ngày'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {isEn
              ? 'Aggregated automatically from your cooking history, fridge rescues, spending and wellness logs.'
              : 'Tổng hợp tự động từ lịch sử nấu ăn, chi tiêu đi chợ, giải cứu tủ lạnh và nhật ký dinh dưỡng.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exportMonthlyInsightsCardPng(insights, { userName: user.name, language });
            setDownloaded(true);
            window.setTimeout(() => setDownloaded(false), 2500);
          }}
          className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity shrink-0"
        >
          {downloaded
            ? (isEn ? 'PNG card downloaded' : 'Đã tải thẻ tổng kết PNG')
            : (isEn ? 'Download PNG report' : 'Tải thẻ tổng kết (PNG)')}
        </button>
      </div>

      {/* Period Kitchen Recap (Week / Month / Year) */}
      <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-300">
              {isEn ? 'Kitchen wrap-up' : 'Tổng kết căn bếp'}
            </h4>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {recap.start} - {recap.end}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label={isEn ? 'Recap period' : 'Kỳ tổng kết bếp'} className="inline-flex p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800">
              {([
                ['week', 'Tuần này', 'Week'],
                ['month', 'Tháng này', 'Month'],
                ['year', 'Năm nay', 'Year'],
              ] as const).map(([key, vi, enLabel]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={recapPeriod === key}
                  onClick={() => {
                    setRecapPeriod(key);
                    setRecapExportStatus('idle');
                  }}
                  className={`min-h-11 sm:min-h-0 sm:h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    recapPeriod === key
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {isEn ? enLabel : vi}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleExportPeriodRecap()}
              className="min-h-11 sm:min-h-0 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-800 dark:text-stone-200"
            >
              {recapExportStatus === 'ok'
                ? isEn ? 'Period card saved' : 'Đã tải thẻ kỳ này'
                : recapExportStatus === 'err'
                  ? isEn ? 'Export failed' : 'Không xuất được thẻ'
                  : isEn ? 'Download period PNG' : 'Tải thẻ kỳ này (PNG)'}
            </button>
          </div>
        </div>
        <p className="text-[11px] text-stone-500 dark:text-stone-400">
          {isEn
            ? 'Cards are only generated when you tap Download; private memories are never included.'
            : 'Thẻ chỉ tạo khi bạn chủ động bấm tải và không bao gồm ký ức riêng tư.'}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 tabular-nums">
          <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
            <span className="block text-[11px] text-stone-500 dark:text-stone-400">{isEn ? 'Days cooked' : 'Ngày vào bếp'}</span>
            <span data-recap-days className="text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">{recap.days}</span>
          </div>
          <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
            <span className="block text-[11px] text-stone-500 dark:text-stone-400">{isEn ? 'Dishes cooked' : 'Số món đã nấu'}</span>
            <span data-recap-recipes className="text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">{recap.recipes}</span>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3 flex items-center gap-2.5">
            {topRecapRecipe ? (
              <>
                <img
                  src={resolveLocalImage(topRecapRecipe.image)}
                  alt={isEn && topRecapRecipe.titleEn ? topRecapRecipe.titleEn : topRecapRecipe.title}
                  loading="lazy"
                  className="w-10 h-10 rounded-lg object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] text-stone-500 dark:text-stone-400">{isEn ? 'Most cooked' : 'Món tủ của kỳ'}</span>
                  <button
                    type="button"
                    onClick={() => onSelectRecipe?.(topRecapRecipe)}
                    className="text-left text-xs font-semibold text-stone-900 dark:text-stone-100 hover:underline truncate block w-full"
                  >
                    {isEn && topRecapRecipe.titleEn ? topRecapRecipe.titleEn : topRecapRecipe.title}
                  </button>
                </div>
              </>
            ) : (
              <div>
                <span className="block text-[11px] text-stone-500 dark:text-stone-400">{isEn ? 'Most cooked' : 'Món tủ của kỳ'}</span>
                <span className="text-xs text-stone-500 dark:text-stone-400">{isEn ? 'No dish yet' : 'Chưa có dữ liệu'}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 core KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Home meals this month' : 'Bữa cơm nấu tại nhà'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {insights.mealsCookedThisMonth}
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn ? `All-time: ${insights.totalMealsAllTime}` : `Tích lũy: ${insights.totalMealsAllTime} món`}
          </span>
        </div>

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Est. dining-out savings' : 'Tiết kiệm so với ăn ngoài'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-emerald-700 dark:text-emerald-400">
            {insights.eatingOutSavingsVnd.toLocaleString('vi-VN')} đ
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn
              ? `Market spend: ${insights.totalSpentVnd.toLocaleString('en-US')} đ`
              : `Đã chi chợ: ${insights.totalSpentVnd.toLocaleString('vi-VN')} đ`}
          </span>
        </div>

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'World food passport' : 'Hộ chiếu ẩm thực'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {insights.unlockedCountries}/{insights.totalCountries}
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn ? 'Countries unlocked' : 'Quốc gia đã nấu thử'}
          </span>
        </div>

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200/80 dark:border-stone-800 p-4">
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {isEn ? 'Fridge items rescued' : 'Thực phẩm giải cứu'}
          </span>
          <span className="mt-1 block text-2xl font-heading font-semibold text-stone-900 dark:text-stone-50">
            {insights.rescuedCount}
          </span>
          <span className="block text-[11px] text-stone-400 mt-0.5">
            {isEn ? `Est. ~${insights.rescuedSavingsVnd.toLocaleString('en-US')} đ` : `Ước tính ~${insights.rescuedSavingsVnd.toLocaleString('vi-VN')} đ`}
          </span>
        </div>
      </div>

      {/* Top cooked dishes + Wellness 30-day block */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {isEn ? 'Top cooked dishes' : 'Top món nấu nhiều nhất'}
          </h4>
          {insights.topDishes.length > 0 ? (
            <ol className="divide-y divide-stone-100 dark:divide-stone-800">
              {insights.topDishes.map((item, idx) => {
                const matched = recipeById.get(item.recipeId);
                return (
                  <li key={item.recipeId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={!matched || !onSelectRecipe}
                      onClick={() => matched && onSelectRecipe?.(matched)}
                      className="text-left font-medium text-stone-800 dark:text-stone-200 hover:underline truncate disabled:no-underline"
                    >
                      <span className="text-stone-400 mr-2 tabular-nums">{idx + 1}.</span>
                      {item.title}
                    </button>
                    <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                      {item.count} {isEn ? 'times' : 'lần'}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? 'Complete a recipe in Cooking Mode to build your monthly top dishes.'
                : 'Hoàn thành món đầu tiên trong Chế độ Nấu ăn để ghi nhận bảng xếp hạng tháng.'}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3 tabular-nums">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {isEn ? '30-Day Nutrition & Habits' : 'Dinh dưỡng & Thói quen 30 ngày'}
          </h4>
          <dl className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Average daily calories' : 'Calo trung bình / ngày'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.avgDailyCalories > 0 ? `${insights.avgDailyCalories.toLocaleString('vi-VN')} kcal` : '-'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Days on calorie target' : 'Ngày đạt mục tiêu calo'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.daysOnCalorieTarget}/{insights.loggedCalorieDays}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Average water intake' : 'Lượng nước trung bình'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.avgDailyWaterMl > 0 ? `${insights.avgDailyWaterMl.toLocaleString('vi-VN')} ml/ngày` : '-'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-stone-500 dark:text-stone-400">{isEn ? 'Workouts completed' : 'Buổi tập thể dục trong tháng'}</dt>
              <dd className="font-semibold text-stone-900 dark:text-stone-100">
                {insights.workoutDaysThisMonth} {isEn ? 'sessions' : 'buổi'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Private Family Kitchen Memories */}
      {user.id && user.id !== 'guest' && (
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-50">
                {isEn ? 'Private Kitchen Memories' : 'Ký Ức Căn Bếp Gia Đình'}
              </h4>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {isEn
                  ? 'Private by default on this account: save family tips, dish photos, or voice stories.'
                  : 'Mặc định riêng tư theo tài khoản: lưu bí quyết gia đình, ảnh món thật hoặc ghi âm lời dặn.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowMemoryForm((prev) => !prev);
                setMemError(null);
              }}
              className="min-h-11 sm:min-h-0 sm:h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold shrink-0"
            >
              {showMemoryForm ? (isEn ? 'Close form' : 'Đóng biểu mẫu') : (isEn ? 'Add memory' : 'Lưu ký ức mới')}
            </button>
          </div>

          {memories === null && (
            <p role="status" className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3">
              {isEn
                ? 'Saved memories could not be read. Existing data was kept untouched.'
                : 'Không đọc được kho ký ức hiện có. Dữ liệu cũ được giữ nguyên, không ghi đè.'}
            </p>
          )}

          {showMemoryForm && memories !== null && (
            <form onSubmit={handleSaveMemory} className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  maxLength={160}
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  aria-label={isEn ? 'Memory title' : 'Tiêu đề ký ức bếp'}
                  placeholder={isEn ? 'e.g. Grandma caramel pork secret' : 'VD: Bí quyết kho thịt của ngoại'}
                  className="h-10 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
                />
                <select
                  value={memRecipeId}
                  onChange={(e) => setMemRecipeId(e.target.value)}
                  aria-label={isEn ? 'Linked recipe (optional)' : 'Gắn món ăn (tùy chọn)'}
                  className="h-10 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
                >
                  <option value="">{isEn ? 'No linked dish' : 'Không gắn món cụ thể'}</option>
                  {recipes.slice(0, 80).map((r) => (
                    <option key={r.id} value={r.id}>
                      {isEn && r.titleEn ? r.titleEn : r.title}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                value={memNote}
                onChange={(e) => setMemNote(e.target.value)}
                aria-label={isEn ? 'Family tip or story' : 'Bí quyết hoặc câu chuyện bếp'}
                placeholder={isEn ? 'Write seasoning secrets, family story, or reminder...' : 'Ghi lại cách nêm, câu chuyện bữa cơm hoặc lời dặn của người thân...'}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="min-h-11 sm:min-h-0 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 font-medium inline-flex items-center cursor-pointer">
                  <span>{memPhoto ? (isEn ? 'Photo attached ✓' : 'Đã chọn ảnh ✓') : (isEn ? 'Photo (<=600KB)' : 'Ảnh món (<=600KB)')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleMediaPick(e.target.files?.[0], 'photo')}
                  />
                </label>
                <label className="min-h-11 sm:min-h-0 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 font-medium inline-flex items-center cursor-pointer">
                  <span>{memAudio ? (isEn ? 'Audio attached ✓' : 'Đã chọn ghi âm ✓') : (isEn ? 'Voice (<=1MB)' : 'Ghi âm (<=1MB)')}</span>
                  <input
                    type="file"
                    accept="audio/webm,audio/mp4,audio/ogg,audio/mpeg,audio/wav"
                    className="sr-only"
                    onChange={(e) => void handleMediaPick(e.target.files?.[0], 'audio')}
                  />
                </label>
                <button
                  type="submit"
                  disabled={readingMediaCount > 0}
                  className="ml-auto min-h-11 sm:min-h-0 sm:h-9 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {readingMediaCount > 0
                    ? isEn ? 'Reading file...' : 'Đang đọc tệp...'
                    : isEn ? 'Save private memory' : 'Lưu ký ức riêng tư'}
                </button>
              </div>
              {memError && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {memError}
                </p>
              )}
            </form>
          )}

          {memories && memories.length > 0 ? (
            <div className="space-y-2.5">
              {memories.map((mem) => {
                const linked = mem.recipeId ? recipeById.get(mem.recipeId) : undefined;
                return (
                  <article
                    key={mem.id}
                    className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h5 className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">{mem.title}</h5>
                          <span className="px-2 py-0.5 rounded-full bg-stone-200 dark:bg-stone-700 text-[10px] font-semibold text-stone-700 dark:text-stone-200">
                            {isEn ? 'Private' : 'Riêng tư'}
                          </span>
                        </div>
                        {linked && (
                          <button
                            type="button"
                            onClick={() => onSelectRecipe?.(linked)}
                            className="text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline mt-0.5"
                          >
                            {isEn && linked.titleEn ? linked.titleEn : linked.title}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMemory(mem.id)}
                        aria-label={isEn ? `Delete memory ${mem.title}` : `Xóa ký ức ${mem.title}`}
                        className="min-h-11 sm:min-h-0 sm:h-8 px-2.5 rounded-lg text-xs text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                      >
                        {isEn ? 'Delete' : 'Xóa'}
                      </button>
                    </div>
                    {mem.note && (
                      <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-line">
                        {mem.note}
                      </p>
                    )}
                    {mem.photo && (
                      <img
                        src={mem.photo}
                        alt={mem.title}
                        className="max-h-48 rounded-xl object-cover border border-stone-200 dark:border-stone-700"
                      />
                    )}
                    {mem.audio && (
                      <audio controls src={mem.audio} className="w-full h-9" />
                    )}
                  </article>
                );
              })}
            </div>
          ) : memories !== null ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? 'No private memories yet. Save your first family cooking story above.'
                : 'Chưa có ký ức bếp nào. Bạn có thể lưu lại bí quyết món nhà mình ở nút bên trên.'}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
};
