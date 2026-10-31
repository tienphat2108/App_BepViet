import React, { useState, useEffect } from 'react';
import { 
  X, 
  Mail, 
  Lock, 
  LogOut, 
  Check, 
  ShieldCheck, 
  Shield, 
  User as UserIcon,
  Crown,
  KeyRound,
  ArrowRight,
  Sparkles,
  Flame,
  Award,
  AlertCircle
} from 'lucide-react';
import { User, Language, UserRole } from '../types';
import { loadSystemUsers } from '../services/storage';

interface AuthModalProps {
  user: User;
  onClose: () => void;
  onUpdateUser: (user: User) => void;
  onNavigateToAdmin?: () => void;
  language: Language;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  onClose,
  onUpdateUser,
  onNavigateToAdmin,
  language,
}) => {
  const isEn = language === 'en';

  const [inputEmail, setInputEmail] = useState('');
  const [inputPassword, setInputPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Handle Login Submission
  const handleEmailPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const cleanEmail = inputEmail.trim().toLowerCase();
    const cleanPass = inputPassword.trim();

    if (!cleanEmail) {
      setErrorMessage(isEn ? 'Please enter your email.' : 'Vui lòng nhập địa chỉ email.');
      return;
    }

    // Role resolution based on system credentials
    let determinedRole: UserRole = 'user';
    let determinedName = 'Thành viên Bếp Việt';
    let avatarUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80';

    if (cleanEmail === 'admin@bepviet.vn' || cleanEmail === 'superadmin@bepviet.vn') {
      if (cleanPass && cleanPass !== 'admin123' && cleanPass !== 'admin') {
        setErrorMessage(isEn ? 'Incorrect Super Admin password. (Hint: admin123)' : 'Mật khẩu Super Admin không đúng. (Gợi ý: admin123)');
        return;
      }
      determinedRole = 'super_admin';
      determinedName = 'Quản Trị Viên Tối Cao (Super Admin)';
      avatarUrl = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';
    } else if (cleanEmail === 'mod@bepviet.vn' || cleanEmail === 'admin@bepviet.com') {
      if (cleanPass && cleanPass !== 'mod123' && cleanPass !== 'mod') {
        setErrorMessage(isEn ? 'Incorrect Moderator password. (Hint: mod123)' : 'Mật khẩu Admin nhỏ không đúng. (Gợi ý: mod123)');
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

    onUpdateUser(updatedUser);
    setSuccessMessage(
      isEn
        ? `Successfully logged in as ${determinedRole.toUpperCase()}!`
        : `Đăng nhập thành công! Vai trò: ${
            determinedRole === 'super_admin'
              ? 'Quản Trị Viên Tối Cao'
              : determinedRole === 'admin'
              ? 'Admin Nhỏ (Kiểm Duyệt)'
              : 'Người Dùng Tiêu Chuẩn'
          }`
    );

    setTimeout(() => {
      onClose();
    }, 900);
  };

  // Quick Account Switcher for Testing Roles
  const handleQuickSwitchRole = (targetRole: UserRole) => {
    let email = 'chef@bepviet.vn';
    let name = 'Đầu Bếp Gia Đình';
    let avatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';

    if (targetRole === 'super_admin') {
      email = 'admin@bepviet.vn';
      name = 'Quản Trị Viên Tối Cao (Super Admin)';
      avatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';
    } else if (targetRole === 'admin') {
      email = 'mod@bepviet.vn';
      name = 'Bếp Trưởng Kiểm Duyệt (Admin Nhỏ)';
      avatar = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80';
    } else {
      email = 'roghe2021@gmail.com';
      name = 'Đầu Bếp Gia Đình';
      avatar = 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80';
    }

    const updatedUser: User = {
      ...user,
      id: `user-${targetRole}-${Date.now()}`,
      name,
      email,
      role: targetRole,
      avatar,
      provider: 'google',
    };

    onUpdateUser(updatedUser);
    setSuccessMessage(
      targetRole === 'super_admin'
        ? 'Đã chuyển sang tài khoản Super Admin (Quyền cao nhất: Toàn quyền + Phân quyền người dùng)'
        : targetRole === 'admin'
        ? 'Đã chuyển sang tài khoản Admin Nhỏ (Chỉ xem trang Admin quản lý công thức & duyệt ảnh)'
        : 'Đã chuyển sang tài khoản Người Dùng Tiêu Chuẩn'
    );

    setTimeout(() => {
      onClose();
    }, 700);
  };

  // Sign out as guest
  const handleSignOut = () => {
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

  const isSuperAdmin = user.role === 'super_admin';
  const isAdmin = user.role === 'admin';

  return (
    <div 
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200"
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-stone-900 w-full max-w-lg rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between bg-stone-50/50 dark:bg-stone-800/40">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-sm">
              <UserIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                {isEn ? 'Account & Role Authentication' : 'Đăng Nhập & Phân Quyền Tài Khoản'}
              </h2>
              <span className="text-xs text-stone-500 block">
                {isEn ? 'Unified user and administrator portal' : 'Cổng đăng nhập hệ thống người dùng & ban quản trị'}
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
          {/* Active Profile Card with RBAC Badge */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/70 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 space-y-3">
            <div className="flex items-center gap-3.5">
              <img
                src={user.avatar}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover ring-2 ring-amber-500/30 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-base text-stone-900 dark:text-stone-100 truncate">
                    {user.name}
                  </span>

                  {/* Dynamic Role Badge */}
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

                <div className="flex items-center gap-3 mt-1.5 text-xs text-stone-600 dark:text-stone-400">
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

            {/* Quick Access to Admin Console if Account has permissions */}
            {(isSuperAdmin || isAdmin) && onNavigateToAdmin && (
              <div className="pt-2 border-t border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between">
                <span className="text-xs text-stone-600 dark:text-stone-300">
                  {isSuperAdmin 
                    ? 'Bạn có toàn quyền cao nhất và quản lý phân quyền.'
                    : 'Bạn có quyền quản lý công thức & duyệt ảnh.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToAdmin();
                  }}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Vào Trang Admin</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Feedback Messages */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 font-bold flex items-center gap-2 animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* SECTION 1: FAST ROLE SWITCHER (ONE-CLICK DEMO FOR USER & ADMINS) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider">
              {isEn ? 'Quick Switch Role Account (Demo)' : 'Chuyển Đổi Nhanh Tài Khoản Theo Quyền'}
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {/* Option 1: Super Admin */}
              <button
                type="button"
                onClick={() => handleQuickSwitchRole('super_admin')}
                className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                  isSuperAdmin
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 ring-2 ring-rose-500/30'
                    : 'bg-white dark:bg-stone-800/80 border-stone-200 dark:border-stone-700 hover:border-rose-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center">
                    <Crown className="w-4 h-4" />
                  </div>
                  {isSuperAdmin && <Check className="w-4 h-4 text-rose-600" />}
                </div>
                <div>
                  <span className="font-extrabold text-xs text-stone-900 dark:text-stone-100 block">
                    Super Admin
                  </span>
                  <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                    Toàn quyền + Phân quyền
                  </span>
                </div>
              </button>

              {/* Option 2: Admin Nhỏ */}
              <button
                type="button"
                onClick={() => handleQuickSwitchRole('admin')}
                className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                  isAdmin
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 ring-2 ring-indigo-500/30'
                    : 'bg-white dark:bg-stone-800/80 border-stone-200 dark:border-stone-700 hover:border-indigo-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  {isAdmin && <Check className="w-4 h-4 text-indigo-600" />}
                </div>
                <div>
                  <span className="font-extrabold text-xs text-stone-900 dark:text-stone-100 block">
                    Admin Nhỏ
                  </span>
                  <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                    Quản lý món & ảnh (Ẩn phân quyền)
                  </span>
                </div>
              </button>

              {/* Option 3: User */}
              <button
                type="button"
                onClick={() => handleQuickSwitchRole('user')}
                className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                  !isSuperAdmin && !isAdmin
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 ring-2 ring-emerald-500/30'
                    : 'bg-white dark:bg-stone-800/80 border-stone-200 dark:border-stone-700 hover:border-emerald-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                    <UserIcon className="w-4 h-4" />
                  </div>
                  {!isSuperAdmin && !isAdmin && <Check className="w-4 h-4 text-emerald-600" />}
                </div>
                <div>
                  <span className="font-extrabold text-xs text-stone-900 dark:text-stone-100 block">
                    Người Dùng
                  </span>
                  <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                    Nấu ăn thường (Không vào admin)
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* SECTION 2: REGULAR LOGIN FORM */}
          <form onSubmit={handleEmailPasswordSubmit} className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <span className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider block">
              {isEn ? 'Or Sign In with Email' : 'Hoặc Nhập Tài Khoản & Mật Khẩu'}
            </span>

            <div>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                <input
                  type="email"
                  value={inputEmail}
                  onChange={(e) => setInputEmail(e.target.value)}
                  placeholder="admin@bepviet.vn hoặc mod@bepviet.vn..."
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>
            </div>

            <div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                <input
                  type="password"
                  value={inputPassword}
                  onChange={(e) => setInputPassword(e.target.value)}
                  placeholder="Mật khẩu (ví dụ: admin123 hoặc mod123)..."
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>Đăng Nhập Vào Hệ Thống</span>
            </button>
          </form>

          {/* Sign Out Option */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-between items-center text-xs">
            <span className="text-stone-400 text-[11px]">
              Bảo mật tài khoản & phân quyền
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="font-semibold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất (Khách)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
