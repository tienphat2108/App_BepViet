import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Palette, Trash2 } from 'lucide-react';
import { Language, User } from '../types';
import { defaultAvatarDataUrl, randomAvatarSeed, readAvatarFile, SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { isAdminRole } from '../utils/roles';

interface UserAvatarProps {
  name: string;
  avatar?: string;
  seed?: string;
  isAdmin?: boolean;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatar,
  seed,
  isAdmin = false,
  className = 'w-8 h-8 rounded-full',
}) => {
  const fallback = isAdmin ? SYSTEM_LOGO_AVATAR : defaultAvatarDataUrl(seed || name);
  const [failed, setFailed] = useState(false);
  const src = isAdmin
    ? SYSTEM_LOGO_AVATAR
    : !failed && avatar && avatar.trim()
      ? avatar
      : fallback;

  useEffect(() => {
    setFailed(false);
  }, [avatar]);

  return (
    <img
      src={src}
      alt={name}
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover shrink-0 bg-stone-200 dark:bg-stone-700`}
    />
  );
};

interface EditableAvatarProps {
  user: User;
  onUpdateUser: (user: User) => void;
  language: Language;
  sizeClass?: string;
  showActions?: boolean;
  /** Nội dung thông tin bên cạnh ảnh đại diện; khi truyền vào, cụm nút đổi ảnh sẽ nằm gọn ngay dưới nội dung này. */
  children?: React.ReactNode;
}

export const EditableAvatar: React.FC<EditableAvatarProps> = ({
  user,
  onUpdateUser,
  language,
  sizeClass = 'w-20 h-20 rounded-full',
  showActions = true,
  children,
}) => {
  const isEn = language === 'en';
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
  }, []);

  const flash = (message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await readAvatarFile(file);
      onUpdateUser({ ...user, avatar: dataUrl });
      flash(isEn ? 'Profile photo updated.' : 'Đã cập nhật ảnh đại diện.');
    } catch (err) {
      const code = err instanceof Error ? err.message : 'decode-failed';
      flash(
        code === 'not-image'
          ? isEn ? 'Please choose an image file (JPG, PNG, WebP).' : 'Vui lòng chọn tệp ảnh (JPG, PNG, WebP).'
          : code === 'too-large'
            ? isEn ? 'Image is larger than 8 MB. Pick a smaller one.' : 'Ảnh lớn hơn 8 MB, hãy chọn ảnh nhỏ hơn.'
            : isEn ? 'Could not read this image. Try another file.' : 'Không đọc được ảnh này, hãy thử tệp khác.'
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const isAdminAccount = isAdminRole(user.role);
  const hasPhoto = Boolean(user.avatar && user.avatar.trim());

  const avatarCircle = (
    <div className="relative inline-block shrink-0">
      <UserAvatar
        name={user.name}
        avatar={isAdminAccount ? SYSTEM_LOGO_AVATAR : user.avatar}
        seed={user.avatarSeed || user.id}
        isAdmin={isAdminAccount}
        className={sizeClass}
      />
      {!isAdminAccount && (
        <>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            title={isEn ? 'Change profile photo' : 'Đổi ảnh đại diện'}
            aria-label={isEn ? 'Change profile photo' : 'Đổi ảnh đại diện'}
            className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-stone-900/90 hover:bg-amber-600 text-white border-2 border-white dark:border-stone-900 flex items-center justify-center shadow-md transition-colors disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </>
      )}
    </div>
  );

  const actionBar = showActions ? (
    isAdminAccount ? (
      <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
        {isEn
          ? 'System Admin avatar is always synced with the Bếp Việt logo.'
          : 'Ảnh đại diện Admin hệ thống luôn sử dụng logo chính thức của Bếp Việt.'}
      </p>
    ) : (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700/80 text-stone-700 dark:text-stone-200 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors flex items-center gap-1.5"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>{isEn ? 'Upload photo' : 'Tải ảnh lên'}</span>
        </button>
        {!hasPhoto && (
          <button
            type="button"
            onClick={() => onUpdateUser({ ...user, avatarSeed: randomAvatarSeed() })}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700/80 text-stone-700 dark:text-stone-200 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors flex items-center gap-1.5"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{isEn ? 'Shuffle color' : 'Đổi màu ngẫu nhiên'}</span>
          </button>
        )}
        {hasPhoto && (
          <button
            type="button"
            onClick={() => {
              onUpdateUser({ ...user, avatar: '' });
              flash(isEn ? 'Back to the default avatar.' : 'Đã về ảnh mặc định.');
            }}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isEn ? 'Remove photo' : 'Xóa ảnh'}</span>
          </button>
        )}
      </div>
    )
  ) : null;

  if (children) {
    return (
      <div className="flex items-start sm:items-center gap-4 w-full min-w-0">
        {avatarCircle}
        <div className="min-w-0 flex-1 space-y-2.5">
          {children}
          {actionBar}
          {notice && (
            <p role="status" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {notice}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2 shrink-0">
      {avatarCircle}
      {actionBar}
      {notice && (
        <span role="status" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </span>
      )}
    </div>
  );
};