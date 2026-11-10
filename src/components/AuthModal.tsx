import React, { useEffect, useState } from 'react';
import { 
  X, 
  Mail, 
  Lock, 
  LogOut, 
  Check, 
  ShieldCheck, 
  User as UserIcon,
  Crown,
  KeyRound,
  ArrowRight,
  Flame,
  Award,
  AlertCircle,
  UserPlus,
  LogIn,
  CheckCircle2,
  Sparkles,
  Cloud,
  Loader2
} from 'lucide-react';
import { User, Language, UserRole, SystemUserAccount } from '../types';
import { loadSystemUsers, saveSystemUsers, loadUser } from '../services/storage';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  CloudError,
  SYNC_KEYS,
  cloudErrorMessage,
  cloudSendPasswordReset,
  cloudSignIn,
  cloudSignOut,
  cloudSignUp,
  cloudUpdatePassword,
  isCloudConfigured,
  type CloudErrorCode,
} from '../services/cloudSync';
import { hasCurrentConsent, saveConsent } from '../data/privacy';

interface AuthModalProps {
  user: User;
  onClose: () => void;
  onUpdateUser: (user: User) => void;
  onNavigateToAdmin?: () => void;
  language: Language;
  onOpenPrivacy: () => void;
  initialRecovery?: boolean;
  onRecoveryHandled?: () => void;
}

type AuthTab = 'login' | 'register';

function ConsentRow({
  checked,
  onChange,
  isEn,
  onOpenPrivacy,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  isEn: boolean;
  onOpenPrivacy: () => void;
  disabled: boolean;
}) {
  return (
    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
      />
      <span className="text-[11px] leading-snug text-stone-700 dark:text-stone-300">
        {isEn
          ? 'I agree to sync my account, health profile, food log, meal plan, shopping list and custom recipes to the server under the '
          : 'Tôi đồng ý cho Bếp Việt đồng bộ tài khoản, hồ sơ sức khỏe, nhật ký ăn uống, thực đơn, danh sách đi chợ và công thức tự tạo lên máy chủ theo '}
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onOpenPrivacy();
          }}
          className="font-bold text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
        >
          {isEn ? 'Privacy Policy' : 'Chính sách riêng tư'}
        </button>
        {isEn ? '. I can withdraw consent by signing out or deleting the account.' : '. Tôi có thể rút đồng ý bằng cách đăng xuất hoặc xóa tài khoản.'}
      </span>
    </label>
  );
}

export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  onClose,
  onUpdateUser,
  onNavigateToAdmin,
  language,
  onOpenPrivacy,
  initialRecovery = false,
  onRecoveryHandled,
}) => {
  const isEn = language === 'en';
  const cloud = isCloudConfigured;

  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  
  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register State
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Cloud state
  const [consent, setConsent] = useState(() => hasCurrentConsent());
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(initialRecovery && cloud);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Feedback State
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isRedirectingToAdmin, setIsRedirectingToAdmin] = useState(false);

  useModalA11y(true, onClose);

  useEffect(() => {
    if (!cloud) return;
    const handler = () => setRecovery(true);
    window.addEventListener('bepviet:cloud-recovery', handler);
    return () => window.removeEventListener('bepviet:cloud-recovery', handler);
  }, [cloud]);

  useEffect(() => {
    if (cloud && initialRecovery) setRecovery(true);
  }, [cloud, initialRecovery]);

  const cloudErrorText = (error: unknown): string => {
    const code = (error as { code?: CloudErrorCode })?.code;
    return cloudErrorMessage(code ?? 'server', language);
  };

  // A system account record holds that profile's progress, so signing in
  // restores the exact same XP / dish counts without a manual sync code.
  const withAccountProgress = (newUser: User): User => {
    const account = loadSystemUsers().find(
      (u) => u.id === newUser.id || u.email.toLowerCase() === newUser.email.toLowerCase()
    );
    if (!account) return newUser;
    return {
      ...newUser,
      xpPoints: account.xpPoints,
      dishesCookedCount: account.dishesCooked,
      level: Math.floor(account.xpPoints / 500) + 1,
    };
  };

  // Handle successful login and automatic routing for Admin accounts
  const processSuccessfulLogin = (newUser: User, successNotice: string) => {
    onUpdateUser(newUser);
    const hasAdminPowers = newUser.role === 'super_admin' || newUser.role === 'admin';

    if (hasAdminPowers && onNavigateToAdmin) {
      setIsRedirectingToAdmin(true);
      const roleText = newUser.role === 'super_admin' ? 'Super Admin (Tối Cao)' : 'Admin Nhỏ (Điều Hành)';
      setSuccessMessage(
        isEn
          ? `Logged in as ${roleText}! Redirecting you directly to the Admin Dashboard...`
          : `Đăng nhập thành công với quyền ${roleText}! Hệ thống đang đưa bạn thẳng vào Trang Quản Trị...`
      );

      // Auto redirect to Admin Console directly
      setTimeout(() => {
        onNavigateToAdmin();
        onClose();
      }, 700);
    } else {
      setSuccessMessage(successNotice);
      setTimeout(() => {
        onClose();
      }, 800);
    }
  };

  // 4. Cloud authentication (Supabase) — chỉ dùng khi máy chủ đã được cấu hình.
  const handleCloudLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPass = loginPassword.trim();

    if (!cleanEmail) {
      setErrorMessage(isEn ? 'Please enter your email.' : 'Vui lòng nhập địa chỉ email.');
      return;
    }
    if (!cleanPass) {
      setErrorMessage(isEn ? 'Please enter your password.' : 'Vui lòng nhập mật khẩu.');
      return;
    }
    if (!consent) {
      setErrorMessage(
        isEn ? 'Tick the consent box so your data can sync.' : 'Hãy tích ô đồng ý để dữ liệu được đồng bộ.'
      );
      return;
    }

    setBusy(true);
    try {
      const result = await cloudSignIn(cleanEmail, cleanPass);
      saveConsent();
      onUpdateUser(result.user);
      const dataKeys = result.applied.filter((key) => key !== SYNC_KEYS.profile);
      const role = result.user.role;
      const hasAdminPowers = role === 'super_admin' || role === 'admin';

      if (hasAdminPowers && onNavigateToAdmin) {
        setIsRedirectingToAdmin(true);
        setSuccessMessage(
          isEn
            ? `Signed in as ${role === 'super_admin' ? 'Super Admin' : 'Admin'}! Opening the Admin Dashboard...`
            : `Đăng nhập thành công với quyền ${
                role === 'super_admin' ? 'Super Admin (Tối Cao)' : 'Admin Nhỏ (Điều Hành)'
              }! Đang mở Trang Quản Trị...`
        );
        window.setTimeout(() => {
          onNavigateToAdmin();
          if (dataKeys.length) window.location.reload();
          else onClose();
        }, 800);
      } else {
        setSuccessMessage(
          dataKeys.length
            ? isEn
              ? 'Signed in! Applying cloud data...'
              : 'Đăng nhập thành công! Đã tải dữ liệu từ máy chủ, đang áp dụng...'
            : isEn
              ? 'Signed in and synced!'
              : 'Đăng nhập thành công và đã đồng bộ!'
        );
        window.setTimeout(() => {
          if (dataKeys.length) window.location.reload();
          else onClose();
        }, 900);
      }
    } catch (error) {
      setErrorMessage(cloudErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  const handleCloudRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPass = regPassword.trim();
    const cleanConfirm = regConfirmPassword.trim();

    if (!cleanName || !cleanEmail || !cleanPass) {
      setErrorMessage(isEn ? 'Please fill in all required fields.' : 'Vui lòng điền đầy đủ thông tin đăng ký.');
      return;
    }
    if (cleanPass.length < 6) {
      setErrorMessage(isEn ? 'Password must be at least 6 characters.' : 'Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setErrorMessage(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!consent) {
      setErrorMessage(
        isEn ? 'Tick the consent box to create a sync account.' : 'Hãy tích ô đồng ý để tạo tài khoản đồng bộ.'
      );
      return;
    }

    setBusy(true);
    try {
      const result = await cloudSignUp(cleanName, cleanEmail, cleanPass);
      if (result.needsConfirm) {
        setActiveTab('login');
        setRegPassword('');
        setRegConfirmPassword('');
        setSuccessMessage(
          isEn
            ? `Account created. Confirm the email sent to ${cleanEmail}, then sign in.`
            : `Đã tạo tài khoản. Mở email xác nhận gửi tới ${cleanEmail} rồi quay lại đăng nhập.`
        );
        return;
      }
      if (result.user) onUpdateUser(result.user);
      const dataKeys = result.applied.filter((key) => key !== SYNC_KEYS.profile);
      setSuccessMessage(
        dataKeys.length
          ? isEn
            ? 'Account created and cloud data applied. Reloading...'
            : 'Đã tạo tài khoản và áp dụng dữ liệu từ máy chủ. Đang tải lại...'
          : isEn
            ? 'Account created! Welcome to Bếp Việt.'
            : 'Đã tạo tài khoản! Chào mừng bạn đến với Bếp Việt.'
      );
      window.setTimeout(() => {
        if (dataKeys.length) window.location.reload();
        else onClose();
      }, 1000);
    } catch (error) {
      setErrorMessage(cloudErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    const email = loginEmail.trim().toLowerCase();
    if (!email) {
      setErrorMessage(
        isEn ? 'Enter your email above first, then tap "Forgot password".' : 'Nhập email ở trên rồi bấm "Quên mật khẩu".'
      );
      return;
    }
    setBusy(true);
    try {
      await cloudSendPasswordReset(email);
      setSuccessMessage(
        isEn ? `Reset link sent to ${email}. Check your inbox.` : `Đã gửi liên kết đặt lại mật khẩu tới ${email}.`
      );
    } catch (error) {
      setErrorMessage(cloudErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    const pass = newPassword.trim();
    if (pass.length < 6) {
      setErrorMessage(isEn ? 'Password must be at least 6 characters.' : 'Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (pass !== confirmNewPassword.trim()) {
      setErrorMessage(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.');
      return;
    }
    setBusy(true);
    try {
      await cloudUpdatePassword(pass);
      onUpdateUser(loadUser());
      setSuccessMessage(isEn ? 'Password updated. You are signed in.' : 'Đã đổi mật khẩu. Bạn đang được đăng nhập.');
      onRecoveryHandled?.();
      window.setTimeout(() => onClose(), 1200);
    } catch (error) {
      setErrorMessage(cloudErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  // 1. Social Login Handlers (Zalo, Facebook, X, Gmail)
  const handleSocialLogin = (provider: 'google' | 'facebook' | 'zalo' | 'x') => {
    setErrorMessage('');
    
    // Check if the current user email or predefined account matches roles
    let accountEmail = '';
    let accountName = '';
    let accountAvatar = '';
    let accountRole: UserRole = 'user';

    if (provider === 'google') {
      // Gmail login - defaults to Super Admin profile for seamless access
      accountEmail = 'roghe2021@gmail.com';
      accountName = 'Quản Trị Viên (Google)';
      accountAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';
      accountRole = 'super_admin'; // Super admin quyền lớn -> vào trang admin luôn
    } else if (provider === 'zalo') {
      accountEmail = 'zalo_chef@bepviet.vn';
      accountName = 'Thành Viên Zalo';
      accountAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80';
      accountRole = 'user';
    } else if (provider === 'facebook') {
      accountEmail = 'fb_chef@bepviet.vn';
      accountName = 'Đầu Bếp Facebook';
      accountAvatar = 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80';
      accountRole = 'user';
    } else {
      // X (Twitter)
      accountEmail = 'x_chef@bepviet.vn';
      accountName = 'Culinary Creator (X)';
      accountAvatar = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80';
      accountRole = 'user';
    }

    // Check systemUsers to see if this email has an assigned role
    const systemUsers = loadSystemUsers();
    const existing = systemUsers.find((u) => u.email.toLowerCase() === accountEmail.toLowerCase());
    if (existing) {
      accountRole = existing.role;
      accountName = existing.name;
    }

    const updatedUser: User = {
      ...user,
      id: `user-${provider}-${Date.now()}`,
      name: accountName,
      email: accountEmail,
      role: accountRole,
      avatar: accountAvatar,
      provider: provider === 'google' ? 'google' : 'guest',
    };

    const providerNames = {
      google: 'Google / Gmail',
      zalo: 'Zalo',
      facebook: 'Facebook',
      x: 'X (Twitter)',
    };

    processSuccessfulLogin(
      withAccountProgress(updatedUser),
      isEn
        ? `Logged in successfully via ${providerNames[provider]}!`
        : `Đăng nhập thành công qua ${providerNames[provider]}!`
    );
  };

  // 2. Email & Password Login Submission
  const handleEmailPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cloud) {
      void handleCloudLogin(e);
      return;
    }
    setErrorMessage('');
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPass = loginPassword.trim();

    if (!cleanEmail) {
      setErrorMessage(isEn ? 'Please enter your email.' : 'Vui lòng nhập địa chỉ email.');
      return;
    }

    // Role resolution based on system credentials
    let determinedRole: UserRole = 'user';
    let determinedName = 'Thành viên Bếp Việt';
    let avatarUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80';

    if (cleanEmail === 'admin@bepviet.vn' || cleanEmail === 'superadmin@bepviet.vn' || cleanEmail === 'roghe2021@gmail.com') {
      if (cleanPass && cleanPass !== 'admin123' && cleanPass !== 'admin') {
        setErrorMessage(isEn ? 'Incorrect password. (Super Admin password hint: admin123)' : 'Mật khẩu không đúng. (Gợi ý Super Admin: admin123)');
        return;
      }
      determinedRole = 'super_admin';
      determinedName = 'Quản Trị Viên Tối Cao (Super Admin)';
      avatarUrl = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';
    } else if (cleanEmail === 'mod@bepviet.vn' || cleanEmail === 'admin@bepviet.com') {
      if (cleanPass && cleanPass !== 'mod123' && cleanPass !== 'mod') {
        setErrorMessage(isEn ? 'Incorrect password. (Moderator password hint: mod123)' : 'Mật khẩu không đúng. (Gợi ý Admin Nhỏ: mod123)');
        return;
      }
      determinedRole = 'admin';
      determinedName = 'Bếp Trưởng Kiểm Duyệt (Admin Nhỏ)';
      avatarUrl = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80';
    } else {
      // Check in system users table if previously assigned a role
      const systemUsers = loadSystemUsers();
      const existing = systemUsers.find((u) => u.email.toLowerCase() === cleanEmail);
      if (existing) {
        determinedRole = existing.role;
        determinedName = existing.name;
        avatarUrl = existing.avatar;
      } else {
        determinedRole = 'user';
        determinedName = cleanEmail.split('@')[0];
      }
    }

    const updatedUser: User = {
      ...user,
      id: `user-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
      name: determinedName,
      email: cleanEmail,
      role: determinedRole,
      avatar: avatarUrl,
      provider: 'google',
    };

    processSuccessfulLogin(
      withAccountProgress(updatedUser),
      isEn ? 'Login successful!' : 'Đăng nhập thành công!'
    );
  };

  // 3. User Registration Submission
  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cloud) {
      void handleCloudRegister(e);
      return;
    }
    setErrorMessage('');

    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPass = regPassword.trim();
    const cleanConfirm = regConfirmPassword.trim();

    if (!cleanName || !cleanEmail || !cleanPass) {
      setErrorMessage(isEn ? 'Please fill in all required fields.' : 'Vui lòng điền đầy đủ thông tin đăng ký.');
      return;
    }

    if (cleanPass.length < 6) {
      setErrorMessage(isEn ? 'Password must be at least 6 characters.' : 'Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }

    if (cleanPass !== cleanConfirm) {
      setErrorMessage(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.');
      return;
    }

    // Register as new user
    const newUserAccount: SystemUserAccount = {
      id: `user-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      role: 'user',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
      joinedDate: new Date().toLocaleDateString('vi-VN'),
      status: 'active',
      dishesCooked: 0,
      xpPoints: 100,
      phone: '',
      assignedBy: 'Tự đăng ký',
    };

    // Save to system users storage
    const currentUsers = loadSystemUsers();
    saveSystemUsers([newUserAccount, ...currentUsers]);

    const registeredUser: User = {
      ...user,
      id: newUserAccount.id,
      name: cleanName,
      email: cleanEmail,
      role: 'user',
      avatar: newUserAccount.avatar,
      provider: 'guest',
      xpPoints: user.xpPoints + 100,
    };

    processSuccessfulLogin(
      registeredUser,
      isEn
        ? 'Account registered successfully! Welcome to Bếp Việt (+100 XP).'
        : 'Đăng ký tài khoản thành công! Chào mừng bạn gia nhập Bếp Việt (+100 XP).'
    );
  };

  // Helper to pre-fill test accounts
  const handleFillAccount = (email: string, pass: string) => {
    setActiveTab('login');
    setLoginEmail(email);
    setLoginPassword(pass);
    setErrorMessage('');
  };

  // Sign out as guest
  const finishLocalSignOut = () => {
    const guestUser: User = {
      ...user,
      id: `guest-${Date.now()}`,
      name: 'Khách Ghé Thăm',
      email: 'guest@bepviet.vn',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
      role: 'user',
      provider: 'guest',
    };
    onUpdateUser(guestUser);
    onClose();
  };

  const handleSignOut = () => {
    if (cloud) {
      setBusy(true);
      void cloudSignOut().finally(() => {
        setBusy(false);
        finishLocalSignOut();
      });
      return;
    }
    finishLocalSignOut();
  };

  const isSuperAdmin = user.role === 'super_admin';
  const isAdmin = user.role === 'admin';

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
        aria-label="Đăng nhập Bếp Việt"
        className="bg-white dark:bg-stone-900 w-full max-w-lg rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between bg-stone-50/70 dark:bg-stone-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-orange-500 text-white flex items-center justify-center shadow-md">
              <UserIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100 leading-tight">
                {isEn ? 'Account & Authentication' : 'Cổng Tài Khoản Bếp Việt'}
              </h2>
              <span className="text-xs text-stone-500 block">
                {cloud
                  ? isEn
                    ? 'Secure email + password via Supabase'
                    : 'Email + mật khẩu, xác thực qua Supabase'
                  : isEn
                    ? 'Local demo accounts — no sync server configured'
                    : 'Tài khoản demo cục bộ — chưa nối máy chủ đồng bộ'}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            title="Đóng cửa sổ (ESC)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 flex-1 overflow-y-auto space-y-5">
          {/* Active Account Profile Preview */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700/80">
            <div className="flex items-center gap-3.5">
              <img loading="lazy" decoding="async"
                src={user.avatar}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-2xl object-cover ring-2 ring-amber-500/30 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100 truncate">
                    {user.name}
                  </span>

                  {/* Role Badge */}
                  {isSuperAdmin ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs">
                      <Crown className="w-3 h-3" />
                      <span>Super Admin</span>
                    </span>
                  ) : isAdmin ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Admin Nhỏ</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase">
                      Người Dùng
                    </span>
                  )}
                </div>

                <span className="text-xs text-stone-500 block truncate mt-0.5">
                  {user.email}
                </span>

                <div className="flex items-center gap-3 mt-1 text-xs text-stone-600 dark:text-stone-400">
                  <span className="flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-orange-500 fill-current" />
                    <strong>{user.streakDays}</strong> ngày chuỗi
                  </span>
                  <span className="flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    <strong>{user.xpPoints}</strong> XP
                  </span>
                </div>
              </div>
            </div>

            {/* Direct button to Admin dashboard if currently logged in as admin */}
            {(isSuperAdmin || isAdmin) && onNavigateToAdmin && (
              <div className="mt-3 pt-3 border-t border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between">
                <span className="text-xs text-stone-600 dark:text-stone-300 font-medium">
                  {isSuperAdmin ? 'Tài khoản có toàn quyền hệ thống.' : 'Tài khoản có quyền duyệt ảnh & công thức.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToAdmin();
                  }}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md hover:shadow-lg"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Vào Trang Admin</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Feedback Alerts */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2.5 animate-in fade-in ${
              isRedirectingToAdmin 
                ? 'bg-rose-600 text-white shadow-lg' 
                : 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            }`}>
              {isRedirectingToAdmin ? (
                <Crown className="w-4 h-4 animate-bounce shrink-0" />
              ) : (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>{successMessage}</span>
            </div>
          )}

          {cloud && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 text-[11px] leading-snug text-sky-900 dark:text-sky-200">
              <Cloud className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? 'Accounts are verified by Supabase. Passwords are hashed on the server; this device only keeps the signed-in session. Signing in on another device restores your data.'
                  : 'Tài khoản được xác thực trên máy chủ Supabase. Mật khẩu do máy chủ băm; thiết bị chỉ giữ phiên đăng nhập. Đăng nhập trên thiết bị khác sẽ tải lại dữ liệu của bạn.'}
              </span>
            </div>
          )}

          {recovery ? (
            <form onSubmit={handleRecoverySubmit} className="space-y-3 animate-in fade-in duration-150">
              <div className="p-3 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-xl text-[11px] text-sky-800 dark:text-sky-200 flex items-start gap-2">
                <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? 'You opened a password reset link. Choose a new password for your account.'
                    : 'Bạn vừa mở liên kết đặt lại mật khẩu. Hãy đặt mật khẩu mới cho tài khoản.'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  {isEn ? 'New password' : 'Mật khẩu mới'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={isEn ? 'At least 6 characters...' : 'Ít nhất 6 ký tự...'}
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  {isEn ? 'Confirm new password' : 'Nhập lại mật khẩu mới'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder={isEn ? 'Repeat the new password...' : 'Nhập lại mật khẩu...'}
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busy ? (isEn ? 'Saving…' : 'Đang lưu…') : isEn ? 'Save new password' : 'Lưu mật khẩu mới'}</span>
              </button>
            </form>
          ) : (
            <>
          {/* SOCIAL LOGIN BUTTONS (ZALO, FACEBOOK, X, GMAIL) */}
          {!cloud && (
          <div className="space-y-2.5">
            <span className="block text-xs font-bold text-stone-600 dark:text-stone-400 uppercase tracking-wider">
              {isEn ? 'Sign in with Social Accounts' : 'Đăng nhập nhanh bằng'}
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* 1. Gmail / Google */}
              <button
                type="button"
                onClick={() => handleSocialLogin('google')}
                className="flex items-center justify-center gap-2 px-3 py-2.5 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700/80 border border-stone-200 dark:border-stone-700 rounded-xl shadow-xs transition-all hover:border-amber-400 group"
                title="Đăng nhập bằng Gmail (Tài khoản Super Admin mặc định)"
              >
                {/* Google G SVG */}
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                  Gmail
                </span>
              </button>

              {/* 2. Zalo */}
              <button
                type="button"
                onClick={() => handleSocialLogin('zalo')}
                className="flex items-center justify-center gap-2 px-3 py-2.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 border border-blue-200 dark:border-blue-800 rounded-xl shadow-xs transition-all group"
                title="Đăng nhập bằng Zalo"
              >
                <div className="w-4 h-4 rounded-full bg-[#0068FF] text-white flex items-center justify-center font-black text-[9px] shrink-0">
                  Z
                </div>
                <span className="text-xs font-bold text-[#0068FF] dark:text-blue-400">
                  Zalo
                </span>
              </button>

              {/* 3. Facebook */}
              <button
                type="button"
                onClick={() => handleSocialLogin('facebook')}
                className="flex items-center justify-center gap-2 px-3 py-2.5 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700/80 border border-stone-200 dark:border-stone-700 rounded-xl shadow-xs transition-all hover:border-blue-400 group"
                title="Đăng nhập bằng Facebook"
              >
                {/* Facebook 'f' SVG */}
                <svg className="w-4 h-4 fill-[#1877F2] shrink-0" viewBox="0 0 24 24">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
                <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                  Facebook
                </span>
              </button>

              {/* 4. X (Twitter) */}
              <button
                type="button"
                onClick={() => handleSocialLogin('x')}
                className="flex items-center justify-center gap-2 px-3 py-2.5 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700/80 border border-stone-200 dark:border-stone-700 rounded-xl shadow-xs transition-all hover:border-stone-400 group"
                title="Đăng nhập bằng X (Twitter)"
              >
                {/* X Logo SVG */}
                <svg className="w-3.5 h-3.5 fill-stone-900 dark:fill-stone-100 shrink-0" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                  X
                </span>
              </button>
            </div>
          </div>
          )}

          {/* TAB SWITCHER: ĐĂNG NHẬP / ĐĂNG KÝ TÀI KHOẢN */}
          <div className="pt-2">
            <div className="flex rounded-xl bg-stone-100 dark:bg-stone-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('login');
                  setErrorMessage('');
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'login'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isEn ? 'Sign In' : 'Đăng Nhập'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('register');
                  setErrorMessage('');
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'register'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Register Account' : 'Đăng Ký Tài Khoản'}</span>
              </button>
            </div>
          </div>

          {/* TAB CONTENT 1: ĐĂNG NHẬP (SIGN IN) */}
          {activeTab === 'login' && (
            <form onSubmit={handleEmailPasswordSubmit} className="space-y-3 animate-in fade-in duration-150">
              {/* Quick Fill Demo Badges */}
              {!cloud && (
              <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-800/50 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-amber-900 dark:text-amber-200 font-semibold">
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Tài khoản mẫu để thử nghiệm quyền:</span>
                  </span>
                </div>
                
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleFillAccount('admin@bepviet.vn', 'admin123')}
                    className="px-2.5 py-1 bg-white dark:bg-stone-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-800 dark:text-stone-200 hover:text-rose-600 border border-stone-200 dark:border-stone-700 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <Crown className="w-3 h-3 text-rose-600" />
                    <span>Super Admin (Quyền lớn nhất)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFillAccount('mod@bepviet.vn', 'mod123')}
                    className="px-2.5 py-1 bg-white dark:bg-stone-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-stone-800 dark:text-stone-200 hover:text-indigo-600 border border-stone-200 dark:border-stone-700 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <ShieldCheck className="w-3 h-3 text-indigo-600" />
                    <span>Admin Nhỏ (Duyệt bài)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFillAccount('mai.cuisine@gmail.com', 'user123')}
                    className="px-2.5 py-1 bg-white dark:bg-stone-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-stone-800 dark:text-stone-200 hover:text-emerald-600 border border-stone-200 dark:border-stone-700 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <UserIcon className="w-3 h-3 text-emerald-600" />
                    <span>Thành Viên Thường</span>
                  </button>
                </div>
              </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder={cloud ? 'email@example.com' : 'admin@bepviet.vn hoặc email của bạn...'}
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 gap-2">
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Mật khẩu
                  </label>
                  {cloud && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={busy}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isEn ? 'Forgot password?' : 'Quên mật khẩu?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Mật khẩu của bạn..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-rose-50/60 dark:bg-rose-950/30 rounded-xl border border-rose-200/60 dark:border-rose-900/40 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-1.5">
                <Crown className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Lưu ý:</strong> Tài khoản có quyền <strong>Admin</strong> hoặc <strong>Super Admin</strong> khi đăng nhập sẽ tự động được đưa thẳng vào Trang Quản Trị Hệ Thống ngay lập tức.
                </span>
              </div>

              {cloud && (
                <ConsentRow
                  checked={consent}
                  onChange={setConsent}
                  isEn={isEn}
                  onOpenPrivacy={onOpenPrivacy}
                  disabled={busy}
                />
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {busy
                    ? isEn
                      ? 'Signing in…'
                      : 'Đang đăng nhập…'
                    : isEn
                      ? 'Sign in'
                      : 'Đăng nhập'}
                </span>
              </button>
            </form>
          )}

          {/* TAB CONTENT 2: ĐĂNG KÝ TÀI KHOẢN (REGISTER) */}
          {activeTab === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3 animate-in fade-in duration-150">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Họ và Tên Hiển Thị
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Văn A, Bếp Nhà Mai..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Địa Chỉ Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Mật Khẩu (Ít nhất 6 ký tự)
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Nhập Lại Mật Khẩu
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Xác nhận lại mật khẩu..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              {cloud && (
                <ConsentRow
                  checked={consent}
                  onChange={setConsent}
                  isEn={isEn}
                  onOpenPrivacy={onOpenPrivacy}
                  disabled={busy}
                />
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {busy
                    ? isEn
                      ? 'Creating account…'
                      : 'Đang tạo tài khoản…'
                    : isEn
                      ? 'Create account'
                      : 'Đăng ký tài khoản'}
                </span>
              </button>
            </form>
          )}

          {/* Sign Out Option */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-between items-center text-xs">
            <span className="text-stone-400 text-[11px]">
              Bảo mật đa nền tảng & phân quyền tự động
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="font-semibold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{cloud ? (isEn ? 'Sign out' : 'Đăng xuất') : 'Đăng xuất (Khách)'}</span>
            </button>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
