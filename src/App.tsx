/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  UtensilsCrossed,
  ChefHat,
  Flame,
  ShoppingCart,
  Heart,
  Compass,
  ArrowRight,
  Award,
  Bell,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles
} from 'lucide-react';
import confetti from 'canvas-confetti';

import {
  Recipe,
  User,
  ShoppingItem,
  DailyMealPlan,
  ReminderSettings,
  Language,
  ThemeMode,
  Challenge,
  Badge,
  LeaderboardUser,
  DishVerificationSubmission,
  MealCombo,
  SystemUserAccount,
  UserRole,
  AppPreferences,
  InAppNotice,
  RecipeComment,
  SharedPost,
  PostReport,
  FriendRequest,
  FriendState,
  PublicPerson
} from './types';
import { INITIAL_RECIPES } from './data/recipes';
import { LEGAL_OWNER, PRIVACY_CONTACT } from './data/legal';
import { INITIAL_BADGES, INITIAL_CHALLENGES, INITIAL_LEADERBOARD } from './data/gamification';
import { reviewSubmission } from './utils/submissionReview';
import { mergeShoppingItems } from './utils/shopping';
import { 
  loadUser, 
  saveUser, 
  loadSystemUsers,
  saveSystemUsers,
  loadCustomRecipes, 
  saveCustomRecipes, 
  loadDailyMealPlan, 
  saveDailyMealPlan, 
  loadReminders, 
  saveReminders, 
  loadLanguage, 
  saveLanguage, 
  loadTheme, 
  saveTheme,
  loadSubmissions,
  saveSubmissions,
  loadWorldRecipes,
  saveWorldRecipes,
  loadPostComments,
  savePostComments,
  loadPostReports,
  savePostReports,
  loadAuthSession,
  saveAuthSession,
  GUEST_USER
} from './services/storage';
import { isRecipeCatalogConfigured, fetchPublishedWorldRecipes, mergeWorldCatalog } from './services/worldCatalog';
import { getTranslation } from './utils/i18n';
import { ADMIN_AUTHOR_NAME, isRecipeOwnedBy } from './utils/recipeOwnership';
import { authorKey, buildPeopleDirectory, emailKey, nameKey, userKey } from './utils/people';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  emptyFriendState,
  friendStatusFor,
  loadFriendState,
  removeFriend,
  saveFriendState,
  sendFriendRequest,
} from './services/friends';
import { loadPreferences, savePreferences, applyPreferences, prefersReducedMotion } from './services/preferences';
import { setSoundEnabled, playSound } from './services/sound';
import { configureNotifications, subscribeNotices, notify } from './services/notifications';
import { loadVerificationStore, toRestaurantPageInfo, withdrawVerification } from './services/verification';
import { useScrollReveal } from './hooks/useScrollReveal';

// Components needed for the first paint stay static; everything behind a tab
// or a modal is code-split so the entry chunk only carries the catalogue.
import { Header } from './components/Header';
import { GuestBanner } from './components/GuestBanner';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { AuthRequiredModal } from './components/AuthRequiredModal';
import { RecipeCard } from './components/RecipeCard';
import { SmartSearch } from './components/SmartSearch';
import { cacheOfflineRecipeImage, hasOfflineRecipeImage, loadOfflineDownloads, removeOfflineRecipeImage, requestOfflineStoragePersistence, saveOfflineDownloads } from './services/offlineDownloads';
import { loadShoppingForUser, saveShoppingForUser } from './services/shoppingList';
import { HERO_FEAST } from './assets/images';

const DailyMenuPlanner = React.lazy(() =>
  import('./components/DailyMenuPlanner').then((m) => ({ default: m.DailyMenuPlanner }))
);
const HealthCalculator = React.lazy(() =>
  import('./components/HealthCalculator').then((m) => ({ default: m.HealthCalculator }))
);
const ShoppingListView = React.lazy(() =>
  import('./components/ShoppingListView').then((m) => ({ default: m.ShoppingListView }))
);
const CookingModeModal = React.lazy(() =>
  import('./components/CookingModeModal').then((m) => ({ default: m.CookingModeModal }))
);
const RecipeDetailModal = React.lazy(() =>
  import('./components/RecipeDetailModal').then((m) => ({ default: m.RecipeDetailModal }))
);
const GamificationView = React.lazy(() =>
  import('./components/GamificationView').then((m) => ({ default: m.GamificationView }))
);
const CommunityFeed = React.lazy(() =>
  import('./components/CommunityFeed').then((m) => ({ default: m.CommunityFeed }))
);
const ProfileView = React.lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const PublicProfileModal = React.lazy(() =>
  import('./components/PublicProfileModal').then((m) => ({ default: m.PublicProfileModal }))
);
const PostDetailModal = React.lazy(() =>
  import('./components/CommunityPostModals').then((m) => ({ default: m.PostDetailModal }))
);
const PostPreviewModal = React.lazy(() =>
  import('./components/CommunityPostModals').then((m) => ({ default: m.PostPreviewModal }))
);
const ReportPostModal = React.lazy(() =>
  import('./components/CommunityPostModals').then((m) => ({ default: m.ReportPostModal }))
);
const CreateRecipeModal = React.lazy(() =>
  import('./components/CreateRecipeModal').then((m) => ({ default: m.CreateRecipeModal }))
);
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const LoginView = React.lazy(() =>
  import('./components/LoginView').then((m) => ({ default: m.LoginView }))
);
const SettingsModal = React.lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const PhotoVerificationModal = React.lazy(() =>
  import('./components/PhotoVerificationModal').then((m) => ({ default: m.PhotoVerificationModal }))
);
const AdminDashboard = React.lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const MyRecipeVault = React.lazy(() =>
  import('./components/MyRecipeVault').then((m) => ({ default: m.MyRecipeVault }))
);
const PrivacyPolicyModal = React.lazy(() =>
  import('./components/PrivacyPolicyModal').then((m) => ({ default: m.PrivacyPolicyModal }))
);
const CaseOpeningModal = React.lazy(() =>
  import('./components/CaseOpeningModal').then((m) => ({ default: m.CaseOpeningModal }))
);

const ViewFallback = () => (
  <div className="py-10 space-y-4" role="status" aria-live="polite">
    <div className="h-8 w-56 max-w-full rounded-xl bg-stone-200 dark:bg-stone-800 animate-pulse" />
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="h-40 rounded-2xl bg-stone-200 dark:bg-stone-800 animate-pulse" />
      <div className="h-40 rounded-2xl bg-stone-200 dark:bg-stone-800 animate-pulse" />
    </div>
  </div>
);

const ModalFallback = () => (
  <div
    role="status"
    aria-live="polite"
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
  >
    <div className="w-8 h-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
  </div>
);

const ACTIVE_TAB_KEY = 'bepviet_active_tab_v1';
const PERSISTED_TABS = ['discover', 'my-recipes', 'daily-menu', 'nutrition', 'shopping', 'community', 'profile', 'challenges', 'admin'];
const GUEST_BLOCKED_TABS = ['profile', 'my-recipes', 'challenges'];

export default function App() {
  // Persistence state
  const [user, setUser] = useState<User>(() => {
    if (!loadAuthSession()) return GUEST_USER;
    const saved = loadUser();
    const isGuestSession = saved.id === 'guest' || saved.id.startsWith('guest-');
    const stillExists = loadSystemUsers().some(
      (account) => account.email.toLowerCase() === saved.email.toLowerCase()
    );
    // Phiên của tài khoản mẫu đã bị xóa không được giữ lại sau khi làm mới danh sách.
    if (!stillExists && !isGuestSession) {
      saveAuthSession(false);
      return GUEST_USER;
    }
    return saved;
  });
  const [systemUsers, setSystemUsers] = useState<SystemUserAccount[]>(() => loadSystemUsers());
  const [customRecipes, setCustomRecipes] = useState<Recipe[]>(() => loadCustomRecipes());
  const [postComments, setPostComments] = useState<Record<string, RecipeComment[]>>(() => loadPostComments());
  const [postReports, setPostReports] = useState<PostReport[]>(() => loadPostReports());
  const [reportPost, setReportPost] = useState<Recipe | null>(null);
  const [worldRecipes, setWorldRecipes] = useState<Recipe[]>(() => loadWorldRecipes());
  const [publishedWorldRecipes, setPublishedWorldRecipes] = useState<Recipe[]>([]);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const catalogRequestRef = useRef(0);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() => loadShoppingForUser(user));
  const [reminders, setReminders] = useState<ReminderSettings>(() => loadReminders());
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [notices, setNotices] = useState<InAppNotice[]>([]);
  const [verificationVersion, setVerificationVersion] = useState(0);

  // Món tải ngoại tuyến: lưu theo từng tài khoản, khách chưa đăng nhập thì danh sách trống.
  const [downloadedRecipeIds, setDownloadedRecipeIds] = useState<string[]>(() => loadOfflineDownloads(user));
  const [offlineCacheVersion, setOfflineCacheVersion] = useState(0);
  const [cachedOfflineRecipeIds, setCachedOfflineRecipeIds] = useState<Set<string>>(() => new Set());

  // Role permissions
  const isSuperAdmin = user.role === 'super_admin';
  const isAdminSmall = user.role === 'admin';
  const hasAdminAccess = isSuperAdmin || isAdminSmall;

  // Hồ sơ xác minh đã duyệt được gắn vào tác giả bài đăng để huy hiệu hiện ở mọi nơi.
  const verificationStore = useMemo(() => loadVerificationStore(), [verificationVersion]);

  // Merge built-in and user-created recipes with offline status and community comments
  const allRecipes = useMemo(() => {
    return mergeWorldCatalog(INITIAL_RECIPES, isRecipeCatalogConfigured ? publishedWorldRecipes : worldRecipes, customRecipes).map((r) => {
      const email = r.author?.email?.trim().toLowerCase() ?? '';
      const record = email ? verificationStore[email] : undefined;
      const verification = record?.status === 'approved' ? record.kind : undefined;
      return {
        ...r,
        isDownloadedOffline: cachedOfflineRecipeIds.has(r.id),
        comments: [...(postComments[r.id] ?? []), ...(r.comments ?? [])],
        author: verification ? { ...r.author, isVerified: true, verification } : r.author,
      };
    });
  }, [worldRecipes, publishedWorldRecipes, customRecipes, cachedOfflineRecipeIds, postComments, verificationStore]);

  useEffect(() => {
    let active = true;
    void Promise.all(allRecipes.map(async (recipe) => [recipe.id, await hasOfflineRecipeImage(recipe.image)] as const))
      .then((entries) => {
        if (active) setCachedOfflineRecipeIds(new Set(entries.filter(([, cached]) => cached).map(([id]) => id)));
      });
    return () => { active = false; };
  }, [worldRecipes, publishedWorldRecipes, customRecipes, offlineCacheVersion]);

  // Public catalog recipes (hiding recipes flagged as private)
  const publicRecipes = useMemo(() => {
    return allRecipes.filter((r) => !r.isPrivate);
  }, [allRecipes]);

  // Sổ tay là dữ liệu cá nhân: chỉ món tự tạo của đúng tài khoản đang đăng nhập,
  // để sổ tay và ngăn "Công thức của tôi" ở trang cá nhân luôn khớp nhau.
  const ownedCustomRecipes = useMemo(
    () => customRecipes.filter((r) => isRecipeOwnedBy(r, user)),
    [customRecipes, user]
  );

  const [mealPlan, setMealPlan] = useState<DailyMealPlan>(() => loadDailyMealPlan(INITIAL_RECIPES));
  const [filteredRecipes, setFilteredRecipes] = useState<Recipe[]>(publicRecipes);

  // Gamification state
  const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES);
  const [badges, setBadges] = useState<Badge[]>(INITIAL_BADGES);
  const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>(INITIAL_LEADERBOARD);
  const [submissions, setSubmissions] = useState<DishVerificationSubmission[]>(() => loadSubmissions());

  // Tab & Modal navigation
  // Tab đang mở được ghi nhớ: F5 hoặc mở lại trang vẫn đứng đúng trang cũ.
  const [currentTab, setCurrentTab] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_TAB_KEY);
      if (!saved || !PERSISTED_TABS.includes(saved)) return 'discover';
      if (user.provider === 'guest' && GUEST_BLOCKED_TABS.includes(saved)) return 'discover';
      if (saved === 'admin' && user.role !== 'super_admin' && user.role !== 'admin') return 'discover';
      return saved;
    } catch {
      return 'discover';
    }
  });
  const [selectedRecipeForDetail, setSelectedRecipeForDetail] = useState<Recipe | null>(null);
  const [selectedRecipeForCooking, setSelectedRecipeForCooking] = useState<Recipe | null>(null);
  const [recipeForVerification, setRecipeForVerification] = useState<Recipe | null>(null);
  const [isOpenCreateRecipe, setIsOpenCreateRecipe] = useState(false);
  const [isOpenAuth, setIsOpenAuth] = useState(false);
  const [isOpenSettings, setIsOpenSettings] = useState(false);
  const [isOpenPolicy, setIsOpenPolicy] = useState(false);
  const [isOpenCaseOpening, setIsOpenCaseOpening] = useState(false);
  const [authIntent, setAuthIntent] = useState<'default' | 'recovery'>('default');
  const [authed, setAuthed] = useState<boolean>(() => loadAuthSession());
  // Trang đăng nhập mở theo yêu cầu (null = đang xem app với tư cách khách hoặc thành viên)
  const [authScreen, setAuthScreen] = useState<null | 'login' | 'register'>(null);
  const [gatePrompt, setGatePrompt] = useState<{ vi: string; en: string } | null>(null);
  const [communityPost, setCommunityPost] = useState<Recipe | null>(null);
  const [previewPost, setPreviewPost] = useState<Recipe | null>(null);
  const [postFocusComments, setPostFocusComments] = useState(false);
  const [friendState, setFriendState] = useState<FriendState>(emptyFriendState);
  const [publicPersonKey, setPublicPersonKey] = useState<string | null>(null);

  // Nội dung trượt lên khi cuộn xuống và trượt xuống khi cuộn ngược lên.
  useScrollReveal(currentTab);

  // Online / Offline Detection
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Cloud sync starts after first paint; the Supabase SDK is only fetched when configured.
  useEffect(() => {
    const handleApplied = () => {
      const guardKey = 'bepviet_cloud_reload_at';
      try {
        const last = Number(sessionStorage.getItem(guardKey) ?? 0);
        if (Date.now() - last < 10000) return;
        sessionStorage.setItem(guardKey, String(Date.now()));
      } catch {
        // sessionStorage bị chặn: vẫn tải lại một lần.
      }
      window.location.reload();
    };
    const handleRecovery = () => {
      setAuthIntent('recovery');
      setIsOpenAuth(false);
      setAuthed(false);
      setAuthScreen('login');
    };
    window.addEventListener('bepviet:cloud-applied', handleApplied);
    window.addEventListener('bepviet:cloud-recovery', handleRecovery);

    const start = () => {
      void import('./services/cloudSync')
        .then((module) => module.initCloudSync())
        .catch(() => {
          // Máy chủ đồng bộ không nạp được: ứng dụng tiếp tục chạy cục bộ.
        });
    };
    const idleId =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(start, { timeout: 2500 })
        : undefined;
    const timer = idleId === undefined ? window.setTimeout(start, 800) : undefined;

    return () => {
      window.removeEventListener('bepviet:cloud-applied', handleApplied);
      window.removeEventListener('bepviet:cloud-recovery', handleRecovery);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  // Theme synchronization with html root
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();
    saveTheme(theme);

    if (theme !== 'system') return;
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  // Save changes (chỉ lưu hồ sơ thành viên; khách không ghi đè dữ liệu đã lưu)
  useEffect(() => {
    if (authed) saveUser(user);
  }, [user, authed]);

  // Bài của Quản trị viên luôn Công khai: gỡ trạng thái Riêng tư còn sót lại
  // từ trước khi áp dụng quy tắc (chỉ đụng bài do chính Ban Quản Trị đăng).
  useEffect(() => {
    if (!hasAdminAccess) return;
    setCustomRecipes((prev) => {
      if (!prev.some((r) => r.isPrivate && r.author?.name === ADMIN_AUTHOR_NAME)) return prev;
      return prev.map((r) =>
        r.isPrivate && r.author?.name === ADMIN_AUTHOR_NAME
          ? {
              ...r,
              isPrivate: false,
              isCommunityShared: true,
              tags: (r.tags || []).filter((t) => t !== 'riêng tư' && t !== 'Riêng tư').concat('Công khai'),
            }
          : r
      );
    });
  }, [hasAdminAccess]);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  useEffect(() => {
    saveWorldRecipes(worldRecipes);
  }, [worldRecipes]);

  // Danh sách đi chợ đi theo tài khoản; khách luôn bắt đầu trống và thao tác chỉ sống trong phiên.
  const shoppingIdentity = `${authed ? 'auth' : 'guest'}|${user.email.toLowerCase()}|${user.provider}`;
  const shoppingOwnerRef = useRef(shoppingIdentity);

  useEffect(() => {
    // Bỏ qua lần render đổi tài khoản khi state còn chứa danh sách của tài khoản cũ.
    if (shoppingOwnerRef.current !== shoppingIdentity) return;
    saveShoppingForUser(user, shoppingList);
  }, [shoppingList, shoppingIdentity]);

  useEffect(() => {
    shoppingOwnerRef.current = shoppingIdentity;
    setShoppingList(loadShoppingForUser(user));
  }, [shoppingIdentity]);

  useEffect(() => {
    saveDailyMealPlan(mealPlan);
  }, [mealPlan]);

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    saveLanguage(language);
  }, [language]);

  // Preferences drive the root element, sound and notification routing at once.
  useEffect(() => {
    applyPreferences(prefs);
    savePreferences(prefs);
    setSoundEnabled(prefs.sound);
    configureNotifications(prefs.notifications, prefs.quietHours, language);
  }, [prefs, language]);

  useEffect(() => {
    const timers: number[] = [];
    const unsubscribe = subscribeNotices((notice) => {
      setNotices((prev) => [...prev.slice(-2), notice]);
      playSound(notice.tone === 'warning' ? 'warn' : 'success');
      // Undo-bearing notices stay longer so a destructive action can be reversed.
      timers.push(window.setTimeout(() => {
        setNotices((prev) => prev.filter((item) => item.id !== notice.id));
      }, notice.action ? 10000 : 6500));
    });
    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    saveSubmissions(submissions);
  }, [submissions]);

  // Periodic Reminder Checker
  useEffect(() => {
    if (!reminders.enabled || !prefs.notifications.cooking) return;
    const interval = setInterval(() => {
      const now = new Date();
      const currentHoursMin = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      const slot =
        currentHoursMin === reminders.breakfastTime ? 'breakfast' :
        currentHoursMin === reminders.lunchTime ? 'lunch' :
        currentHoursMin === reminders.dinnerTime ? 'dinner' : null;
      if (!slot) return;
      const names = {
        breakfast: { vi: 'Bữa sáng', en: 'Breakfast' },
        lunch: { vi: 'Bữa trưa', en: 'Lunch' },
        dinner: { vi: 'Bữa tối', en: 'Dinner' },
      } as const;
      notify('cooking', {
        titleVi: `Đến giờ nấu ${names[slot].vi.toLowerCase()} rồi!`,
        titleEn: `Time to cook ${names[slot].en.toLowerCase()}!`,
        bodyVi: 'Mở thực đơn hôm nay và cùng chuẩn bị mâm cơm gia đình nhé!',
        bodyEn: "Open today's menu and get the family meal started.",
      });
    }, 60000);
    return () => clearInterval(interval);
  }, [reminders, prefs.notifications.cooking]);

  // Water nudge every two waking hours, routed through the cooking group.
  const lastWaterRef = useRef(Date.now());
  useEffect(() => {
    if (!prefs.notifications.water || !prefs.notifications.cooking) return;
    lastWaterRef.current = Date.now();
    const interval = setInterval(() => {
      if (Date.now() - lastWaterRef.current < 2 * 60 * 60 * 1000) return;
      const sent = notify('cooking', {
        titleVi: 'Uống một cốc nước nhé!',
        titleEn: 'Have a glass of water!',
        bodyVi: 'Khoảng 250 ml lúc này giúp bạn bám mục tiêu nước cả ngày.',
        bodyEn: 'About 250 ml now keeps you on track for the daily water goal.',
      });
      if (sent) lastWaterRef.current = Date.now();
    }, 60000);
    return () => clearInterval(interval);
  }, [prefs.notifications.water, prefs.notifications.cooking]);

  // Community group: report verdicts on this user's submitted dishes.
  const submissionStatusRef = useRef<Map<string, string>>(new Map(loadSubmissions().map((item) => [item.id, item.status])));
  useEffect(() => {
    for (const submission of submissions) {
      const before = submissionStatusRef.current.get(submission.id);
      if (before && before !== submission.status && submission.userId === user.id) {
        if (submission.status === 'approved') {
          notify('community', {
            titleVi: 'Món của bạn đã được duyệt!',
            titleEn: 'Your dish was approved!',
            bodyVi: `"${submission.recipeTitle}" đã lên sóng cộng đồng. Chúc mừng bạn!`,
            bodyEn: `"${submission.recipeTitleEn || submission.recipeTitle}" is now live in the community. Congrats!`,
            tone: 'success',
          });
        } else if (submission.status === 'rejected') {
          notify('community', {
            titleVi: 'Món gửi cần chỉnh lại',
            titleEn: 'Your submission needs a tweak',
            bodyVi: submission.chefFeedback || 'Xem góp ý của bếp trưởng và gửi lại nhé.',
            bodyEn: submission.chefFeedback || 'Read the chef feedback and resubmit.',
            tone: 'warning',
          });
        }
      }
      submissionStatusRef.current.set(submission.id, submission.status);
    }
  }, [submissions, user.id]);

  // News group: a finished world-dish sync is worth one notice.
  const worldCountRef = useRef(worldRecipes.length);
  useEffect(() => {
    const added = worldRecipes.length - worldCountRef.current;
    if (added > 0) {
      notify('news', {
        titleVi: 'Có món mới từ thế giới',
        titleEn: 'New world dishes arrived',
        bodyVi: `Vừa đồng bộ thêm ${added} món. Mở Khám phá để xem ngay.`,
        bodyEn: `${added} dishes just synced. Open Discover to see them.`,
        tone: 'success',
      });
    }
    worldCountRef.current = worldRecipes.length;
  }, [worldRecipes.length]);

  useEffect(() => {
    saveSystemUsers(systemUsers);
  }, [systemUsers]);

  useEffect(() => {
    savePostComments(postComments);
  }, [postComments]);

  useEffect(() => {
    savePostReports(postReports);
  }, [postReports]);

  // Progress of the signed-in profile lives on its system account record,
  // so logging back in restores the same numbers without any manual export.
  useEffect(() => {
    setSystemUsers((prev) => {
      const idx = prev.findIndex(
        (u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase()
      );
      if (idx === -1) return prev;
      const account = prev[idx];
      if (
        account.xpPoints === user.xpPoints &&
        account.dishesCooked === user.dishesCookedCount &&
        account.avatar === user.avatar &&
        account.name === user.name
      ) {
        return prev;
      }
      const updated = [...prev];
      updated[idx] = {
        ...account,
        xpPoints: user.xpPoints,
        dishesCooked: user.dishesCookedCount,
        avatar: user.avatar,
        name: user.name,
      };
      return updated;
    });
  }, [user.id, user.email, user.xpPoints, user.dishesCookedCount, user.avatar, user.name]);

  // RBAC Role Assignment Handlers (Super Admin controls all accounts)
  const handleUpdateUserRole = (userId: string, newRole: UserRole) => {
    setSystemUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
    );

    // Synchronize active session if current user is the one being modified
    const targetUser = systemUsers.find((u) => u.id === userId);
    if (targetUser && (targetUser.email.toLowerCase() === user.email.toLowerCase() || targetUser.id === user.id)) {
      setUser((prev) => ({ ...prev, role: newRole }));
    }
  };

  const handleToggleUserStatus = (userId: string) => {
    setSystemUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, status: u.status === 'active' ? 'suspended' : 'active' } : u
      )
    );
  };

  const handleDeleteUserAccount = (userId: string) => {
    if (user.role !== 'super_admin') {
      return;
    }
    // Vai trò trong localStorage không đủ tin cậy để xoá dữ liệu trên bản phát hành;
    // thao tác phá huỷ chỉ chạy ở môi trường phát triển cho tới khi có xác thực server.
    if (!import.meta.env.DEV) {
      window.alert(
        'Thao tác xoá tài khoản tạm thời chỉ chạy ở môi trường phát triển. Bản phát hành sẽ chặn tới khi bật xác thực quản trị qua Supabase.'
      );
      return;
    }

    const target = systemUsers.find((u) => u.id === userId);
    if (!target) return;

    // Safety: Cannot delete current logged-in user
    if (target.email.toLowerCase() === user.email.toLowerCase() || target.id === user.id) {
      return;
    }

    setSystemUsers((prev) => prev.filter((u) => u.id !== userId));

    // Xóa tài khoản thì xóa luôn hồ sơ xác minh gắn với email đó.
    if (withdrawVerification(target.email)) {
      setVerificationVersion((v) => v + 1);
    }
  };

  // Safe hash navigation for #admin
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#admin') {
        if (hasAdminAccess) {
          setCurrentTab('admin');
        } else {
          openAccount();
        }
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [hasAdminAccess]);

  const t = getTranslation(language);

  // User Actions
  const handleToggleFavorite = (recipeId: string) => {
    setUser((prev) => {
      const exists = prev.favoriteRecipeIds.includes(recipeId);
      const updated = exists
        ? prev.favoriteRecipeIds.filter((id) => id !== recipeId)
        : [...prev.favoriteRecipeIds, recipeId];
      return { ...prev, favoriteRecipeIds: updated };
    });
  };

  // Ảnh gửi lên chỉ vào hàng chờ kiểm duyệt: chưa cộng XP, chưa ghi món đã nấu.
  // Điểm chỉ được trao khi quản trị viên phê duyệt trong bảng quản trị.
  const handleSubmitVerification = (submission: DishVerificationSubmission) => {
    setSubmissions((prev) => [submission, ...prev]);
  };

  const handleClaimChallenge = (challengeId: string) => {
    const ch = challenges.find((c) => c.id === challengeId);
    if (!ch) return;

    setChallenges((prev) =>
      prev.map((item) => (item.id === challengeId ? { ...item, isCompleted: true } : item))
    );

    setUser((prev) => {
      const unlocked = [...prev.unlockedBadgeIds];
      if (!unlocked.includes(ch.badgeId)) {
        unlocked.push(ch.badgeId);
      }
      return {
        ...prev,
        xpPoints: prev.xpPoints + ch.rewardXP,
        unlockedBadgeIds: unlocked,
        level: Math.floor((prev.xpPoints + ch.rewardXP) / 500) + 1,
      };
    });
  };

  const handleSaveCustomRecipe = (newRecipe: Recipe) => {
    setCustomRecipes((prev) => [newRecipe, ...prev]);
    setUser((prev) => ({
      ...prev,
      createdRecipeIds: [...prev.createdRecipeIds, newRecipe.id],
      xpPoints: prev.xpPoints + 100,
    }));
    if (!prefersReducedMotion()) {
      confetti({
        disableForReducedMotion: true,
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });
    }
  };

  const handleToggleRecipePrivacy = (recipeId: string) => {
    setCustomRecipes((prev) =>
      prev.map((r) => {
        if (r.id === recipeId) {
          // Quản trị viên đăng bài luôn Công khai: chỉ thành viên thường được đổi Riêng tư.
          const adminOwned = r.author?.name === ADMIN_AUTHOR_NAME;
          const nextPrivate = hasAdminAccess || adminOwned ? false : !r.isPrivate;
          return {
            ...r,
            isPrivate: nextPrivate,
            isCommunityShared: !nextPrivate,
            tags: nextPrivate
              ? (r.tags || []).filter((t) => t !== 'cộng đồng' && t !== 'Công khai').concat('Riêng tư')
              : (r.tags || []).filter((t) => t !== 'riêng tư' && t !== 'Riêng tư').concat('Công khai'),
          };
        }
        return r;
      })
    );
  };

  const handleDeleteCustomRecipe = (recipeId: string) => {
    setCustomRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setUser((prev) => ({
      ...prev,
      createdRecipeIds: prev.createdRecipeIds.filter((id) => id !== recipeId),
    }));
  };

  const handleApplyWeightLossCombo = (combo: MealCombo) => {
    const b = allRecipes.find((r) => r.id === combo.breakfastDishId) || allRecipes[0];
    const lm = allRecipes.find((r) => r.id === combo.lunchManDishId) || allRecipes[0];
    const lc = allRecipes.find((r) => r.id === combo.lunchCanhDishId) || allRecipes[1];
    const lx = allRecipes.find((r) => r.id === combo.lunchXaoDishId) || allRecipes[2];
    const dm = allRecipes.find((r) => r.id === combo.dinnerManDishId) || allRecipes[0];
    const dc = allRecipes.find((r) => r.id === combo.dinnerCanhDishId) || allRecipes[1];
    const dx = allRecipes.find((r) => r.id === combo.dinnerXaoDishId) || allRecipes[2];

    setMealPlan({
      date: new Date().toISOString().split('T')[0],
      breakfast: b,
      lunch: { man: lm, canh: lc, xao: lx },
      dinner: { man: dm, canh: dc, xao: dx },
    });
  };

  const handleAddXP = (amount: number, reason: string) => {
    playSound('success');
    const newXP = user.xpPoints + amount;
    const newLevel = Math.floor(newXP / 500) + 1;
    setUser((prev) => ({
      ...prev,
      xpPoints: newXP,
      level: newLevel,
    }));
    setLeaderboard((prev) => {
      const updated = prev.map((item) => {
        if (item.isCurrentUser || item.name.includes('Bạn')) {
          return {
            ...item,
            xp: newXP,
          };
        }
        return item;
      });
      updated.sort((a, b) => b.xp - a.xp);
      return updated.map((item, index) => ({
        ...item,
        rank: index + 1,
      }));
    });
  };

  const handleAddShoppingItem = (item: ShoppingItem) => {
    setShoppingList((prev) => mergeShoppingItems(prev, [item]));
  };

  const handleAddAllIngredientsToShopping = (items: ShoppingItem[]) => {
    setShoppingList((prev) => mergeShoppingItems(prev, items));
  };

  const handleToggleShoppingItem = (id: string) => {
    setShoppingList((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleDeleteShoppingItem = (id: string) => {
    setShoppingList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCheckedShopping = () => {
    setShoppingList((prev) => prev.filter((item) => !item.checked));
  };

  const handleToggleDownloadOffline = async (
    recipeOrId: Recipe | string,
    action: 'remove' | 'download' = 'download',
  ): Promise<boolean> => {
    const targetId = typeof recipeOrId === 'string' ? recipeOrId : recipeOrId.id;
    const imageUrl =
      typeof recipeOrId === 'string'
        ? allRecipes.find((recipe) => recipe.id === targetId)?.image
        : recipeOrId.image;
    const isDownloadedNow = downloadedRecipeIds.includes(targetId);
    if (action === 'remove') {
      const updated = downloadedRecipeIds.filter((id) => id !== targetId);
      setDownloadedRecipeIds(updated);
      saveOfflineDownloads(user, updated);
      await removeOfflineRecipeImage(imageUrl);
      setOfflineCacheVersion((version) => version + 1);
      return true;
    }

    if (!isDownloadedNow) {
      const updated = [...downloadedRecipeIds, targetId];
      setDownloadedRecipeIds(updated);
      saveOfflineDownloads(user, updated);
    }
    requestOfflineStoragePersistence();
    const cached = await cacheOfflineRecipeImage(imageUrl);
    setOfflineCacheVersion((version) => version + 1);
    return cached;
  };

  // Leaving the console is navigation only: the role comes from the signed-in
  // account, so demoting it here would remove every entry point back to Admin.
  const handleExitAdminView = () => {
    setCurrentTab('discover');
  };

  const handleApproveSubmission = (submissionId: string, score: number, xp: number, feedback: string) => {
    if (user.role !== 'super_admin' && user.role !== 'admin') return;
    const target = submissions.find((s) => s.id === submissionId);
    if (!target) return;

    const { nextSubmission, award } = reviewSubmission(target, { score, xp, feedback });
    if (!award) return;

    setSubmissions((prev) =>
      prev.map((sub) => (sub.id === submissionId ? nextSubmission : sub))
    );

    const normalizeEmail = (value?: string) => (value || '').trim().toLowerCase();
    const ownerIsCurrentUser =
      target.userId === user.id ||
      (!!target.userEmail && normalizeEmail(target.userEmail) === normalizeEmail(user.email)) ||
      target.userName === user.name;

    if (ownerIsCurrentUser) {
      setUser((prev) => {
        const nextXP = prev.xpPoints + award.xp;
        return {
          ...prev,
          xpPoints: nextXP,
          dishesCookedCount: prev.dishesCookedCount + award.dishes,
          level: Math.floor(nextXP / 500) + 1,
        };
      });

      setLeaderboard((prev) => {
        const updated = prev.map((item) => {
          if (item.isCurrentUser || item.name.includes('Bạn')) {
            return {
              ...item,
              xp: item.xp + award.xp,
              dishesCooked: item.dishesCooked + award.dishes,
            };
          }
          return item;
        });
        updated.sort((a, b) => b.xp - a.xp);
        return updated.map((item, index) => ({ ...item, rank: index + 1 }));
      });

      setChallenges((prev) =>
        prev.map((ch) => {
          if (!ch.isCompleted && ch.currentCount < ch.targetCount) {
            const nextCount = ch.currentCount + award.dishes;
            return {
              ...ch,
              currentCount: nextCount,
              isCompleted: nextCount >= ch.targetCount,
            };
          }
          return ch;
        })
      );
    } else {
      // XP thuộc về chủ ảnh: ghi vào hồ sơ tài khoản để lần đăng nhập sau vẫn còn.
      setSystemUsers((prev) =>
        prev.map((account) => {
          const matches =
            account.id === award.userId ||
            (!!award.userEmail && normalizeEmail(account.email) === normalizeEmail(award.userEmail)) ||
            account.name === target.userName;
          return matches
            ? {
                ...account,
                xpPoints: account.xpPoints + award.xp,
                dishesCooked: account.dishesCooked + award.dishes,
              }
            : account;
        })
      );
    }
  };

  const handleRejectSubmission = (submissionId: string, reason: string) => {
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId
          ? { ...sub, status: 'rejected', chefFeedback: reason }
          : sub
      )
    );
  };

  const handleDeleteRecipe = (recipeId: string) => {
    setCustomRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setWorldRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setFilteredRecipes((prev) => prev.filter((r) => r.id !== recipeId));
  };

  const refreshPublishedRecipes = useCallback(async () => {
    if (!isRecipeCatalogConfigured) return;
    const request = ++catalogRequestRef.current;
    try {
      const recipes = await fetchPublishedWorldRecipes();
      if (request !== catalogRequestRef.current) return;
      setPublishedWorldRecipes(recipes);
      setCatalogUnavailable(false);
    } catch (error) {
      if (request === catalogRequestRef.current) setCatalogUnavailable(true);
      throw error;
    }
  }, []);

  useEffect(() => {
    if (!isRecipeCatalogConfigured) return;
    let lastRefresh = 0;
    const refresh = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine || Date.now() - lastRefresh < 60_000) return;
      lastRefresh = Date.now();
      void refreshPublishedRecipes().catch(() => {});
    };
    const timer = window.setTimeout(refresh, 800);
    const interval = window.setInterval(refresh, 300_000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      ++catalogRequestRef.current;
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refreshPublishedRecipes]);

  const handleRewardUserXP = (userName: string, xpAmount: number) => {
    setLeaderboard((prev) => {
      const updated = prev.map((item) => {
        if (item.name === userName || (userName.includes('Bạn') && item.isCurrentUser)) {
          return {
            ...item,
            xp: item.xp + xpAmount,
          };
        }
        return item;
      });
      updated.sort((a, b) => b.xp - a.xp);
      return updated.map((item, idx) => ({ ...item, rank: idx + 1 }));
    });
    if (userName === user.name || userName.includes('Bạn')) {
      setUser((prev) => ({
        ...prev,
        xpPoints: prev.xpPoints + xpAmount,
      }));
    }
  };

  const handleAddComment = (recipeId: string, comment: RecipeComment) => {
    // Comments live in a dedicated map so both built-in and custom posts persist.
    setPostComments((prev) => ({
      ...prev,
      [recipeId]: [comment, ...(prev[recipeId] ?? [])],
    }));
    if (selectedRecipeForDetail?.id === recipeId) {
      setSelectedRecipeForDetail((prev) =>
        prev ? { ...prev, comments: [comment, ...prev.comments] } : null
      );
    }
    if (communityPost?.id === recipeId) {
      setCommunityPost((prev) => (prev ? { ...prev, comments: [comment, ...prev.comments] } : null));
    }
  };

  const handleToggleLike = (recipeId: string) => {
    setUser((prev) => {
      const liked = prev.likedRecipeIds ?? [];
      const exists = liked.includes(recipeId);
      const updated = exists ? liked.filter((id) => id !== recipeId) : [...liked, recipeId];
      return { ...prev, likedRecipeIds: updated };
    });
  };

  const handleSharePost = (recipe: Recipe) => {
    const alreadyShared = (user.sharedPosts ?? []).some((p) => p.recipeId === recipe.id);
    if (alreadyShared) {
      notify('community', {
        titleVi: 'Bài đã có trên trang cá nhân',
        titleEn: 'Already on your page',
        bodyVi: `"${recipe.title}" đã được chia sẻ trước đó. Mở Trang Cá Nhân để xem.`,
        bodyEn: `"${recipe.titleEn || recipe.title}" was already shared. Open My Page to view it.`,
        tone: 'info',
      });
      return;
    }
    const shared: SharedPost = {
      id: `share-${Date.now()}`,
      recipeId: recipe.id,
      sharedAt: new Date().toISOString(),
    };
    setUser((prev) => ({ ...prev, sharedPosts: [shared, ...(prev.sharedPosts ?? [])] }));
    notify('community', {
      titleVi: 'Đã chia sẻ về trang cá nhân',
      titleEn: 'Shared to your page',
      bodyVi: `"${recipe.title}" đã xuất hiện trên Trang Cá Nhân của bạn.`,
      bodyEn: `"${recipe.titleEn || recipe.title}" now appears on your page.`,
      tone: 'success',
    });
  };

  const handleUnshare = (sharedId: string) => {
    setUser((prev) => ({
      ...prev,
      sharedPosts: (prev.sharedPosts ?? []).filter((p) => p.id !== sharedId),
    }));
  };

  const handleUnhidePost = (recipeId: string) => {
    setUser((prev) => ({
      ...prev,
      hiddenPostIds: (prev.hiddenPostIds ?? []).filter((id) => id !== recipeId),
    }));
  };

  const handleHidePost = (recipeId: string) => {
    const recipe = allRecipes.find((r) => r.id === recipeId);
    const title = recipe?.title ?? '';
    const titleEn = recipe?.titleEn || recipe?.title || '';
    setUser((prev) => {
      const hidden = prev.hiddenPostIds ?? [];
      if (hidden.includes(recipeId)) return prev;
      return { ...prev, hiddenPostIds: [...hidden, recipeId] };
    });
    notify(
      'community',
      {
        titleVi: 'Đã ẩn bài viết',
        titleEn: 'Post hidden',
        bodyVi: title ? `"${title}" sẽ không hiện với bạn nữa.` : 'Bài viết sẽ không hiện với bạn nữa.',
        bodyEn: titleEn ? `"${titleEn}" will no longer appear for you.` : 'This post will no longer appear for you.',
        tone: 'info',
        action: { labelVi: 'Hoàn tác', labelEn: 'Undo', onClick: () => handleUnhidePost(recipeId) },
      },
      true
    );
  };

  const handleReportPost = (recipe: Recipe, reason: string, note: string) => {
    const report: PostReport = {
      id: `report-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      reason,
      note: note || undefined,
      reporterName: user.name,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    setPostReports((prev) => [report, ...prev]);
    setReportPost(null);
    notify('community', {
      titleVi: 'Đã gửi báo cáo',
      titleEn: 'Report submitted',
      bodyVi: `Cảm ơn bạn. Báo cáo về "${recipe.title}" đã được ghi nhận và sẽ được xem xét.`,
      bodyEn: `Thank you. Your report about "${recipe.titleEn || recipe.title}" was recorded and will be reviewed.`,
      tone: 'success',
    });
  };

  // Cổng tài khoản: khách xem được danh sách nhưng hành động cần hồ sơ thì đòi đăng nhập.
  const requireAuth = (vi: string, en: string): boolean => {
    if (authed) return true;
    setGatePrompt({ vi, en });
    return false;
  };
  const openLogin = () => {
    setGatePrompt(null);
    setIsOpenAuth(false);
    setAuthIntent('default');
    setAuthScreen('login');
  };
  const openRegister = () => {
    setGatePrompt(null);
    setIsOpenAuth(false);
    setAuthIntent('default');
    setAuthScreen('register');
  };
  const openAccount = () => {
    if (authed) setIsOpenAuth(true);
    else openLogin();
  };
  const selectTab = (tab: string) => {
    const guestGate: Record<string, [string, string]> = {
      profile: [
        'Trang cá nhân lưu món yêu thích, XP và hồ sơ sức khỏe của riêng bạn. Đăng nhập để mở trang này.',
        'Your personal page holds your favorites, XP and health profile. Sign in to open it.',
      ],
      'my-recipes': [
        'Sổ tay công thức là dữ liệu cá nhân. Đăng nhập để xem và quản lý món của bạn.',
        'Your recipe vault is personal data. Sign in to view and manage your dishes.',
      ],
      challenges: [
        'Thử thách và bảng xếp hạng gắn với XP của từng tài khoản. Đăng nhập để tham gia.',
        'Challenges and the leaderboard are tied to each account’s XP. Sign in to join.',
      ],
    };
    if (!authed && guestGate[tab]) {
      const [vi, en] = guestGate[tab];
      requireAuth(vi, en);
      return;
    }
    setCurrentTab(tab);
  };
  const openRecipeDetail = (recipe: Recipe) => {
    if (requireAuth(
      'Đăng nhập để xem chi tiết công thức, nguyên liệu và các bước nấu.',
      'Sign in to view the full recipe, ingredients and cooking steps.'
    )) setSelectedRecipeForDetail(recipe);
  };
  const startCooking = (recipe: Recipe) => {
    if (requireAuth(
      'Đăng nhập để bật chế độ nấu từng bước và lưu tiến độ món ăn.',
      'Sign in to start step-by-step cooking mode and save your progress.'
    )) setSelectedRecipeForCooking(recipe);
  };
  const openPreviewPost = (recipe: Recipe) => {
    if (requireAuth(
      'Đăng nhập để xem toàn bộ bài viết và bình luận cộng đồng.',
      'Sign in to view the full post and community comments.'
    )) setPreviewPost(recipe);
  };
  const toggleFavorite = (recipeId: string) => {
    if (requireAuth(
      'Đăng nhập để lưu món yêu thích vào hồ sơ của bạn.',
      'Sign in to save favorites to your profile.'
    )) handleToggleFavorite(recipeId);
  };
  const toggleDownload = async (recipeOrId: Recipe | string, action?: 'remove' | 'download'): Promise<boolean | undefined> => {
    if (!requireAuth(
      'Đăng nhập để tải công thức xem ngoại tuyến.',
      'Sign in to download recipes for offline viewing.'
    )) return undefined;
    const targetId = typeof recipeOrId === 'string' ? recipeOrId : recipeOrId.id;
    const resolvedAction = action ?? (downloadedRecipeIds.includes(targetId) && cachedOfflineRecipeIds.has(targetId)
      ? 'remove'
      : 'download');
    return handleToggleDownloadOffline(recipeOrId, resolvedAction);
  };
  const openCreateRecipe = () => {
    if (requireAuth(
      'Đăng nhập để đăng món ngon của bạn lên cộng đồng.',
      'Sign in to publish your dish to the community.'
    )) setIsOpenCreateRecipe(true);
  };
  const openCase = () => {
    if (requireAuth(
      'Đăng nhập để mở rương món ngon và nhận thưởng XP.',
      'Sign in to open the dish case and earn XP rewards.'
    )) setIsOpenCaseOpening(true);
  };

  const handleAuthenticated = (newUser: User) => {
    setUser(newUser);
    saveAuthSession(true);
    setAuthed(true);
    setAuthIntent('default');
    setAuthScreen(null);
    setGatePrompt(null);
    setIsOpenAuth(false);
    const hasAdminPowers = newUser.role === 'super_admin' || newUser.role === 'admin';
    setCurrentTab(hasAdminPowers ? 'admin' : 'discover');
  };

  const handleSwitchAccount = () => {
    saveAuthSession(false);
    setUser(GUEST_USER);
    setIsOpenAuth(false);
    setAuthIntent('default');
    setAuthed(false);
    setAuthScreen('login');
  };

  const handleSignOut = () => {
    saveAuthSession(false);
    setUser(GUEST_USER);
    setIsOpenAuth(false);
    setAuthIntent('default');
    setAuthed(false);
    setAuthScreen(null);
    setCurrentTab('discover');
  };

  // Hồ sơ (tên, mô tả, ảnh) đổi ở đâu cũng đồng bộ tên vào danh bạ hệ thống,
  // để trang Admin và các lần đăng nhập sau thấy đúng tên mới.
  const handleUpdateUser = (next: User) => {
    setUser(next);
    setSystemUsers((prev) =>
      prev.map((su) =>
        su.email.toLowerCase() === next.email.toLowerCase() ? { ...su, name: next.name } : su
      )
    );
  };

  // Bạn bè và trang cá nhân công khai: lưu cục bộ theo từng tài khoản.
  const people = useMemo(() => {
    const directory = buildPeopleDirectory(allRecipes, systemUsers, leaderboard, user);
    Object.entries(verificationStore).forEach(([email, record]) => {
      if (record.status !== 'approved') return;
      const person = directory.get(emailKey(email));
      if (!person) return;
      person.isVerified = true;
      person.verification = record.kind;
      const restaurant = toRestaurantPageInfo(record);
      if (restaurant) person.restaurant = restaurant;
    });
    return directory;
  }, [allRecipes, systemUsers, leaderboard, user, verificationStore]);
  const selfKey = userKey(user);

  useEffect(() => {
    if (!authed || user.provider === 'guest') {
      setFriendState(emptyFriendState());
      return;
    }
    setFriendState(loadFriendState(user.email, people));
  }, [authed, user.email, user.provider, people]);

  useEffect(() => {
    if (authed && user.provider !== 'guest') saveFriendState(user.email, friendState);
  }, [friendState, authed, user.email, user.provider]);

  // Danh sách tải ngoại tuyến đổi theo tài khoản đang đăng nhập; khách thì danh sách trống.
  useEffect(() => {
    setDownloadedRecipeIds(loadOfflineDownloads(user));
  }, [authed, user.email, user.provider]);

  // Ghi nhớ tab đang mở cho lần tải lại trang.
  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_TAB_KEY, currentTab);
    } catch {
      // Hết hạn mức bộ nhớ: lần sau mở lại từ Khám Phá.
    }
  }, [currentTab]);

  const publicPerson = publicPersonKey ? (people.get(publicPersonKey) ?? null) : null;
  const publicPersonRecipes = useMemo(
    () =>
      publicPersonKey
        ? allRecipes.filter((r) => !r.isPrivate && authorKey(r.author) === publicPersonKey)
        : [],
    [allRecipes, publicPersonKey]
  );

  const openPublicProfile = (key: string) => {
    if (key === selfKey) {
      setCurrentTab('profile');
      return;
    }
    setPublicPersonKey(key);
  };
  const handleOpenAuthor = (author: Recipe['author']) => openPublicProfile(authorKey(author));
  const handleOpenLeaderboardPerson = (entry: LeaderboardUser) => openPublicProfile(nameKey(entry.name));

  const handleSendFriendRequest = (person: PublicPerson) => {
    if (!requireAuth('Đăng nhập để gửi lời mời kết bạn.', 'Sign in to send friend requests.')) return;
    setFriendState((prev) => sendFriendRequest(prev, person));
    notify(
      'community',
      {
        titleVi: 'Đã gửi lời mời kết bạn',
        titleEn: 'Friend request sent',
        bodyVi: `Lời mời đã gửi tới ${person.name}.`,
        bodyEn: `Your request to ${person.name} is on its way.`,
        tone: 'success',
      },
      true
    );
  };
  const handleAcceptFriend = (request: FriendRequest) => {
    setFriendState((prev) => acceptFriendRequest(prev, request.id));
    notify(
      'community',
      {
        titleVi: 'Đã kết bạn',
        titleEn: 'You are now friends',
        bodyVi: `Bạn và ${request.name} đã thành bạn bè.`,
        bodyEn: `You and ${request.name} are now friends.`,
        tone: 'success',
      },
      true
    );
  };
  const handleDeclineFriend = (request: FriendRequest) => {
    setFriendState((prev) => declineFriendRequest(prev, request.id));
  };
  const handleCancelFriend = (request: FriendRequest) => {
    setFriendState((prev) => cancelFriendRequest(prev, request.id));
  };
  const handleRemoveFriend = (key: string) => {
    const name = friendState.friends.find((f) => f.key === key)?.name ?? '';
    setFriendState((prev) => removeFriend(prev, key));
    notify(
      'community',
      {
        titleVi: 'Đã hủy kết bạn',
        titleEn: 'Friend removed',
        bodyVi: name ? `Bạn đã hủy kết bạn với ${name}.` : 'Đã hủy kết bạn.',
        bodyEn: name ? `You unfriended ${name}.` : 'Friend removed.',
        tone: 'warning',
      },
      true
    );
  };

  const openCommunityPost = (recipe: Recipe, focusComments = false) => {
    if (!requireAuth(
      'Đăng nhập để xem toàn bộ bài viết, bình luận và tương tác cộng đồng.',
      'Sign in to view the full post, comments and community interactions.'
    )) return;
    setPreviewPost(null);
    setPostFocusComments(focusComments);
    setCommunityPost(recipe);
  };

  // Trang đăng nhập / đăng ký riêng: chỉ mở khi người dùng bấm nút, không chặn lúc mới vào.
  if (authScreen !== null) {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-stone-100 dark:bg-stone-950">
            <UtensilsCrossed className="w-10 h-10 text-amber-600 animate-pulse" />
          </div>
        }
      >
        <LoginView
          language={language}
          onToggleLanguage={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          onAuthenticated={handleAuthenticated}
          onOpenPrivacy={() => setIsOpenPolicy(true)}
          initialRecovery={authIntent === 'recovery'}
          onRecoveryHandled={() => setAuthIntent('default')}
          initialTab={authScreen}
          onBack={() => { setAuthScreen(null); setAuthIntent('default'); }}
        />
        {isOpenPolicy && <PrivacyPolicyModal language={language} onClose={() => setIsOpenPolicy(false)} />}
        <PwaUpdatePrompt language={language} />
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] focus:inline-flex focus:items-center focus:min-h-11 focus:px-4 focus:rounded-xl focus:bg-amber-600 focus:text-white focus:text-sm focus:font-bold focus:shadow-xl"
      >
        {language === 'en' ? 'Skip to main content' : 'Bỏ qua điều hướng, tới nội dung chính'}
      </a>

      {/* Header + dải nhắc khách ghim chung một khối sticky: cuộn lên/xuống
          đều luôn thấy lời nhắc đăng nhập ngay dưới thanh điều hướng. */}
      <div className="sticky top-0 z-40">
        <Header
          currentTab={currentTab}
          onSelectTab={selectTab}
          user={user}
          authed={authed}
          onOpenAuth={openAccount}
          onOpenLogin={openLogin}
          onOpenRegister={openRegister}
          onOpenSettings={() => setIsOpenSettings(true)}
          onOpenCreateRecipe={openCreateRecipe}
          isAdmin={hasAdminAccess}
          isOffline={isOffline}
          language={language}
          onToggleLanguage={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />

        {/* Dải nhắc đăng nhập cho khách: ngay dưới header, kèm nút Đăng nhập / Đăng ký */}
        {!authed && (
          <GuestBanner language={language} onOpenLogin={openLogin} onOpenRegister={openRegister} />
        )}
      </div>

      {/* Main Container Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl 2xl:max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 scroll-mt-24 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
      >
        {/* TAB 1: DISCOVER & RECIPE CATALOG */}
        {currentTab === 'discover' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-300">
            {/* Visual Editorial Hero */}
            <div className="relative rounded-3xl overflow-hidden bg-stone-900 shadow-xl border border-stone-800">
              <div className="relative aspect-[16/9] sm:aspect-[21/9] md:aspect-[24/9] w-full">
                <img
                  src={HERO_FEAST.src}
                  srcSet={HERO_FEAST.srcSet}
                  sizes="(min-width: 1536px) 1536px, (min-width: 1280px) 1216px, 100vw"
                  alt="Mâm cơm gia đình Việt Nam"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="async"
                  className="w-full h-full object-cover opacity-80 hero-settle"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20" />
                
                <div className="absolute inset-0 p-6 sm:p-10 flex flex-col justify-end max-w-3xl text-white">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/90 text-white text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                      Mâm Cơm Gia Đình
                    </span>
                    <span className="text-xs text-stone-300">
                      Chuẩn vị 3 miền · Dinh dưỡng cân đối
                    </span>
                  </div>

                  <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight leading-tight">
                    Nấu Cơm Nhà, Đậm Đà Tình Thân
                  </h1>

                  <p className="mt-2 text-stone-200 text-xs sm:text-base leading-relaxed line-clamp-2 sm:line-clamp-none max-w-2xl">
                    Khám phá hàng trăm công thức món mặn, món canh, món xào thơm ngon, tự động tính calo và gom danh sách đi chợ chỉ trong 1 chạm.
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      onClick={openCase}
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{t.dailyMenuTitle}</span>
                    </button>

                    <button
                      onClick={() => selectTab('my-recipes')}
                      className="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-md transition-all border border-white/20 flex items-center gap-2"
                    >
                      <span>{language === 'vi' ? 'Sổ Tay Công Thức' : 'My Recipes'}</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('nutrition')}
                      className="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-md transition-all border border-white/20 flex items-center gap-2"
                    >
                      <span>{t.navNutrition}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {catalogUnavailable && (
              <p role="status" className="text-xs text-stone-600 dark:text-stone-300">
                {language === 'en'
                  ? 'New dishes are temporarily unavailable. Existing recipes still work.'
                  : 'Tạm chưa tải được món mới từ máy chủ. Các công thức hiện có vẫn dùng được.'}
                <button type="button" className="ml-2 min-h-10 underline underline-offset-2" onClick={() => void refreshPublishedRecipes().catch(() => {})}>
                  {language === 'en' ? 'Retry' : 'Thử lại'}
                </button>
              </p>
            )}

            {/* Smart Search & Fridge Ingredients Engine (Public recipes only) */}
            <div data-reveal>
              <SmartSearch
                recipes={publicRecipes}
                onFilteredResults={setFilteredRecipes}
                language={language}
                canDownloadOffline={authed}
              />
            </div>

            {/* Recipe Grid */}
            {filteredRecipes.length > 0 ? (
              <div data-reveal-group className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                {filteredRecipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
                    isDownloaded={cachedOfflineRecipeIds.has(recipe.id)}
                    isOfflineMarked={downloadedRecipeIds.includes(recipe.id)}
                    onToggleFavorite={toggleFavorite}
                    onToggleDownload={toggleDownload}
                    onSelectRecipe={openRecipeDetail}
                    onStartCooking={startCooking}
                    language={language}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-12 text-center">
                <UtensilsCrossed className="w-12 h-12 text-stone-300 dark:text-stone-700 mx-auto mb-3" />
                <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">
                  {t.noResults}
                </h3>
                <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
                  Hãy thử gõ nguyên liệu khác hoặc nhấn "Đặt Lại Bộ Lọc" để khám phá thêm món ngon.
                </p>
              </div>
            )}
          </div>
        )}

        <React.Suspense fallback={<ViewFallback />}>
          {/* TAB: SỔ TAY CÔNG THỨC CÁ NHÂN (Lưu giữ công thức cá nhân, cho phép chọn Công khai hoặc Riêng tư) */}
          {currentTab === 'my-recipes' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <MyRecipeVault
                user={user}
                isAdmin={hasAdminAccess}
                customRecipes={ownedCustomRecipes}
                allRecipes={allRecipes}
                downloadedRecipeIds={downloadedRecipeIds}
                favoriteRecipeIds={user.favoriteRecipeIds}
                onOpenCreateRecipe={openCreateRecipe}
                onTogglePrivacy={handleToggleRecipePrivacy}
                onDeleteRecipe={handleDeleteCustomRecipe}
                onToggleFavorite={toggleFavorite}
                onToggleDownload={toggleDownload}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                language={language}
              />
            </div>
          )}

          {/* TAB 2: DAILY MENU PLANNER */}
          {currentTab === 'daily-menu' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <DailyMenuPlanner
                plan={mealPlan}
                recipes={allRecipes}
                onUpdatePlan={setMealPlan}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onAddIngredientsToShopping={handleAddAllIngredientsToShopping}
                targetDailyCalories={user.healthProfile.targetDailyCalories}
                userBmi={user.healthProfile.bmi}
                onSwitchToNutritionTab={() => setCurrentTab('nutrition')}
                language={language}
              />
            </div>
          )}

          {/* TAB 3: HEALTH & NUTRITION */}
          {currentTab === 'nutrition' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <HealthCalculator
                healthProfile={user.healthProfile}
                onUpdateProfile={(updated) =>
                  setUser((prev) => ({ ...prev, healthProfile: updated }))
                }
                recipes={allRecipes}
                onApplyMealCombo={handleApplyWeightLossCombo}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onAddIngredientsToShopping={handleAddAllIngredientsToShopping}
                onAddXP={handleAddXP}
                language={language}
                portionPreset={prefs.portionPreset}
                calorieWarnPercent={prefs.calorieWarnPercent}
                onOpenPrivacy={() => setIsOpenPolicy(true)}
              />
            </div>
          )}

          {/* TAB 4: SHOPPING LIST */}
          {currentTab === 'shopping' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <ShoppingListView
                items={shoppingList}
                onToggleItem={handleToggleShoppingItem}
                onDeleteItem={handleDeleteShoppingItem}
                onAddItem={handleAddShoppingItem}
                onClearChecked={handleClearCheckedShopping}
                language={language}
              />
            </div>
          )}

          {/* TAB 5: COMMUNITY FEED */}
          {currentTab === 'community' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <CommunityFeed
                recipes={allRecipes}
                user={user}
                downloadedRecipeIds={downloadedRecipeIds}
                onOpenCreateRecipe={openCreateRecipe}
                onToggleFavorite={toggleFavorite}
                onToggleLike={handleToggleLike}
                onToggleDownload={toggleDownload}
                onShare={handleSharePost}
                onOpenPost={(r) => openCommunityPost(r, false)}
                onOpenComments={(r) => openCommunityPost(r, true)}
                onPreviewPost={openPreviewPost}
                onHide={handleHidePost}
                onUnhide={handleUnhidePost}
                onReport={(r) => setReportPost(r)}
                onOpenAuthor={handleOpenAuthor}
                language={language}
              />
            </div>
          )}

          {/* TAB 5b: PERSONAL PAGE (shares, my recipes, favorites) */}
          {currentTab === 'profile' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <ProfileView
                user={user}
                recipes={allRecipes}
                language={language}
                downloadedRecipeIds={downloadedRecipeIds}
                onUpdateUser={handleUpdateUser}
                onToggleLike={handleToggleLike}
                onToggleFavorite={toggleFavorite}
                onToggleDownload={toggleDownload}
                onShare={handleSharePost}
                onOpenPost={(r) => openCommunityPost(r, false)}
                onOpenComments={(r) => openCommunityPost(r, true)}
                onPreviewPost={openPreviewPost}
                onHide={handleHidePost}
                onReport={(r) => setReportPost(r)}
                onUnshare={handleUnshare}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onOpenCreateRecipe={openCreateRecipe}
                onGoCommunity={() => setCurrentTab('community')}
                friends={friendState}
                onAcceptFriend={handleAcceptFriend}
                onDeclineFriend={handleDeclineFriend}
                onCancelFriend={handleCancelFriend}
                onRemoveFriend={handleRemoveFriend}
                onOpenPerson={openPublicProfile}
                onOpenAuthor={handleOpenAuthor}
                verificationVersion={verificationVersion}
                onVerificationChange={() => setVerificationVersion((value) => value + 1)}
                onOpenPrivacy={() => setIsOpenPolicy(true)}
              />
            </div>
          )}

          {/* TAB 6: GAMIFICATION & LEADERBOARD */}
          {currentTab === 'challenges' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <GamificationView
                user={user}
                challenges={challenges}
                badges={badges}
                leaderboard={leaderboard}
                submissions={submissions}
                onClaimChallenge={handleClaimChallenge}
                onOpenPerson={handleOpenLeaderboardPerson}
                language={language}
              />
            </div>
          )}

          {/* TAB 7: ADMIN CONSOLE */}
          {currentTab === 'admin' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              {hasAdminAccess ? (
                <AdminDashboard
                  user={user}
                  systemUsers={systemUsers}
                  onUpdateUserRole={handleUpdateUserRole}
                  onToggleUserStatus={handleToggleUserStatus}
                  onDeleteUserAccount={handleDeleteUserAccount}
                  allRecipes={allRecipes}
                  submissions={submissions}
                  leaderboard={leaderboard}
                  onApproveSubmission={handleApproveSubmission}
                  onRejectSubmission={handleRejectSubmission}
                  onDeleteRecipe={handleDeleteRecipe}
                  onOpenCreateRecipe={openCreateRecipe}
                  onSelectRecipeForDetail={openRecipeDetail}
                  onRewardUserXP={handleRewardUserXP}
                  onExitAdmin={handleExitAdminView}
                  language={language}
                  onPublishedWorldDishes={refreshPublishedRecipes}
                  verificationVersion={verificationVersion}
                  onVerificationChange={() => setVerificationVersion((value) => value + 1)}
                />
              ) : (
                <div className="p-12 text-center bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 space-y-4">
                  <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                    Yêu Cầu Quyền Quản Trị Viên
                  </h3>
                  <p className="text-xs text-stone-500 max-w-md mx-auto">
                    Bạn cần đăng nhập bằng tài khoản Quản Trị Viên (Super Admin hoặc Admin Nhỏ) để truy cập trang này.
                  </p>
                  <button
                    type="button"
                    onClick={openLogin}
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-md transition-all"
                  >
                    Đăng Nhập Tài Khoản Quản Trị
                  </button>
                </div>
              )}
            </div>
          )}
        </React.Suspense>
      </main>

      {/* Chừa chỗ cho thanh tab dưới bằng padding của chính footer để nền footer liền một mạch. */}
      <footer className="mt-16 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 pt-8 pb-24 lg:pb-8 text-xs text-stone-500 dark:text-stone-400">
        <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold text-xs">
              BV
            </div>
            <span className="font-semibold text-stone-800 dark:text-stone-200">
              {t.appName} &copy; 2026
            </span>
            <span aria-hidden="true">·</span>
            <span>Cẩm nang ẩm thực & dinh dưỡng gia đình</span>
          </div>

          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentTab('discover')} className="hover:text-stone-900 dark:hover:text-stone-100">
              {t.navDiscover}
            </button>
            <button onClick={() => setCurrentTab('daily-menu')} className="hover:text-stone-900 dark:hover:text-stone-100">
              {t.navDailyMenu}
            </button>
            <button onClick={() => setCurrentTab('nutrition')} className="hover:text-stone-900 dark:hover:text-stone-100">
              {t.navNutrition}
            </button>
            <button onClick={() => setCurrentTab('shopping')} className="hover:text-stone-900 dark:hover:text-stone-100">
              {t.navShopping}
            </button>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>
            <button
              onClick={() => setIsOpenPolicy(true)}
              className="hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              {language === 'vi' ? 'Chính sách riêng tư' : 'Privacy policy'}
            </button>
            {hasAdminAccess && (
              <>
                <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>
                <button
                  onClick={() => setCurrentTab('admin')}
                  className="text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors font-medium"
                  title="Bảng Quản Trị Hệ Thống"
                >
                  {isSuperAdmin ? 'Super Admin' : 'Admin Nhỏ'}
                </button>
              </>
            )}
          </div>
        </div>
        <p className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 mt-4 text-[11px] text-stone-400 dark:text-stone-500">
          {language === 'vi' ? 'Chủ quản: ' : 'Controller: '}
          <span className="font-semibold text-stone-600 dark:text-stone-300">{LEGAL_OWNER}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          {language === 'vi' ? 'Đầu mối dữ liệu: ' : 'Data contact: '}
          <a href={`mailto:${PRIVACY_CONTACT}`} className="underline underline-offset-2 hover:text-emerald-700 dark:hover:text-emerald-400">
            {PRIVACY_CONTACT}
          </a>
        </p>
      </footer>

      {/* MODALS */}
      <React.Suspense fallback={<ModalFallback />}>
        {/* 0. Public profile of another cook */}
        {publicPerson && (
          <PublicProfileModal
            person={publicPerson}
            recipes={publicPersonRecipes}
            language={language}
            status={friendStatusFor(friendState, publicPerson.key, selfKey)}
            onClose={() => setPublicPersonKey(null)}
            onSendRequest={() => handleSendFriendRequest(publicPerson)}
            onCancelRequest={() => {
              const request = friendState.outgoing.find((r) => r.key === publicPerson.key);
              if (request) handleCancelFriend(request);
            }}
            onAcceptRequest={() => {
              const request = friendState.incoming.find((r) => r.key === publicPerson.key);
              if (request) handleAcceptFriend(request);
            }}
            onDeclineRequest={() => {
              const request = friendState.incoming.find((r) => r.key === publicPerson.key);
              if (request) handleDeclineFriend(request);
            }}
            onRemoveFriend={() => handleRemoveFriend(publicPerson.key)}
            onOpenRecipe={openRecipeDetail}
          />
        )}
        {/* 1. Recipe Detail & Video Modal */}
        {selectedRecipeForDetail && (
          <RecipeDetailModal
            recipe={selectedRecipeForDetail}
            onClose={() => setSelectedRecipeForDetail(null)}
            isFavorite={user.favoriteRecipeIds.includes(selectedRecipeForDetail.id)}
            isDownloaded={downloadedRecipeIds.includes(selectedRecipeForDetail.id)}
            isImageCached={cachedOfflineRecipeIds.has(selectedRecipeForDetail.id)}
            onToggleFavorite={toggleFavorite}
            onToggleDownload={toggleDownload}
            onStartCooking={(r) => {
              setSelectedRecipeForDetail(null);
              setSelectedRecipeForCooking(r);
            }}
            onOpenPhotoVerification={(r) => {
              setSelectedRecipeForDetail(null);
              setRecipeForVerification(r);
            }}
            onAddShoppingItem={handleAddShoppingItem}
            onAddAllIngredientsToShopping={handleAddAllIngredientsToShopping}
            onAddComment={handleAddComment}
            language={language}
            defaultServings={prefs.defaultServings}
          />
        )}

        {/* 2. Step-by-Step Hands-free Cooking Modal */}
        {selectedRecipeForCooking && (
          <CookingModeModal
            recipe={selectedRecipeForCooking}
            onClose={() => setSelectedRecipeForCooking(null)}
            onRequestPhotoVerification={(r) => {
              setSelectedRecipeForCooking(null);
              setRecipeForVerification(r);
            }}
            language={language}
            defaultServings={prefs.defaultServings}
          />
        )}

        {/* 3. Photo Verification Modal */}
        {recipeForVerification && (
          <PhotoVerificationModal
            recipe={recipeForVerification}
            user={user}
            onClose={() => setRecipeForVerification(null)}
            onSubmitted={handleSubmitVerification}
            language={language}
          />
        )}

        {/* 4. Create Custom Recipe Modal */}
        {isOpenCreateRecipe && (
          <CreateRecipeModal
            user={user}
            onClose={() => setIsOpenCreateRecipe(false)}
            onSaveRecipe={handleSaveCustomRecipe}
            isAdmin={hasAdminAccess || currentTab === 'admin'}
            language={language}
          />
        )}

        {/* 4b. Cổng đòi đăng nhập khi khách bấm hành động cần tài khoản */}
        {gatePrompt && !authed && (
          <AuthRequiredModal
            language={language}
            messageVi={gatePrompt.vi}
            messageEn={gatePrompt.en}
            onClose={() => setGatePrompt(null)}
            onOpenLogin={openLogin}
            onOpenRegister={openRegister}
          />
        )}

        {/* 5. Account / session manager (full login lives on the login page) */}
        {authed && isOpenAuth && (
          <AuthModal
            user={user}
            onClose={() => {
              setIsOpenAuth(false);
              setAuthIntent('default');
            }}
            onUpdateUser={handleUpdateUser}
            onNavigateToAdmin={() => setCurrentTab('admin')}
            onOpenProfile={() => {
              setIsOpenAuth(false);
              setCurrentTab('profile');
            }}
            onSwitchAccount={handleSwitchAccount}
            onSignOut={handleSignOut}
            language={language}
          />
        )}

        {/* 6. Settings & Reminders Modal */}
        {isOpenSettings && (
          <SettingsModal
            onClose={() => setIsOpenSettings(false)}
            reminders={reminders}
            onUpdateReminders={setReminders}
            language={language}
            onUpdateLanguage={setLanguage}
            theme={theme}
            onUpdateTheme={setTheme}
            prefs={prefs}
            onUpdatePrefs={setPrefs}
            recipes={allRecipes}
            downloadedCount={downloadedRecipeIds.length}
            missingImageCount={downloadedRecipeIds.filter((id) => !cachedOfflineRecipeIds.has(id)).length}
            canDownloadOffline={authed}
            onMarkDownloaded={(ids) => {
              setDownloadedRecipeIds((prev) => {
                const merged = Array.from(new Set([...prev, ...ids]));
                saveOfflineDownloads(user, merged);
                return merged;
              });
            }}
            onOfflineImagesChanged={() => setOfflineCacheVersion((version) => version + 1)}
            onOpenAuth={() => {
              setIsOpenSettings(false);
              openAccount();
            }}
            onOpenPrivacy={() => setIsOpenPolicy(true)}
          />
        )}

        {isOpenPolicy && (
          <PrivacyPolicyModal language={language} onClose={() => setIsOpenPolicy(false)} />
        )}

        {/* 7. Lucky dish case - quay rương chọn món kiểu CS:GO */}
        {isOpenCaseOpening && (
          <CaseOpeningModal
            recipes={publicRecipes.length > 0 ? publicRecipes : allRecipes}
            language={language}
            onClose={() => setIsOpenCaseOpening(false)}
            onSelectRecipe={(recipe) => {
              setIsOpenCaseOpening(false);
              setSelectedRecipeForDetail(recipe);
            }}
            onStartCooking={(recipe) => {
              setIsOpenCaseOpening(false);
              setSelectedRecipeForCooking(recipe);
            }}
            onOpenDailyMenu={() => {
              setIsOpenCaseOpening(false);
              setCurrentTab('daily-menu');
            }}
          />
        )}

        {/* 8. Community post: quick preview (long-press) */}
        {previewPost && (
          <PostPreviewModal
            recipe={previewPost}
            language={language}
            isLiked={(user.likedRecipeIds ?? []).includes(previewPost.id)}
            onClose={() => setPreviewPost(null)}
            onToggleLike={handleToggleLike}
            onShare={handleSharePost}
            onOpenFull={(r) => openCommunityPost(r, false)}
          />
        )}

        {/* 9. Community post: full view with comments, like, share */}
        {communityPost && (
          <PostDetailModal
            recipe={communityPost}
            user={user}
            language={language}
            isLiked={(user.likedRecipeIds ?? []).includes(communityPost.id)}
            isFavorite={user.favoriteRecipeIds.includes(communityPost.id)}
            focusComments={postFocusComments}
            onClose={() => setCommunityPost(null)}
            onToggleLike={handleToggleLike}
            onToggleFavorite={toggleFavorite}
            onShare={handleSharePost}
            onAddComment={handleAddComment}
            onOpenRecipe={(r) => {
              setCommunityPost(null);
              setSelectedRecipeForDetail(r);
            }}
          />
        )}

        {/* 10. Community post: report to moderation queue */}
        {reportPost && (
          <ReportPostModal
            recipe={reportPost}
            language={language}
            onClose={() => setReportPost(null)}
            onSubmit={(reason, note) => handleReportPost(reportPost, reason, note)}
          />
        )}
      </React.Suspense>

      {/* In-app notification stack: visible even without browser permission. */}
      <div
        aria-live="polite"
        className="fixed bottom-24 lg:bottom-6 right-3 sm:right-6 z-[70] flex flex-col items-end gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)]"
      >
        {notices.map((notice) => {
          const Icon = notice.tone === 'success' ? CheckCircle2 : notice.tone === 'warning' ? AlertTriangle : Info;
          const tint =
            notice.tone === 'success'
              ? 'text-emerald-500'
              : notice.tone === 'warning'
                ? 'text-amber-500'
                : 'text-sky-500';
          return (
            <div
              key={notice.id}
              className="pointer-events-auto w-80 max-w-full rounded-2xl bg-stone-900/95 dark:bg-stone-100/95 backdrop-blur-md text-white dark:text-stone-900 shadow-2xl border border-white/10 dark:border-stone-900/10 p-3.5 flex items-start gap-2.5 sheet-in"
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${tint}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold leading-snug">{notice.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-stone-300 dark:text-stone-600">{notice.body}</p>
                {notice.action && (
                  <button
                    type="button"
                    onClick={() => {
                      notice.action?.onClick();
                      setNotices((prev) => prev.filter((item) => item.id !== notice.id));
                    }}
                    className="mt-2 px-3 py-1 rounded-lg bg-white/15 dark:bg-stone-900/15 hover:bg-white/25 dark:hover:bg-stone-900/25 text-[11px] font-extrabold uppercase tracking-wide transition-colors"
                  >
                    {notice.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setNotices((prev) => prev.filter((item) => item.id !== notice.id))}
                aria-label={language === 'en' ? 'Dismiss notification' : 'Tắt thông báo'}
                className="w-8 h-8 -m-1 rounded-lg flex items-center justify-center text-stone-400 hover:text-white dark:hover:text-stone-900 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <PwaUpdatePrompt language={language} />
    </div>
  );
}
