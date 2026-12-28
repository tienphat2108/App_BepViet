import React, { useEffect, useMemo, useState } from 'react';
import { localDateKey } from '../utils/localDate';
import {
  Calendar,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import type { AppPreferences, Language, User } from '../types';
import { EditableAvatar } from './UserAvatar';
import { cloudUpdateDisplayName, cloudUpdatePassword, isCloudConfigured } from '../services/cloudSync';
import { changeLocalPassword, getPasswordChangedAt, recordPasswordChanged } from '../services/localCredentials';
import { playSound } from '../services/sound';
import { validateMinimumAge, MIN_ACCOUNT_AGE } from '../utils/ageVerification';
import { checkPasswordRules, passwordRuleError } from '../utils/password';

interface AccountSettingsSectionProps {
  user: User;
  authed: boolean;
  language: Language;
  prefs: AppPreferences;
  onUpdateUser: (next: User) => void;
  onUpdatePrefs: React.Dispatch<React.SetStateAction<AppPreferences>>;
  onOpenAuth: () => void;
}

const PROVIDER_LABELS: Record<User['provider'], { vi: string; en: string }> = {
  email: { vi: 'Tài khoản Email', en: 'Email account' },
  google: { vi: 'Liên kết Gmail', en: 'Gmail linked' },
  facebook: { vi: 'Liên kết Facebook', en: 'Facebook linked' },
  zalo: { vi: 'Liên kết Zalo', en: 'Zalo linked' },
  x: { vi: 'Liên kết X', en: 'X linked' },
  instagram: { vi: 'Liên kết Instagram', en: 'Instagram linked' },
  apple: { vi: 'Liên kết Apple', en: 'Apple linked' },
  guest: { vi: 'Khách', en: 'Guest' },
};

function normalizePhone(raw: string): string {
  return raw.replace(/[\s.-]/g, '').trim();
}

function validatePhone(raw: string, isEn: boolean): string | null {
  const cleaned = normalizePhone(raw);
  if (!cleaned) return null;
  if (!/^(\+?84|0)[0-9]{8,10}$/.test(cleaned)) {
    return isEn
      ? 'Enter a valid phone number (e.g. 0912345678 or +84912345678).'
      : 'Số điện thoại chưa đúng định dạng (ví dụ: 0912345678 hoặc +84912345678).';
  }
  return null;
}

export const AccountSettingsSection: React.FC<AccountSettingsSectionProps> = ({
  user,
  authed,
  language,
  prefs,
  onUpdateUser,
  onUpdatePrefs,
  onOpenAuth,
}) => {
  const isEn = language === 'en';
  const cloud = isCloudConfigured;
  const isGuest = !authed || user.provider === 'guest';

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [birthDate, setBirthDate] = useState(user.birthDate ?? '');
  const [city, setCity] = useState(user.city ?? '');
  const [bio, setBio] = useState(user.bio ?? '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showCur, setShowCur] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [passChangedTick, setPassChangedTick] = useState(0);

  useEffect(() => {
    setName(user.name);
    setPhone(user.phone ?? '');
    setBirthDate(user.birthDate ?? '');
    setCity(user.city ?? '');
    setBio(user.bio ?? '');
  }, [user.id, user.name, user.phone, user.birthDate, user.city, user.bio]);

  const lastPassChanged = useMemo(() => {
    const iso = getPasswordChangedAt(user.email);
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(isEn ? 'en-GB' : 'vi-VN');
  }, [user.email, isEn, passChangedTick]);

  const dirty =
    name.trim().replace(/\s+/g, ' ') !== user.name ||
    normalizePhone(phone) !== normalizePhone(user.phone ?? '') ||
    birthDate !== (user.birthDate ?? '') ||
    city.trim() !== (user.city ?? '') ||
    bio.trim() !== (user.bio ?? '');

  const todayIso = localDateKey();

  if (isGuest) {
    return (
      <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/50 p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <UserRound className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm mx-auto">
          <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            {isEn ? 'Sign in to manage your account' : 'Đăng nhập để quản lý tài khoản'}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
            {isEn
              ? 'Update your display name, phone number, personal details, avatar, and password settings once you sign in.'
              : 'Đổi tên hiển thị, thêm số điện thoại, ngày sinh, ảnh đại diện và quản lý mật khẩu ngay sau khi đăng nhập.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-11 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shadow-sm"
        >
          {isEn ? 'Sign in' : 'Đăng nhập ngay'}
        </button>
      </div>
    );
  }

  const resetProfileForm = () => {
    setName(user.name);
    setPhone(user.phone ?? '');
    setBirthDate(user.birthDate ?? '');
    setCity(user.city ?? '');
    setBio(user.bio ?? '');
    setProfileMsg(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);

    const cleanName = name.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2 || cleanName.length > 40) {
      setProfileMsg({
        ok: false,
        text: isEn ? 'Display name must be between 2 and 40 characters.' : 'Tên hiển thị cần từ 2 đến 40 ký tự.',
      });
      return;
    }

    const phoneErr = validatePhone(phone, isEn);
    if (phoneErr) {
      setProfileMsg({ ok: false, text: phoneErr });
      return;
    }

    if (birthDate) {
      const ageCheck = validateMinimumAge(birthDate);
      if (!ageCheck.ok) {
        setProfileMsg({
          ok: false,
          text:
            ageCheck.reason === 'underage'
              ? isEn
                ? `Account holders must be at least ${MIN_ACCOUNT_AGE} years old.`
                : `Chủ tài khoản cần từ đủ ${MIN_ACCOUNT_AGE} tuổi trở lên.`
              : isEn
                ? 'Please choose a valid date of birth.'
                : 'Ngày sinh chưa hợp lệ.',
        });
        return;
      }
    }

    const cleanPhone = normalizePhone(phone) || undefined;
    const cleanCity = city.trim() || undefined;
    const cleanBio = bio.trim() || undefined;
    const cleanBirthDate = birthDate || undefined;

    setProfileBusy(true);
    try {
      if (cloud && user.provider === 'email' && cleanName !== user.name) {
        await cloudUpdateDisplayName(cleanName);
      }
      onUpdateUser({
        ...user,
        name: cleanName,
        phone: cleanPhone,
        birthDate: cleanBirthDate,
        city: cleanCity,
        bio: cleanBio,
      });
      playSound('success');
      setProfileMsg({
        ok: true,
        text: isEn ? 'Account information saved.' : 'Đã lưu thông tin tài khoản.',
      });
    } catch {
      setProfileMsg({
        ok: false,
        text: isEn ? 'Could not update your profile. Please try again.' : 'Không thể cập nhật hồ sơ lúc này. Vui lòng thử lại.',
      });
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (!cloud && !curPass) {
      setPassMsg({
        ok: false,
        text: isEn ? 'Enter your current password.' : 'Vui lòng nhập mật khẩu hiện tại.',
      });
      return;
    }
    const err = passwordRuleError(newPass, isEn);
    if (err) {
      setPassMsg({ ok: false, text: err });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg({
        ok: false,
        text: isEn ? 'Password confirmation does not match.' : 'Mật khẩu xác nhận không khớp.',
      });
      return;
    }

    setPassBusy(true);
    try {
      if (cloud) {
        await cloudUpdatePassword(newPass);
        recordPasswordChanged(user.email);
      } else {
        const ok = await changeLocalPassword(user.email, curPass, newPass);
        if (!ok) {
          setPassMsg({
            ok: false,
            text: isEn ? 'Current password is incorrect.' : 'Mật khẩu hiện tại không đúng.',
          });
          return;
        }
      }
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
      setPassChangedTick((tick) => tick + 1);
      playSound('success');
      setPassMsg({
        ok: true,
        text: isEn ? 'Password updated successfully.' : 'Đã đổi mật khẩu thành công.',
      });
    } catch {
      setPassMsg({
        ok: false,
        text: isEn ? 'Could not change password. Please try again.' : 'Không thể đổi mật khẩu. Vui lòng thử lại.',
      });
    } finally {
      setPassBusy(false);
    }
  };

  const rules = checkPasswordRules(newPass);
  const providerMeta = PROVIDER_LABELS[user.provider] ?? PROVIDER_LABELS.email;

  return (
    <div className="space-y-4">
      {/* 1. Identity & Avatar Banner */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-gradient-to-br from-amber-50/70 via-white to-stone-50 dark:from-stone-800/80 dark:via-stone-900 dark:to-stone-800/60 p-4 sm:p-5">
        <EditableAvatar
          user={user}
          onUpdateUser={onUpdateUser}
          language={language}
          sizeClass="w-16 h-16 sm:w-20 sm:h-20 rounded-full ring-2 ring-amber-500/35 shadow-sm"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 truncate">
                {user.name}
              </h3>
              {user.role === 'admin' ? (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Admin
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                  {isEn ? 'Member' : 'Thành viên'}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
              {user.email}
              <span className="mx-1.5 text-stone-300 dark:text-stone-600" aria-hidden="true">·</span>
              <span>{isEn ? providerMeta.en : providerMeta.vi}</span>
              {user.joinedDate ? ` · ${isEn ? 'Joined' : 'Tham gia'} ${user.joinedDate}` : ''}
            </p>
          </div>
        </EditableAvatar>
      </div>

      {/* 2. Personal Information Form */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              {isEn ? 'Personal information' : 'Thông tin cá nhân'}
            </h4>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? 'Manage your display name, phone number, and personal profile.'
                : 'Cập nhật tên hiển thị, số điện thoại và hồ sơ cá nhân của bạn.'}
            </p>
          </div>
          {dirty && (
            <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
              {isEn ? 'Unsaved' : 'Chưa lưu'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Display Name */}
          <label className="block space-y-1.5">
            <span className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
              <span>{isEn ? 'Display name' : 'Tên hiển thị'} *</span>
              <span className="text-[10px] font-medium text-stone-400 tabular-nums">{name.trim().length}/40</span>
            </span>
            <div className="relative">
              <UserRound className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (profileMsg) setProfileMsg(null);
                }}
                maxLength={40}
                required
                placeholder={isEn ? 'Your name in Bếp Việt' : 'Tên hiển thị trên Bếp Việt'}
                className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:bg-white dark:focus:bg-stone-900 focus:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-colors"
              />
            </div>
          </label>

          {/* Phone Number */}
          <label className="block space-y-1.5">
            <span className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
              <span>{isEn ? 'Phone number' : 'Số điện thoại'}</span>
              <span className="text-[10px] font-medium text-stone-400">{isEn ? 'Private' : 'Riêng tư'}</span>
            </span>
            <div className="relative">
              <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (profileMsg) setProfileMsg(null);
                }}
                maxLength={16}
                placeholder="0912 345 678"
                className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:bg-white dark:focus:bg-stone-900 focus:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-colors tabular-nums"
              />
            </div>
          </label>

          {/* Email (read-only) */}
          <label className="block space-y-1.5">
            <span className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
              <span>{isEn ? 'Login email' : 'Email đăng nhập'}</span>
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                {isEn ? 'Linked' : 'Đã liên kết'}
              </span>
            </span>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                value={user.email}
                readOnly
                disabled
                aria-label={isEn ? 'Login email' : 'Email đăng nhập'}
                className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-stone-200/80 dark:border-stone-700/70 bg-stone-100/80 dark:bg-stone-900/50 text-xs font-medium text-stone-500 dark:text-stone-400 cursor-not-allowed"
              />
            </div>
          </label>

          {/* Date of Birth */}
          <label className="block space-y-1.5">
            <span className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
              <span>{isEn ? 'Date of birth' : 'Ngày sinh'}</span>
              <span className="text-[10px] font-medium text-stone-400">{isEn ? 'Private' : 'Riêng tư'}</span>
            </span>
            <div className="relative">
              <Calendar className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={birthDate}
                max={todayIso}
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  if (profileMsg) setProfileMsg(null);
                }}
                className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:bg-white dark:focus:bg-stone-900 focus:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-colors"
              />
            </div>
          </label>

          {/* City / Province */}
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-[11px] font-bold text-stone-600 dark:text-stone-300">
              {isEn ? 'City / Province' : 'Tỉnh / Thành phố'}
            </span>
            <div className="relative">
              <MapPin className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (profileMsg) setProfileMsg(null);
                }}
                maxLength={60}
                placeholder={isEn ? 'e.g. Ho Chi Minh City, Ha Noi, Da Nang...' : 'Ví dụ: TP. Hồ Chí Minh, Hà Nội, Đà Nẵng...'}
                className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:bg-white dark:focus:bg-stone-900 focus:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-colors"
              />
            </div>
          </label>

          {/* Bio */}
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
              <span>{isEn ? 'Short bio' : 'Giới thiệu bản thân'}</span>
              <span className="text-[10px] font-medium text-stone-400 tabular-nums">{bio.length}/160</span>
            </span>
            <textarea
              value={bio}
              onChange={(e) => {
                setBio(e.target.value);
                if (profileMsg) setProfileMsg(null);
              }}
              maxLength={160}
              rows={2}
              placeholder={isEn ? 'A few words about your cooking style or favorite dishes...' : 'Vài dòng về sở thích nấu ăn hoặc món tủ của bạn...'}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:bg-white dark:focus:bg-stone-900 focus:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-colors resize-none"
            />
          </label>
        </div>

        <p className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 shrink-0 text-stone-400" />
          <span>
            {isEn
              ? 'Your phone number and date of birth stay private and are only visible to you.'
              : 'Số điện thoại và ngày sinh được giữ riêng tư, chỉ hiển thị với riêng bạn.'}
          </span>
        </p>

        {profileMsg && (
          <p
            className={`text-xs font-semibold flex items-center gap-1.5 ${
              profileMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {profileMsg.ok && <Check className="w-3.5 h-3.5 shrink-0" />}
            <span>{profileMsg.text}</span>
          </p>
        )}

        <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
          {dirty && (
            <button
              type="button"
              onClick={resetProfileForm}
              className="min-h-10 px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isEn ? 'Discard' : 'Hoàn tác'}
            </button>
          )}
          <button
            type="submit"
            disabled={profileBusy || !dirty}
            className="min-h-10 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 disabled:hover:bg-amber-600 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm"
          >
            {profileBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{profileBusy ? (isEn ? 'Saving...' : 'Đang lưu...') : isEn ? 'Save changes' : 'Lưu thông tin'}</span>
          </button>
        </div>
      </form>

      {/* 3. Password & Security Card */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/50 overflow-hidden">
        <button
          type="button"
          onClick={() => {
            setPasswordOpen((prev) => !prev);
            setPassMsg(null);
          }}
          aria-expanded={passwordOpen}
          className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-stone-50 dark:hover:bg-stone-800/80 transition-colors"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {isEn ? 'Change password' : 'Đổi mật khẩu'}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                {lastPassChanged
                  ? isEn
                    ? `Last updated on ${lastPassChanged}`
                    : `Đổi gần nhất ngày ${lastPassChanged}`
                  : isEn
                    ? 'Requires 8+ characters with letters, numbers & special symbols.'
                    : 'Yêu cầu tối thiểu 8 ký tự gồm chữ, số và ký tự đặc biệt.'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-stone-400 shrink-0 transition-transform ${passwordOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {passwordOpen && (
          <form
            onSubmit={(e) => void handleSavePassword(e)}
            className="px-4 pb-4 pt-3 border-t border-stone-100 dark:border-stone-700/70 space-y-3"
          >
            {!cloud && (
              <div className="relative">
                <input
                  type={showCur ? 'text' : 'password'}
                  value={curPass}
                  onChange={(e) => setCurPass(e.target.value)}
                  placeholder={isEn ? 'Current password' : 'Mật khẩu hiện tại'}
                  autoComplete="current-password"
                  className="w-full min-h-11 pl-3 pr-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowCur((prev) => !prev)}
                  aria-label={isEn ? 'Toggle current password visibility' : 'Hiện hoặc ẩn mật khẩu hiện tại'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  {showCur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder={isEn ? 'New password' : 'Mật khẩu mới'}
                  autoComplete="new-password"
                  className="w-full min-h-11 pl-3 pr-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={isEn ? 'Toggle new password visibility' : 'Hiện hoặc ẩn mật khẩu mới'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <input
                type={showNew ? 'text' : 'password'}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder={isEn ? 'Confirm new password' : 'Nhập lại mật khẩu mới'}
                autoComplete="new-password"
                className="w-full min-h-11 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
              {[
                { ok: rules.minLength, vi: 'Tối thiểu 8 ký tự', en: '8+ characters' },
                { ok: rules.hasLetter, vi: 'Có chữ cái', en: 'Letters' },
                { ok: rules.hasNumber, vi: 'Có chữ số', en: 'Numbers' },
                { ok: rules.hasSpecial, vi: 'Ký tự đặc biệt', en: 'Special char' },
              ].map((item) => (
                <span
                  key={item.vi}
                  className={`px-2 py-1 rounded-lg border flex items-center gap-1 font-medium ${
                    item.ok
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                      : 'bg-stone-50 dark:bg-stone-900/60 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                  }`}
                >
                  <Check className={`w-3 h-3 shrink-0 ${item.ok ? 'opacity-100' : 'opacity-30'}`} />
                  <span className="truncate">{isEn ? item.en : item.vi}</span>
                </span>
              ))}
            </div>

            {passMsg && (
              <p
                className={`text-xs font-semibold ${
                  passMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {passMsg.text}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={passBusy}
                className="min-h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {passBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{passBusy ? (isEn ? 'Updating...' : 'Đang cập nhật...') : isEn ? 'Update password' : 'Cập nhật mật khẩu'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Password Change Reminder (1-2 months, mandatory) */}
        <div className="p-4 border-t border-stone-100 dark:border-stone-700/70 space-y-2.5 bg-stone-50/50 dark:bg-stone-900/30">
          <div>
            <p className="text-xs font-bold text-stone-800 dark:text-stone-100">
              {isEn ? 'Periodic password change reminder' : 'Nhắc đổi mật khẩu định kỳ'}
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? 'Always active on a continuous 1-month or 2-month cycle to protect your account.'
                : 'Luôn bật liên tục theo chu kỳ 1 tháng hoặc 2 tháng để giữ tài khoản an toàn.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([1, 2] as const).map((months) => {
              const active = prefs.passwordReminderMonths === months;
              return (
                <button
                  key={months}
                  type="button"
                  onClick={() => onUpdatePrefs((prev) => ({ ...prev, passwordReminderMonths: months }))}
                  aria-pressed={active}
                  className={`min-h-10 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    active
                      ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                      : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-400'
                  }`}
                >
                  {months === 1
                    ? isEn ? 'Every 1 month (Default)' : 'Mỗi 1 tháng (Mặc định)'
                    : isEn ? 'Every 2 months' : 'Mỗi 2 tháng'}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
