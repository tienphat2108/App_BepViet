import React, { useState } from 'react';
import { 
  X, 
  ShieldCheck, 
  Lock, 
  Mail, 
  AlertCircle, 
  CheckCircle2, 
  ArrowRight,
  KeyRound
} from 'lucide-react';
import { Language } from '../types';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdminLoginSuccess: (adminInfo: { email: string; name: string }) => void;
  language: Language;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onAdminLoginSuccess,
  language,
}) => {
  const isEn = language === 'en';

  const [emailOrUsername, setEmailOrUsername] = useState('admin@bepviet.vn');
  const [password, setPassword] = useState('admin123');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    setTimeout(() => {
      setIsLoading(false);
      // Valid admin credentials check
      const cleanUser = emailOrUsername.trim().toLowerCase();
      const cleanPass = password.trim();

      const isValid = 
        (cleanUser === 'admin@bepviet.vn' || cleanUser === 'admin') &&
        (cleanPass === 'admin123' || cleanPass === 'admin');

      if (isValid) {
        onAdminLoginSuccess({
          email: 'admin@bepviet.vn',
          name: 'Quản Trị Viên Hệ Thống (Super Admin)',
        });
        onClose();
      } else {
        setErrorMessage(
          isEn
            ? 'Invalid admin credentials. Please use admin@bepviet.vn / admin123'
            : 'Tài khoản hoặc mật khẩu quản trị không chính xác. Hãy dùng admin@bepviet.vn / admin123'
        );
      }
    }, 400);
  };

  const handleFillDemo = () => {
    setEmailOrUsername('admin@bepviet.vn');
    setPassword('admin123');
    setErrorMessage('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-stone-900 w-full max-w-md rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Bar */}
        <div className="p-6 bg-gradient-to-r from-stone-900 to-rose-950 text-white relative">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-600/30 border border-rose-500/40 flex items-center justify-center text-rose-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-rose-300 uppercase tracking-widest block">
                {isEn ? 'Restricted Access' : 'Khu Vực Riêng Biệt'}
              </span>
              <h2 className="text-xl font-black">
                {isEn ? 'Admin Portal Sign In' : 'Đăng Nhập Quản Trị Viên'}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 rounded-full text-stone-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            {isEn
              ? 'This dedicated access portal is reserved for Bếp Việt system administrators to manage recipes, verify user cooking photos, and moderate accounts.'
              : 'Cổng đăng nhập riêng biệt dành cho ban quản trị Bếp Việt nhằm kiểm duyệt ảnh thành phẩm của người dùng, quản lý công thức quốc tế và phân quyền hệ thống.'}
          </p>

          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Email / Username Input */}
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
              {isEn ? 'Admin Email or Username' : 'Tài Khoản Quản Trị (Email / Tên)'}
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
              <input
                type="text"
                required
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="admin@bepviet.vn"
                className="w-full pl-10 pr-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
            </div>
          </div>

          {/* Password Input */}
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
              {isEn ? 'Admin Password' : 'Mật Khẩu Quản Trị'}
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
            </div>
          </div>

          {/* Quick Demo Credentials Box */}
          <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200/80 dark:border-stone-700/80 text-xs text-stone-600 dark:text-stone-400 flex items-center justify-between gap-2">
            <div>
              <span className="block font-bold text-stone-800 dark:text-stone-200">
                Tài khoản mẫu: <span className="font-mono text-rose-600 dark:text-rose-400">admin@bepviet.vn</span>
              </span>
              <span className="block text-[11px] text-stone-500">
                Mật khẩu: <span className="font-mono text-rose-600 dark:text-rose-400">admin123</span>
              </span>
            </div>
            <button
              type="button"
              onClick={handleFillDemo}
              className="px-2.5 py-1 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-200 rounded-lg text-[11px] font-bold transition-colors"
            >
              Tự Điền
            </button>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <span>{isEn ? 'Authenticating...' : 'Đang Xác Thực...'}</span>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>{isEn ? 'Sign In as Administrator' : 'Đăng Nhập Quyền Quản Trị'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
