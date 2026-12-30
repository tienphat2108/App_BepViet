import React, { useEffect, useRef, useState } from 'react';
import { localDateKey } from '../utils/localDate';
import {
  Mail,
  Lock,
  Check,
  User as UserIcon,
  KeyRound,
  ArrowLeft,
  AlertCircle,
  UserPlus,
  LogIn,
  Loader2,
  Heart,
  Users,
  BookOpen,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Calendar,
} from 'lucide-react';
import { User, Language, SystemUserAccount, ThemeMode } from '../types';
import { loadSystemUsers, saveSystemUsers, loadUser, loadUserProfileByEmail, GUEST_USER } from '../services/storage';
import { hasLocalPassword, saveLocalPassword, verifyLocalPassword } from '../services/localCredentials';
import { isAdminRole } from '../utils/roles';
import { checkPasswordRules, passwordRuleError } from '../utils/password';
import { computeUserLevel } from '../utils/gamificationSync';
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
import { MIN_ACCOUNT_AGE, validateMinimumAge } from '../utils/ageVerification';
import { BepVietAnimatedMark, OrganicWaveBackdrop, type OrganicWaveVariant } from './ui/MotionPrimitives';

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
type SocialProviderId = 'google' | 'facebook' | 'zalo' | 'x' | 'instagram';

interface SocialProviderMeta {
  id: SocialProviderId;
  label: string;
  inputLabelVi: string;
  inputLabelEn: string;
  placeholderVi: string;
  placeholderEn: string;
  domain: string;
}

const SOCIAL_PROVIDERS: SocialProviderMeta[] = [
  {
    id: 'google',
    label: 'Gmail',
    inputLabelVi: 'Địa chỉ Gmail',
    inputLabelEn: 'Gmail address',
    placeholderVi: 'tenban@gmail.com',
    placeholderEn: 'you@gmail.com',
    domain: 'gmail.com',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    inputLabelVi: 'Email hoặc tên Facebook',
    inputLabelEn: 'Facebook email or username',
    placeholderVi: 'tenban@facebook.com hoặc tên Facebook',
    placeholderEn: 'Facebook email or handle',
    domain: 'facebook.bepviet.local',
  },
  {
    id: 'zalo',
    label: 'Zalo',
    inputLabelVi: 'Số điện thoại hoặc tên Zalo',
    inputLabelEn: 'Zalo phone or display name',
    placeholderVi: 'Ví dụ: 0912345678 hoặc tên Zalo',
    placeholderEn: 'Phone number or Zalo name',
    domain: 'zalo.bepviet.local',
  },
  {
    id: 'x',
    label: 'X',
    inputLabelVi: 'Tài khoản X (@handle hoặc email)',
    inputLabelEn: 'X handle or email',
    placeholderVi: '@tenban hoặc email X',
    placeholderEn: '@handle or X email',
    domain: 'x.bepviet.local',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    inputLabelVi: 'Tài khoản Instagram (@username)',
    inputLabelEn: 'Instagram username',
    placeholderVi: '@bepnhaban hoặc email',
    placeholderEn: '@username or email',
    domain: 'instagram.bepviet.local',
  },
];

const SOCIAL_ICON_PATHS: Record<SocialProviderId, { src: string; className: string }> = {
  google: { src: '/icons/social/gmail.svg', className: 'w-5 h-5 object-contain' },
  facebook: { src: '/icons/social/facebook.svg', className: 'w-5 h-5 object-contain' },
  zalo: { src: '/icons/social/zalo.svg', className: 'w-5 h-5 object-contain rounded-[4px]' },
  x: { src: '/icons/social/x.svg', className: 'w-4 h-4 object-contain dark:invert' },
  instagram: { src: '/icons/social/instagram.svg', className: 'w-5 h-5 object-contain' },
};

const SocialBrandIcon: React.FC<{ id: SocialProviderId }> = ({ id }) => {
  const icon = SOCIAL_ICON_PATHS[id];
  return (
    <img
      src={icon.src}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="async"
      className={icon.className}
    />
  );
};

const inputClass =
  'w-full pl-10 pr-10 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-400 transition-colors';

function ConsentRow({
  checked,
  onChange,
  healthChecked,
  onHealthChange,
  isEn,
  onOpenPrivacy,
  disabled,
  cloud,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  healthChecked: boolean;
  onHealthChange: (next: boolean) => void;
  isEn: boolean;
  onOpenPrivacy: () => void;
  disabled: boolean;
  cloud: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
        />
        <span className="text-[11px] leading-snug text-stone-700 dark:text-stone-300">
          {cloud
            ? isEn
              ? 'Required: I agree for Bếp Việt to process and sync my account, meal plan, shopping list, virtual fridge and custom recipes to the server under the '
              : 'Bắt buộc: Tôi đồng ý cho Bếp Việt xử lý và đồng bộ tài khoản, thực đơn, danh sách đi chợ, tủ lạnh ảo và công thức tự tạo lên máy chủ theo '
            : isEn
              ? 'Required: I agree for Bếp Việt to store and process on this device my account, meal plan, shopping list, virtual fridge and custom recipes under the '
              : 'Bắt buộc: Tôi đồng ý cho Bếp Việt lưu trữ và xử lý trên thiết bị này tài khoản, thực đơn, danh sách đi chợ, tủ lạnh ảo và công thức tự tạo theo '}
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
          {isEn
            ? '. I can withdraw consent anytime in Settings or Privacy Policy.'
            : '. Tôi có thể rút đồng ý bất cứ lúc nào trong Cài đặt hoặc Chính sách riêng tư.'}
        </span>
      </label>

      <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/20 cursor-pointer">
        <input
          type="checkbox"
          checked={healthChecked}
          disabled={disabled}
          onChange={(event) => onHealthChange(event.target.checked)}
          className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0"
        />
        <span className="text-[11px] leading-snug text-stone-700 dark:text-stone-300">
          <strong className="text-amber-800 dark:text-amber-300">
            {isEn ? 'Optional (Sensitive personal data): ' : 'Tùy chọn (Dữ liệu cá nhân nhạy cảm): '}
          </strong>
          {cloud
            ? isEn
              ? 'I separately agree for Bếp Việt to store and sync my health profile (height, weight, BMI, nutrition goals) and calorie log. You may leave this unchecked and still create an account.'
              : 'Tôi đồng ý riêng cho Bếp Việt lưu và đồng bộ hồ sơ sức khỏe (chiều cao, cân nặng, BMI, mục tiêu dinh dưỡng) và nhật ký calo theo Khoản 4 Điều 6 Nghị định 356/2025/NĐ-CP. Bạn có thể bỏ trống mục này mà vẫn tạo tài khoản bình thường.'
            : isEn
              ? 'I separately agree for Bếp Việt to store on this device my health profile (height, weight, BMI, nutrition goals) and calorie log. You may leave this unchecked and still create an account.'
              : 'Tôi đồng ý riêng cho Bếp Việt lưu trên thiết bị này hồ sơ sức khỏe (chiều cao, cân nặng, BMI, mục tiêu dinh dưỡng) và nhật ký calo theo Khoản 4 Điều 6 Nghị định 356/2025/NĐ-CP. Bạn có thể bỏ trống mục này mà vẫn tạo tài khoản bình thường.'}
        </span>
      </label>
    </div>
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
  const [regBirthDate, setRegBirthDate] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const todayIso = localDateKey();

  const ageErrorText = (reason: 'required' | 'invalid' | 'future' | 'underage'): string => {
    if (reason === 'underage') {
      return isEn
        ? `Accounts require users to be at least ${MIN_ACCOUNT_AGE} years old (Law 91/2025/QH15). Under-${MIN_ACCOUNT_AGE} users can still browse all recipes in Guest mode without an account.`
        : `Tài khoản Bếp Việt dành cho người từ đủ ${MIN_ACCOUNT_AGE} tuổi trở lên (theo Điều 24 Luật 91/2025/QH15). Người dưới ${MIN_ACCOUNT_AGE} tuổi vẫn có thể xem đầy đủ công thức ở chế độ Khách mà không cần tạo tài khoản.`;
    }
    if (reason === 'required') {
      return isEn
        ? `Please enter your date of birth to confirm you are at least ${MIN_ACCOUNT_AGE}.`
        : `Vui lòng nhập ngày sinh để xác minh bạn từ đủ ${MIN_ACCOUNT_AGE} tuổi.`;
    }
    return isEn ? 'Please enter a valid date of birth.' : 'Ngày sinh chưa hợp lệ.';
  };
  const [consent, setConsent] = useState(false);
  const [healthConsent, setHealthConsent] = useState(false);
  const [socialConsent, setSocialConsent] = useState(false);
  const [socialBirthDate, setSocialBirthDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [authDone, setAuthDone] = useState(false);
  const [activeAction, setActiveAction] = useState<'login' | 'register' | 'social' | 'recovery' | null>(null);
  const [recovery, setRecovery] = useState(initialRecovery && cloud);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [selectedSocial, setSelectedSocial] = useState<SocialProviderId | null>(null);
  const [socialIdentifier, setSocialIdentifier] = useState('');
  const [socialDisplayName, setSocialDisplayName] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    },
    []
  );

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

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
      name: account.name || newUser.name,
      avatar: account.avatar || newUser.avatar,
      phone: account.phone || newUser.phone,
      birthDate: account.birthDate || newUser.birthDate,
      city: account.city || newUser.city,
      bio: account.bio || newUser.bio,
      joinedDate: account.joinedDate || newUser.joinedDate,
      xpPoints: account.xpPoints,
      dishesCookedCount: account.dishesCooked,
      level: computeUserLevel(account.xpPoints),
    };
  };

  const finish = (newUser: User, reloadAfter = false) => {
    setBusy(false);
    setSuccessMessage('');
    setAuthDone(true);
    scheduleTimer(() => {
      onAuthenticated(newUser);
      if (reloadAfter) window.location.reload();
    }, 550);
  };

  // Tài khoản cục bộ xử lý tức thì; giữ trạng thái quay ngắn rồi hiện dấu tích
  // trực tiếp trên nút trước khi chuyển vào ứng dụng.
  const finishLocal = (newUser: User, action: 'login' | 'register' | 'social' | 'recovery') => {
    setActiveAction(action);
    setBusy(true);
    scheduleTimer(() => {
      finish(newUser);
    }, 600);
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
    setActiveAction('login');
    setBusy(true);
    try {
      saveConsent({
        purposes: { accountAndUsage: true, sensitiveHealthData: healthConsent },
      });
      const result = await cloudSignIn(cleanEmail, cleanPass);
      const dataKeys = result.applied.filter((key) => key !== SYNC_KEYS.profile);
      finish(result.user, dataKeys.length > 0);
    } catch (error) {
      setBusy(false);
      setActiveAction(null);
      setErrorMessage(cloudErrorText(error));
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
    const passErr = passwordRuleError(cleanPass, isEn);
    if (passErr) {
      setErrorMessage(passErr);
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setErrorMessage(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.');
      return;
    }
    const ageCheck = validateMinimumAge(regBirthDate);
    if (!ageCheck.ok) {
      setErrorMessage(ageErrorText(ageCheck.reason));
      return;
    }
    if (!consent) {
      setErrorMessage(isEn ? 'Tick the consent box to create a sync account.' : 'Hãy tích ô đồng ý để tạo tài khoản đồng bộ.');
      return;
    }
    setActiveAction('register');
    setBusy(true);
    try {
      const result = await cloudSignUp(cleanName, cleanEmail, cleanPass, {
        ageConfirmed16Plus: true,
        sensitiveHealthData: healthConsent,
      });
      if (result.needsConfirm) {
        setBusy(false);
        setActiveAction(null);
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
      finish(result.user ? { ...result.user, avatar: '' } : baseUser, dataKeys.length > 0);
    } catch (error) {
      setBusy(false);
      setActiveAction(null);
      setErrorMessage(cloudErrorText(error));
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
    const passErr = passwordRuleError(pass, isEn);
    if (passErr) {
      setErrorMessage(passErr);
      return;
    }
    if (pass !== confirmNewPassword.trim()) {
      setErrorMessage(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.');
      return;
    }
    setActiveAction('recovery');
    setBusy(true);
    try {
      await cloudUpdatePassword(pass);
      onRecoveryHandled?.();
      finish(loadUser());
    } catch (error) {
      setBusy(false);
      setActiveAction(null);
      setErrorMessage(cloudErrorText(error));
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
    if (existing?.status === 'suspended') {
      setErrorMessage(isEn ? 'This account has been suspended.' : 'Tài khoản này đã bị tạm khóa.');
      return;
    }
    setActiveAction('login');
    setBusy(true);
    const passwordOk = await verifyLocalPassword(cleanEmail, cleanPass);
    if (!passwordOk) {
      setBusy(false);
      setActiveAction(null);
      setErrorMessage(isEn ? 'Incorrect password. Please try again.' : 'Mật khẩu không đúng. Vui lòng thử lại.');
      return;
    }
    // Khôi phục đúng hồ sơ đã lưu theo email (không bị mất yêu thích, ghi chú, bộ sưu tập khi đổi tài khoản).
    const saved = loadUserProfileByEmail(cleanEmail) ?? loadUser();
    const sameAccount = saved.email.toLowerCase() === cleanEmail;
    const updatedUser: User = {
      ...(sameAccount ? saved : baseUser),
      id: existing?.id ?? `user-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
      name: existing?.name ?? demoAccount?.name ?? cleanEmail.split('@')[0],
      email: cleanEmail,
      birthDate: existing?.birthDate || (sameAccount ? saved.birthDate : undefined),
      role: demoAccount?.role ?? existing?.role ?? 'user',
      avatar: existing?.avatar || (sameAccount ? saved.avatar : ''),
      provider: 'email',
    };
    finishLocal(withAccountProgress(updatedUser), 'login');
  };

  const handleSocialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cloud || !selectedSocial) return;
    setErrorMessage('');
    const meta = SOCIAL_PROVIDERS.find((p) => p.id === selectedSocial)!;
    const rawId = socialIdentifier.trim();
    if (!rawId) {
      setErrorMessage(
        isEn
          ? `Please enter your ${meta.label} account to continue.`
          : `Vui lòng nhập thông tin tài khoản ${meta.label} để tiếp tục.`
      );
      return;
    }
    const cleanEmail = rawId.includes('@') && !rawId.startsWith('@')
      ? rawId.toLowerCase()
      : `${rawId.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '') || meta.id}@${meta.domain}`;
    const displayName =
      socialDisplayName.trim() ||
      (rawId.includes('@') && !rawId.startsWith('@') ? rawId.split('@')[0] : rawId.replace(/^@/, ''));

    const systemUsers = loadSystemUsers();
    let existing = systemUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    const isDemoProtected = (await loadDemoAccounts()).some((acc) => acc.email.toLowerCase() === cleanEmail);
    const isExistingSocialAccount = Boolean(
      existing && /^user-(google|facebook|zalo|x|instagram)-/.test(existing.id)
    );
    if (
      isDemoProtected ||
      hasLocalPassword(cleanEmail) ||
      (existing && (isAdminRole(existing.role) || !isExistingSocialAccount))
    ) {
      setErrorMessage(
        isEn
          ? 'This account is protected by a password. Please sign in with email and password.'
          : 'Tài khoản này được bảo vệ bằng mật khẩu. Vui lòng đăng nhập bằng Email và Mật khẩu.'
      );
      return;
    }
    if (existing && existing.status === 'suspended') {
      setErrorMessage(isEn ? 'This account has been suspended.' : 'Tài khoản này đã bị tạm khóa.');
      return;
    }
    const socialPhone = selectedSocial === 'zalo' && /^(\+?84|0)[0-9\s.-]{8,13}$/.test(rawId)
      ? rawId.replace(/[\s.-]/g, '')
      : undefined;

    if (!existing) {
      const ageCheck = validateMinimumAge(socialBirthDate);
      if (!ageCheck.ok) {
        setErrorMessage(ageErrorText(ageCheck.reason));
        return;
      }
      if (!socialConsent) {
        setErrorMessage(
          isEn
            ? 'Please tick the consent box before creating a new account.'
            : 'Vui lòng tích ô đồng ý xử lý dữ liệu trước khi tạo tài khoản mới.'
        );
        return;
      }
      const created: SystemUserAccount = {
        id: `user-${selectedSocial}-${Date.now()}`,
        name: displayName,
        email: cleanEmail,
        role: 'user',
        avatar: '',
        joinedDate: localDateKey(),
        xpPoints: 50,
        dishesCooked: 0,
        status: 'active',
        phone: socialPhone,
        birthDate: socialBirthDate || undefined,
      };
      saveSystemUsers([...systemUsers, created]);
      existing = created;
      saveConsent({
        ageConfirmed16Plus: true,
        purposes: { accountAndUsage: true, sensitiveHealthData: false },
      });
    }

    const saved = loadUserProfileByEmail(cleanEmail) ?? loadUser();
    const sameAccount = saved.email.toLowerCase() === cleanEmail;
    const nextUser: User = {
      ...(sameAccount ? saved : baseUser),
      id: existing.id,
      name: existing.name || displayName,
      email: cleanEmail,
      phone: existing.phone || socialPhone || (sameAccount ? saved.phone : undefined),
      birthDate: existing.birthDate || socialBirthDate || (sameAccount ? saved.birthDate : undefined),
      role: 'user',
      avatar: existing.avatar || (sameAccount ? saved.avatar : ''),
      provider: selectedSocial,
    };
    finishLocal(withAccountProgress(nextUser), 'social');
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
    const passErr = passwordRuleError(cleanPass, isEn);
    if (passErr) {
      setErrorMessage(passErr);
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setErrorMessage(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.');
      return;
    }
    const ageCheck = validateMinimumAge(regBirthDate);
    if (!ageCheck.ok) {
      setErrorMessage(ageErrorText(ageCheck.reason));
      return;
    }
    if (!consent) {
      setErrorMessage(
        isEn
          ? 'Tick the consent box above before creating an account.'
          : 'Hãy tích ô đồng ý ở trên trước khi tạo tài khoản.'
      );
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
      birthDate: regBirthDate || undefined,
      assignedBy: 'Tự đăng ký',
    };
    saveSystemUsers([newUserAccount, ...loadSystemUsers()]);
    await saveLocalPassword(cleanEmail, cleanPass);
    saveConsent({
      ageConfirmed16Plus: true,
      purposes: { accountAndUsage: true, sensitiveHealthData: healthConsent },
    });
    const registeredUser: User = {
      ...baseUser,
      id: newUserAccount.id,
      name: cleanName,
      email: cleanEmail,
      birthDate: regBirthDate || undefined,
      role: 'user',
      avatar: '',
      provider: 'email',
      xpPoints: baseUser.xpPoints + 100,
    };
    finishLocal(registeredUser, 'register');
  };

  const waveVariant: OrganicWaveVariant = recovery ? 'recovery' : activeTab;
  const isRegister = activeTab === 'register';
  const switchAuthTab = (next: AuthTab) => {
    setActiveTab(next);
    setErrorMessage('');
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
        {/* Brand panel (desktop) - adapts smoothly across Light and Dark themes */}
        <aside className="hidden lg:flex relative flex-col justify-between px-10 xl:px-14 pb-10 xl:pb-14 pt-16 xl:pt-20 overflow-hidden text-stone-900 dark:text-white border-r border-amber-900/10 dark:border-white/10 transition-colors duration-500">
          <OrganicWaveBackdrop variant={waveVariant} bottomCut="none" />
          <div className="relative z-10 flex items-center gap-3">
            <BepVietAnimatedMark className="w-12 h-12 shrink-0" />
            <div className="duet-wordmark">
              <p className="text-2xl font-heading font-semibold tracking-tight leading-tight text-stone-900 dark:text-white">Bếp Việt</p>
              <p className="text-xs text-stone-700 dark:text-white/80 font-medium mt-1">{isEn ? 'Home Kitchen Companion' : 'Bếp ấm cơm ngon'}</p>
            </div>
          </div>

          <div key={`aside-${waveVariant}`} className="relative z-10 max-w-md space-y-6 duet-title-wipe">
            <p className="text-4xl xl:text-5xl font-heading font-semibold leading-tight tracking-[-0.025em] text-stone-900 dark:text-white">
              {isRegister
                ? (isEn ? 'Start a kitchen made for your table.' : 'Mở gian bếp riêng cho mâm cơm nhà bạn.')
                : (isEn ? 'Cook well, eat balanced, together.' : 'Nấu ngon mỗi ngày, dinh dưỡng trọn vị.')}
            </p>
            <p className="text-sm xl:text-base text-stone-700 dark:text-white/85 leading-relaxed">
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
                <li key={f.vi} className="flex items-start gap-3 text-sm text-stone-800 dark:text-white/90">
                  <span className="w-8 h-8 rounded-xl bg-white/75 dark:bg-white/15 border border-amber-900/15 dark:border-white/20 text-amber-800 dark:text-white flex items-center justify-center shrink-0">
                    <f.icon className="w-4 h-4" />
                  </span>
                  <span className="pt-1.5 leading-snug">{isEn ? f.en : f.vi}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative z-10 flex flex-wrap gap-2">
            {['500+ công thức', '3 miền + thế giới', 'XP & thử thách'].map((chip) => (
              <span key={chip} className="px-3 py-1.5 rounded-full bg-white/75 dark:bg-white/15 border border-amber-900/15 dark:border-white/20 backdrop-blur text-[11px] font-bold text-stone-800 dark:text-white">
                {chip}
              </span>
            ))}
          </div>
        </aside>

        {/* Auth card */}
        <main className="flex items-center justify-center p-3 sm:p-8 py-14 sm:py-16">
          <div className="w-full max-w-md">
            <div className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-md rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl max-h-[88vh] overflow-y-auto overflow-x-hidden custom-scrollbar animate-in fade-in slide-in-from-bottom-3 duration-300">
              {/* 3-layer morphing terracotta wave header (adapts cleanly between Light & Dark) */}
              <div
                className={`relative overflow-hidden text-stone-900 dark:text-white px-5 sm:px-7 transition-[padding,color] duration-500 ${
                  isRegister ? 'pt-4 pb-8' : 'pt-5 pb-10'
                }`}
              >
                <OrganicWaveBackdrop variant={waveVariant} bottomCut="card" />
                <div className="relative z-10 space-y-2.5">
                  <div className="lg:hidden flex items-center gap-2.5">
                    <BepVietAnimatedMark className="w-8 h-8 shrink-0" />
                    <span className="duet-wordmark font-heading font-semibold text-base tracking-tight text-stone-900 dark:text-white">
                      Bếp Việt
                    </span>
                  </div>
                  <div key={`heading-${waveVariant}`} className="duet-title-wipe">
                    <h1 className="text-xl sm:text-2xl font-heading font-semibold tracking-tight text-stone-900 dark:text-white leading-tight">
                      {recovery
                        ? (isEn ? 'Set a new password' : 'Đặt mật khẩu mới')
                        : isRegister
                          ? (isEn ? 'Create your kitchen' : 'Tạo bếp mới của bạn')
                          : (isEn ? 'Welcome back' : 'Chào mừng trở lại')}
                    </h1>
                    <p className="mt-1 text-xs text-stone-700 dark:text-white/90">
                      {recovery
                        ? (isEn ? 'Choose a strong password for your account' : 'Đặt mật khẩu mạnh mới cho tài khoản của bạn')
                        : isRegister
                          ? (isEn ? 'Save recipes, meal plans and sync everywhere' : 'Lưu công thức, thực đơn và đồng bộ mọi thiết bị')
                          : (isEn ? 'Sign in with your Bếp Việt account' : 'Đăng nhập bằng tài khoản Bếp Việt của bạn')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-5 sm:px-7 pb-6 pt-1">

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
                      <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={isEn ? '8+ chars: letters, numbers, symbol...' : 'Từ 8 ký tự: chữ, số, ký tự đặc biệt...'} className={inputClass} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">{isEn ? 'Confirm new password' : 'Nhập lại mật khẩu mới'}</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                      <input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder={isEn ? 'Repeat the new password...' : 'Nhập lại mật khẩu...'} className={inputClass} />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || authDone}
                    aria-label={authDone && activeAction === 'recovery' ? (isEn ? 'Success' : 'Thành công') : undefined}
                    className={`w-full py-2.5 text-white rounded-xl text-sm font-bold shadow-md transition-[color,background-color,border-color,box-shadow,transform] flex items-center justify-center gap-2 ${
                      authDone && activeAction === 'recovery'
                        ? 'bg-emerald-600'
                        : 'bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 disabled:opacity-60'
                    }`}
                  >
                    {authDone && activeAction === 'recovery' ? (
                      <Check className="w-5 h-5 stroke-[2.5] animate-in zoom-in-50 duration-200" />
                    ) : (
                      <>
                        {busy && activeAction === 'recovery' && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{busy && activeAction === 'recovery' ? (isEn ? 'Saving…' : 'Đang lưu…') : isEn ? 'Save new password' : 'Lưu mật khẩu mới'}</span>
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <>
                  <div className="mt-3 relative grid grid-cols-2 rounded-xl bg-stone-100 dark:bg-stone-800 p-1">
                    <span
                      aria-hidden="true"
                      className="duet-segmented-thumb pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white dark:bg-stone-900 shadow-xs"
                      style={{ transform: isRegister ? 'translateX(100%)' : 'translateX(0%)' }}
                    />
                    <button
                      type="button"
                      onClick={() => switchAuthTab('login')}
                      className={`relative z-10 min-h-11 sm:min-h-9 py-2 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${!isRegister ? 'text-stone-900 dark:text-stone-100' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'}`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Sign In' : 'Đăng Nhập'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAuthTab('register')}
                      className={`relative z-10 min-h-11 sm:min-h-9 py-2 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${isRegister ? 'text-stone-900 dark:text-stone-100' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'}`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Register' : 'Đăng Ký'}</span>
                    </button>
                  </div>

                  {/* Unified morphing form: shared Email, Password & primary CTA stay anchored across mode switches */}
                  <form
                    onSubmit={isRegister ? handleRegisterSubmit : handleEmailPasswordSubmit}
                    className="mt-4 space-y-3"
                  >
                    {isRegister && (
                      <div className="duet-field-enter">
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                          {isEn ? 'Display name' : 'Họ và Tên Hiển Thị'}
                        </label>
                        <div className="relative">
                          <UserIcon className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input
                            type="text"
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            placeholder={isEn ? 'e.g. Mai’s Home Kitchen' : 'Ví dụ: Nguyễn Văn A, Bếp Nhà Mai...'}
                            className={inputClass}
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                        {isRegister ? (isEn ? 'Email address' : 'Địa Chỉ Email') : 'Email'}
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                        <input
                          type="email"
                          value={isRegister ? regEmail : loginEmail}
                          onChange={(e) => (isRegister ? setRegEmail(e.target.value) : setLoginEmail(e.target.value))}
                          aria-label={isEn ? 'Email address' : 'Địa chỉ email'}
                          placeholder={isRegister ? 'email@example.com' : (isEn ? 'you@example.com...' : 'Email của bạn...')}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    {isRegister && (
                      <div className="duet-field-enter">
                        <label htmlFor="reg-birth-date" className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                          {isEn ? `Date of birth (${MIN_ACCOUNT_AGE}+ verification)` : `Ngày sinh (xác minh từ đủ ${MIN_ACCOUNT_AGE} tuổi)`}
                        </label>
                        <div className="relative">
                          <Calendar className="absolute left-3.5 top-3 w-4 h-4 text-stone-400 pointer-events-none" />
                          <input
                            id="reg-birth-date"
                            type="date"
                            max={todayIso}
                            value={regBirthDate}
                            onChange={(e) => setRegBirthDate(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <p className="mt-1 text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
                          {isEn
                            ? `Checked on your device to verify age ${MIN_ACCOUNT_AGE}+ (Law 91/2025/QH15); your birth date is not stored.`
                            : `Chỉ kiểm tra trên thiết bị để xác minh từ đủ ${MIN_ACCOUNT_AGE} tuổi (Điều 24 Luật 91/2025/QH15); không lưu ngày sinh vào hồ sơ.`}
                        </p>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                          {isRegister
                            ? (isEn ? 'Password (8+ chars, letter, number & symbol)' : 'Mật khẩu (tối thiểu 8 ký tự, gồm chữ, số & ký tự đặc biệt)')
                            : (isEn ? 'Password' : 'Mật khẩu')}
                        </label>
                        {!isRegister && cloud && (
                          <button type="button" onClick={handleForgotPassword} disabled={busy} className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline disabled:opacity-50">
                            {isEn ? 'Forgot password?' : 'Quên mật khẩu?'}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                        <input
                          type={showLoginPass ? 'text' : 'password'}
                          value={isRegister ? regPassword : loginPassword}
                          onChange={(e) => (isRegister ? setRegPassword(e.target.value) : setLoginPassword(e.target.value))}
                          aria-label={isEn ? 'Password' : 'Mật khẩu'}
                          placeholder={isRegister ? (isEn ? 'Enter strong password...' : 'Nhập mật khẩu mạnh...') : (isEn ? 'Your password...' : 'Mật khẩu của bạn...')}
                          className={inputClass}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPass((v) => !v)}
                          aria-label={showLoginPass ? (isEn ? 'Hide password' : 'Ẩn mật khẩu') : (isEn ? 'Show password' : 'Hiện mật khẩu')}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                        >
                          {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {isRegister && regPassword.length > 0 && (() => {
                        const r = checkPasswordRules(regPassword);
                        const items = [
                          { ok: r.minLength, vi: '8+ ký tự', en: '8+ chars' },
                          { ok: r.hasLetter, vi: 'Có chữ', en: 'Letter' },
                          { ok: r.hasNumber, vi: 'Có số', en: 'Number' },
                          { ok: r.hasSpecial, vi: 'Ký tự đặc biệt', en: 'Symbol' },
                        ];
                        return (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {items.map((it) => (
                              <span
                                key={it.vi}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                                  it.ok
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                                }`}
                              >
                                {it.ok ? '✓ ' : ''}{isEn ? it.en : it.vi}
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {isRegister && (
                      <div className="duet-field-enter">
                        <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                          {isEn ? 'Confirm password' : 'Nhập Lại Mật Khẩu'}
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                          <input
                            type="password"
                            value={regConfirmPassword}
                            onChange={(e) => setRegConfirmPassword(e.target.value)}
                            placeholder={isEn ? 'Repeat password...' : 'Xác nhận lại mật khẩu...'}
                            className={inputClass}
                          />
                        </div>
                      </div>
                    )}

                    {(isRegister || cloud) && (
                      <ConsentRow
                        checked={consent}
                        onChange={setConsent}
                        healthChecked={healthConsent}
                        onHealthChange={setHealthConsent}
                        isEn={isEn}
                        onOpenPrivacy={onOpenPrivacy}
                        disabled={busy}
                        cloud={cloud}
                      />
                    )}

                    <button
                      type="submit"
                      disabled={busy || authDone}
                      aria-label={
                        authDone && activeAction === (isRegister ? 'register' : 'login')
                          ? (isRegister ? (isEn ? 'Account created' : 'Đăng ký thành công') : (isEn ? 'Signed in' : 'Đăng nhập thành công'))
                          : undefined
                      }
                      className={`w-full min-h-11 py-2.5 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors duration-300 flex items-center justify-center gap-2 ${
                        authDone && activeAction === (isRegister ? 'register' : 'login')
                          ? 'bg-emerald-600'
                          : isRegister
                            ? 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60'
                            : 'bg-amber-600 hover:bg-amber-700 disabled:opacity-60'
                      }`}
                    >
                      {authDone && activeAction === (isRegister ? 'register' : 'login') ? (
                        <Check className="w-5 h-5 stroke-[2.5] animate-in zoom-in-50 duration-200" />
                      ) : (
                        <>
                          {busy && activeAction === (isRegister ? 'register' : 'login') && <Loader2 className="w-4 h-4 animate-spin" />}
                          <span key={`cta-${activeTab}`} className="animate-in fade-in duration-200">
                            {busy && activeAction === (isRegister ? 'register' : 'login')
                              ? (isRegister ? (isEn ? 'Creating account…' : 'Đang tạo tài khoản…') : (isEn ? 'Signing in…' : 'Đang đăng nhập…'))
                              : isRegister
                                ? (isEn ? 'Create account' : 'Đăng ký tài khoản')
                                : (isEn ? 'Sign in' : 'Đăng nhập')}
                          </span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* Social Login Providers (chỉ dùng ở chế độ cục bộ chưa bật Supabase Auth) */}
                  {!cloud && (
                  <div className="mt-5 space-y-3">
                    <div className="relative flex items-center">
                      <div className="flex-1 border-t border-stone-200 dark:border-stone-800" />
                      <span className="px-3 text-[11px] font-medium text-stone-400 dark:text-stone-500">
                        {isEn ? 'Or continue with' : 'Hoặc đăng nhập bằng'}
                      </span>
                      <div className="flex-1 border-t border-stone-200 dark:border-stone-800" />
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {SOCIAL_PROVIDERS.map((provider) => {
                        const isSelected = selectedSocial === provider.id;
                        return (
                          <button
                            key={provider.id}
                            type="button"
                            onClick={() => {
                              setErrorMessage('');
                              setSelectedSocial(isSelected ? null : provider.id);
                              setSocialIdentifier('');
                              setSocialDisplayName('');
                              setSocialBirthDate('');
                              setSocialConsent(false);
                            }}
                            aria-pressed={isSelected}
                            title={isEn ? `Continue with ${provider.label}` : `Đăng nhập bằng ${provider.label}`}
                            className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-xl border text-[11px] font-medium transition-colors ${
                              isSelected
                                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/40'
                                : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            <span className="w-5 h-5 flex items-center justify-center">
                              <SocialBrandIcon id={provider.id} />
                            </span>
                            <span className="leading-tight text-[11px]">{provider.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedSocial && (() => {
                      const activeMeta = SOCIAL_PROVIDERS.find((p) => p.id === selectedSocial)!;
                      return (
                        <form
                          onSubmit={handleSocialSubmit}
                          className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-2.5 animate-in fade-in duration-150"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-stone-100">
                              <SocialBrandIcon id={activeMeta.id} />
                              <span>
                                {isEn ? `Sign in with ${activeMeta.label}` : `Đăng nhập bằng ${activeMeta.label}`}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedSocial(null)}
                              className="text-[11px] text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                            >
                              {isEn ? 'Cancel' : 'Hủy'}
                            </button>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1">
                              {isEn ? activeMeta.inputLabelEn : activeMeta.inputLabelVi}
                            </label>
                            <input
                              type={activeMeta.id === 'google' ? 'email' : 'text'}
                              value={socialIdentifier}
                              onChange={(e) => setSocialIdentifier(e.target.value)}
                              placeholder={isEn ? activeMeta.placeholderEn : activeMeta.placeholderVi}
                              className="w-full px-3 py-2 text-xs bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-400 transition-colors"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1">
                              {isEn ? 'Display name (optional)' : 'Tên hiển thị (tùy chọn)'}
                            </label>
                            <input
                              type="text"
                              value={socialDisplayName}
                              onChange={(e) => setSocialDisplayName(e.target.value)}
                              placeholder={isEn ? 'Your kitchen name...' : 'Ví dụ: Bếp Nhà Minh...'}
                              className="w-full px-3 py-2 text-xs bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-400 transition-colors"
                            />
                          </div>

                          <div>
                            <label htmlFor="social-birth-date" className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1">
                              {isEn ? `Date of birth (${MIN_ACCOUNT_AGE}+ check for new accounts)` : `Ngày sinh (xác minh ${MIN_ACCOUNT_AGE}+ khi tạo tài khoản mới)`}
                            </label>
                            <input
                              id="social-birth-date"
                              type="date"
                              max={todayIso}
                              value={socialBirthDate}
                              onChange={(e) => setSocialBirthDate(e.target.value)}
                              className="w-full px-3 py-2 text-xs bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-400 transition-colors"
                            />
                            <p className="mt-1 text-[10px] text-stone-500 dark:text-stone-400">
                              {isEn
                                ? 'Checked locally only; not stored in your profile.'
                                : 'Chỉ kiểm tra trên thiết bị theo Điều 24 Luật 91/2025/QH15; không lưu vào hồ sơ.'}
                            </p>
                          </div>

                          <label className="flex items-start gap-2 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={socialConsent}
                              onChange={(event) => setSocialConsent(event.target.checked)}
                              className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
                            />
                            <span className="text-[10.5px] leading-snug text-stone-700 dark:text-stone-300">
                              {isEn
                                ? 'I agree for Bếp Việt to store my account and usage data on this device under the '
                                : 'Tôi đồng ý cho Bếp Việt lưu trữ tài khoản và dữ liệu sử dụng trên thiết bị này theo '}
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
                              .
                            </span>
                          </label>

                          <button
                            type="submit"
                            disabled={busy || authDone}
                            aria-label={authDone && activeAction === 'social' ? (isEn ? 'Signed in' : 'Đăng nhập thành công') : undefined}
                            className={`w-full py-2 rounded-xl text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                              authDone && activeAction === 'social'
                                ? 'bg-emerald-600'
                                : 'bg-amber-600 hover:bg-amber-700 disabled:opacity-60'
                            }`}
                          >
                            {authDone && activeAction === 'social' ? (
                              <Check className="w-4 h-4 stroke-[2.5] animate-in zoom-in-50 duration-200" />
                            ) : (
                              <>
                                {busy && activeAction === 'social' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{isEn ? `Continue with ${activeMeta.label}` : `Đăng nhập với ${activeMeta.label}`}</span>
                              </>
                            )}
                          </button>
                        </form>
                      );
                    })()}
                  </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
                    <p className="text-xs text-center text-stone-500 dark:text-stone-400">
                      {isRegister
                        ? (isEn ? 'Already have an account? ' : 'Đã có tài khoản? ')
                        : (isEn ? 'New to Bếp Việt? ' : 'Chưa có tài khoản? ')}
                      <button
                        type="button"
                        onClick={() => switchAuthTab(isRegister ? 'login' : 'register')}
                        className="inline-flex items-center min-h-11 px-1.5 font-bold text-amber-700 dark:text-amber-400 hover:underline underline-offset-2"
                      >
                        {isRegister ? (isEn ? 'Sign in' : 'Đăng nhập') : (isEn ? 'Sign up' : 'Đăng ký ngay')}
                      </button>
                    </p>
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
          </div>
        </main>
      </div>
    </div>
  );
};
