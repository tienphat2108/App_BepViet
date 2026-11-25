import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  LogIn,
  Trash2,
  ShieldCheck,
  Loader2,
  Check,
  AlertTriangle,
  UserCog,
} from 'lucide-react';
import type { Language } from '../types';
import {
  SYNC_KEYS,
  cloudDeleteAccount,
  cloudErrorMessage,
  cloudSyncNow,
  getCloudStatus,
  subscribeCloudStatus,
  type CloudErrorCode,
  type CloudStatus,
} from '../services/cloudSync';

interface CloudSyncCardProps {
  language: Language;
  onOpenAuth: () => void;
  onOpenPrivacy: () => void;
}

function formatTime(iso: string | null, isEn: boolean): string {
  if (!iso) return isEn ? 'not yet' : 'chưa có';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return isEn ? 'not yet' : 'chưa có';
  return date.toLocaleString(isEn ? 'en-US' : 'vi-VN');
}

export const CloudSyncCard: React.FC<CloudSyncCardProps> = ({ language, onOpenAuth, onOpenPrivacy }) => {
  const isEn = language === 'en';
  const [status, setStatus] = useState<CloudStatus>(() => getCloudStatus());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<CloudErrorCode | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [needReload, setNeedReload] = useState(false);

  useEffect(() => subscribeCloudStatus(setStatus), []);

  const lastSync = useMemo(() => formatTime(status.lastSyncAt, isEn), [status.lastSyncAt, isEn]);
  const roleLabel =
    status.role === 'super_admin'
      ? isEn ? 'Super Admin' : 'Super Admin'
      : status.role === 'admin'
        ? isEn ? 'Admin' : 'Admin nhỏ'
        : isEn ? 'Member' : 'Người dùng';

  const handleSync = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    setNeedReload(false);
    try {
      const outcome = await cloudSyncNow();
      const dataKeys = outcome.applied.filter((key) => key !== SYNC_KEYS.profile);
      if (dataKeys.length) {
        setNeedReload(true);
        setResult(
          isEn
            ? `Pulled ${dataKeys.length} data groups from the server. Reload to apply everywhere.`
            : `Đã nhận ${dataKeys.length} nhóm dữ liệu từ máy chủ. Tải lại để áp dụng toàn app.`,
        );
      } else if (outcome.applied.length) {
        setResult(isEn ? 'Profile synced.' : 'Đã cập nhật hồ sơ từ máy chủ.');
      } else if (outcome.pushed) {
        setResult(isEn ? 'Local changes uploaded.' : 'Đã gửi thay đổi trên thiết bị lên máy chủ.');
      } else {
        setResult(isEn ? 'Everything is already up to date.' : 'Mọi thứ đã mới nhất.');
      }
    } catch (err) {
      const code = (err as { code?: CloudErrorCode })?.code;
      setError(code ?? 'sync-failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      await cloudDeleteAccount();
      window.location.reload();
    } catch (err) {
      const code = (err as { code?: CloudErrorCode })?.code;
      setError(code ?? 'server');
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
              status.configured ? 'bg-sky-600' : 'bg-stone-500'
            }`}
          >
            {status.configured ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {isEn ? 'Account sync' : 'Đồng bộ tài khoản'}
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug mt-0.5">
              {!status.configured
                ? isEn
                  ? 'This build has no sync server. Data stays on this device and every feature still works.'
                  : 'Bản này chưa kết nối máy chủ đồng bộ. Dữ liệu chỉ lưu trên thiết bị và mọi tính năng vẫn dùng được.'
                : status.signedIn
                  ? isEn
                    ? `Signed in as ${status.email ?? ''} · ${roleLabel} · Last sync: ${lastSync}`
                    : `Đang đăng nhập ${status.email ?? ''} · ${roleLabel} · Đồng bộ lần cuối: ${lastSync}`
                  : isEn
                    ? 'Sign in to bring your meal plan, calorie log and custom recipes to another device.'
                    : 'Đăng nhập để mang thực đơn, nhật ký calo và công thức tự tạo sang thiết bị khác.'}
            </p>
          </div>
        </div>
        {status.signedIn && (
          <span className="shrink-0 px-2 py-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wide">
            {isEn ? 'On' : 'Bật'}
          </span>
        )}
      </div>

      {status.configured && (
        <div className="flex flex-wrap gap-2">
          {status.signedIn ? (
            <>
              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={busy || status.syncing}
                className="min-h-10 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                {busy || status.syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {isEn ? 'Sync now' : 'Đồng bộ ngay'}
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-10 px-3.5 rounded-xl border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 hover:border-sky-500 transition-colors"
              >
                <UserCog className="w-3.5 h-3.5" />
                {isEn ? 'Manage account' : 'Quản lý tài khoản'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-10 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              {isEn ? 'Sign in / Register' : 'Đăng nhập / Đăng ký'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="min-h-10 px-3.5 rounded-xl border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 hover:border-emerald-500 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {isEn ? 'Privacy policy' : 'Chính sách riêng tư'}
          </button>
        </div>
      )}

      {!status.configured && (
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="min-h-10 px-3.5 rounded-xl border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 hover:border-emerald-500 transition-colors"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {isEn ? 'Privacy policy' : 'Chính sách riêng tư'}
        </button>
      )}

      {status.error === 'consent-required' && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 flex flex-wrap items-center gap-2">
          <p className="flex-1 min-w-[12rem] text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{cloudErrorMessage('consent-required', language)}</span>
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="shrink-0 min-h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
          >
            {isEn ? 'Sign in again' : 'Đăng nhập lại'}
          </button>
        </div>
      )}

      {result && (
        <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span className="flex-1">{result}</span>
          {needReload && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="shrink-0 min-h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isEn ? 'Reload' : 'Tải lại'}
            </button>
          )}
        </p>
      )}

      {error && error !== 'consent-required' && (
        <p role="alert" className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {cloudErrorMessage(error, language)}
        </p>
      )}

      {status.signedIn && (
        <div className="pt-3 border-t border-stone-100 dark:border-stone-700/70 space-y-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(true);
                setConfirmText('');
                setError(null);
                setResult(null);
              }}
              className="min-h-10 px-3.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:border-rose-400 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isEn ? 'Delete account & cloud data' : 'Xóa tài khoản & dữ liệu đám mây'}
            </button>
          ) : (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30 p-3 space-y-2">
              <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                {isEn
                  ? 'This permanently deletes the login account and every synced row. Cannot be undone.'
                  : 'Thao tác này xóa vĩnh viễn tài khoản đăng nhập và toàn bộ dữ liệu đã đồng bộ. Không thể hoàn tác.'}
              </p>
              <label className="block text-[11px] text-stone-600 dark:text-stone-300">
                {isEn ? 'Type DELETE to confirm' : 'Nhập XOA để xác nhận'}
                <input
                  type="text"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  className="mt-1 w-full min-h-10 px-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-stone-900 text-xs font-bold text-stone-900 dark:text-stone-100"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || confirmText.trim().toUpperCase() !== (isEn ? 'DELETE' : 'XOA')}
                  onClick={() => void handleDelete()}
                  className="min-h-10 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  {isEn ? 'Delete permanently' : 'Xóa vĩnh viễn'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-10 px-3.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200"
                >
                  {isEn ? 'Cancel' : 'Hủy'}
                </button>
              </div>
            </div>
          )}
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            {isEn
              ? 'Signing out stops syncing, clears the consent record on this device and keeps cloud data; you will be asked to consent again next time. Deleting erases cloud data immediately.'
              : 'Đăng xuất ngừng đồng bộ, xóa bản ghi đồng ý trên thiết bị và giữ dữ liệu trên mây; lần sau đăng nhập bạn sẽ được hỏi đồng ý lại. Xóa tài khoản sẽ xóa dữ liệu trên mây ngay lập tức.'}
          </p>
        </div>
      )}
    </div>
  );
};
