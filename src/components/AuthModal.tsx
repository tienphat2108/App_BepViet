import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  User as UserIcon,
  Crown,
  Flame,
  Award,
  LogOut,
  RefreshCw,
  Cloud,
  Loader2,
  Settings2,
  Phone,
  MapPin,
  ChevronRight,
} from 'lucide-react';
import { User, Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { cloudSignOut, isCloudConfigured } from '../services/cloudSync';
import { EditableAvatar } from './UserAvatar';

interface AuthModalProps {
  user: User;
  onClose: () => void;
  onUpdateUser: (user: User) => void;
  onNavigateToAdmin?: () => void;
  onOpenProfile?: () => void;
  onOpenAccountSettings?: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  language: Language;
}

/** Modal quản lý phiên: lối tắt nhanh sang Trang cá nhân, Cài đặt tài khoản và Đăng xuất. */
export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  onClose,
  onUpdateUser,
  onNavigateToAdmin,
  onOpenProfile,
  onOpenAccountSettings,
  onSwitchAccount,
  onSignOut,
  language,
}) => {
  const isEn = language === 'en';
  const cloud = isCloudConfigured;
  const [busy, setBusy] = useState(false);
  const isGuestSession = user.provider === 'guest';

  useModalA11y(true, onClose);

  const isAdmin = user.role === 'admin';

  const handleSignOut = () => {
    if (cloud) {
      setBusy(true);
      void cloudSignOut().finally(() => {
        setBusy(false);
        onSignOut();
      });
      return;
    }
    onSignOut();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Your account' : 'Tài khoản của bạn'}
        className="bg-white dark:bg-stone-900 w-full max-w-md rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 bg-stone-50/70 dark:bg-stone-800/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-orange-500 text-white flex items-center justify-center shadow-md">
              <UserIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100 leading-tight truncate">
                {isEn ? 'Your account' : 'Tài khoản của bạn'}
              </h2>
              <span className="text-xs text-stone-500 block truncate">
                {isEn ? 'Session, profile & quick shortcuts' : 'Phiên đăng nhập, hồ sơ & lối tắt'}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 shrink-0 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            title={isEn ? 'Close (ESC)' : 'Đóng cửa sổ (ESC)'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto custom-scrollbar space-y-4">
          {/* Active account card */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700/80">
            <div className="flex items-start gap-3.5">
              <EditableAvatar
                user={user}
                onUpdateUser={onUpdateUser}
                language={language}
                sizeClass="w-14 h-14 rounded-2xl ring-2 ring-amber-500/30"
                showActions={false}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100 break-words min-w-0">
                    {user.name}
                  </span>
                  {isAdmin ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs shrink-0 whitespace-nowrap">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Admin</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase shrink-0 whitespace-nowrap">
                      {isEn ? 'Member' : 'Thành viên'}
                    </span>
                  )}
                </div>
                <span className="text-xs text-stone-500 block break-all mt-0.5">{user.email}</span>
                {(user.phone || user.city) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                    {user.phone && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3 text-stone-400" />
                        {user.phone}
                      </span>
                    )}
                    {user.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-stone-400" />
                        {user.city}
                      </span>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-stone-600 dark:text-stone-400">
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <Flame className="w-3.5 h-3.5 text-orange-500 fill-current" />
                    <strong>{user.streakDays}</strong> {isEn ? 'day streak' : 'ngày chuỗi'}
                  </span>
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    <strong>{user.xpPoints}</strong> XP
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-stone-200/80 dark:border-stone-700/80 space-y-2">
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="w-full px-3.5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-md"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Open my page' : 'Xem Trang Cá Nhân'}</span>
                </button>
              )}
              {isAdmin && onNavigateToAdmin && (
                <>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 font-medium">
                    {isEn ? 'This account has full admin permissions.' : 'Tài khoản có toàn quyền quản trị hệ thống.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToAdmin();
                    }}
                    className="w-full px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-md"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open Admin Dashboard' : 'Vào Trang Admin'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Dedicated Account & Security Settings shortcut */}
          {!isGuestSession && onOpenAccountSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccountSettings();
              }}
              className="w-full p-3.5 rounded-2xl border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 hover:border-amber-400 dark:hover:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-stone-800 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Settings2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                    {isEn ? 'Account & security settings' : 'Cài đặt tài khoản & bảo mật'}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {isEn
                      ? 'Name, phone, personal details & password'
                      : 'Đổi tên, số điện thoại, thông tin cá nhân, mật khẩu'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
            </button>
          )}

          {cloud && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 text-[11px] leading-snug text-sky-900 dark:text-sky-200">
              <Cloud className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? 'Your account is synced. Signing out only clears this device; your data remains saved.'
                  : 'Tài khoản của bạn đang được đồng bộ. Đăng xuất chỉ thoát trên thiết bị này, dữ liệu vẫn được lưu an toàn.'}
              </span>
            </div>
          )}

          {/* Session actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchAccount();
              }}
              className="px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isEn ? 'Switch account' : 'Đổi tài khoản'}</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs font-bold text-rose-700 dark:text-rose-300 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
              <span>{isEn ? 'Sign out' : 'Đăng xuất'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
