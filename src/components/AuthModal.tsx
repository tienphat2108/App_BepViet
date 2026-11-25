import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  User as UserIcon,
  Crown,
  ArrowRight,
  Flame,
  Award,
  LogOut,
  RefreshCw,
  Cloud,
  Loader2,
  PencilLine,
  KeyRound,
  ChevronDown,
} from 'lucide-react';
import { User, Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { cloudSignOut, cloudUpdatePassword, cloudUpdateDisplayName, isCloudConfigured } from '../services/cloudSync';
import { changeLocalPassword } from '../services/localCredentials';
import { EditableAvatar } from './UserAvatar';

interface AuthModalProps {
  user: User;
  onClose: () => void;
  onUpdateUser: (user: User) => void;
  onNavigateToAdmin?: () => void;
  onOpenProfile?: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  language: Language;
}

/** Modal quản lý phiên: đăng nhập / đăng ký đầy đủ nằm ở trang đăng nhập riêng. */
export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  onClose,
  onUpdateUser,
  onNavigateToAdmin,
  onOpenProfile,
  onSwitchAccount,
  onSignOut,
  language,
}) => {
  const isEn = language === 'en';
  const cloud = isCloudConfigured;
  const [busy, setBusy] = useState(false);
  const [openPanel, setOpenPanel] = useState<'name' | 'password' | null>(null);
  const [nameDraft, setNameDraft] = useState(user.name);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isGuestSession = user.provider === 'guest';

  useModalA11y(true, onClose);

  const isSuperAdmin = user.role === 'super_admin';
  const isAdmin = user.role === 'admin';

  const togglePanel = (panel: 'name' | 'password') => {
    setOpenPanel((prev) => {
      const next = prev === panel ? null : panel;
      if (next === 'name') {
        setNameDraft(user.name);
        setNameMsg(null);
      }
      if (next === 'password') setPassMsg(null);
      return next;
    });
  };

  const saveName = async () => {
    const clean = nameDraft.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 40) {
      setNameMsg({ ok: false, text: isEn ? 'Name must be 2-40 characters.' : 'Tên cần từ 2 đến 40 ký tự.' });
      return;
    }
    setNameBusy(true);
    try {
      if (cloud && user.provider === 'email') await cloudUpdateDisplayName(clean);
      onUpdateUser({ ...user, name: clean });
      setNameMsg({ ok: true, text: isEn ? 'Display name updated.' : 'Đã đổi tên hiển thị.' });
    } catch {
      setNameMsg({ ok: false, text: isEn ? 'Could not update the name on the server.' : 'Không đổi được tên trên máy chủ.' });
    } finally {
      setNameBusy(false);
    }
  };

  const savePassword = async () => {
    if (!cloud && !curPass) {
      setPassMsg({ ok: false, text: isEn ? 'Enter your current password.' : 'Vui lòng nhập mật khẩu hiện tại.' });
      return;
    }
    if (newPass.length < 6) {
      setPassMsg({ ok: false, text: isEn ? 'New password must be at least 6 characters.' : 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg({ ok: false, text: isEn ? 'Password confirmation does not match.' : 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setPassBusy(true);
    try {
      if (cloud) {
        await cloudUpdatePassword(newPass);
      } else {
        const ok = await changeLocalPassword(user.email, curPass, newPass);
        if (!ok) {
          setPassMsg({ ok: false, text: isEn ? 'Current password is incorrect.' : 'Mật khẩu hiện tại không đúng.' });
          return;
        }
      }
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
      setPassMsg({
        ok: true,
        text: isEn ? 'Password changed. Use it on your next sign-in.' : 'Đã đổi mật khẩu. Dùng mật khẩu mới cho lần đăng nhập sau.',
      });
    } catch {
      setPassMsg({ ok: false, text: isEn ? 'Could not change the password on the server.' : 'Không đổi được mật khẩu trên máy chủ.' });
    } finally {
      setPassBusy(false);
    }
  };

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
              <h2 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 leading-tight truncate">
                {isEn ? 'Your account' : 'Tài khoản của bạn'}
              </h2>
              <span className="text-xs text-stone-500 block truncate">
                {isEn ? 'Session, role & quick shortcuts' : 'Phiên đăng nhập, phân quyền & lối tắt'}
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
          {/* Active account card - stacks cleanly on narrow screens */}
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
                  {isSuperAdmin ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs shrink-0 whitespace-nowrap">
                      <Crown className="w-3 h-3" />
                      <span>Super Admin</span>
                    </span>
                  ) : isAdmin ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs shrink-0 whitespace-nowrap">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Admin Nhỏ</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase shrink-0 whitespace-nowrap">
                      {isEn ? 'Member' : 'Người Dùng'}
                    </span>
                  )}
                </div>
                <span className="text-xs text-stone-500 block break-all mt-0.5">{user.email}</span>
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
                  className="w-full px-3.5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-md"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Open my page' : 'Xem Trang Cá Nhân'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {(isSuperAdmin || isAdmin) && onNavigateToAdmin && (
                <>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 font-medium">
                    {isSuperAdmin
                      ? isEn ? 'This account has full system permissions.' : 'Tài khoản có toàn quyền hệ thống.'
                      : isEn ? 'This account can approve photos & recipes.' : 'Tài khoản có quyền duyệt ảnh & công thức.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToAdmin();
                    }}
                    className="w-full px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-md"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open Admin Dashboard' : 'Vào Trang Admin'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Đổi tên hiển thị & đổi mật khẩu */}
          {!isGuestSession && (
            <div className="space-y-2">
              <div className="rounded-2xl border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => togglePanel('name')}
                  aria-expanded={openPanel === 'name'}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700/50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <PencilLine className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    {isEn ? 'Change display name' : 'Đổi tên hiển thị'}
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${openPanel === 'name' ? 'rotate-180' : ''}`} />
                </button>
                {openPanel === 'name' && (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-2 border-t border-stone-200/80 dark:border-stone-700/80">
                    <label className="text-[11px] font-medium text-stone-500 dark:text-stone-400 block">
                      {isEn ? 'Shown on your page, posts and comments' : 'Hiện ở trang cá nhân, bài đăng và bình luận'}
                    </label>
                    <input
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={40}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-800 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
                    />
                    {nameMsg && (
                      <p className={`text-[11px] font-medium ${nameMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {nameMsg.text}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => void saveName()}
                      disabled={nameBusy}
                      className="w-full px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {nameBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{nameBusy ? (isEn ? 'Saving…' : 'Đang lưu…') : (isEn ? 'Save name' : 'Lưu tên')}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => togglePanel('password')}
                  aria-expanded={openPanel === 'password'}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700/50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    {isEn ? 'Change password' : 'Đổi mật khẩu'}
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${openPanel === 'password' ? 'rotate-180' : ''}`} />
                </button>
                {openPanel === 'password' && (
                  <div className="px-3.5 pb-3.5 pt-2 space-y-2 border-t border-stone-200/80 dark:border-stone-700/80">
                    {!cloud && (
                      <input
                        type="password"
                        value={curPass}
                        onChange={(e) => setCurPass(e.target.value)}
                        placeholder={isEn ? 'Current password' : 'Mật khẩu hiện tại'}
                        autoComplete="current-password"
                        className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
                      />
                    )}
                    <input
                      type="password"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      placeholder={isEn ? 'New password (6+ characters)' : 'Mật khẩu mới (từ 6 ký tự)'}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
                    />
                    <input
                      type="password"
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      placeholder={isEn ? 'Confirm new password' : 'Nhập lại mật khẩu mới'}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
                    />
                    {passMsg && (
                      <p className={`text-[11px] font-medium ${passMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {passMsg.text}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => void savePassword()}
                      disabled={passBusy}
                      className="w-full px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {passBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{passBusy ? (isEn ? 'Changing…' : 'Đang đổi…') : (isEn ? 'Change password' : 'Đổi mật khẩu')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {cloud && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 text-[11px] leading-snug text-sky-900 dark:text-sky-200">
              <Cloud className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? 'Signed in via Supabase. Signing out clears this device session; your data stays on the server.'
                  : 'Đang đăng nhập qua Supabase. Đăng xuất xóa phiên trên thiết bị; dữ liệu vẫn giữ trên máy chủ.'}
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

          <p className="text-[11px] text-center text-stone-400 dark:text-stone-500">
            {isEn
              ? 'Full sign-in / register lives on the dedicated login page.'
              : 'Đăng nhập / đăng ký đầy đủ nằm ở trang đăng nhập riêng.'}
          </p>
        </div>
      </div>
    </div>
  );
};