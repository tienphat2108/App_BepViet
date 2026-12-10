import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { Language } from '../types';
import { getCloudStatus, subscribeCloudStatus, type CloudStatus } from '../services/cloudSync';
import {
  isRecipeCatalogConfigured,
  fetchWorldDishQueue,
  fetchWorldDishRuns,
  reviewWorldDish,
  catalogErrorMessage,
  recipeSourceUrl,
  type WorldDishStatus,
  type WorldDishRow,
  type WorldDishReview,
  type WorldDishRun,
} from '../services/worldCatalog';

interface WorldDishQueueProps {
  language: Language;
  onPublished: () => Promise<void>;
}

type NumericField = Exclude<keyof WorldDishReview, 'nutritionReference'>;
type ReviewDraft = Record<NumericField | 'nutritionReference', string>;
type RequestError = { cause: unknown };

const PAGE_SIZE = 20;
const NUMBER_FIELDS: {
  key: NumericField;
  vi: string;
  en: string;
  min: number;
  max: number;
  integer: boolean;
}[] = [
  { key: 'calories', vi: 'Năng lượng / khẩu phần (kcal)', en: 'Calories / serving (kcal)', min: 0, max: 5000, integer: false },
  { key: 'protein', vi: 'Đạm / khẩu phần (g)', en: 'Protein / serving (g)', min: 0, max: 1000, integer: false },
  { key: 'carbs', vi: 'Tinh bột / khẩu phần (g)', en: 'Carbs / serving (g)', min: 0, max: 1000, integer: false },
  { key: 'fat', vi: 'Chất béo / khẩu phần (g)', en: 'Fat / serving (g)', min: 0, max: 1000, integer: false },
  { key: 'servings', vi: 'Số khẩu phần', en: 'Servings', min: 1, max: 50, integer: true },
  { key: 'prepTimeMinutes', vi: 'Sơ chế (phút)', en: 'Preparation (minutes)', min: 0, max: 1440, integer: true },
  { key: 'cookTimeMinutes', vi: 'Nấu (phút)', en: 'Cooking (minutes)', min: 0, max: 1440, integer: true },
];

const buttonClass = 'rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600';
const neutralButtonClass = `${buttonClass} bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700`;
const inputClass = 'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:outline-2 focus:outline-amber-500 dark:border-stone-600 dark:bg-stone-950 dark:text-stone-100';

function emptyDraft(): ReviewDraft {
  return { calories: '', protein: '', carbs: '', fat: '', servings: '', prepTimeMinutes: '', cookTimeMinutes: '', nutritionReference: '' };
}

function isCloudAdmin(status: CloudStatus): boolean {
  return status.signedIn && status.role === 'admin';
}

function formatTimestamp(value: string, language: Language): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString(language === 'en' ? 'en-GB' : 'vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export const WorldDishQueue: React.FC<WorldDishQueueProps> = ({ language, onPublished }) => {
  const isEn = language === 'en';
  const id = useId();
  const [cloud, setCloud] = useState(getCloudStatus);
  const cloudRef = useRef(cloud);
  const mounted = useRef(false);
  const generation = useRef(0);
  const sessionGeneration = useRef(0);
  const mutationLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<{ status: WorldDishStatus; offset: number }>({ status: 'pending', offset: 0 });
  const [rows, setRows] = useState<WorldDishRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [runs, setRuns] = useState<WorldDishRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [queueError, setQueueError] = useState<RequestError | null>(null);
  const [runsError, setRunsError] = useState<RequestError | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReviewDraft>(emptyDraft);
  const [qualityConfirmed, setQualityConfirmed] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [saved, setSaved] = useState<'approved' | 'rejected' | null>(null);
  const [publishedError, setPublishedError] = useState<RequestError | null>(null);
  const authorized = isRecipeCatalogConfigured && isCloudAdmin(cloud);

  const resetReview = useCallback(() => {
    setExpandedId(null);
    setDraft(emptyDraft());
    setQualityConfirmed(false);
    setConfirmReject(false);
    setPanelError(null);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeCloudStatus((next) => {
      const previous = cloudRef.current;
      if (previous.signedIn !== next.signedIn || previous.role !== next.role || previous.email !== next.email) {
        // Account changes must invalidate requests before the next render.
        generation.current += 1;
        sessionGeneration.current += 1;
      }
      cloudRef.current = next;
      setCloud(next);
    });
    return () => {
      mounted.current = false;
      generation.current += 1;
      sessionGeneration.current += 1;
      unsubscribe();
    };
  }, []);

  const loadPage = useCallback(async (status: WorldDishStatus, offset: number) => {
    if (!mounted.current || !isRecipeCatalogConfigured || !isCloudAdmin(getCloudStatus())) return;
    const request = ++generation.current;
    setLoading(true);
    setQueueError(null);
    setRunsError(null);
    setRows([]);
    setRuns([]);
    setHasMore(false);
    const [queueResult, runsResult] = await Promise.allSettled([
      fetchWorldDishQueue(status, offset),
      fetchWorldDishRuns(),
    ]);
    if (!mounted.current || request !== generation.current) return;
    if (queueResult.status === 'fulfilled') {
      setRows(queueResult.value.rows);
      setHasMore(queueResult.value.hasMore);
    } else {
      setQueueError({ cause: queueResult.reason });
    }
    if (runsResult.status === 'fulfilled') {
      setRuns(runsResult.value);
    } else {
      setRunsError({ cause: runsResult.reason });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    resetReview();
    setSaved(null);
    setPublishedError(null);
    setView({ status: 'pending', offset: 0 });
    setRows([]);
    setRuns([]);
    setHasMore(false);
    setQueueError(null);
    setRunsError(null);
    if (authorized) void loadPage('pending', 0);
    else setLoading(false);
    return () => { generation.current += 1; };
  }, [authorized, cloud.email, cloud.role, loadPage, resetReview]);

  const changePage = (status: WorldDishStatus, offset: number) => {
    if (mutationLock.current) return;
    resetReview();
    setView({ status, offset });
    void loadPage(status, offset);
  };

  const saveReview = async (row: WorldDishRow, status: 'approved' | 'rejected', review?: WorldDishReview) => {
    if (mutationLock.current || loading || row.status !== 'pending') return;
    if (!isRecipeCatalogConfigured || !isCloudAdmin(getCloudStatus())) {
      setPanelError(isEn ? 'Sign in with a Supabase administrator account to review dishes.' : 'Đăng nhập tài khoản quản trị Supabase để duyệt món');
      return;
    }
    mutationLock.current = true;
    setBusy(true);
    setPanelError(null);
    const session = sessionGeneration.current;
    const isCurrent = () => mounted.current && session === sessionGeneration.current;
    try {
      try {
        await reviewWorldDish(row.source_id, status, review);
      } catch (error) {
        if (isCurrent()) setPanelError(catalogErrorMessage(error, language));
        return;
      }
      if (!isCurrent()) return;
      // A saved review must not become a repeatable action when refreshing fails.
      setSaved(status);
      resetReview();
      setView({ status: 'pending', offset: 0 });
      const reload = loadPage('pending', 0);
      if (status === 'approved') {
        try {
          await onPublished();
          if (isCurrent()) setPublishedError(null);
        } catch (error) {
          if (isCurrent()) setPublishedError({ cause: error });
        }
      }
      await reload;
    } finally {
      mutationLock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const approve = (event: React.FormEvent<HTMLFormElement>, row: WorldDishRow) => {
    event.preventDefault();
    if (mutationLock.current || loading || confirmReject) return;
    const values = {} as Record<NumericField, number>;
    for (const field of NUMBER_FIELDS) {
      const raw = draft[field.key].trim();
      if (raw === '') {
        setPanelError(isEn ? 'Complete every numeric field; no values are assumed.' : 'Điền đầy đủ các ô số; không có giá trị mặc định.');
        return;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < field.min || value > field.max ||
        (field.integer && !Number.isInteger(value)) || (field.key === 'calories' && value <= 0)) {
        setPanelError(`${isEn ? 'Check the range and format: ' : 'Kiểm tra giới hạn và định dạng: '}${isEn ? field.en : field.vi}.`);
        return;
      }
      values[field.key] = value;
    }
    if (values.prepTimeMinutes + values.cookTimeMinutes <= 0) {
      setPanelError(isEn ? 'Total preparation and cooking time must be greater than zero.' : 'Tổng thời gian sơ chế và nấu phải lớn hơn 0.');
      return;
    }
    const nutritionReference = draft.nutritionReference.trim();
    if (!nutritionReference || nutritionReference.length > 1000) {
      setPanelError(isEn ? 'Enter a nonblank nutrition source or calculation reference, up to 1,000 characters.' : 'Nhập nguồn hoặc cách tính dinh dưỡng không chỉ gồm khoảng trắng, tối đa 1.000 ký tự.');
      return;
    }
    if (!qualityConfirmed) {
      setPanelError(isEn ? 'Confirm the quality check before publishing.' : 'Xác nhận đã kiểm tra chất lượng trước khi công khai.');
      return;
    }
    if (!event.currentTarget.reportValidity()) return;
    void saveReview(row, 'approved', { ...values, nutritionReference });
  };

  const retryPublishedRefresh = async () => {
    if (mutationLock.current || !isRecipeCatalogConfigured || !isCloudAdmin(getCloudStatus())) return;
    mutationLock.current = true;
    setBusy(true);
    const session = sessionGeneration.current;
    try {
      await onPublished();
      if (mounted.current && session === sessionGeneration.current) setPublishedError(null);
    } catch (error) {
      if (mounted.current && session === sessionGeneration.current) setPublishedError({ cause: error });
    } finally {
      mutationLock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const statusLabels: Record<WorldDishStatus, string> = {
    pending: isEn ? 'Pending review' : 'Chờ duyệt',
    approved: isEn ? 'Public' : 'Công khai',
    rejected: isEn ? 'Rejected' : 'Đã từ chối',
  };
  const runLabels: Record<WorldDishRun['status'], string> = {
    running: isEn ? 'Running' : 'Đang chạy',
    success: isEn ? 'Success' : 'Thành công',
    error: isEn ? 'Error' : 'Lỗi',
  };
  const lastRun = runs[0];

  return (
    <section aria-label={isEn ? 'Daily new dishes' : 'Món mới hằng ngày'} className="space-y-6 text-stone-800 dark:text-stone-200">
      <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="max-w-3xl space-y-2">
            <h3 className="text-lg font-heading font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              {isEn ? 'Daily new dishes' : 'Món mới hằng ngày'}
            </h3>
            <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-400">
              {isEn
                ? 'Only after the Supabase scheduler is enabled will the server import up to 3 dishes per day without opening the website or rebuilding it. Every imported dish awaits Admin review before publication.'
                : 'Chỉ sau khi bật lịch Supabase, máy chủ mới tự nhập tối đa 3 món/ngày mà không cần mở web hay build lại. Mọi món nhập về đều chờ Admin duyệt trước khi công khai.'}
            </p>
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              {isEn
                ? 'Expected schedule: 06:00 Asia/Ho_Chi_Minh; bounded retries at 06:20 and 06:40. The server controls the daily limit and schedule.'
                : 'Lịch dự kiến: 06:00 Asia/Ho_Chi_Minh; thử lại giới hạn lúc 06:20 và 06:40. Máy chủ quản lý hạn mức và lịch hằng ngày.'}
            </p>
            <p className="text-xs leading-relaxed text-stone-500 dark:text-stone-400">
              {isEn
                ? 'TheMealDB names, ingredients and instructions remain in the original English. The API does not supply nutrition; an administrator must verify and enter it.'
                : 'Tên món, nguyên liệu và hướng dẫn TheMealDB giữ nguyên tiếng Anh gốc. API không cung cấp dinh dưỡng; quản trị viên phải kiểm chứng và nhập bổ sung.'}
            </p>
          </div>
          <button type="button" disabled={!authorized || loading || busy} onClick={() => {
            if (!mutationLock.current) void loadPage(view.status, view.offset);
          }} className={`${neutralButtonClass} shrink-0`}>
            {loading && authorized ? (isEn ? 'Loading…' : 'Đang tải…') : (isEn ? 'Refresh' : 'Làm mới')}
          </button>
        </div>
        <p className="text-xs text-stone-500 dark:text-stone-400">
          {isEn ? 'Refresh only reads the review queue and run history; it never imports dishes.' : 'Làm mới chỉ tải hàng chờ và lịch sử chạy; không nhập món.'}
        </p>

        {!isRecipeCatalogConfigured ? (
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {isEn ? 'Server setup is required. The recipe catalog is not configured; automatic import is not confirmed or enabled by this screen.' : 'Cần thiết lập máy chủ. Danh mục món chưa được cấu hình; màn hình này không xác nhận hay kích hoạt nhập tự động.'}
          </p>
        ) : !authorized ? (
          <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {isEn ? 'Sign in with a Supabase administrator account to review dishes.' : 'Đăng nhập tài khoản quản trị Supabase để duyệt món'}
          </p>
        ) : (
          <div aria-live="polite" className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm dark:border-stone-700 dark:bg-stone-800/50">
            <h4 className="font-bold">{isEn ? 'Last actual run (Vietnam time)' : 'Lượt chạy thực tế gần nhất (giờ Việt Nam)'}</h4>
            {loading ? <p>{isEn ? 'Loading run history…' : 'Đang tải lịch sử chạy…'}</p> : runsError ? (
              <p role="alert" className="text-rose-700 dark:text-rose-300">
                {isEn ? 'Cannot read run history: ' : 'Không tải được lịch sử chạy: '}{catalogErrorMessage(runsError.cause, language)}
              </p>
            ) : lastRun ? (
              <div className="space-y-1">
                <p><time dateTime={lastRun.started_at}>{formatTimestamp(lastRun.started_at, language)}</time> · <strong>{runLabels[lastRun.status]}</strong></p>
                <p>{isEn ? 'Added: ' : 'Đã thêm: '}{lastRun.added_count}</p>
                {lastRun.finished_at && <p>{isEn ? 'Finished: ' : 'Kết thúc: '}<time dateTime={lastRun.finished_at}>{formatTimestamp(lastRun.finished_at, language)}</time></p>}
                {lastRun.error_code && <p className="break-words text-rose-700 dark:text-rose-300">{isEn ? 'Server error code: ' : 'Mã lỗi máy chủ: '}{lastRun.error_code}</p>}
              </div>
            ) : <p>{isEn ? 'No run recorded; check Supabase Cron.' : 'Chưa ghi nhận lượt chạy; kiểm tra Supabase Cron'}</p>}
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Catalog configuration alone does not prove that Cron is active.' : 'Chỉ có cấu hình danh mục không chứng minh Cron đã hoạt động.'}
            </p>
          </div>
        )}

        <details className="rounded-xl border border-stone-200 p-4 text-sm dark:border-stone-700">
          <summary className="cursor-pointer font-bold text-amber-800 dark:text-amber-300">{isEn ? 'Server setup instructions' : 'Hướng dẫn thiết lập máy chủ'}</summary>
          <ol className="mt-3 list-decimal space-y-3 pl-5 leading-relaxed">
            <li>{isEn ? 'Use a TheMealDB production API key and verify your rights to use the recipe text and images.' : 'Dùng khóa API TheMealDB cho môi trường production và xác minh quyền sử dụng nội dung công thức, hình ảnh.'}</li>
            <li>{isEn ? 'Configure the website with ' : 'Cấu hình website với '}<code>VITE_SUPABASE_URL</code> {isEn ? 'and' : 'và'} <code>VITE_SUPABASE_ANON_KEY</code>{isEn ? ', then build and deploy once. New dishes will not require another build.' : ', rồi build và triển khai một lần. Món mới sau đó không cần build lại.'}</li>
            <li>{isEn ? 'After applying ' : 'Sau khi chạy '}<code className="break-all">supabase/schema.sql</code>{isEn ? ' for accounts, apply ' : ' cho tài khoản, chạy '}<code className="break-all">supabase/daily_recipes.sql</code>.</li>
            <li>{isEn ? 'Set the TheMealDB key and the daily-recipes secret as server-only secrets (at least 32 random characters). Never place them in browser code or VITE_* variables.' : 'Đặt khóa TheMealDB và secret lịch món hằng ngày thành secret chỉ trên máy chủ (ít nhất 32 ký tự ngẫu nhiên). Không đưa vào mã trình duyệt hay biến VITE_*.'}</li>
            <li>{isEn ? 'Deploy the function: ' : 'Triển khai hàm: '}<code className="break-all">supabase functions deploy daily-recipes</code>.</li>
            <li>{isEn ? 'Create Vault entries ' : 'Tạo các mục Vault '}<code>bepviet_project_url</code> {isEn ? '(the Supabase project URL) and' : '(URL dự án Supabase) và'} <code>bepviet_daily_recipes_secret</code> {isEn ? '(the same value as the daily-recipes secret above).' : '(cùng giá trị với secret lịch món ở trên).'}</li>
            <li>{isEn ? 'Apply ' : 'Chạy '}<code className="break-all">supabase/schedule_daily_recipes.sql</code>{isEn ? ' to enable the Supabase schedule, then check Cron and actual run records. No secrets need to be entered on this screen.' : ' để bật lịch Supabase, sau đó kiểm tra Cron và bản ghi chạy thực tế. Không nhập secret vào màn hình này.'}</li>
          </ol>
        </details>
      </div>

      {authorized && (
        <div className="space-y-4">
          {saved && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {saved === 'approved'
              ? (isEn ? 'Review saved: the dish is approved and public.' : 'Đã lưu duyệt: món đã được công khai.')
              : (isEn ? 'Review saved: the dish is rejected.' : 'Đã lưu duyệt: món đã bị từ chối.')}
          </p>}
          {publishedError && <div role="alert" className="space-y-3 rounded-xl border border-amber-300 p-4 text-sm dark:border-amber-800">
            <p>{isEn ? 'Approval was saved, but refreshing the public catalog failed. Do not approve again. ' : 'Đã lưu duyệt, nhưng tải lại danh mục công khai thất bại. Không cần duyệt lại. '}{catalogErrorMessage(publishedError.cause, language)}</p>
            <button type="button" disabled={busy || loading} onClick={() => { void retryPublishedRefresh(); }} className={neutralButtonClass}>
              {isEn ? 'Retry public catalog refresh' : 'Tải lại danh mục công khai'}
            </button>
          </div>}
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
            <div role="group" aria-label={isEn ? 'Review status' : 'Trạng thái duyệt'} className="flex flex-wrap gap-2 border-b border-stone-200 p-4 dark:border-stone-800">
              {(['pending', 'approved', 'rejected'] as const).map((status) => (
                <button type="button" key={status} aria-pressed={view.status === status} disabled={busy} onClick={() => changePage(status, 0)}
                  className={`${buttonClass} ${view.status === status ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700'}`}>
                  {statusLabels[status]}
                </button>
              ))}
            </div>
            <div aria-busy={loading || busy}>
              {loading ? <p role="status" className="p-8 text-center text-sm">{isEn ? 'Loading dishes…' : 'Đang tải món…'}</p> : queueError ? (
                <p role="alert" className="p-6 text-sm text-rose-700 dark:text-rose-300">
                  {saved
                    ? (isEn ? 'The review is saved, but the queue could not be refreshed. Use Refresh; do not repeat the review. ' : 'Đã lưu duyệt, nhưng chưa tải lại được hàng chờ. Hãy làm mới; không duyệt lại. ')
                    : (isEn ? 'Cannot load dishes. Use Refresh to retry. ' : 'Không tải được món. Dùng Làm mới để thử lại. ')}
                  {catalogErrorMessage(queueError.cause, language)}
                </p>
              ) : rows.length === 0 ? (
                <p role="status" className="p-8 text-center text-sm text-stone-500 dark:text-stone-400">
                  {isEn ? `No dishes on this page: ${statusLabels[view.status]}.` : `Trang này chưa có món: ${statusLabels[view.status]}.`}
                </p>
              ) : rows.map((row, index) => {
                const expanded = expandedId === row.source_id;
                const panelId = `${id}-dish-${index}`;
                const sourceUrl = row.source_id.length > 0 && !/\D/.test(row.source_id) ? `https://www.themealdb.com/meal/${row.source_id}` : null;
                const originalSource = recipeSourceUrl(row.meal.strSource);
                const imageSource = recipeSourceUrl(row.meal.strImageSource);
                const ingredients = Array.from({ length: 20 }, (_, ingredientIndex) => ({
                  index: ingredientIndex + 1,
                  ingredient: row.meal[`strIngredient${ingredientIndex + 1}`],
                  measure: row.meal[`strMeasure${ingredientIndex + 1}`],
                })).filter((entry) => entry.ingredient?.trim() || entry.measure?.trim());
                return (
                  <article key={row.source_id} className="border-b border-stone-100 p-4 last:border-b-0 dark:border-stone-800 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        {row.meal.strMealThumb ? <img src={row.meal.strMealThumb} alt={row.meal.strMeal} referrerPolicy="no-referrer" loading="lazy" decoding="async" className="h-20 w-20 shrink-0 rounded-2xl object-cover ring-1 ring-stone-200 dark:ring-stone-700" /> : <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-stone-100 p-2 text-center text-xs dark:bg-stone-800">{isEn ? 'No image' : 'Không có ảnh'}</span>}
                        <div className="min-w-0 space-y-1">
                          <h4 className="break-words text-sm font-bold text-stone-900 dark:text-stone-100">{row.meal.strMeal}</h4>
                          <p className="text-xs text-amber-800 dark:text-amber-300">{statusLabels[row.status]}</p>
                          <p className="text-xs text-stone-500 dark:text-stone-400">{isEn ? 'Imported: ' : 'Nhập lúc: '}<time dateTime={row.imported_at}>{formatTimestamp(row.imported_at, language)}</time> (VN)</p>
                          {row.reviewed_at && <p className="text-xs text-stone-500 dark:text-stone-400">{isEn ? 'Reviewed: ' : 'Duyệt lúc: '}<time dateTime={row.reviewed_at}>{formatTimestamp(row.reviewed_at, language)}</time> (VN)</p>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-amber-800 underline underline-offset-4 dark:text-amber-300">{isEn ? 'TheMealDB source' : 'Nguồn TheMealDB'}</a>}
                        <button type="button" disabled={busy || loading} aria-expanded={expanded} aria-controls={panelId} onClick={() => {
                          if (mutationLock.current) return;
                          resetReview();
                          if (!expanded) setExpandedId(row.source_id);
                        }} className={neutralButtonClass}>
                          {expanded ? (isEn ? 'Close' : 'Đóng') : row.status === 'pending' ? (isEn ? 'View & review' : 'Xem & duyệt') : (isEn ? 'View' : 'Xem')}
                        </button>
                      </div>
                    </div>
                    {expanded && <div id={panelId} className="mt-5 space-y-5 border-t border-stone-200 pt-5 dark:border-stone-700">
                      {row.meal.strMealThumb && <img src={row.meal.strMealThumb} alt={row.meal.strMeal} referrerPolicy="no-referrer" loading="lazy" decoding="async" className="max-h-96 w-full rounded-xl bg-stone-50 object-contain dark:bg-stone-800" />}
                      <div>
                        <h5 className="mb-2 text-sm font-bold">{isEn ? 'Original ingredients and measures' : 'Nguyên liệu và định lượng gốc'}</h5>
                        {ingredients.length ? <ul className="space-y-2 text-sm">
                          {ingredients.map((entry) => <li key={entry.index} className="grid grid-cols-2 gap-3 rounded-lg bg-stone-50 px-3 py-2 dark:bg-stone-800/50">
                            <span className="whitespace-pre-wrap break-words">{entry.ingredient}</span>
                            <span className="whitespace-pre-wrap break-words text-stone-600 dark:text-stone-400">{entry.measure}</span>
                          </li>)}
                        </ul> : <p className="text-sm text-stone-500 dark:text-stone-400">{isEn ? 'No ingredients supplied by the source.' : 'Nguồn không cung cấp nguyên liệu.'}</p>}
                      </div>
                      <div>
                        <h5 className="mb-2 text-sm font-bold">{isEn ? 'Full original instructions' : 'Toàn bộ hướng dẫn gốc'}</h5>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{row.meal.strInstructions || (isEn ? 'No instructions supplied by the source.' : 'Nguồn không cung cấp hướng dẫn.')}</p>
                      </div>
                      <div className="space-y-2 rounded-xl bg-stone-50 p-4 text-xs leading-relaxed dark:bg-stone-800/50">
                        <h5 className="font-bold">{isEn ? 'Content and image rights' : 'Quyền sử dụng nội dung và ảnh'}</h5>
                        {originalSource && <a href={originalSource} target="_blank" rel="noopener noreferrer" className="block break-all text-amber-800 underline dark:text-amber-300">{isEn ? 'Original recipe source' : 'Nguồn công thức gốc'}</a>}
                        {imageSource && <a href={imageSource} target="_blank" rel="noopener noreferrer" className="block break-all text-amber-800 underline dark:text-amber-300">{isEn ? 'Original image source' : 'Nguồn ảnh gốc'}</a>}
                        <p>{isEn ? 'Creative Commons flag from API: ' : 'Cờ Creative Commons từ API: '}{row.meal.strCreativeCommonsConfirmed || (isEn ? 'not provided' : 'không cung cấp')}</p>
                        <p>{isEn ? 'An API key or this flag alone does not prove reuse rights. Verify the license or permission for both text and images before publishing.' : 'Khóa API hoặc cờ này không tự chứng minh quyền tái sử dụng. Kiểm tra giấy phép hoặc sự cho phép đối với cả nội dung và ảnh trước khi công khai.'}</p>
                      </div>
                      {row.status === 'pending' ? <form onSubmit={(event) => approve(event, row)} aria-label={isEn ? 'Review for publication' : 'Duyệt để công khai'}>
                        <fieldset disabled={busy || loading} className="min-w-0 space-y-4">
                          <legend className="mb-3 text-sm font-bold">{isEn ? 'Verified nutrition and cooking details' : 'Dinh dưỡng và thông tin nấu đã kiểm chứng'}</legend>
                          <p className="text-xs leading-relaxed text-stone-500 dark:text-stone-400">{isEn ? 'Nutrition is per serving. Enter verified values, including explicit zeroes where appropriate. Preparation plus cooking time must exceed zero.' : 'Dinh dưỡng tính trên mỗi khẩu phần. Nhập số đã kiểm chứng, kể cả số 0 khi phù hợp. Tổng thời gian sơ chế và nấu phải lớn hơn 0.'}</p>
                          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {NUMBER_FIELDS.map((field) => <label key={field.key} className="block text-xs font-semibold">
                              {isEn ? field.en : field.vi}
                              <input type="number" required min={field.min} max={field.max} step={field.integer ? 1 : 'any'} value={draft[field.key]} onChange={(event) => setDraft((previous) => ({ ...previous, [field.key]: event.target.value }))} className={inputClass} />
                              <span className="mt-1 block font-normal text-stone-500 dark:text-stone-400">{field.key === 'calories' ? '> 0 - 5000' : `${field.min} - ${field.max}`}{field.integer ? (isEn ? ' · whole number' : ' · số nguyên') : ''}</span>
                            </label>)}
                          </div>
                          <label className="block text-xs font-semibold">
                            {isEn ? 'Nutrition source / calculation reference' : 'Nguồn dinh dưỡng / tham chiếu cách tính'}
                            <textarea required maxLength={1000} rows={4} value={draft.nutritionReference} onChange={(event) => setDraft((previous) => ({ ...previous, nutritionReference: event.target.value }))} className={inputClass} />
                            <span className="mt-1 block font-normal text-stone-500 dark:text-stone-400">{isEn ? 'Cite a verifiable source or calculation method, up to 1,000 characters.' : 'Ghi nguồn hoặc phương pháp tính có thể kiểm chứng, tối đa 1.000 ký tự.'}</span>
                          </label>
                          <label className="flex items-start gap-3 text-sm">
                            <input type="checkbox" required checked={qualityConfirmed} onChange={(event) => setQualityConfirmed(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-amber-700" />
                            <span>{isEn ? 'I checked the ingredients, instructions, nutrition source and permission to reuse the text and images.' : 'Đã kiểm tra nguyên liệu, hướng dẫn, nguồn dinh dưỡng và quyền sử dụng nội dung, hình ảnh'}</span>
                          </label>
                          {panelError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{panelError}</p>}
                          <div className="flex flex-wrap gap-3">
                            <button type="submit" disabled={busy || loading || confirmReject} className={`${buttonClass} bg-amber-700 text-white hover:bg-amber-800`}>
                              {busy ? (isEn ? 'Saving…' : 'Đang lưu…') : (isEn ? 'Approve & publish' : 'Duyệt & công khai')}
                            </button>
                            {!confirmReject && <button type="button" disabled={busy || loading} onClick={() => setConfirmReject(true)} className={`${buttonClass} bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70`}>
                              {isEn ? 'Reject' : 'Từ chối'}
                            </button>}
                          </div>
                          {confirmReject && <div className="space-y-3 rounded-xl border border-rose-200 p-4 dark:border-rose-900">
                            <p className="text-sm">{isEn ? 'Reject this dish? It will not be published.' : 'Từ chối món này? Món sẽ không được công khai.'}</p>
                            <div className="flex flex-wrap gap-3">
                              <button type="button" disabled={busy || loading} onClick={() => { void saveReview(row, 'rejected'); }} className={`${buttonClass} bg-rose-700 text-white hover:bg-rose-800`}>{isEn ? 'Confirm rejection' : 'Xác nhận từ chối'}</button>
                              <button type="button" disabled={busy || loading} onClick={() => setConfirmReject(false)} className={neutralButtonClass}>{isEn ? 'Cancel' : 'Hủy'}</button>
                            </div>
                          </div>}
                        </fieldset>
                      </form> : row.review && <div className="space-y-3 rounded-xl bg-stone-50 p-4 dark:bg-stone-800/50">
                        <h5 className="text-sm font-bold">{isEn ? 'Saved review' : 'Thông tin duyệt đã lưu'}</h5>
                        <dl className="grid gap-3 text-sm sm:grid-cols-2">
                          {NUMBER_FIELDS.map((field) => <div key={field.key}><dt className="text-stone-500 dark:text-stone-400">{isEn ? field.en : field.vi}</dt><dd className="font-semibold">{row.review?.[field.key]}</dd></div>)}
                        </dl>
                        <p className="text-sm font-semibold">{isEn ? 'Nutrition reference' : 'Tham chiếu dinh dưỡng'}</p>
                        <p className="whitespace-pre-wrap break-words text-sm">{row.review.nutritionReference}</p>
                      </div>}
                    </div>}
                  </article>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 p-4 dark:border-stone-800">
              <span className="text-xs text-stone-500 dark:text-stone-400">{isEn ? 'Page ' : 'Trang '}{view.offset / PAGE_SIZE + 1} · {isEn ? '20 dishes / page' : '20 món / trang'}</span>
              <div className="flex gap-2">
                <button type="button" disabled={busy || loading || view.offset === 0} onClick={() => changePage(view.status, Math.max(0, view.offset - PAGE_SIZE))} className={neutralButtonClass}>{isEn ? 'Previous' : 'Trước'}</button>
                <button type="button" disabled={busy || loading || !hasMore || !!queueError} onClick={() => changePage(view.status, view.offset + PAGE_SIZE)} className={neutralButtonClass}>{isEn ? 'Next' : 'Sau'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
