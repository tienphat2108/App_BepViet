import React, { useState } from 'react';
import { 
  X, 
  Mail, 
  LogOut, 
  Check, 
  ShieldCheck, 
  User as UserIcon,
  Sparkles,
  Flame,
  Award
} from 'lucide-react';
import { User, Language } from '../types';

interface AuthModalProps {
  user: User;
  onClose: () => void;
  onUpdateUser: (user: User) => void;
  language: Language;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  onClose,
  onUpdateUser,
  language,
}) => {
  const isEn = language === 'en';

  const [inputEmail, setInputEmail] = useState(user.email || 'roghe2021@gmail.com');
  const [inputName, setInputName] = useState(user.name || 'Đầu Bếp Gia Đình');
  const [activeTab, setActiveTab] = useState<'profile' | 'switch'>('profile');
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  const handleProviderLogin = (provider: 'google' | 'facebook' | 'zalo' | 'apple') => {
    let providerName = 'Google';
    let avatarUrl = user.avatar;

    if (provider === 'google') {
      providerName = 'Google';
      avatarUrl = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';
    } else if (provider === 'facebook') {
      providerName = 'Facebook';
      avatarUrl = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80';
    } else if (provider === 'zalo') {
      providerName = 'Zalo';
      avatarUrl = 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80';
    }

    const updatedUser: User = {
      ...user,
      name: inputName.trim() || `Thành viên ${providerName}`,
      email: inputEmail.trim() || `${provider.toLowerCase()}@bepviet.vn`,
      provider,
      avatar: avatarUrl,
    };

    onUpdateUser(updatedUser);
    setJustLoggedIn(true);
    setTimeout(() => {
      setJustLoggedIn(false);
      onClose();
    }, 1200);
  };

  const handleSignOut = () => {
    const guestUser: User = {
      ...user,
      id: `guest-${Date.now()}`,
      name: 'Khách Ghé Thăm',
      email: 'guest@bepviet.vn',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
      provider: 'guest',
    };
    onUpdateUser(guestUser);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-stone-900 w-full max-w-md rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <h2 className="font-extrabold text-lg text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <UserIcon className="w-5 h-5 text-amber-500" />
            <span>{isEn ? 'User Account' : 'Tài Khoản & Đăng Nhập'}</span>
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Current Profile Card */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 flex items-center gap-4">
            <img
              src={user.avatar}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover ring-2 ring-amber-500/30 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base text-stone-900 dark:text-stone-100 truncate">
                  {user.name}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">
                  {user.provider}
                </span>
              </div>
              <span className="text-xs text-stone-500 block truncate">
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

          {justLoggedIn && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold rounded-xl flex items-center gap-2 border border-emerald-200">
              <Check className="w-4 h-4" />
              <span>Đăng nhập thành công! Đang lưu thông tin...</span>
            </div>
          )}

          {/* Login Options Section */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider block">
              {isEn ? 'Sign in with Social Providers' : 'Chọn Hình Thức Đăng Nhập'}
            </span>

            {/* Email / Name quick input */}
            <div className="space-y-2">
              <input
                type="text"
                value={inputName}
                onChange={(e) => setInputName(e.target.value)}
                placeholder="Tên của bạn..."
                className="w-full px-3.5 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none"
              />
              <input
                type="email"
                value={inputEmail}
                onChange={(e) => setInputEmail(e.target.value)}
                placeholder="Email Gmail (vd: roghe2021@gmail.com)..."
                className="w-full px-3.5 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none"
              />
            </div>

            {/* Google / Gmail button */}
            <button
              onClick={() => handleProviderLogin('google')}
              className="w-full py-2.5 px-4 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-100 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-3 shadow-xs transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span>Tiếp tục với Google / Gmail</span>
            </button>

            {/* Facebook button */}
            <button
              onClick={() => handleProviderLogin('facebook')}
              className="w-full py-2.5 px-4 bg-[#1877F2] hover:bg-[#166fe5] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-3 shadow-xs transition-colors"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
              <span>Đăng nhập với Facebook</span>
            </button>

            {/* Zalo button */}
            <button
              onClick={() => handleProviderLogin('zalo')}
              className="w-full py-2.5 px-4 bg-[#0068FF] hover:bg-[#005cd6] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-3 shadow-xs transition-colors"
            >
              <span className="font-black text-sm tracking-tighter">Zalo</span>
              <span>Đăng nhập bằng tài khoản Zalo</span>
            </button>
          </div>

          {/* Sign Out Option */}
          <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex justify-between items-center">
            <span className="text-xs text-stone-400">
              Dữ liệu được bảo mật an toàn trên thiết bị
            </span>
            <button
              onClick={handleSignOut}
              className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
