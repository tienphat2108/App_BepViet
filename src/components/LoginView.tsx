import React, { useState } from 'react';
import {
  Mail,
  Lock,
  Check,
  User as UserIcon,
  KeyRound,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  UserPlus,
  LogIn,
  Loader2,
  UtensilsCrossed,
  ChefHat,
  Flame,
  Heart,
  Users,
  BookOpen,
  Sun,
  Moon,
  Eye,
  EyeOff,
} from 'lucide-react';
import { User, Language, SystemUserAccount, ThemeMode } from '../types';
import { loadSystemUsers, saveSystemUsers, loadUser, GUEST_USER } from '../services/storage';
import { saveLocalPassword, verifyLocalPassword } from '../services/localCredentials';
import { loadDemoAccounts } from '../services/demoAccounts';
import {
  SYNC_KEYS,
  cloudErrorMessage,
  cloudSendPasswordReset,
  cloudSignIn,
  cloudSignUp,
  cloudUpdatePassword,
  isCloudConfigured,
  type CloudErrorCode,
} from '../services/cloudSync';
import { saveConsent } from '../data/privacy';

interface LoginViewProps {
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (user: User) => void;
  onOpenPrivacy: () => void;
  initialRecovery?: boolean;
  onRecoveryHandled?: () => void;
  initialTab?: AuthTab;
  onBack?: () => void;
}

type AuthTab = 'login' | 'register';

const inputClass =
  'w-full pl-10 pr-10 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-400 transition-colors';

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

export const LoginView: React.FC<LoginViewProps> = ({
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onAuthenticated,
  onOpenPrivacy,
  initialRecovery = false,
  onRecoveryHandled,
  initialTab = 'login',
  onBack,
}) => {
  const isEn = language === 'en';
  const cloud = isCloudConfigured;
  const [baseUser] = useState<User>(() => GUEST_USER);

  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(initialRecovery && cloud);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const cloudErrorText = (error: unknown): string => {
    const code = (error as { code?: CloudErrorCode })?.code;
    return cloudErrorMessage(code ?? 'server', language);
  };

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

  const finish = (newUser: User, notice: string, reloadAfter = false) => {
    setSuccessMessage(notice);
    window.setTimeout(() => {
      onAuthenticated(newUser);
      if (reloadAfter) window.location.reload();
    }, 700);
  };

  // Tài khoản demo cục bộ xử lý tức thì; giữ trạng thái quay để người dùng
  // thấy phản hồi trước khi chuyển vào ứng dụng.
  const finishLocal = (newUser: User, notice: string) => {
    setBusy(true);
    window.setTimeout(() => {
      finish(newUser, notice);
      setBusy(false);
    }, 650);
  };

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
      setErrorMessage(isEn ? 'Tick the consent box so your data can sync.' : 'Hãy tích ô đồng ý để dữ liệu được đồng bộ.');
      return;
    }
    setBusy(true);
    try {
      saveConsent();
      const result = await cloudSignIn(cleanEmail, cleanPass);
      const dataKeys = result.applied.filter((key) => key !== SYNC_KEYS.profile);
      finish(
        result.user,
        dataKeys.length
          ? isEn ? 'Signed in! Applying cloud data...' : 'Đăng nhập thành công! Đã tải dữ liệu từ máy chủ, đang áp dụng...'
          : isEn ? 'Signed in and synced!' : 'Đăng nhập thành công và đã đồng bộ!',
        dataKeys.length > 0
      );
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
      setErrorMessage(isEn ? 'Tick the consent box to create a sync account.' : 'Hãy tích ô đồng ý để tạo tài khoản đồng bộ.');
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
      const dataKeys = result.applied.filter((key) => key !== SYNC_KEYS.profile);
      finish(
        result.user ? { ...result.user, avatar: '' } : baseUser,
        dataKeys.length
          ? isEn ? 'Account created and cloud data applied. Reloading...' : 'Đã tạo tài khoản và áp dụng dữ liệu từ máy chủ. Đang tải lại...'
          : isEn ? 'Account created! Welcome to Bếp Việt.' : 'Đã tạo tài khoản! Chào mừng bạn đến với Bếp Việt.',
        dataKeys.length > 0
      );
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
      setErrorMessage(isEn ? 'Enter your email above first, then tap "Forgot password".' : 'Nhập email ở trên rồi bấm "Quên mật khẩu".');
      return;
    }
    setBusy(true);
    try {
      await cloudSendPasswordReset(email);
      setSuccessMessage(isEn ? `Reset link sent to ${email}. Check your inbox.` : `Đã gửi liên kết đặt lại mật khẩu tới ${email}.`);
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
      onRecoveryHandled?.();
      finish(loadUser(), isEn ? 'Password updated. Signing you in...' : 'Đã đổi mật khẩu. Đang đăng nhập...');
    } catch (error) {
      setErrorMessage(cloudErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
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
    if (!cleanPass) {
      setErrorMessage(isEn ? 'Please enter your password.' : 'Vui lòng nhập mật khẩu.');
      return;
    }
    const demoAccount = (await loadDemoAccounts()).find((acc) => acc.email.toLowerCase() === cleanEmail);
    const existing = loadSystemUsers().find((u) => u.email.toLowerCase() === cleanEmail);
    if (!demoAccount && !existing) {
      setErrorMessage(
        isEn
          ? 'Account not found. Check the email or create a new account.'
          : 'Tài khoản không tồn tại. Kiểm tra lại email hoặc tạo tài khoản mới.'
      );
      return;
    }
    setBusy(true);
    const passwordOk = await verifyLocalPassword(cleanEmail, cleanPass);
    setBusy(false);
    if (!passwordOk) {
      setErrorMessage(isEn ? 'Incorrect password. Please try again.' : 'Mật khẩu không đúng. Vui lòng thử lại.');
      return;
    }
    // Đăng nhập lại đúng tài khoản thì giữ hồ sơ đã lưu (món đã đăng, yêu thích,
    // bài chia sẻ, hồ sơ sức khỏe); chỉ tài khoản khác mới bắt đầu hồ sơ trống.
    const saved = loadUser();
    const sameAccount = saved.email.toLowerCase() === cleanEmail;
    const updatedUser: User = {
      ...(sameAccount ? saved : baseUser),
      id: `user-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
      name: existing?.name ?? demoAccount?.name ?? cleanEmail.split('@')[0],
      email: cleanEmail,
      role: demoAccount?.role ?? existing?.role ?? 'user',
      avatar: existing?.avatar || (sameAccount ? saved.avatar : ''),
      provider: 'email',
    };
    finishLocal(withAccountProgress(updatedUser), isEn ? 'Login successful!' : 'Đăng nhập thành công!');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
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
    // Đăng ký lại bằng email đã có tài khoản sẽ chiếm vai trò cũ (kể cả admin),
    // nên chặn từ đầu: email đã tồn tại thì phải đăng nhập.
    const taken = loadSystemUsers().some((u) => u.email.toLowerCase() === cleanEmail);
    if (taken) {
      setErrorMessage(
        isEn
          ? 'This email already has an account. Please sign in instead.'
          : 'Email này đã có tài khoản. Hãy đăng nhập bằng mật khẩu của tài khoản đó.'
      );
      return;
    }
    const newUserAccount: SystemUserAccount = {
      id: `user-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      role: 'user',
      avatar: '',
      joinedDate: new Date().toLocaleDateString('vi-VN'),
      status: 'active',
      dishesCooked: 0,
      xpPoints: 100,
      phone: '',
      assignedBy: 'Tự đăng ký',
    };
    saveSystemUsers([newUserAccount, ...loadSystemUsers()]);
    await saveLocalPassword(cleanEmail, cleanPass);
    const registeredUser: User = {
      ...baseUser,
      id: newUserAccount.id,
      name: cleanName,
      email: cleanEmail,
      role: 'user',
      avatar: '',
      provider: 'email',
      xpPoints: baseUser.xpPoints + 100,
    };
    finishLocal(
      registeredUser,
      isEn ? 'Account registered successfully! Welcome to Bếp Việt (+100 XP).' : 'Đăng ký tài khoản thành công! Chào mừng bạn gia nhập Bếp Việt (+100 XP).'
    );
  };

  const handleGuest = () => {
    const guestUser: User = {
      ...baseUser,
      id: `guest-${Date.now()}`,
      name: isEn ? 'Guest Cook' : 'Khách Ghé Thăm',
      email: 'guest@bepviet.vn',
      avatar: '',
      role: 'user',
      provider: 'guest',
    };
    finish(guestUser, isEn ? 'Browsing as guest. Enjoy Bếp Việt!' : 'Vào bếp với tư cách khách. Chúc bạn ngon miệng!');
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-stone-100 dark:bg-stone-950 text-stone-900 dark:text-stone-100 font-sans">
      {/* Ambient background wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(60rem 40rem at 110% -10%, rgba(217,119,6,0.14), transparent 60%), radial-gradient(50rem 36rem at -10% 110%, rgba(225,29,72,0.12), transparent 60%)',
        }}
      />

      {/* Back to browsing (guest can return without signing in) */}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="absolute top-3 left-3 sm:top-5 sm:left-5 z-20 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/80 dark:bg-stone-900/80 backdrop-blur border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isEn ? 'Back to browsing' : 'Quay lại xem món'}</span>
        </button>
      )}

      {/* Top-right utility controls */}
      <div className="absolute top-3 right-3 sm:top-5 sm:right-5 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleLanguage}
          title={isEn ? 'Switch to Vietnamese' : 'Chuyển sang tiếng Anh'}
          className="px-2.5 py-2 rounded-lg bg-white/80 dark:bg-stone-900/80 backdrop-blur border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 transition-colors"
        >
          {language.toUpperCase()}
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          title={isEn ? 'Toggle light / dark' : 'Đổi giao diện Sáng / Tối'}
          className="p-2 rounded-lg bg-white/80 dark:bg-stone-900/80 backdrop-blur border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="relative z-10 min-h-screen grid lg:grid-cols-[1.05fr_1fr]">
        {/* Brand panel (desktop) */}
        <aside className="hidden lg:flex relative flex-col justify-between p-10 xl:p-14 overflow-hidden bg-gradient-to-br from-amber-600 via-orange-600 to-rose-700 text-white">
          <div
            aria-hidden="true"
            className="login-drift pointer-events-none absolute -top-24 -left-24 w-[34rem] h-[34rem] rounded-full opacity-40"
            style={{ backgroundImage: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.5), transparent 60%)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)', backgroundSize: '22px 22px' }}
          />
          <UtensilsCrossed aria-hidden="true" className="login-float absolute right-10 top-16 w-16 h-16 text-white/25" />
          <ChefHat aria-hidden="true" className="login-float absolute right-24 bottom-40 w-12 h-12 text-white/20" style={{ animationDelay: '1.2s' }} />
          <Flame aria-hidden="true" className="login-float absolute left-1/2 top-1/3 w-10 h-10 text-white/20" style={{ animationDelay: '2.1s' }} />

          <div className="relative flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur border border-white/25 flex items-center justify-center shadow-lg">
              <UtensilsCrossed className="w-6 h-6" />
            </span>
            <div>
              <p className="text-2xl font-black tracking-tight leading-none">Bếp Việt</p>
              <p className="text-xs text-white/80 font-medium mt-1">{isEn ? 'Smart Culinary Hub' : 'Bếp ấm cơm ngon'}</p>
            </div>
          </div>

          <div className="relative max-w-md space-y-6">
            <h1 className="text-4xl xl:text-5xl font-black leading-tight tracking-tight">
              {isEn ? 'Cook smarter, eat better, together.' : 'Nấu thông minh, ăn khỏe mạnh, cùng nhau.'}
            </h1>
            <p className="text-sm xl:text-base text-white/85 leading-relaxed">
              {isEn
                ? 'One account for Vietnamese & world recipes, personalized nutrition, meal plans and a home-cook community.'
                : 'Một tài khoản cho công thức Việt & thế giới, dinh dưỡng cá nhân hóa, thực đơn mỗi ngày và cộng đồng yêu bếp.'}
            </p>
            <ul className="space-y-3">
              {[
                { icon: BookOpen, vi: 'Sổ tay công thức Việt & thế giới, xem được ngoại tuyến', en: 'Vietnamese & world recipe vault, available offline' },
                { icon: Heart, vi: 'Dinh dưỡng & thực đơn theo mục tiêu sức khỏe của bạn', en: 'Nutrition & meal plans matched to your health goal' },
                { icon: Users, vi: 'Cộng đồng chia sẻ món ngon, chấm điểm & nhận XP', en: 'A community sharing dishes, ratings & XP' },
              ].map((f) => (
                <li key={f.vi} className="flex items-start gap-3 text-sm text-white/90">
                  <span className="w-8 h-8 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <f.icon className="w-4 h-4" />
                  </span>
                  <span className="pt-1.5 leading-snug">{isEn ? f.en : f.vi}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative flex flex-wrap gap-2">
            {['500+ công thức', '3 miền + thế giới', 'XP & thử thách'].map((chip) => (
              <span key={chip} className="px-3 py-1.5 rounded-full bg-white/15 border border-white/20 backdrop-blur text-[11px] font-bold">
                {chip}
              </span>
            ))}
          </div>
        </aside>

        {/* Auth card */}
        <main className="flex items-center justify-center p-4 sm:p-8 py-14 sm:py-16">
          <div className="w-full max-w-md">
            <div className="lg:hidden flex items-center gap-3 mb-5 justify-center">
              <span className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-600 to-orange-500 text-white flex items-center justify-center shadow-md">
                <UtensilsCrossed className="w-5 h-5" />
              </span>
              <div>
                <p className="text-xl font-black tracking-tight leading-none">Bếp Việt</p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium mt-0.5">{isEn ? 'Smart Culinary Hub' : 'Bếp ấm cơm ngon'}</p>
              </div>
            </div>

            <div className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-md rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl p-5 sm:p-7 max-h-[86vh] overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-bottom-3 duration-300">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100">
                {recovery ? (isEn ? 'Set a new password' : 'Đặt mật khẩu mới') : isEn ? 'Welcome back' : 'Chào mừng trở lại'}
              </h2>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                {cloud
                  ? isEn ? 'Secure email + password via Supabase' : 'Email + mật khẩu, xác thực qua Supabase'
                  : isEn ? 'Sign in with your Bếp Việt account' : 'Đăng nhập bằng tài khoản Bếp Việt của bạn'}
              </p>

              {errorMessage && (
                <div className="mt-4 p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
              {successMessage && (
                <div className="mt-4 p-3.5 rounded-xl text-xs font-bold flex items-center gap-2.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 animate-in fade-in">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {recovery ? (
                <form onSubmit={handleRecoverySubmit} className="mt-5 space-y-3">
                  <div className="p-3 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-xl text-[11px] text-sky-800 dark:text-sky-200 flex items-start gap-2">
                    <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{isEn ? 'You opened a password reset link. Choose a new password.' : 'Bạn vừa mở liên kết đặt lại mật khẩu. Hãy đặt mật khẩu mới.'}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'New password' : 'Mật khẩu mới'}</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                      <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={isEn ? 'At least 6 characters...' : 'Ít nhất 6 ký tự...'} className={inputClass} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'Confirm new password' : 'Nhập lại mật khẩu mới'}</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                      <input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder={isEn ? 'Repeat the new password...' : 'Nhập lại mật khẩu...'} className={inputClass} />
                    </div>
                  </div>
                  <button type="submit" disabled={busy} className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{busy ? (isEn ? 'Saving…' : 'Đang lưu…') : isEn ? 'Save new password' : 'Lưu mật khẩu mới'}</span>
                  </button>
                </form>
              ) : (
                <>
                  <div className="mt-5 flex rounded-xl bg-stone-100 dark:bg-stone-800 p-1">
                    <button
                      type="button"
                      onClick={() => { setActiveTab('login'); setErrorMessage(''); }}
                      className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${activeTab === 'login' ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'}`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Sign In' : 'Đăng Nhập'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setActiveTab('register'); setErrorMessage(''); }}
                      className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${activeTab === 'register' ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'}`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Register' : 'Đăng Ký'}</span>
                    </button>
                  </div>

                  {activeTab === 'login' ? (
                    <form onSubmit={handleEmailPasswordSubmit} className="mt-4 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Email</label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder={isEn ? 'you@example.com...' : 'Email của bạn...'} className={inputClass} />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1 gap-2">
                          <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">{isEn ? 'Password' : 'Mật khẩu'}</label>
                          {cloud && (
                            <button type="button" onClick={handleForgotPassword} disabled={busy} className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline disabled:opacity-50">
                              {isEn ? 'Forgot password?' : 'Quên mật khẩu?'}
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input type={showLoginPass ? 'text' : 'password'} value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder={isEn ? 'Your password...' : 'Mật khẩu của bạn...'} className={inputClass} />
                          <button type="button" onClick={() => setShowLoginPass((v) => !v)} aria-label={showLoginPass ? (isEn ? 'Hide password' : 'Ẩn mật khẩu') : (isEn ? 'Show password' : 'Hiện mật khẩu')} className="absolute right-3 top-2.5 p-0.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200">
                            {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      {cloud && <ConsentRow checked={consent} onChange={setConsent} isEn={isEn} onOpenPrivacy={onOpenPrivacy} disabled={busy} />}
                      <button type="submit" disabled={busy} className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60">
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                        <span>{busy ? (isEn ? 'Signing in…' : 'Đang đăng nhập…') : isEn ? 'Sign in' : 'Đăng nhập'}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'Display name' : 'Họ và Tên Hiển Thị'}</label>
                        <div className="relative">
                          <UserIcon className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input type="text" value={regName} onChange={(e) => setRegName(e.target.value)} placeholder={isEn ? 'e.g. Mai’s Home Kitchen' : 'Ví dụ: Nguyễn Văn A, Bếp Nhà Mai...'} className={inputClass} />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'Email address' : 'Địa Chỉ Email'}</label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="email@example.com" className={inputClass} />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'Password (min 6 chars)' : 'Mật Khẩu (Ít nhất 6 ký tự)'}</label>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input type="password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder={isEn ? 'Enter password...' : 'Nhập mật khẩu...'} className={inputClass} />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'Confirm password' : 'Nhập Lại Mật Khẩu'}</label>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input type="password" value={regConfirmPassword} onChange={(e) => setRegConfirmPassword(e.target.value)} placeholder={isEn ? 'Repeat password...' : 'Xác nhận lại mật khẩu...'} className={inputClass} />
                        </div>
                      </div>
                      {cloud && <ConsentRow checked={consent} onChange={setConsent} isEn={isEn} onOpenPrivacy={onOpenPrivacy} disabled={busy} />}
                      <button type="submit" disabled={busy} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60">
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{busy ? (isEn ? 'Creating account…' : 'Đang tạo tài khoản…') : isEn ? 'Create account' : 'Đăng ký tài khoản'}</span>
                      </button>
                    </form>
                  )}

                  <div className="mt-4 pt-4 border-t border-stone-200 dark:border-stone-800 space-y-2.5">
                    <button type="button" onClick={handleGuest} className="w-full py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors flex items-center justify-center gap-2">
                      <ChefHat className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>{isEn ? 'Continue as guest (no account)' : 'Vào bếp không cần tài khoản (khách)'}</span>
                    </button>
                    <p className="text-[11px] text-center text-stone-400 dark:text-stone-500">
                      {isEn ? 'Read our ' : 'Xem '}
                      <button type="button" onClick={onOpenPrivacy} className="font-bold text-amber-700 dark:text-amber-400 underline underline-offset-2">
                        {isEn ? 'Privacy Policy' : 'Chính sách riêng tư'}
                      </button>
                      {isEn ? ' to learn how Bếp Việt handles your data.' : ' để biết cách Bếp Việt xử lý dữ liệu của bạn.'}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};