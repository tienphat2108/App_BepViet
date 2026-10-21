import React, { useState } from 'react';
import { 
  X, 
  Bell, 
  BellOff, 
  Moon, 
  Sun, 
  Globe, 
  RefreshCw, 
  Copy, 
  Check, 
  Download, 
  Upload, 
  Smartphone,
  Laptop
} from 'lucide-react';
import { ReminderSettings, Language, ThemeMode, User, Recipe, ShoppingItem } from '../types';
import { getTranslation } from '../utils/i18n';
import { createSyncDataBundle, restoreSyncDataBundle, SyncDataBundle } from '../services/storage';

interface SettingsModalProps {
  onClose: () => void;
  reminders: ReminderSettings;
  onUpdateReminders: (updated: ReminderSettings) => void;
  language: Language;
  onUpdateLanguage: (lang: Language) => void;
  theme: ThemeMode;
  onUpdateTheme: (theme: ThemeMode) => void;
  user: User;
  customRecipes: Recipe[];
  shoppingList: ShoppingItem[];
  onApplySyncedData: (data: SyncDataBundle) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  reminders,
  onUpdateReminders,
  language,
  onUpdateLanguage,
  theme,
  onUpdateTheme,
  user,
  customRecipes,
  shoppingList,
  onApplySyncedData,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [remindersEnabled, setRemindersEnabled] = useState(reminders.enabled);
  const [bTime, setBTime] = useState(reminders.breakfastTime);
  const [lTime, setLTime] = useState(reminders.lunchTime);
  const [dTime, setDTime] = useState(reminders.dinnerTime);
  const [testedNotification, setTestedNotification] = useState(false);

  // Sync state
  const [copiedSync, setCopiedSync] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const handleSaveReminders = () => {
    onUpdateReminders({
      enabled: remindersEnabled,
      breakfastTime: bTime,
      lunchTime: lTime,
      dinnerTime: dTime,
    });
  };

  const handleTestNotification = () => {
    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification('Bếp Việt - Đến Giờ Nấu Cơm!', {
          body: 'Đã đến giờ chuẩn bị bữa cơm ấm cúng cho cả gia đình rồi bạn ơi!',
          icon: '/favicon.ico',
        });
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then((perm) => {
          if (perm === 'granted') {
            new Notification('Bếp Việt - Đến Giờ Nấu Cơm!', {
              body: 'Đã đến giờ chuẩn bị bữa cơm ấm cúng cho cả gia đình rồi bạn ơi!',
            });
          }
        });
      }
    }
    setTestedNotification(true);
    setTimeout(() => setTestedNotification(false), 3000);
  };

  const handleCopySyncBundle = () => {
    const json = createSyncDataBundle(user, customRecipes, shoppingList, {
      enabled: remindersEnabled,
      breakfastTime: bTime,
      lunchTime: lTime,
      dinnerTime: dTime,
    });
    navigator.clipboard.writeText(json);
    setCopiedSync(true);
    setTimeout(() => setCopiedSync(false), 2500);
  };

  const handleRestoreSyncBundle = () => {
    if (!importJsonText.trim()) return;
    const restored = restoreSyncDataBundle(importJsonText.trim());
    if (restored) {
      onApplySyncedData(restored);
      setImportStatus('Đồng bộ thành công dữ liệu từ thiết bị khác!');
      setTimeout(() => {
        setImportStatus(null);
        onClose();
      }, 1500);
    } else {
      setImportStatus('Mã đồng bộ không hợp lệ. Vui lòng kiểm tra lại!');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-stone-900 w-full max-w-xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <h2 className="font-extrabold text-lg text-stone-900 dark:text-stone-100">
            {t.settings}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Theme & Language Setting */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider">
              {t.themeLabel} & {t.languageLabel}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              {/* Theme Toggle */}
              <div>
                <label className="text-xs text-stone-500 block mb-1.5">{t.themeLabel}</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 dark:bg-stone-800 rounded-xl">
                  <button
                    onClick={() => onUpdateTheme('light')}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      theme === 'light'
                        ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t.themeLight}</span>
                  </button>
                  <button
                    onClick={() => onUpdateTheme('dark')}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      theme === 'dark'
                        ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{t.themeDark}</span>
                  </button>
                </div>
              </div>

              {/* Language Switch */}
              <div>
                <label className="text-xs text-stone-500 block mb-1.5">{t.languageLabel}</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 dark:bg-stone-800 rounded-xl">
                  <button
                    onClick={() => onUpdateLanguage('vi')}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                      language === 'vi'
                        ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <span>Tiếng Việt</span>
                  </button>
                  <button
                    onClick={() => onUpdateLanguage('en')}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                      language === 'en'
                        ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <span>English</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Cooking Reminders */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                    {t.remindersLabel}
                  </h4>
                  <p className="text-[11px] text-stone-500 leading-tight">
                    {t.remindersDesc}
                  </p>
                </div>
              </div>

              {/* On/Off Switch */}
              <button
                onClick={() => {
                  setRemindersEnabled(!remindersEnabled);
                  onUpdateReminders({
                    enabled: !remindersEnabled,
                    breakfastTime: bTime,
                    lunchTime: lTime,
                    dinnerTime: dTime,
                  });
                }}
                className={`w-12 h-6 rounded-full transition-colors relative focus:outline-none ${
                  remindersEnabled ? 'bg-amber-500' : 'bg-stone-300 dark:bg-stone-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-transform ${
                    remindersEnabled ? 'left-6.5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {remindersEnabled && (
              <div className="pt-2 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">
                      {t.breakfastReminder}
                    </label>
                    <input
                      type="time"
                      value={bTime}
                      onChange={(e) => {
                        setBTime(e.target.value);
                        onUpdateReminders({ enabled: true, breakfastTime: e.target.value, lunchTime: lTime, dinnerTime: dTime });
                      }}
                      className="w-full px-2 py-1.5 text-xs bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">
                      {t.lunchReminder}
                    </label>
                    <input
                      type="time"
                      value={lTime}
                      onChange={(e) => {
                        setLTime(e.target.value);
                        onUpdateReminders({ enabled: true, breakfastTime: bTime, lunchTime: e.target.value, dinnerTime: dTime });
                      }}
                      className="w-full px-2 py-1.5 text-xs bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">
                      {t.dinnerReminder}
                    </label>
                    <input
                      type="time"
                      value={dTime}
                      onChange={(e) => {
                        setDTime(e.target.value);
                        onUpdateReminders({ enabled: true, breakfastTime: bTime, lunchTime: lTime, dinnerTime: e.target.value });
                      }}
                      className="w-full px-2 py-1.5 text-xs bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={handleTestNotification}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-semibold flex items-center gap-1"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Thử nghiệm chuông nhắc ngay bây giờ</span>
                  </button>

                  {testedNotification && (
                    <span className="text-xs text-emerald-600 font-bold animate-pulse">
                      Đã phát tín hiệu nhắc nhở!
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Cross-Device Sync */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-amber-500" />
              <Laptop className="w-4 h-4 text-amber-500" />
              <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                {t.syncTitle}
              </h4>
            </div>

            <p className="text-xs text-stone-500 leading-relaxed">
              {t.syncDesc}
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopySyncBundle}
                className="px-3.5 py-2 bg-stone-900 dark:bg-white text-white dark:text-stone-900 hover:opacity-90 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-opacity"
              >
                {copiedSync ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSync ? 'Đã chép mã đồng bộ!' : t.copySyncCode}</span>
              </button>
            </div>

            {/* Paste from other device */}
            <div className="pt-2 space-y-2">
              <textarea
                rows={2}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder="Dán mã đồng bộ từ điện thoại hoặc máy khác vào đây..."
                className="w-full px-3 py-2 text-xs bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 font-mono"
              />

              <button
                onClick={handleRestoreSyncBundle}
                disabled={!importJsonText.trim()}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.applySync}</span>
              </button>

              {importStatus && (
                <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                  {importStatus}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
