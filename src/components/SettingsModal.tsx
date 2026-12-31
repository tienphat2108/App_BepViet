import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Sun,
  Moon,
  Monitor,
  Volume2,
  VolumeX,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import type { AppPreferences, FontScale, Language, NotificationCategory, Recipe, ReminderSettings, ThemeMode, User } from '../types';
import { getTranslation } from '../utils/i18n';
import { useModalA11y } from '../hooks/useModalA11y';
import { DEFAULT_PREFERENCES, FONT_SCALE_PX } from '../services/preferences';
import { playSound, setSoundEnabled } from '../services/sound';
import { notify, notificationPermission, requestNotificationPermission } from '../services/notifications';
import {
  getWebPushStatus,
  sendTestPushNotification,
  subscribeWebPush,
  syncWebPushPreferences,
  unsubscribeWebPush,
  type WebPushStatus,
} from '../services/webPush';
import {
  clearWaterReminderSchedule,
  ensureWaterReminderSchedule,
  formatNextWaterReminder,
  getNextWaterReminderAt,
  scheduleNextWaterReminder,
} from '../services/waterReminder';
import {
  applyBackup,
  downloadBackup,
  formatBytes,
  getStorageUsage,
  prefetchRecipeImages,
  readBackup,
  resetScope,
  restoreSnapshot,
  RESET_SCOPES,
  type PrefetchProgress,
  type ResetScope,
  type Snapshot,
} from '../services/dataManager';
import { AccountSettingsSection } from './AccountSettingsSection';
import { CloudSyncCard } from './CloudSyncCard';
import { clearOfflineRecipeImages, measureOfflineRecipeImages, requestOfflineStoragePersistence } from '../services/offlineDownloads';

export type SettingsSectionId = 'account' | 'display' | 'cooking' | 'notifications' | 'data';

interface SettingsModalProps {
  onClose: () => void;
  user: User;
  authed: boolean;
  onUpdateUser: (next: User) => void;
  initialSection?: SettingsSectionId;
  reminders: ReminderSettings;
  onUpdateReminders: (updated: ReminderSettings) => void;
  language: Language;
  onUpdateLanguage: (lang: Language) => void;
  theme: ThemeMode;
  onUpdateTheme: (theme: ThemeMode) => void;
  prefs: AppPreferences;
  onUpdatePrefs: React.Dispatch<React.SetStateAction<AppPreferences>>;
  recipes: Recipe[];
  downloadedCount: number;
  missingImageCount: number;
  canDownloadOffline: boolean;
  onMarkDownloaded: (ids: string[]) => void;
  onOfflineImagesChanged: () => void;
  onOpenAuth: () => void;
  onOpenPrivacy: () => void;
  onDataReset?: (scope: ResetScope) => void;
}

const SECTIONS: { id: SettingsSectionId; vi: string; en: string }[] = [
  { id: 'account', vi: 'Tài khoản', en: 'Account' },
  { id: 'display', vi: 'Hiển thị', en: 'Display' },
  { id: 'cooking', vi: 'Nấu ăn', en: 'Cooking' },
  { id: 'notifications', vi: 'Thông báo', en: 'Notifications' },
  { id: 'data', vi: 'Dữ liệu', en: 'Data' },
];

const FONT_OPTIONS: { id: FontScale; vi: string; en: string }[] = [
  { id: 'sm', vi: 'Nhỏ', en: 'Small' },
  { id: 'md', vi: 'Vừa', en: 'Medium' },
  { id: 'lg', vi: 'Lớn', en: 'Large' },
  { id: 'xl', vi: 'Rất lớn', en: 'X-Large' },
];

const CATEGORY_META: { id: NotificationCategory; vi: string; en: string; descVi: string; descEn: string }[] = [
  {
    id: 'cooking',
    vi: 'Nấu Ăn & Dinh Dưỡng',
    en: 'Cooking & Nutrition',
    descVi: 'Nhắc giờ nấu ba bữa sáng, trưa, tối trong ngày.',
    descEn: 'Meal-time reminders for breakfast, lunch, and dinner.',
  },
  {
    id: 'water',
    vi: 'Nhắc uống nước mỗi 2 giờ',
    en: 'Water reminder every 2 hours',
    descVi: 'Hoạt động độc lập: cứ đúng 2 tiếng gửi một thông báo nhắc bạn uống nước.',
    descEn: 'Runs independently: sends a hydration reminder every 2 hours.',
  },
  {
    id: 'community',
    vi: 'Tương Tác Cộng Đồng',
    en: 'Community Activity',
    descVi: 'Báo khi món bạn gửi được duyệt hoặc bị từ chối.',
    descEn: 'Alerts when your submitted dish is approved or rejected.',
  },
  {
    id: 'news',
    vi: 'Tin tức & Cập nhật',
    en: 'News & Updates',
    descVi: 'Báo khi dữ liệu món ăn hoặc thực phẩm mới được đồng bộ.',
    descEn: 'Alerts when recipe or food data finishes syncing.',
  },
];

const SAMPLE_NOTICES: Record<NotificationCategory, { titleVi: string; titleEn: string; bodyVi: string; bodyEn: string }> = {
  cooking: {
    titleVi: 'Đến giờ vào bếp rồi!',
    titleEn: 'Time to cook!',
    bodyVi: 'Đây là thông báo thử nhóm Nấu Ăn & Dinh Dưỡng.',
    bodyEn: 'This is a test notice for Cooking & Nutrition.',
  },
  water: {
    titleVi: 'Đến giờ uống nước rồi!',
    titleEn: 'Time to drink water!',
    bodyVi: 'Uống khoảng 250 ml nước để giữ cơ thể tỉnh táo và đủ nước nhé.',
    bodyEn: 'Have about 250 ml of water to stay hydrated and refreshed.',
  },
  community: {
    titleVi: 'Món của bạn đã được duyệt',
    titleEn: 'Your dish was approved',
    bodyVi: 'Đây là thông báo thử nhóm Tương Tác Cộng Đồng.',
    bodyEn: 'This is a test notice for Community Activity.',
  },
  news: {
    titleVi: 'Dữ liệu mới đã sẵn sàng',
    titleEn: 'New data is ready',
    bodyVi: 'Đây là thông báo thử nhóm Tin tức & Cập nhật.',
    bodyEn: 'This is a test notice for News & Updates.',
  },
};

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
        checked ? 'bg-amber-500' : 'bg-stone-300 dark:bg-stone-600'
      }`}
    >
      <span
        className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function Row({
  title,
  desc,
  checked,
  onChange,
  children,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{title}</p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug mt-0.5">{desc}</p>
        </div>
        <Switch checked={checked} onChange={onChange} label={title} />
      </div>
      {checked && children ? <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-700/70">{children}</div> : null}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: React.ReactNode; title?: string }[];
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-1 p-1 bg-stone-100 dark:bg-stone-800 rounded-xl" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          title={option.title}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`min-h-10 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
            value === option.id
              ? 'bg-white dark:bg-stone-600 text-stone-900 dark:text-white shadow-xs'
              : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1.5">{children}</p>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  user,
  authed,
  onUpdateUser,
  initialSection,
  reminders,
  onUpdateReminders,
  language,
  onUpdateLanguage,
  theme,
  onUpdateTheme,
  prefs,
  onUpdatePrefs,
  recipes,
  downloadedCount,
  missingImageCount,
  canDownloadOffline,
  onMarkDownloaded,
  onOfflineImagesChanged,
  onOpenAuth,
  onOpenPrivacy,
  onDataReset,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const [section, setSection] = useState<SettingsSectionId>(initialSection ?? (authed ? 'account' : 'display'));
  const [draftFontScale, setDraftFontScale] = useState<FontScale>(prefs.fontScale);
  const [fontScaleSaved, setFontScaleSaved] = useState(false);
  const [permission, setPermission] = useState(notificationPermission());
  const [pushStatus, setPushStatus] = useState<WebPushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, boolean>>({});
  const [nextWaterAt, setNextWaterAt] = useState<number | null>(() =>
    prefs.notifications.water ? ensureWaterReminderSchedule() : getNextWaterReminderAt(),
  );
  const [clockTick, setClockTick] = useState(0);
  const [usageTick, setUsageTick] = useState(0);
  const [imageCacheTick, setImageCacheTick] = useState(0);
  const [imageUsage, setImageUsage] = useState({ entries: 0, bytes: 0, unknown: 0 });
  const [estimate, setEstimate] = useState<StorageEstimate>();
  const [prefetch, setPrefetch] = useState<PrefetchProgress | null>(null);
  const [prefetchDone, setPrefetchDone] = useState<{ ok: number; failed: number } | null>(null);
  const [confirmClearImages, setConfirmClearImages] = useState(false);
  const [clearingImages, setClearingImages] = useState(false);
  const [clearImagesStatus, setClearImagesStatus] = useState<'ok' | 'error' | null>(null);
  const [confirmReset, setConfirmReset] = useState<ResetScope | null>(null);
  const [resetError, setResetError] = useState('');
  const [resetDone, setResetDone] = useState<{ scope: ResetScope; keys: number; snapshot: Snapshot } | null>(null);
  useEffect(() => {
    if (!resetDone) return;
    const invalidateUndo = ({ key }: StorageEvent) => {
      if (key !== null && !Object.hasOwn(resetDone.snapshot, key)) return;
      setResetDone(null);
      setResetError(isEn ? 'Data changed in another tab. Undo is no longer available.' : 'Dữ liệu đã thay đổi ở tab khác. Không thể hoàn tác để tránh ghi đè.');
    };
    window.addEventListener('storage', invalidateUndo);
    return () => window.removeEventListener('storage', invalidateUndo);
  }, [resetDone, isEn]);
  const [pendingImport, setPendingImport] = useState<{ name: string; keys: number; bundle: Awaited<ReturnType<typeof readBackup>> } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importDone, setImportDone] = useState<number | null>(null);
  const [exportInfo, setExportInfo] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useModalA11y(true, onClose);

  useEffect(() => {
    setPrefetch(null);
    setPrefetchDone(null);
    setConfirmClearImages(false);
    setClearImagesStatus(null);
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [authed, user.id, user.email]);

  useEffect(() => {
    setDraftFontScale(prefs.fontScale);
  }, [prefs.fontScale]);

  useEffect(() => {
    if (!fontScaleSaved) return;
    const id = window.setTimeout(() => setFontScaleSaved(false), 2400);
    return () => window.clearTimeout(id);
  }, [fontScaleSaved]);

  const usage = useMemo(() => getStorageUsage(), [usageTick]);
  const maxGroup = Math.max(1, ...usage.groups.map((group) => group.bytes));

  useEffect(() => {
    if (section !== 'data') return;
    let active = true;
    void navigator.storage?.estimate?.().then(result => {
      if (active) setEstimate(result);
    }).catch(() => { if (active) setEstimate(undefined); });
    if (canDownloadOffline) void measureOfflineRecipeImages().then((result) => {
      if (active) setImageUsage(result);
    });
    return () => { active = false; };
  }, [imageCacheTick, section, canDownloadOffline, usageTick]);

  useEffect(() => {
    if (!prefs.notifications.water) {
      setNextWaterAt(null);
      return;
    }
    setNextWaterAt(ensureWaterReminderSchedule());
    const id = window.setInterval(() => {
      setNextWaterAt(getNextWaterReminderAt());
      setClockTick((tick) => tick + 1);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [prefs.notifications.water]);

  useEffect(() => {
    if (section !== 'notifications') return;
    let active = true;
    void getWebPushStatus().then((st) => {
      if (active) {
        setPushStatus(st);
        setPermission(st.permission);
      }
    });
    return () => { active = false; };
  }, [section]);

  useEffect(() => {
    if (!pushStatus?.subscribed) return;
    void syncWebPushPreferences({
      topics: prefs.notifications,
      quietHours: prefs.quietHours,
      reminders,
      language,
    });
  }, [pushStatus?.subscribed, prefs.notifications, prefs.quietHours, reminders, language]);

  const handleToggleWebPush = async () => {
    setPushBusy(true);
    setPushNotice(null);
    try {
      if (pushStatus?.subscribed) {
        const next = await unsubscribeWebPush();
        setPushStatus(next);
        setPushNotice(isEn ? 'Background push notifications disabled.' : 'Đã tắt thông báo đẩy nền trên thiết bị này.');
      } else {
        const result = await subscribeWebPush({
          topics: prefs.notifications,
          quietHours: prefs.quietHours,
          reminders,
          language,
        });
        setPushStatus(result.status);
        setPermission(result.status.permission);
        if (result.ok) {
          setPushNotice(
            result.status.syncedToCloud
              ? isEn
                ? 'Background push enabled and synced to your account.'
                : 'Đã bật thông báo đẩy nền và đồng bộ với tài khoản Supabase.'
              : isEn
                ? 'Background push enabled on this device.'
                : 'Đã bật thông báo đẩy nền trên thiết bị này.',
          );
        } else if (result.reason === 'denied') {
          setPushNotice(isEn ? 'Browser blocked notification permission.' : 'Trình duyệt đang chặn quyền thông báo. Hãy mở lại trong cài đặt trang web.');
        } else if (result.reason === 'missing-vapid') {
          setPushNotice(
            isEn
              ? 'Server VAPID public key (VITE_WEB_PUSH_PUBLIC_KEY) is not configured yet. In-app reminders still work.'
              : 'Chưa cấu hình khóa công khai VAPID (VITE_WEB_PUSH_PUBLIC_KEY) trên bản triển khai. Nhắc lịch trong app vẫn hoạt động bình thường.',
          );
        } else if (result.reason === 'no-sw') {
          setPushNotice(
            isEn
              ? 'Service Worker is only active in production PWA builds.'
              : 'Service Worker chỉ hoạt động trên bản dựng PWA chính thức (production/HTTPS).',
          );
        } else {
          setPushNotice(isEn ? 'Could not enable push notifications right now.' : 'Không thể bật thông báo đẩy lúc này. Vui lòng thử lại sau.');
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const patch = (partial: Partial<AppPreferences>) => onUpdatePrefs((prev) => ({ ...prev, ...partial }));

  const setCategory = (category: NotificationCategory, value: boolean) => {
    onUpdatePrefs((prev) => ({ ...prev, notifications: { ...prev.notifications, [category]: value } }));
    if (category === 'cooking') onUpdateReminders({ ...reminders, enabled: value });
    if (category === 'water') {
      if (value) {
        setNextWaterAt(scheduleNextWaterReminder());
        playSound('success');
      } else {
        clearWaterReminderSchedule();
        setNextWaterAt(null);
      }
    }
  };

  const sendTest = (category: NotificationCategory) => {
    const delivered = notify(category, SAMPLE_NOTICES[category], true);
    setTestResult((prev) => ({ ...prev, [category]: delivered }));
    if (delivered) playSound('success');
    window.setTimeout(() => setTestResult((prev) => ({ ...prev, [category]: false })), 2600);
  };

  const effectiveUserId = authed ? user.id : 'guest';

  const handleExport = () => {
    setImportError(null);
    let info;
    try {
      info = downloadBackup(language, effectiveUserId);
    } catch {
      setExportInfo(null);
      setImportError(isEn ? 'Backup failed. Check your saved data.' : 'Không thể sao lưu. Hãy kiểm tra dữ liệu đã lưu.');
      return;
    }
    setExportInfo(
      isEn
        ? `Saved ${info.filename} · ${info.keys} items · ${formatBytes(info.bytes, language)}`
        : `Đã lưu ${info.filename} · ${info.keys} mục · ${formatBytes(info.bytes, language)}`,
    );
    playSound('success');
    setUsageTick((tick) => tick + 1);
  };

  const handlePickFile = () => {
    setImportError(null);
    fileRef.current?.click();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setPendingImport(null);
    setImportError(null);
    setImportDone(null);
    try {
      const bundle = await readBackup(file, effectiveUserId);
      setPendingImport({ name: file.name, keys: Object.keys(bundle.data).length, bundle });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'invalid';
      setImportError(
        code === 'invalid-key-or-profile'
          ? (isEn ? 'Invalid data or a different profile. Check the file and account.' : 'Dữ liệu không hợp lệ hoặc khác hồ sơ. Hãy kiểm tra tệp và tài khoản.')
          : isEn
          ? `Cannot read this file (${code}). Choose a backup file exported from Bếp Việt.`
          : `Không đọc được tệp (${code}). Hãy chọn tệp sao lưu được xuất từ Bếp Việt.`,
      );
    }
  };

  const storageFailure = (error: unknown) => {
    if (error instanceof Error && error.message === 'rollback-incomplete') {
      return isEn ? 'Recovery was incomplete. Check your data before retrying.' : 'Không thể khôi phục đầy đủ. Hãy kiểm tra dữ liệu trước khi thử lại.';
    }
    return isEn ? 'Changes could not be saved. Check the data, storage space and permissions.' : 'Không lưu được thay đổi. Hãy kiểm tra dữ liệu, dung lượng và quyền lưu trữ.';
  };

  const handleApplyImport = async () => {
    if (!pendingImport) return;
    try {
      const result = await applyBackup(pendingImport.bundle, effectiveUserId);
      setResetDone(null);
      setResetError('');
      setImportDone(result.keys);
      setPendingImport(null);
      playSound('complete');
      setUsageTick((tick) => tick + 1);
    } catch (error) {
      setImportError(storageFailure(error));
      setPendingImport(null);
    }
  };

  const handleReset = (scope: ResetScope) => {
    let result;
    try {
      result = resetScope(scope, effectiveUserId);
    } catch (error) {
      setResetError(storageFailure(error));
      return;
    }
    setResetError('');
    setResetDone({ scope, keys: result.keys.length, snapshot: result.snapshot });
    setConfirmReset(null);
    playSound('warn');
    setUsageTick((tick) => tick + 1);
    onDataReset?.(scope);
  };

  const handleUndoReset = () => {
    if (!resetDone) return;
    try {
      restoreSnapshot(resetDone.snapshot);
    } catch (error) {
      setResetError(storageFailure(error));
      return;
    }
    setResetDone(null);
    playSound('success');
    window.location.reload();
  };

  const startPrefetch = async () => {
    requestOfflineStoragePersistence();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setClearImagesStatus(null);
    setConfirmClearImages(false);
    setPrefetchDone(null);
    const result = await prefetchRecipeImages(recipes, setPrefetch, controller.signal);
    if (abortRef.current !== controller) return;
    abortRef.current = null;
    setPrefetch(null);
    if (!controller.signal.aborted) {
      setPrefetchDone({ ok: result.ok, failed: result.failed });
      if (result.ids.length) onMarkDownloaded(result.ids);
      playSound(result.failed ? 'warn' : 'complete');
      notify('news', {
        titleVi: result.failed ? 'Một số ảnh chưa được lưu' : 'Đã lưu ảnh ngoại tuyến',
        titleEn: result.failed ? 'Some images were not saved' : 'Offline photos ready',
        bodyVi: `Đã lưu ${result.ok} ảnh món ăn trên máy.${result.failed ? ` Còn ${result.failed} ảnh chưa lưu.` : ''}`,
        bodyEn: `${result.ok} recipe images cached on this device.${result.failed ? ` ${result.failed} unavailable.` : ''}`,
        tone: result.failed ? 'warning' : 'success',
      });
    }
    setUsageTick((tick) => tick + 1);
    setImageCacheTick((tick) => tick + 1);
    onOfflineImagesChanged();
  };

  const handleClearOfflineImages = async () => {
    setClearingImages(true);
    const deleted = await clearOfflineRecipeImages();
    setClearingImages(false);
    setPrefetchDone(null);
    setConfirmClearImages(false);
    setClearImagesStatus(deleted ? 'ok' : 'error');
    setImageCacheTick((tick) => tick + 1);
    setUsageTick((tick) => tick + 1);
    onOfflineImagesChanged();
  };

  const themeOptions = [
    { id: 'light' as ThemeMode, label: (<><Sun className="w-3.5 h-3.5 text-amber-500" /><span>{t.themeLight}</span></>) },
    { id: 'dark' as ThemeMode, label: (<><Moon className="w-3.5 h-3.5 text-indigo-400" /><span>{t.themeDark}</span></>) },
    { id: 'system' as ThemeMode, label: (<><Monitor className="w-3.5 h-3.5 text-stone-500" /><span>{isEn ? 'System' : 'Hệ thống'}</span></>) },
  ];

  const resolvedDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const hasFontScaleChange = draftFontScale !== prefs.fontScale;
  const activeFontMeta = FONT_OPTIONS.find((item) => item.id === prefs.fontScale) ?? FONT_OPTIONS[1];
  const activeFontLabel = isEn ? activeFontMeta.en : activeFontMeta.vi;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.settings}
        className="bg-white dark:bg-stone-900 w-full max-w-2xl max-h-[92dvh] rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-heading font-semibold text-lg text-stone-900 dark:text-stone-100 truncate">{t.settings}</h2>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
              {isEn ? 'Changes apply instantly and stay on this device.' : 'Thay đổi áp dụng ngay và lưu trên thiết bị này.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !prefs.sound;
                patch({ sound: next });
                setSoundEnabled(next);
                if (next) playSound('success');
              }}
              aria-pressed={prefs.sound}
              aria-label={isEn ? (prefs.sound ? 'Mute all sounds' : 'Unmute sounds') : prefs.sound ? 'Tắt toàn bộ âm thanh' : 'Bật âm thanh'}
              title={isEn ? (prefs.sound ? 'Mute all sounds' : 'Unmute sounds') : prefs.sound ? 'Tắt toàn bộ âm thanh' : 'Bật âm thanh'}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                prefs.sound
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-400'
              }`}
            >
              {prefs.sound ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
            <button
              onClick={onClose}
              aria-label={isEn ? 'Close settings' : 'Đóng cài đặt'}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-5 pt-2.5 border-b border-stone-200 dark:border-stone-800 shrink-0">
          <div className="flex overflow-x-auto sm:flex-wrap gap-1.5 pb-2.5 custom-scrollbar" role="tablist" aria-label={isEn ? 'Settings sections' : 'Các nhóm cài đặt'}>
            {SECTIONS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(item.id)}
                  className={`shrink-0 min-h-11 sm:min-h-9 px-3.5 rounded-xl text-xs font-bold flex items-center transition-colors ${
                    active
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {isEn ? item.en : item.vi}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 custom-scrollbar">
          {section === 'account' && (
            <AccountSettingsSection
              user={user}
              authed={authed}
              language={language}
              prefs={prefs}
              onUpdateUser={onUpdateUser}
              onUpdatePrefs={onUpdatePrefs}
              onOpenAuth={onOpenAuth}
            />
          )}

          {section === 'display' && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel>{isEn ? 'Display mode' : 'Chế độ hiển thị'}</FieldLabel>
                  <Segmented value={theme} options={themeOptions} onChange={onUpdateTheme} label={isEn ? 'Display mode' : 'Chế độ hiển thị'} />
                  {theme === 'system' && (
                    <p className="mt-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn ? `Following the system: ${resolvedDark ? 'Dark' : 'Light'}` : `Đang theo hệ thống: ${resolvedDark ? 'Tối' : 'Sáng'}`}
                    </p>
                  )}
                </div>
                <div>
                  <FieldLabel>{t.languageLabel}</FieldLabel>
                  <Segmented
                    value={language}
                    options={[
                      { id: 'vi' as Language, label: <span>Tiếng Việt</span> },
                      { id: 'en' as Language, label: <span>English</span> },
                    ]}
                    onChange={onUpdateLanguage}
                    label={t.languageLabel}
                  />
                </div>
              </div>

              <div>
                <FieldLabel>{isEn ? 'Text size' : 'Cỡ chữ'}</FieldLabel>
                <Segmented
                  value={draftFontScale}
                  options={FONT_OPTIONS.map((option) => ({
                    id: option.id,
                    title: `${FONT_SCALE_PX[option.id]}px`,
                    label: (
                      <span style={{ fontSize: `${11 + FONT_OPTIONS.indexOf(option) * 1.5}px` }}>
                        {isEn ? option.en : option.vi}
                      </span>
                    ),
                  }))}
                  onChange={(nextScale) => {
                    setDraftFontScale(nextScale);
                    setFontScaleSaved(false);
                  }}
                  label={isEn ? 'Text size' : 'Cỡ chữ'}
                />
                <div className="mt-2 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 overflow-hidden">
                  <p
                    style={{ fontSize: `${FONT_SCALE_PX[draftFontScale]}px` }}
                    className="px-3 py-2.5 text-stone-700 dark:text-stone-200 font-semibold leading-snug transition-[font-size] duration-150"
                  >
                    {isEn ? 'Preview: a warm family meal - 450 kcal per serving.' : 'Xem trước: mâm cơm nhà ấm bụng - 450 kcal mỗi phần.'}
                  </p>
                  <div className="px-3 py-2 border-t border-stone-200/80 dark:border-stone-700/80 flex flex-wrap items-center justify-between gap-2 bg-white/60 dark:bg-stone-900/40">
                    <span
                      role="status"
                      aria-live="polite"
                      className={`text-[11px] font-semibold ${
                        fontScaleSaved
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : hasFontScaleChange
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-stone-500 dark:text-stone-400'
                      }`}
                    >
                      {fontScaleSaved
                        ? isEn ? 'Text size saved and applied.' : 'Đã lưu và áp dụng cỡ chữ mới.'
                        : hasFontScaleChange
                          ? isEn ? 'Preview only - click Save to apply everywhere.' : 'Chỉ đang xem trước - bấm Lưu để áp dụng toàn hệ thống.'
                          : isEn ? `Active: ${activeFontLabel}` : `Đang dùng: ${activeFontLabel}`}
                    </span>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        disabled={!hasFontScaleChange}
                        onClick={() => {
                          setDraftFontScale(prefs.fontScale);
                          setFontScaleSaved(false);
                          playSound('tap');
                        }}
                        className="min-h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isEn ? 'Cancel' : 'Hủy'}
                      </button>
                      <button
                        type="button"
                        disabled={!hasFontScaleChange}
                        onClick={() => {
                          patch({ fontScale: draftFontScale });
                          setFontScaleSaved(true);
                          playSound('success');
                        }}
                        className="min-h-8 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isEn ? 'Save' : 'Lưu'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <Row
                title={isEn ? 'High contrast' : 'Tương phản cao'}
                desc={isEn ? 'Darken secondary text and borders for reading from across the kitchen.' : 'Chữ phụ và viền đậm hơn để nhìn rõ khi đứng xa bếp.'}
                checked={prefs.contrast === 'high'}
                onChange={(value) => patch({ contrast: value ? 'high' : 'normal' })}
              />

              <Row
                title={isEn ? 'Reduce motion' : 'Giảm chuyển động'}
                desc={isEn ? 'Turn off confetti and animations; scrolling jumps instantly.' : 'Tắt confetti và hiệu ứng chuyển động; cuộn nhảy tức thì.'}
                checked={prefs.reduceMotion}
                onChange={(reduceMotion) => patch({ reduceMotion })}
              />

              <Row
                title={isEn ? 'Feedback sounds' : 'Âm phản hồi'}
                desc={isEn ? 'A short chime when you log food, check in a workout, or a timer ends.' : 'Chuông ngắn khi ghi món ăn, điểm danh tập hoặc hết giờ nấu.'}
                checked={prefs.sound}
                onChange={(sound) => {
                  patch({ sound });
                  setSoundEnabled(sound);
                  if (sound) playSound('success');
                }}
              >
                <button
                  type="button"
                  onClick={() => playSound('complete')}
                  className="min-h-10 px-3 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 text-xs font-bold text-stone-700 dark:text-stone-100 transition-colors"
                >
                  {isEn ? 'Play a sample chime' : 'Nghe thử chuông mẫu'}
                </button>
              </Row>

              <button
                type="button"
                onClick={() => {
                  onUpdatePrefs(DEFAULT_PREFERENCES);
                  setDraftFontScale(DEFAULT_PREFERENCES.fontScale);
                  setFontScaleSaved(false);
                  setSoundEnabled(DEFAULT_PREFERENCES.sound);
                  playSound('tap');
                }}
                className="min-h-10 px-3 rounded-xl text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                {isEn ? 'Reset all preferences to defaults' : 'Đưa mọi cài đặt về mặc định'}
              </button>
            </>
          )}

          {section === 'cooking' && (
            <>
              <div>
                <FieldLabel>{isEn ? 'Default portion when logging calories' : 'Khẩu phần mặc định khi ghi calo'}</FieldLabel>
                <Segmented
                  value={prefs.portionPreset}
                  options={[
                    { id: 'auto' as const, label: <span>{isEn ? 'By dish' : 'Theo món'}</span> },
                    { id: '100' as const, label: <span>100 g</span> },
                    { id: '150' as const, label: <span>150 g</span> },
                    { id: '200' as const, label: <span>200 g</span> },
                  ]}
                  onChange={(portionPreset) => patch({ portionPreset })}
                  label={isEn ? 'Default portion' : 'Khẩu phần mặc định'}
                />
                <p className="mt-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                  {isEn
                    ? 'Applies to gram-based foods in the Calorie Log; recipes still use servings.'
                    : 'Áp dụng cho món tính theo gram trong Nhật Ký Calo; món trong app vẫn tính theo phần.'}
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{isEn ? 'Over-target warning' : 'Cảnh báo vượt mục tiêu calo'}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn ? 'Warn me once the day reaches this share of my target.' : 'Báo cho tôi khi ngày chạm mức này của mục tiêu.'}
                    </p>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 text-sm font-black tabular-nums">
                    {prefs.calorieWarnPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={130}
                  step={5}
                  value={prefs.calorieWarnPercent}
                  onChange={(event) => patch({ calorieWarnPercent: Number(event.target.value) })}
                  aria-label={isEn ? 'Warning threshold percent' : 'Ngưỡng cảnh báo phần trăm'}
                  className="mt-3 w-full accent-rose-500 h-6"
                />
                <div className="flex justify-between text-[10px] font-bold text-stone-400 tabular-nums">
                  <span>70%</span>
                  <span>100%</span>
                  <span>130%</span>
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{isEn ? 'Default servings per recipe' : 'Số người ăn mặc định'}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn ? 'Recipe details and cooking mode open at this many servings.' : 'Chi tiết món và chế độ nấu mở sẵn ở mức khẩu phần này.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={isEn ? 'Fewer servings' : 'Giảm khẩu phần'}
                      onClick={() => onUpdatePrefs((prev) => ({ ...prev, defaultServings: Math.max(1, prev.defaultServings - 1) }))}
                      className="w-10 h-10 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-100 font-black transition-colors"
                    >
                      −
                    </button>
                    <span className="w-10 text-center text-lg font-black tabular-nums text-stone-900 dark:text-stone-100">{prefs.defaultServings}</span>
                    <button
                      type="button"
                      aria-label={isEn ? 'More servings' : 'Tăng khẩu phần'}
                      onClick={() => onUpdatePrefs((prev) => ({ ...prev, defaultServings: Math.min(8, prev.defaultServings + 1) }))}
                      className="w-10 h-10 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-100 font-black transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'notifications' && (
            <>
              <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {isEn ? 'Background Push Notifications (Web Push)' : 'Thông báo đẩy nền (Web Push)'}
                    </p>
                    <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">
                      {pushStatus?.subscribed
                        ? pushStatus.syncedToCloud
                          ? isEn
                            ? 'Active & synced to Supabase for meal reminders and expiring fridge alerts.'
                            : 'Đang bật và đã đồng bộ Supabase (nhắc giờ nấu, uống nước, đồ tủ lạnh sắp hết hạn).'
                          : isEn
                            ? 'Active on this device.'
                            : 'Đang bật trên thiết bị này.'
                        : permission === 'denied'
                          ? isEn ? 'Browser blocked - in-app notices still show.' : 'Trình duyệt đã chặn - vẫn hiện thông báo trong app.'
                          : permission === 'unsupported'
                            ? isEn ? 'This browser does not support system push notifications.' : 'Trình duyệt hiện tại không hỗ trợ thông báo đẩy hệ thống.'
                            : isEn
                              ? 'Receive meal, hydration, and fridge expiry reminders even when the tab is closed.'
                              : 'Nhận nhắc giờ nấu ăn, uống nước và đồ tủ lạnh sắp hết hạn ngay cả khi đã đóng tab.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {permission === 'default' && !pushStatus?.vapidConfigured && (
                      <button
                        type="button"
                        onClick={async () => setPermission(await requestNotificationPermission())}
                        className="min-h-9 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-bold hover:opacity-90 transition-opacity"
                      >
                        {isEn ? 'Allow' : 'Cho phép'}
                      </button>
                    )}
                    {pushStatus?.supported && permission !== 'denied' && (
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleToggleWebPush()}
                        className="min-h-9 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-bold disabled:opacity-50 hover:opacity-90 transition-opacity"
                      >
                        {pushBusy
                          ? (isEn ? 'Updating...' : 'Đang xử lý...')
                          : pushStatus.subscribed
                            ? (isEn ? 'Turn off push' : 'Tắt đẩy nền')
                            : (isEn ? 'Enable push' : 'Bật đẩy nền')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void sendTestPushNotification(language).then(() => {
                          setPushNotice(isEn ? 'Test notification sent.' : 'Đã gửi thông báo đẩy kiểm thử.');
                        });
                      }}
                      className="min-h-9 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      {isEn ? 'Test' : 'Gửi thử'}
                    </button>
                  </div>
                </div>
                {pushNotice && (
                  <p className="text-[11px] font-medium text-stone-700 dark:text-stone-300 pt-2 border-t border-stone-200/80 dark:border-stone-700/80">
                    {pushNotice}
                  </p>
                )}
              </div>

              {CATEGORY_META.map((meta) => {
                const enabled = prefs.notifications[meta.id];
                return (
                  <Row
                    key={meta.id}
                    title={isEn ? meta.en : meta.vi}
                    desc={isEn ? meta.descEn : meta.descVi}
                    checked={enabled}
                    onChange={(value) => setCategory(meta.id, value)}
                  >
                    <div className="space-y-3">
                      {meta.id === 'cooking' && (
                        <div className="grid grid-cols-3 gap-2">
                          {([
                            ['breakfastTime', t.breakfastReminder],
                            ['lunchTime', t.lunchReminder],
                            ['dinnerTime', t.dinnerReminder],
                          ] as const).map(([key, label]) => (
                            <div key={key}>
                              <label className="text-[11px] text-stone-500 dark:text-stone-400 block mb-1">{label}</label>
                              <input
                                type="time"
                                aria-label={label}
                                value={reminders[key]}
                                onChange={(event) => onUpdateReminders({ ...reminders, [key]: event.target.value })}
                                className="w-full min-h-10 px-2 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                      {meta.id === 'water' && nextWaterAt && (
                        <div
                          key={clockTick}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/70"
                        >
                          <p className="text-[11px] font-semibold text-sky-900 dark:text-sky-200 tabular-nums">
                            {formatNextWaterReminder(nextWaterAt, isEn)}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setNextWaterAt(scheduleNextWaterReminder());
                              playSound('tap');
                            }}
                            className="text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline underline-offset-2 shrink-0"
                          >
                            {isEn ? 'Reset 2h timer' : 'Đếm lại 2 giờ'}
                          </button>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => sendTest(meta.id)}
                          className="min-h-9 px-3 rounded-lg bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 text-[11px] font-bold text-stone-700 dark:text-stone-100 transition-colors"
                        >
                          {isEn ? 'Send a test' : 'Gửi thử'}
                        </button>
                        {testResult[meta.id] && (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            {isEn ? 'Sent - check the corner toast' : 'Đã gửi - xem góc màn hình'}
                          </span>
                        )}
                      </div>
                    </div>
                  </Row>
                );
              })}

              <button
                type="button"
                onClick={() => setSection('account')}
                className="w-full rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 hover:border-amber-400 dark:hover:border-amber-700 p-4 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {isEn ? 'Password change reminder' : 'Nhắc đổi mật khẩu định kỳ'}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {isEn
                      ? `Active every ${prefs.passwordReminderMonths} month${prefs.passwordReminderMonths === 2 ? 's' : ''} · Manage in Account`
                      : `Đang bật mỗi ${prefs.passwordReminderMonths} tháng · Chỉnh trong mục Tài khoản`}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
              </button>

              <Row
                title={isEn ? 'Quiet hours' : 'Khung giờ yên lặng'}
                desc={isEn ? 'No reminders inside this window; it may cross midnight.' : 'Không nhắc trong khoảng này; có thể vắt qua nửa đêm.'}
                checked={prefs.quietHours.enabled}
                onChange={(enabled) => patch({ quietHours: { ...prefs.quietHours, enabled } })}
              >
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ['from', isEn ? 'From' : 'Từ'],
                    ['to', isEn ? 'To' : 'Đến'],
                  ] as const).map(([key, label]) => (
                    <div key={key}>
                      <label className="text-[11px] text-stone-500 dark:text-stone-400 block mb-1">{label}</label>
                      <input
                        type="time"
                        aria-label={label}
                        value={prefs.quietHours[key]}
                        onChange={(event) => patch({ quietHours: { ...prefs.quietHours, [key]: event.target.value } })}
                        className="w-full min-h-10 px-2 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                      />
                    </div>
                  ))}
                </div>
              </Row>
            </>
          )}

          {section === 'data' && (
            <>
              <CloudSyncCard language={language} onOpenAuth={onOpenAuth} onOpenPrivacy={onOpenPrivacy} />

              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{isEn ? 'Storage used' : 'Dung lượng lưu trữ'}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn ? `${usage.keyCount} items measured on this device` : `${usage.keyCount} mục trong bộ nhớ cục bộ`}
                    </p>
                  </div>
                  <span className="text-lg font-black tabular-nums text-stone-900 dark:text-stone-100">{formatBytes(usage.totalBytes, language)}</span>
                </div>
                {estimate?.usage != null && (
                  <div className="mt-3 text-sm leading-6 text-stone-700 dark:text-stone-200">
                    <p>{isEn ? 'Estimated site usage including caches' : 'Ước tính toàn bộ trang, gồm bộ nhớ đệm'} · {formatBytes(estimate.usage, language)}
                      {estimate.quota != null && <> / {formatBytes(estimate.quota, language)}</>}
                    </p>
                    <p>{isEn ? 'Automatic photo caching pauses at 96 MiB or 80% of browser quota, whichever comes first.' : 'Tự lưu ảnh tạm dừng khi trang dùng khoảng 96 MiB hoặc 80% hạn mức trình duyệt, tùy mốc nào đến trước.'}</p>
                    <button type="button" className="min-h-11 underline font-semibold" onClick={() => setImageCacheTick(t => t + 1)}>
                      {isEn ? 'Refresh storage estimate' : 'Cập nhật dung lượng'}
                    </button>
                  </div>
                )}
                <div className="mt-3 h-2.5 rounded-full overflow-hidden flex bg-stone-100 dark:bg-stone-700">
                  {usage.groups.filter((group) => group.bytes > 0).map((group) => (
                    <span
                      key={group.id}
                      className={`${group.bar} h-full`}
                      style={{ width: `${(group.bytes / Math.max(1, usage.totalBytes)) * 100}%` }}
                      title={`${isEn ? group.en : group.vi}: ${formatBytes(group.bytes, language)}`}
                    />
                  ))}
                </div>
                <ul className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
                  {usage.groups.map((group) => (
                    <li key={group.id} className="flex items-center gap-2 text-[11px]">
                      <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${group.bar}`} />
                      <span className="text-stone-600 dark:text-stone-300 truncate flex-1">{isEn ? group.en : group.vi}</span>
                      <span className="font-bold tabular-nums text-stone-800 dark:text-stone-100">{formatBytes(group.bytes, language)}</span>
                      <span className="w-10 h-1 rounded-full bg-stone-100 dark:bg-stone-700 overflow-hidden shrink-0">
                        <span className={`${group.bar} block h-full`} style={{ width: `${(group.bytes / maxGroup) * 100}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {canDownloadOffline && (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{isEn ? 'Offline recipe images' : 'Ảnh món ăn ngoại tuyến'}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn
                        ? `${downloadedCount}/${recipes.length} recipes saved for offline reading. ${missingImageCount} have no saved photo (${imageUsage.entries} photos stored, known size: ${formatBytes(imageUsage.bytes, language)}).`
                        : `${downloadedCount}/${recipes.length} món đã lưu xem ngoại tuyến. ${missingImageCount} món chưa lưu ảnh (đã lưu ${imageUsage.entries} ảnh, dung lượng đọc được ${formatBytes(imageUsage.bytes, language)}).`}
                    </p>
                    {imageUsage.unknown > 0 && <p className="text-sm">
                      {isEn ? `Size unavailable for ${imageUsage.unknown} photos.` : `Chưa tính được kích thước của ${imageUsage.unknown} ảnh.`}
                    </p>}
                  </div>
                  {prefetch ? (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="shrink-0 min-h-10 px-3 rounded-xl bg-stone-100 dark:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-100"
                    >
                      {isEn ? 'Cancel' : 'Hủy'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startPrefetch}
                      disabled={clearingImages}
                      className="shrink-0 min-h-10 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors"
                    >
                      {isEn ? 'Download all' : 'Tải tất cả'}
                    </button>
                  )}
                </div>
                {prefetch && (
                  <div>
                    <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-700 overflow-hidden">
                      <span className="block h-full bg-amber-500 transition-[color,background-color,border-color,box-shadow,transform]" style={{ width: `${(prefetch.done / Math.max(1, prefetch.total)) * 100}%` }} />
                    </div>
                    <p className="mt-1.5 text-[11px] font-bold tabular-nums text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {prefetch.done}/{prefetch.total} · {isEn ? 'ok' : 'được'} {prefetch.ok} · {isEn ? 'failed' : 'lỗi'} {prefetch.failed}
                    </p>
                  </div>
                )}
                {prefetchDone && (
                  <p className={`text-[11px] font-bold ${prefetchDone.failed ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {isEn
                      ? `Cached ${prefetchDone.ok} images${prefetchDone.failed ? `, ${prefetchDone.failed} failed` : ''}.`
                      : `Đã lưu ${prefetchDone.ok} ảnh${prefetchDone.failed ? `, ${prefetchDone.failed} ảnh lỗi` : ''}.`}
                  </p>
                )}
                {clearImagesStatus && (
                  <p className={`text-[11px] font-semibold ${clearImagesStatus === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                    {clearImagesStatus === 'ok'
                      ? isEn
                        ? 'Cleared cached recipe images. Your offline recipe list stays intact.'
                        : 'Đã xóa ảnh lưu đệm. Danh sách món ngoại tuyến vẫn được giữ nguyên.'
                      : isEn
                        ? 'Could not clear saved images on this browser.'
                        : 'Không thể xóa ảnh đã lưu trên trình duyệt này.'}
                  </p>
                )}
                {confirmClearImages ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] text-stone-600 dark:text-stone-300">
                      {isEn
                        ? 'Delete cached images? Offline list stays unchanged.'
                        : 'Xóa ảnh đã lưu? Danh sách món ngoại tuyến vẫn giữ nguyên.'}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearOfflineImages}
                      disabled={clearingImages || !!prefetch}
                      className="min-h-9 px-3 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                    >
                      {isEn ? 'Confirm delete' : 'Xác nhận xóa'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearImages(false)}
                      className="min-h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-600 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      {isEn ? 'Cancel' : 'Hủy'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setClearImagesStatus(null);
                      setConfirmClearImages(true);
                    }}
                    disabled={!!prefetch}
                    className="min-h-10 px-3 rounded-xl border border-stone-300 dark:border-stone-600 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors disabled:opacity-50"
                  >
                    {isEn ? 'Delete saved images' : 'Xóa ảnh đã lưu'}
                  </button>
                )}
              </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleExport}
                  className="min-h-12 px-4 rounded-2xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-bold flex items-center justify-center transition-colors"
                >
                  {isEn ? 'Download backup file' : 'Tải xuống tệp sao lưu'}
                </button>
                <button
                  type="button"
                  onClick={handlePickFile}
                  className="min-h-12 px-4 rounded-2xl border border-stone-300 dark:border-stone-600 hover:border-amber-500 text-stone-700 dark:text-stone-200 text-xs font-bold flex items-center justify-center transition-colors"
                >
                  {isEn ? 'Restore from backup file' : 'Khôi phục từ tệp sao lưu'}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => {
                    void handleFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
              {exportInfo && <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">{exportInfo}</p>}
              {importError && <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{importError}</p>}

              {pendingImport && (
                <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4">
                  <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                    {isEn ? `Restore "${pendingImport.name}"?` : `Khôi phục "${pendingImport.name}"?`}
                  </p>
                  <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-300">
                    {isEn
                      ? `${pendingImport.keys} items will overwrite current data on this device.`
                      : `${pendingImport.keys} mục sẽ ghi đè dữ liệu hiện tại trên thiết bị này.`}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={handleApplyImport} className="min-h-10 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">
                      {isEn ? 'Restore now' : 'Khôi phục ngay'}
                    </button>
                    <button type="button" onClick={() => setPendingImport(null)} className="min-h-10 px-3.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200">
                      {isEn ? 'Cancel' : 'Hủy'}
                    </button>
                  </div>
                </div>
              )}

              {importDone !== null && (
                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-center justify-between gap-3">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {isEn ? `Restored ${importDone} items. Reload to apply everywhere.` : `Đã khôi phục ${importDone} mục. Tải lại để áp dụng toàn app.`}
                  </p>
                  <button type="button" onClick={() => window.location.reload()} className="shrink-0 min-h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                    {isEn ? 'Reload app' : 'Tải lại ứng dụng'}
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 p-4">
                <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Delete data by group' : 'Xóa dữ liệu theo nhóm'}
                </p>
                <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-300">
                  {isEn ? 'Every delete asks first and can be undone right after.' : 'Luôn hỏi trước khi xóa và có thể Hoàn tác ngay sau đó.'}
                </p>
                <div className="mt-3 grid sm:grid-cols-2 gap-2">
                  {RESET_SCOPES.map((scope) => (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => { setResetError(''); setConfirmReset(scope.id); }}
                      className={`min-h-11 px-3 rounded-xl text-xs font-bold text-left transition-colors ${
                        scope.id === 'all'
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-white dark:bg-stone-800 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:border-rose-400'
                      }`}
                    >
                      {isEn ? scope.en : scope.vi}
                    </button>
                  ))}
                </div>

                {confirmReset && (
                  <div className="mt-3 rounded-xl bg-white dark:bg-stone-900 border border-rose-300 dark:border-rose-800 p-3.5">
                    <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {isEn
                        ? `Delete "${RESET_SCOPES.find((s) => s.id === confirmReset)!.en}" on this device?`
                        : `Xóa "${RESET_SCOPES.find((s) => s.id === confirmReset)!.vi}" trên thiết bị này?`}
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button type="button" onClick={() => handleReset(confirmReset)} className="min-h-10 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
                        {isEn ? 'Delete' : 'Xóa'}
                      </button>
                      <button type="button" onClick={() => setConfirmReset(null)} className="min-h-10 px-3.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-bold text-stone-700 dark:text-stone-200">
                        {isEn ? 'Keep it' : 'Giữ lại'}
                      </button>
                    </div>
                  </div>
                )}

                {resetError && <p role="alert" className="mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{resetError}</p>}
                {resetDone && (
                  <div className="mt-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-stone-800 dark:text-stone-100">
                      {isEn ? `Deleted ${resetDone.keys} items.` : `Đã xóa ${resetDone.keys} mục.`}
                    </p>
                    <div className="flex gap-2">
                      <button type="button" onClick={handleUndoReset} className="min-h-10 px-3 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold">
                        {isEn ? 'Undo' : 'Hoàn tác'}
                      </button>
                      <button type="button" onClick={() => window.location.reload()} className="min-h-10 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-bold text-stone-700 dark:text-stone-200">
                        {isEn ? 'Reload app' : 'Tải lại ứng dụng'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
