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
  Info
} from 'lucide-react';
import confetti from 'canvas-confetti';

import {
  Recipe,
  User,
  ShoppingItem,
  PantryItem,
  RecipePantryMatch,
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
  PostReport,
  FriendRequest,
  FriendState,
  PublicPerson,
  ConversationMap,
  ChatGroup,
  ChatGroupMember,
  KitchenTimer,
  UserDietaryProfile
} from './types';
import { CORE_VIETNAMESE_RECIPES } from './data/coreRecipes';
import { LEGAL_OWNER, PRIVACY_CONTACT } from './data/legal';
import { INITIAL_BADGES, INITIAL_CHALLENGES, WEEKLY_CHALLENGE_POOL, INITIAL_LEADERBOARD } from './data/gamification';
import {
  buildSyncedLeaderboard,
  computeUserLevel,
  deriveChallengesForUser,
  evaluateAutoBadges,
  isSubmissionOwnedByUser,
  recordDailyKitchenActivity,
  selectWeeklyChallenges,
} from './utils/gamificationSync';
import { reviewSubmission } from './utils/submissionReview';
import { generateDailyMealPlan, MEAL_PLANNER_VERSION, setRecipeSlot, type MealSlotKey } from './utils/mealRandomizer';
import {
  createRecipeCollection,
  deleteRecipeCollection,
  toggleRecipeInCollection,
} from './utils/collections';
import { mergeShoppingItems } from './utils/shopping';
import {
  addDaysToIsoDate,
  deductPantryAfterCooking,
  evaluateRecipePantryMatch,
  getExpiryStatus,
  mergePantryItems,
  shoppingItemsToPantryItems,
  type PantryDeductionInput,
} from './utils/pantry';
import { createLogEntry, dateKey, loadFoodLog, recipeToFoodItem, saveFoodLog } from './services/foodApi';
import { addWaterIntake, loadWellnessLog, saveWellnessLog } from './services/wellnessLog';
import {
  incrementHomeMealCount,
  loadKitchenFinance,
  recordMarketTripSpend,
  recordRescuedPantryItems,
  saveKitchenFinance,
  type KitchenFinanceStore,
} from './services/kitchenFinance';
import {
  collectCombinedFamilyAllergens,
  loadFamilyKitchen,
  saveFamilyKitchen,
  type FamilyKitchenState,
} from './services/familyKitchen';
import type { WeatherMood } from './utils/vnCalendar';
import { 
  loadUser, 
  saveUser, 
  loadSystemUsers,
  saveSystemUsers,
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
  loadPostComments,
  savePostComments,
  loadPostReports,
  savePostReports,
  loadAuthSession,
  saveAuthSession,
  GUEST_USER,
  ROOT_ADMIN_ID
} from './services/storage';
import { getTranslation } from './utils/i18n';
import { ADMIN_AUTHOR_NAME, isRecipeOwnedBy } from './utils/recipeOwnership';
import { isAdminRole, normalizeUserRole } from './utils/roles';
import { SYSTEM_LOGO_AVATAR } from './utils/avatar';
import { createCommunityPostRecord, isNonRecipeCommunityPost } from './utils/communityPosts';
import { useRecipeCatalog } from './hooks/useRecipeCatalog';
import { useSocialActions } from './hooks/useSocialActions';
import { useDiscoverPagination } from './hooks/useDiscoverPagination';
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
import {
  addMembersToChatGroup,
  canMessageFriend,
  countTotalUnreadMessages,
  createChatGroup,
  deleteChatGroup,
  loadChatGroups,
  loadConversations,
  markConversationRead,
  saveChatGroups,
  saveConversations,
  sendDirectMessage,
  sendGroupMessage,
} from './services/messages';
import { loadPreferences, savePreferences, applyPreferences, prefersReducedMotion } from './services/preferences';
import { getPasswordChangedAt } from './services/localCredentials';
import { isPasswordRotationDue } from './utils/password';
import { setSoundEnabled, playSound } from './services/sound';
import { configureNotifications, subscribeNotices, notify } from './services/notifications';
import {
  clearWaterReminderSchedule,
  ensureWaterReminderSchedule,
  scheduleNextWaterReminder,
  WATER_SCHEDULE_EVENT,
} from './services/waterReminder';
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
import { PaginationBar } from './components/PaginationBar';
import { SeasonalContextBanner } from './components/SeasonalContextBanner';
import { FloatingTimersBar } from './components/FloatingTimersBar';
import { KitchenOnboardingModal } from './components/KitchenOnboardingModal';
import { cacheOfflineRecipeImage, loadOfflineDownloads, removeOfflineRecipeImage, requestOfflineStoragePersistence, saveOfflineDownloads } from './services/offlineDownloads';
import { loadShoppingForUser, saveShoppingForUser } from './services/shoppingList';
import { loadPantryForUser, savePantryForUser } from './services/pantry';
import { HERO_FEAST } from './assets/images';
import { AppMotionProvider } from './components/ui/MotionPrimitives';
import type { SettingsSectionId } from './components/SettingsModal';
import type { ChatbotAction } from './data/chatbotKnowledge';

const BepVietChatbot = React.lazy(() =>
  import('./components/BepVietChatbot').then((m) => ({ default: m.BepVietChatbot }))
);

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
const MessagesView = React.lazy(() =>
  import('./components/MessagesView').then((m) => ({ default: m.MessagesView }))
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
const SharePostModal = React.lazy(() =>
  import('./components/CommunityPostModals').then((m) => ({ default: m.SharePostModal }))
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
  const [postComments, setPostComments] = useState<Record<string, RecipeComment[]>>(() => loadPostComments());
  const [postReports, setPostReports] = useState<PostReport[]>(() => loadPostReports());
  const [reportPost, setReportPost] = useState<Recipe | null>(null);
  const [shareModalRecipe, setShareModalRecipe] = useState<Recipe | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() => loadShoppingForUser(user));
  const [pantryItems, setPantryItems] = useState<PantryItem[]>(() => loadPantryForUser(user).items);
  const [assumeBasicStaples, setAssumeBasicStaples] = useState<boolean>(() => loadPantryForUser(user).assumeBasicStaples);
  const [cookFromPantryOnly, setCookFromPantryOnly] = useState(false);
  const [shoppingSubTab, setShoppingSubTab] = useState<'shopping' | 'pantry'>('shopping');
  const [reminders, setReminders] = useState<ReminderSettings>(() => loadReminders());
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [notices, setNotices] = useState<InAppNotice[]>([]);
  const [verificationVersion, setVerificationVersion] = useState(0);

  // Món tải ngoại tuyến: lưu theo từng tài khoản, khách chưa đăng nhập thì danh sách trống.
  const [downloadedRecipeIds, setDownloadedRecipeIds] = useState<string[]>(() => loadOfflineDownloads(user));
  const [offlineCacheVersion, setOfflineCacheVersion] = useState(0);

  // Hệ thống chỉ gồm 2 vai trò duy nhất: Admin và Người dùng.
  const isAdmin = isAdminRole(user.role);
  const hasAdminAccess = isAdmin;

  // Hồ sơ xác minh đã duyệt được gắn vào tác giả bài đăng để huy hiệu hiện ở mọi nơi.
  const verificationStore = useMemo(() => loadVerificationStore(), [verificationVersion]);

  const [selectedRecipeForDetail, setSelectedRecipeForDetail] = useState<Recipe | null>(null);
  const [communityPost, setCommunityPost] = useState<Recipe | null>(null);

  const handleNewWorldRecipes = useCallback((added: Recipe[]) => {
    const newest = added[0];
    notify('news', {
      titleVi: 'Món mới ra mắt toàn cầu vừa cập nhật',
      titleEn: 'New world recipes just arrived',
      bodyVi:
        added.length === 1 && newest
          ? `Vừa đẩy món "${newest.title}" lên hệ thống.`
          : `Vừa tự động cập nhật thêm ${added.length} món nấu ăn mới lên web/app.`,
      bodyEn:
        added.length === 1 && newest
          ? `New dish "${newest.titleEn || newest.title}" is now live.`
          : `${added.length} newly published world recipes were added.`,
      tone: 'success',
      ...(newest
        ? {
            action: {
              labelVi: 'Xem ngay',
              labelEn: 'View now',
              onClick: () => setSelectedRecipeForDetail(newest),
            },
          }
        : {}),
    });
  }, []);

  const {
    customRecipes,
    setCustomRecipes,
    allRecipes,
    extendedCatalogReady,
    catalogRecipes,
    publicRecipes,
    dishSyncState,
    syncingDishes,
    hasMorePublished,
    loadingMorePublished,
    catalogUnavailable,
    cachedOfflineRecipeIds,
    handleSyncDailyDishes,
    refreshPublishedRecipes,
    loadMorePublishedRecipes,
    handleDeleteRecipe: removeRecipeFromCatalog,
  } = useRecipeCatalog({
    systemUsers,
    postComments,
    verificationStore,
    offlineCacheVersion,
    onNewWorldRecipes: handleNewWorldRecipes,
  });

  // Sổ tay là dữ liệu cá nhân: chỉ công thức nấu ăn tự tạo của đúng tài khoản đang đăng nhập
  // (không bao gồm bài thông báo Admin hay bài viết kiểu Facebook trên Cộng đồng).
  const ownedCustomRecipes = useMemo(
    () => customRecipes.filter((r) => !isNonRecipeCommunityPost(r) && isRecipeOwnedBy(r, user)),
    [customRecipes, user]
  );

  const [mealPlan, setMealPlan] = useState<DailyMealPlan>(() =>
    loadDailyMealPlan(CORE_VIETNAMESE_RECIPES, user.healthProfile.targetDailyCalories)
  );
  const [filteredRecipes, setFilteredRecipes] = useState<Recipe[]>(publicRecipes);
  const discoverPagination = useDiscoverPagination(filteredRecipes);

  // Gamification state (đồng bộ 1 nguồn dữ liệu duy nhất từ user + submissions + community)
  const [badges] = useState<Badge[]>(INITIAL_BADGES);
  const [communityLeaderboard, setCommunityLeaderboard] = useState<LeaderboardUser[]>(INITIAL_LEADERBOARD);
  const [submissions, setSubmissions] = useState<DishVerificationSubmission[]>(() => loadSubmissions());

  const weeklyTemplates = useMemo(() => selectWeeklyChallenges(WEEKLY_CHALLENGE_POOL), []);
  const challenges = useMemo(
    () => deriveChallengesForUser(weeklyTemplates, user, submissions),
    [weeklyTemplates, user, submissions]
  );

  const leaderboard = useMemo(
    () => buildSyncedLeaderboard(communityLeaderboard, user, badges, language, systemUsers),
    [communityLeaderboard, user, badges, language, systemUsers]
  );

  // Tab & Modal navigation
  // Tab đang mở được ghi nhớ: F5 hoặc mở lại trang vẫn đứng đúng trang cũ.
  const [currentTab, setCurrentTab] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_TAB_KEY);
      if (!saved || !PERSISTED_TABS.includes(saved)) return 'discover';
      if (user.provider === 'guest' && GUEST_BLOCKED_TABS.includes(saved)) return 'discover';
      if (saved === 'admin' && !isAdminRole(user.role)) return 'discover';
      return saved;
    } catch {
      return 'discover';
    }
  });
  const [selectedRecipeForCooking, setSelectedRecipeForCooking] = useState<Recipe | null>(null);
  const [cookingServings, setCookingServings] = useState<number | undefined>(undefined);
  const [recipeForVerification, setRecipeForVerification] = useState<Recipe | null>(null);
  const [isOpenCreateRecipe, setIsOpenCreateRecipe] = useState(false);
  const [recipeModalConfig, setRecipeModalConfig] = useState<{
    mode: 'create' | 'edit' | 'fork';
    recipe: Recipe | null;
  }>({ mode: 'create', recipe: null });
  const [isOpenOnboarding, setIsOpenOnboarding] = useState(false);
  const [weatherMood, setWeatherMood] = useState<WeatherMood>('auto');
  const [kitchenTimers, setKitchenTimers] = useState<KitchenTimer[]>([]);
  const [kitchenFinance, setKitchenFinance] = useState<KitchenFinanceStore>(() => loadKitchenFinance(user));
  const [familyKitchen, setFamilyKitchen] = useState<FamilyKitchenState>(() => loadFamilyKitchen(user));
  const [isOpenAuth, setIsOpenAuth] = useState(false);
  const [isOpenSettings, setIsOpenSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('display');
  const openSettings = (section?: SettingsSectionId) => {
    setSettingsSection(section ?? (authed ? 'account' : 'display'));
    setIsOpenSettings(true);
  };
  const [isOpenPolicy, setIsOpenPolicy] = useState(false);
  const [isOpenCaseOpening, setIsOpenCaseOpening] = useState(false);
  const [authIntent, setAuthIntent] = useState<'default' | 'recovery'>('default');
  const [authed, setAuthed] = useState<boolean>(() => loadAuthSession());
  // Trang đăng nhập mở theo yêu cầu (null = đang xem app với tư cách khách hoặc thành viên)
  const [authScreen, setAuthScreen] = useState<null | 'login' | 'register'>(null);
  const [gatePrompt, setGatePrompt] = useState<{ vi: string; en: string } | null>(null);
  const [previewPost, setPreviewPost] = useState<Recipe | null>(null);
  const [postFocusComments, setPostFocusComments] = useState(false);
  const [friendState, setFriendState] = useState<FriendState>(emptyFriendState);
  const [conversations, setConversations] = useState<ConversationMap>({});
  const [activeChatFriendKey, setActiveChatFriendKey] = useState<string | null>(null);
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([]);
  const [activeChatGroupId, setActiveChatGroupId] = useState<string | null>(null);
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
  }, [hasAdminAccess, setCustomRecipes]);

  // Mở bài viết trực tiếp từ liên kết chia sẻ (?post=<id> hoặc ?recipe=<id>).
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current || allRecipes.length === 0) return;
    try {
      const url = new URL(window.location.href);
      const postId = url.searchParams.get('post') || url.searchParams.get('recipe');
      if (!postId) {
        deepLinkHandledRef.current = true;
        return;
      }
      const matched = allRecipes.find((r) => r.id === postId);
      if (matched) {
        deepLinkHandledRef.current = true;
        url.searchParams.delete('post');
        url.searchParams.delete('recipe');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        const canView = !matched.isPrivate || (authed && isRecipeOwnedBy(matched, user));
        if (!canView) return;
        if (!authed) {
          setGatePrompt({
            vi: 'Đăng nhập để mở bài viết và công thức được chia sẻ.',
            en: 'Sign in to view this shared post and recipe.',
          });
          return;
        }
        setCurrentTab('community');
        setCommunityPost(matched);
      }
    } catch {
      deepLinkHandledRef.current = true;
    }
  }, [allRecipes, authed, user]);

  // Danh sách đi chợ và tủ lạnh đi theo tài khoản; khách luôn bắt đầu trống và thao tác chỉ sống trong phiên.
  const shoppingIdentity = `${authed ? 'auth' : 'guest'}|${user.email.toLowerCase()}|${user.provider}`;
  const shoppingOwnerRef = useRef(shoppingIdentity);

  useEffect(() => {
    // Bỏ qua lần render đổi tài khoản khi state còn chứa danh sách của tài khoản cũ.
    if (shoppingOwnerRef.current !== shoppingIdentity) return;
    saveShoppingForUser(user, shoppingList);
  }, [shoppingList, shoppingIdentity]);

  useEffect(() => {
    if (shoppingOwnerRef.current !== shoppingIdentity) return;
    savePantryForUser(user, pantryItems, assumeBasicStaples);
  }, [pantryItems, assumeBasicStaples, shoppingIdentity]);

  useEffect(() => {
    shoppingOwnerRef.current = shoppingIdentity;
    setShoppingList(loadShoppingForUser(user));
    const loadedPantry = loadPantryForUser(user);
    setPantryItems(loadedPantry.items);
    setAssumeBasicStaples(loadedPantry.assumeBasicStaples);
    setKitchenFinance(loadKitchenFinance(user));
    setFamilyKitchen(loadFamilyKitchen(user));
  }, [shoppingIdentity]);

  useEffect(() => {
    if (shoppingOwnerRef.current !== shoppingIdentity) return;
    saveKitchenFinance(user, kitchenFinance);
  }, [kitchenFinance, shoppingIdentity]);

  useEffect(() => {
    if (shoppingOwnerRef.current !== shoppingIdentity) return;
    saveFamilyKitchen(user, familyKitchen);
  }, [familyKitchen, shoppingIdentity]);

  // Persistent background multi-timer tick
  useEffect(() => {
    const hasRunning = kitchenTimers.some((t) => t.isRunning && !t.completed);
    if (!hasRunning) return;
    const interval = window.setInterval(() => {
      setKitchenTimers((prev) =>
        prev.map((timer) => {
          if (!timer.isRunning || timer.completed) return timer;
          if (timer.remainingSeconds <= 1) {
            playSound('warn');
            notify('cooking', {
              titleVi: `Hết giờ: ${timer.label}`,
              titleEn: `Timer done: ${timer.label}`,
              bodyVi: 'Kiểm tra nồi trên bếp ngay nhé.',
              bodyEn: 'Check your pot on the stove now.',
              tone: 'warning',
            });
            return { ...timer, remainingSeconds: 0, isRunning: false, completed: true };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [kitchenTimers]);

  const handlePinBackgroundTimer = useCallback((label: string, seconds: number, recipeTitle?: string) => {
    const safeSecs = Math.max(30, Math.round(seconds));
    setKitchenTimers((prev) => [
      ...prev.slice(-4),
      {
        id: `ktimer-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        recipeTitle,
        totalSeconds: safeSecs,
        remainingSeconds: safeSecs,
        isRunning: true,
        completed: false,
      },
    ]);
  }, []);

  const handleKitchenActivity = useCallback(() => {
    if (!authed) return;
    setUser((prev) => {
      const result = recordDailyKitchenActivity(prev);
      if (result.freezeUsed) {
        notify('community', {
          titleVi: 'Đã tự động dùng 1 Bảo vệ chuỗi bếp',
          titleEn: 'Streak Freeze kept your streak alive',
          bodyVi: `Chuỗi giữ lửa của bạn vẫn tiếp tục ở mốc ${result.user.streakDays} ngày.`,
          bodyEn: `Your kitchen streak continues at ${result.user.streakDays} days.`,
          tone: 'info',
        });
      }
      return result.user;
    });
  }, [authed]);

  const effectiveExcludedAllergens = useMemo(() => {
    const combined = new Set<string>([
      ...(user.dietaryProfile?.excludedAllergens ?? []),
      ...collectCombinedFamilyAllergens(familyKitchen),
    ]);
    return Array.from(combined);
  }, [user.dietaryProfile?.excludedAllergens, familyKitchen]);

  const pantryMatchMap = useMemo(() => {
    const map = new Map<string, RecipePantryMatch>();
    if (pantryItems.length === 0) return map;
    const now = new Date();
    for (const recipe of allRecipes) {
      map.set(recipe.id, evaluateRecipePantryMatch(recipe, pantryItems, { assumeBasicStaples, now }));
    }
    return map;
  }, [allRecipes, pantryItems, assumeBasicStaples]);

  const suggestedIngredientNames = useMemo(() => {
    const names: string[] = [];
    for (const recipe of allRecipes) {
      for (const ing of recipe.ingredients) {
        if (ing.name) names.push(ing.name);
      }
    }
    return names;
  }, [allRecipes]);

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

  // Nhắc đổi mật khẩu định kỳ 1-2 tháng cho tài khoản đăng nhập bằng email/mật khẩu.
  const passwordReminderShownRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authed || user.provider !== 'email' || !user.email) return;
    if (passwordReminderShownRef.current === user.email) return;
    const status = isPasswordRotationDue(
      getPasswordChangedAt(user.email),
      prefs.passwordReminderMonths
    );
    if (!status.due) return;
    passwordReminderShownRef.current = user.email;
    const id = `pw-rotate-${Date.now()}`;
    setNotices((prev) => [
      {
        id,
        category: 'news',
        title: language === 'en' ? 'Time to update your password' : 'Đã đến lúc đổi mật khẩu',
        body:
          language === 'en'
            ? `It has been ${status.daysSince} days since your last password change (every ${prefs.passwordReminderMonths} month${prefs.passwordReminderMonths === 2 ? 's' : ''}).`
            : `Đã ${status.daysSince} ngày từ lần đổi mật khẩu gần nhất (chu kỳ ${prefs.passwordReminderMonths} tháng).`,
        tone: 'warning',
        action: {
          label: language === 'en' ? 'Change password' : 'Đổi mật khẩu',
          onClick: () => openSettings('account'),
        },
      },
      ...prev.slice(0, 2),
    ]);
  }, [authed, user.provider, user.email, prefs.passwordReminderMonths, language]);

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

  // Nhắc uống nước độc lập: khi bật sẽ tự động gửi thông báo cứ đúng mỗi 2 tiếng.
  useEffect(() => {
    if (!prefs.notifications.water) {
      clearWaterReminderSchedule();
      return;
    }

    let timer: number | undefined;
    const arm = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      const now = Date.now();
      const target = ensureWaterReminderSchedule(now);
      const delay = target - now;
      if (delay <= 0) {
        const sent = notify('water', {
          titleVi: 'Đến giờ uống nước rồi!',
          titleEn: 'Time to drink water!',
          bodyVi: 'Uống khoảng 250 ml nước để giữ cơ thể tỉnh táo và đủ nước nhé.',
          bodyEn: 'Have about 250 ml of water to stay hydrated and refreshed.',
          tone: 'info',
          action: {
            labelVi: '+250 ml ngay',
            labelEn: 'Log +250 ml',
            onClick: () => {
              const today = dateKey();
              const next = addWaterIntake(loadWellnessLog(), today, 250, today);
              saveWellnessLog(next);
              handleKitchenActivity();
            },
          },
        });
        if (sent) playSound('tap');
        // Dời lịch sang đúng 2 tiếng tiếp theo (nếu đang trong giờ yên lặng sẽ kiểm tra lại sau 5 phút).
        if (sent) {
          scheduleNextWaterReminder(Date.now());
        } else {
          timer = window.setTimeout(arm, 5 * 60 * 1000);
        }
        return;
      }
      // Giới hạn tối đa 30 phút mỗi nhịp chờ để tránh lệch đồng hồ khi máy nghỉ hoặc tab nền.
      timer = window.setTimeout(arm, Math.min(delay, 30 * 60 * 1000));
    };

    const handleWake = () => {
      if (document.visibilityState === 'visible') arm();
    };

    arm();
    window.addEventListener(WATER_SCHEDULE_EVENT, arm);
    window.addEventListener('focus', arm);
    document.addEventListener('visibilitychange', handleWake);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener(WATER_SCHEDULE_EVENT, arm);
      window.removeEventListener('focus', arm);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, [prefs.notifications.water]);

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

  // RBAC Role Assignment Handlers (Chỉ gồm 2 vai trò: Admin & Người dùng)
  const handleUpdateUserRole = (userId: string, newRole: UserRole) => {
    if (!isAdminRole(user.role) || userId === ROOT_ADMIN_ID) return;
    const normalized = normalizeUserRole(newRole);
    const isNowAdmin = isAdminRole(normalized);
    setSystemUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? { ...u, role: normalized, avatar: isNowAdmin ? SYSTEM_LOGO_AVATAR : u.avatar }
          : u
      )
    );

    // Synchronize active session if current user is the one being modified
    const targetUser = systemUsers.find((u) => u.id === userId);
    if (targetUser && (targetUser.email.toLowerCase() === user.email.toLowerCase() || targetUser.id === user.id)) {
      setUser((prev) => ({
        ...prev,
        role: normalized,
        avatar: isNowAdmin ? SYSTEM_LOGO_AVATAR : prev.avatar,
      }));
    }
  };

  const handleToggleUserStatus = (userId: string) => {
    if (!isAdminRole(user.role) || userId === ROOT_ADMIN_ID) return;
    setSystemUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, status: u.status === 'active' ? 'suspended' : 'active' } : u
      )
    );
  };

  const handleDeleteUserAccount = (userId: string) => {
    if (!isAdminRole(user.role)) {
      return;
    }
    // Vai trò trong localStorage không đủ tin cậy để xoá dữ liệu trên bản phát hành;
    // thao tác phá huỷ chỉ chạy ở môi trường phát triển cho tới khi có xác thực server.
    if (!import.meta.env.DEV) {
      window.alert(
        'Chức năng xóa tài khoản hiện chưa khả dụng trên phiên bản này.'
      );
      return;
    }

    const target = systemUsers.find((u) => u.id === userId);
    if (!target || target.id === ROOT_ADMIN_ID) return;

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
    if (!ch || ch.isCompleted || ch.currentCount < ch.targetCount) return;

    setUser((prev) => {
      const claimed = prev.claimedChallengeIds ?? [];
      if (claimed.includes(challengeId)) return prev;
      const unlocked = prev.unlockedBadgeIds.includes(ch.badgeId)
        ? prev.unlockedBadgeIds
        : [...prev.unlockedBadgeIds, ch.badgeId];
      const nextXP = prev.xpPoints + ch.rewardXP;
      return {
        ...prev,
        xpPoints: nextXP,
        unlockedBadgeIds: unlocked,
        claimedChallengeIds: [...claimed, challengeId],
        level: computeUserLevel(nextXP),
      };
    });
  };

  const handleSaveCustomRecipe = (newRecipe: Recipe, isEdit = false) => {
    if (isEdit) {
      setCustomRecipes((prev) => prev.map((r) => (r.id === newRecipe.id ? newRecipe : r)));
      notify('community', {
        titleVi: 'Đã cập nhật công thức',
        titleEn: 'Recipe updated',
        bodyVi: `Các thay đổi cho "${newRecipe.title}" đã được lưu vào Sổ tay.`,
        bodyEn: `Changes for "${newRecipe.title}" were saved to your vault.`,
        tone: 'success',
      });
      return;
    }
    setCustomRecipes((prev) => [newRecipe, ...prev]);
    setUser((prev) => {
      const nextXP = prev.xpPoints + 100;
      return {
        ...prev,
        createdRecipeIds: [...prev.createdRecipeIds, newRecipe.id],
        xpPoints: nextXP,
        level: computeUserLevel(nextXP),
      };
    });
    if (newRecipe.forkedFromId || newRecipe.isPrivate) {
      notify(
        'community',
        {
          titleVi: `Đã lưu "${newRecipe.title}" vào Sổ tay`,
          titleEn: `Saved "${newRecipe.title}" to your Vault`,
          bodyVi: 'Công thức gốc vẫn được giữ nguyên. Bấm để mở Kho công thức của bạn.',
          bodyEn: 'The original recipe remains untouched. Click to open My Recipe Vault.',
          tone: 'success',
          action: {
            labelVi: 'Mở Sổ tay',
            labelEn: 'Open Vault',
            onClick: () => {
              setCurrentTab('vault');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            },
          },
        },
        true
      );
    }
    if (!prefersReducedMotion()) {
      confetti({
        disableForReducedMotion: true,
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });
    }
  };

  const handleSavePersonalNote = (recipeId: string, note: string) => {
    setUser((prev) => {
      const nextNotes = { ...(prev.recipeNotes ?? {}) };
      if (note) nextNotes[recipeId] = note;
      else delete nextNotes[recipeId];
      return { ...prev, recipeNotes: nextNotes };
    });
  };

  const handleQuickFinishCook = (
    recipe: Recipe,
    servings: number,
    logCalories: boolean,
    saveLeftover = false
  ) => {
    const today = dateKey();
    if (logCalories) {
      const hour = new Date().getHours();
      const slot = hour < 10 ? 'sang' : hour < 15 ? 'trua' : 'toi';
      const currentLog = loadFoodLog();
      const entry = createLogEntry(recipeToFoodItem(recipe), 1, slot);
      saveFoodLog({ ...currentLog, [today]: [entry, ...(currentLog[today] || [])] });
    }
    if (saveLeftover) {
      handleAddPantryItems([
        {
          id: `leftover-${Date.now()}`,
          name: `${recipe.title} (đồ dư)`,
          nameEn: `${recipe.titleEn || recipe.title} (leftover)`,
          quantity: `${Math.max(1, Math.floor(servings / 2))} phần`,
          aisle: 'meat',
          zone: 'fridge',
          expiresAt: addDaysToIsoDate(2),
          addedAt: new Date().toISOString(),
          isLeftover: true,
          leftoverServings: Math.max(1, Math.floor(servings / 2)),
        },
      ]);
    }
    setKitchenFinance((prev) => incrementHomeMealCount(prev));
    if (authed) {
      setUser((prev) => {
        const entry = {
          id: `cook-${Date.now()}`,
          recipeId: recipe.id,
          recipeTitle: recipe.title,
          category: recipe.category,
          cookedAt: new Date().toISOString(),
          servings,
          caloriesLogged: logCalories,
        };
        const updated: User = {
          ...prev,
          dishesCookedCount: prev.dishesCookedCount + 1,
          cookingHistory: [entry, ...(prev.cookingHistory ?? [])].slice(0, 100),
        };
        const streakRes = recordDailyKitchenActivity(updated);
        return evaluateAutoBadges(streakRes.user).user;
      });
    }
    playSound('success');
    notify('cooking', {
      titleVi: 'Đã hoàn tất bữa nấu',
      titleEn: 'Meal completed',
      bodyVi: logCalories
        ? `Đã ghi "${recipe.title}" vào lịch sử bếp và Nhật ký Calo hôm nay.`
        : `Đã lưu "${recipe.title}" vào lịch sử bếp và cập nhật chuỗi giữ lửa.`,
      bodyEn: logCalories
        ? `Logged "${recipe.titleEn || recipe.title}" to cooking history and today calorie log.`
        : `Saved "${recipe.titleEn || recipe.title}" to cooking history and updated your streak.`,
      tone: 'success',
    });
  };

  const handleAssignDishToTodayMenu = (recipe: Recipe, preferredSlot?: MealSlotKey) => {
    const slot: MealSlotKey =
      preferredSlot ??
      (recipe.category === 'sang'
        ? 'breakfast'
        : recipe.category === 'canh'
          ? 'dinner.canh'
          : recipe.category === 'xao'
            ? 'dinner.xao'
            : 'dinner.man');
    setMealPlan((prev) => setRecipeSlot(prev, slot, recipe));
  };

  const handleCompleteOnboarding = (profile: UserDietaryProfile) => {
    setPrefs((prev) => ({ ...prev, defaultServings: profile.householdSize }));
    setKitchenFinance((prev) => ({ ...prev, monthlyBudgetVnd: profile.monthlyBudgetVnd }));
    setUser((prev) => ({ ...prev, dietaryProfile: profile }));
    // Tự tạo lại thực đơn hôm nay phù hợp mục tiêu & số người ăn vừa thiết lập
    setMealPlan((prev) => ({
      ...generateDailyMealPlan(catalogRecipes, {
        dateStr: prev.date,
        targetCalories: user.healthProfile.targetDailyCalories,
        cuisine: 'vietnam',
        diet: profile.dietGoal,
        previousPlan: prev,
      }),
      householdSize: profile.householdSize,
      plannerVersion: MEAL_PLANNER_VERSION,
    }));
    try {
      localStorage.setItem('bepviet_onboarding_done_v1', '1');
    } catch {
      // ignore
    }
    setIsOpenOnboarding(false);
    const goToKitchenMenu = () => {
      setCurrentTab('daily-menu');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    notify('news', {
      titleVi: 'Đã lưu hồ sơ bếp gia đình',
      titleEn: 'Kitchen profile saved',
      bodyVi: `Thực đơn hôm nay đã được cá nhân hóa cho ${profile.householdSize} người. Bấm vào thông báo để xem hồ sơ và nấu ngay.`,
      bodyEn: `Today's menu is now personalized for ${profile.householdSize} people. Click here to view your profile and start cooking.`,
      tone: 'success',
      action: {
        labelVi: 'Mở thực đơn nhà bạn',
        labelEn: 'Open my menu',
        onClick: goToKitchenMenu,
      },
    });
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
    setFilteredRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setUser((prev) => {
      const nextReactions = prev.postReactions ? { ...prev.postReactions } : undefined;
      if (nextReactions) delete nextReactions[recipeId];
      return {
        ...prev,
        createdRecipeIds: prev.createdRecipeIds.filter((id) => id !== recipeId),
        hiddenPostIds: (prev.hiddenPostIds ?? []).filter((id) => id !== recipeId),
        likedRecipeIds: (prev.likedRecipeIds ?? []).filter((id) => id !== recipeId),
        favoriteRecipeIds: prev.favoriteRecipeIds.filter((id) => id !== recipeId),
        sharedPosts: (prev.sharedPosts ?? []).filter((s) => s.recipeId !== recipeId),
        postReactions: nextReactions,
      };
    });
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
      cuisine: 'vietnam',
      plannerVersion: MEAL_PLANNER_VERSION,
      breakfast: b,
      lunch: { man: lm, canh: lc, xao: lx },
      dinner: { man: dm, canh: dc, xao: dx },
    });
  };

  const handleAddXP = (amount: number, _reason?: string) => {
    playSound('success');
    setUser((prev) => {
      const nextXP = prev.xpPoints + amount;
      return {
        ...prev,
        xpPoints: nextXP,
        level: computeUserLevel(nextXP),
      };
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

  const handleUpdateShoppingItem = (id: string, patch: Partial<ShoppingItem>) => {
    setShoppingList((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleDeleteShoppingItem = (id: string) => {
    setShoppingList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCheckedShopping = () => {
    setShoppingList((prev) => prev.filter((item) => !item.checked));
  };

  const handleAddPantryItems = (items: PantryItem[]) => {
    setPantryItems((prev) => mergePantryItems(prev, items));
  };

  const handleUpdatePantryItem = (id: string, patch: Partial<PantryItem>) => {
    setPantryItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleDeletePantryItem = (id: string) => {
    setPantryItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearExpiredPantry = () => {
    const now = new Date();
    setPantryItems((prev) => prev.filter((item) => getExpiryStatus(item.expiresAt, now).state !== 'expired'));
  };

  const handleMoveCheckedToPantry = () => {
    const bought = shoppingList.filter((item) => item.checked);
    if (bought.length === 0) return;
    const incoming = shoppingItemsToPantryItems(bought);
    setPantryItems((prev) => mergePantryItems(prev, incoming));
    setShoppingList((prev) => prev.filter((item) => !item.checked));
    setKitchenFinance((prev) => recordMarketTripSpend(prev, bought));
    if (authed) {
      setUser((prev) => {
        const nextUser: User = {
          ...prev,
          shoppingTripsCompleted: (prev.shoppingTripsCompleted ?? 0) + 1,
        };
        const streakRes = recordDailyKitchenActivity(nextUser);
        return evaluateAutoBadges(streakRes.user).user;
      });
    }
  };

  const handleDeductPantry = (deductions: PantryDeductionInput[]) => {
    const now = new Date();
    const rescuedItems = pantryItems.filter((item) => {
      if (!deductions.some((d) => d.pantryItemId === item.id)) return false;
      const st = getExpiryStatus(item.expiresAt, now);
      return st.state === 'soon' || (st.daysLeft !== null && st.daysLeft <= 3 && st.daysLeft >= 0);
    });
    if (rescuedItems.length > 0) {
      setKitchenFinance((prev) =>
        recordRescuedPantryItems(prev, rescuedItems, selectedRecipeForDetail?.title || selectedRecipeForCooking?.title)
      );
    }
    setPantryItems((prev) => deductPantryAfterCooking(prev, deductions));
  };

  const handleOpenPantryTab = () => {
    setShoppingSubTab('pantry');
    setCurrentTab('shopping');
  };

  const handleCookFromPantry = () => {
    setCookFromPantryOnly(true);
    setCurrentTab('discover');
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
    if (!hasAdminAccess) return;
    const target = submissions.find((s) => s.id === submissionId);
    if (!target) return;

    const { nextSubmission, award } = reviewSubmission(target, { score, xp, feedback });
    if (!award) return;

    setSubmissions((prev) =>
      prev.map((sub) => (sub.id === submissionId ? nextSubmission : sub))
    );

    const normalizeEmail = (value?: string) => (value || '').trim().toLowerCase();
    const ownerIsCurrentUser = isSubmissionOwnedByUser(target, user);

    if (ownerIsCurrentUser) {
      setUser((prev) => {
        const nextXP = prev.xpPoints + award.xp;
        return {
          ...prev,
          xpPoints: nextXP,
          dishesCookedCount: prev.dishesCookedCount + award.dishes,
          level: computeUserLevel(nextXP),
        };
      });
    } else {
      // XP thuộc về chủ ảnh: ghi vào hồ sơ tài khoản hệ thống và cộng đồng nếu khớp.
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
      setCommunityLeaderboard((prev) =>
        prev.map((item) =>
          item.name === target.userName
            ? { ...item, xp: item.xp + award.xp, dishesCooked: item.dishesCooked + award.dishes }
            : item
        )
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

  const {
    handleSelectReaction,
    handleToggleLike,
    handleConfirmSharePost,
    handleUpdateShareVisibility,
    handleUnshare,
    handleHidePost,
    handleUnhidePost,
    handleAddComment,
    handleReportPost: submitPostReport,
    pruneRecipeFromUser,
  } = useSocialActions({
    user,
    setUser,
    allRecipes,
    catalogReady: extendedCatalogReady,
    setPostComments,
    setPostReports,
    selectedRecipeForDetail,
    setSelectedRecipeForDetail,
    communityPost,
    setCommunityPost,
    onAddXP: handleAddXP,
    notify,
  });

  const handleDeleteRecipe = useCallback(
    (recipeId: string) => {
      removeRecipeFromCatalog(recipeId);
      pruneRecipeFromUser(recipeId);
      setFilteredRecipes((prev) => prev.filter((r) => r.id !== recipeId));
      setSelectedRecipeForDetail((prev) => (prev?.id === recipeId ? null : prev));
      setCommunityPost((prev) => (prev?.id === recipeId ? null : prev));
      setPreviewPost((prev) => (prev?.id === recipeId ? null : prev));
      setShareModalRecipe((prev) => (prev?.id === recipeId ? null : prev));
    },
    [removeRecipeFromCatalog, pruneRecipeFromUser]
  );

  const handleSharePost = useCallback((recipe: Recipe) => {
    setShareModalRecipe(recipe);
  }, []);

  const handleReportPost = useCallback(
    (recipe: Recipe, reason: string, note: string) => {
      submitPostReport(recipe, reason, note);
      setReportPost(null);
    },
    [submitPostReport]
  );

  const handleRewardUserXP = (userName: string, xpAmount: number) => {
    const isTargetCurrentUser = userName === user.name || userName.includes('Bạn');
    if (isTargetCurrentUser) {
      setUser((prev) => {
        const nextXP = prev.xpPoints + xpAmount;
        return {
          ...prev,
          xpPoints: nextXP,
          level: computeUserLevel(nextXP),
        };
      });
      return;
    }

    setSystemUsers((prev) =>
      prev.map((account) =>
        account.name === userName
          ? { ...account, xpPoints: account.xpPoints + xpAmount }
          : account
      )
    );
    setCommunityLeaderboard((prev) =>
      prev.map((item) =>
        item.name === userName ? { ...item, xp: item.xp + xpAmount } : item
      )
    );
  };

  const handleCreateCollection = (name: string, initialRecipeId?: string) => {
    setUser((prev) => {
      const { collections } = createRecipeCollection(prev.recipeCollections ?? [], name, initialRecipeId);
      return { ...prev, recipeCollections: collections };
    });
  };

  const handleDeleteCollection = (collectionId: string) => {
    setUser((prev) => ({
      ...prev,
      recipeCollections: deleteRecipeCollection(prev.recipeCollections ?? [], collectionId),
    }));
  };

  const handleToggleRecipeInCollection = (collectionId: string, recipeId: string) => {
    setUser((prev) => ({
      ...prev,
      recipeCollections: toggleRecipeInCollection(prev.recipeCollections ?? [], collectionId, recipeId),
    }));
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
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  // Chế độ trải nghiệm mở (Quick Win #1): khách xem tự do chi tiết công thức và dùng thử Chế độ nấu.
  const openRecipeDetail = (recipe: Recipe) => {
    setSelectedRecipeForDetail(recipe);
  };
  const startCooking = (recipe: Recipe, servingsOverride?: number) => {
    setCookingServings(servingsOverride);
    setSelectedRecipeForCooking(recipe);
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
    )) {
      setRecipeModalConfig({ mode: 'create', recipe: null });
      setIsOpenCreateRecipe(true);
    }
  };
  const openEditRecipe = (recipe: Recipe) => {
    if (requireAuth('Đăng nhập để chỉnh sửa công thức của bạn.', 'Sign in to edit your recipe.')) {
      setRecipeModalConfig({ mode: 'edit', recipe });
      setIsOpenCreateRecipe(true);
    }
  };
  const openForkRecipe = (recipe: Recipe) => {
    if (requireAuth('Đăng nhập để nhân bản công thức vào Sổ tay cá nhân.', 'Sign in to fork this recipe into your vault.')) {
      setRecipeModalConfig({ mode: 'fork', recipe });
      setIsOpenCreateRecipe(true);
    }
  };
  const handleCreateCommunityPost = (payload: {
    title?: string;
    content: string;
    image?: string;
    feeling?: string;
    location?: string;
    topic?: string;
    bgStyle?: string;
    isPrivate?: boolean;
  }): boolean => {
    if (!requireAuth(
      'Đăng nhập để đăng bài viết hoặc thông báo lên Cộng đồng.',
      'Sign in to publish posts or announcements to the Community.'
    )) return false;
    const post = createCommunityPostRecord({
      user,
      title: payload.title,
      content: payload.content,
      image: payload.image,
      feeling: payload.feeling,
      location: payload.location,
      topic: payload.topic,
      bgStyle: payload.bgStyle,
      isPrivate: payload.isPrivate,
    });
    setCustomRecipes((prev) => [post, ...prev]);
    notify('community', {
      titleVi:
        post.postType === 'announcement'
          ? 'Đã đăng thông báo mới'
          : post.isPrivate
            ? 'Đã lưu bài viết riêng tư'
            : 'Đã đăng bài viết mới',
      titleEn:
        post.postType === 'announcement'
          ? 'Announcement published'
          : post.isPrivate
            ? 'Private post saved'
            : 'Post published',
      bodyVi:
        post.postType === 'announcement'
          ? 'Thông báo của Admin đã xuất hiện trên Cộng đồng.'
          : post.isPrivate
            ? 'Bài viết của bạn được lưu ở chế độ Chỉ mình tôi.'
            : 'Bài viết của bạn đã xuất hiện trên Cộng đồng.',
      bodyEn:
        post.postType === 'announcement'
          ? 'Your announcement is now live in the Community.'
          : post.isPrivate
            ? 'Your post was saved privately.'
            : 'Your post is now live in the Community.',
      tone: 'success',
    });
    return true;
  };
  const openCase = () => {
    setIsOpenCaseOpening(true);
  };

  const handleChatbotAction = (action: ChatbotAction) => {
    if (action.type === 'navigate') {
      selectTab(action.tab);
      return;
    }
    if (action.type === 'settings') {
      openSettings(action.section);
      return;
    }
    if (action.type === 'open_case') {
      openCase();
      return;
    }
    if (action.type === 'open_privacy') {
      setIsOpenPolicy(true);
      return;
    }
    if (action.type === 'open_onboarding') {
      setIsOpenOnboarding(true);
      return;
    }
    if (action.type === 'add_water') {
      const today = dateKey();
      const next = addWaterIntake(loadWellnessLog(), today, action.amountMl, today);
      saveWellnessLog(next);
      handleKitchenActivity();
      notify('water', {
        titleVi: `Đã ghi nhận +${action.amountMl} ml nước`,
        titleEn: `Logged +${action.amountMl} ml water`,
        bodyVi: 'Lịch nhắc uống nước đã tự dời thêm 2 tiếng.',
        bodyEn: 'Next hydration reminder shifted by 2 hours.',
        tone: 'success',
      });
      return;
    }
    if (action.type === 'open_recipe') {
      const target = allRecipes.find((r) => r.id === action.recipeId);
      if (target) openRecipeDetail(target);
    }
  };

  const handleAuthenticated = (newUser: User) => {
    const normalizedRole = normalizeUserRole(newUser.role);
    const hasAdminPowers = isAdminRole(normalizedRole);
    const syncedUser: User = {
      ...newUser,
      role: normalizedRole,
      avatar: hasAdminPowers ? SYSTEM_LOGO_AVATAR : newUser.avatar,
    };
    setUser(syncedUser);
    saveAuthSession(true);
    setAuthed(true);
    setAuthIntent('default');
    setAuthScreen(null);
    setGatePrompt(null);
    setIsOpenAuth(false);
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

  // Hồ sơ (tên, số điện thoại, ngày sinh, khu vực, mô tả, ảnh) đổi ở đâu cũng đồng bộ vào danh bạ hệ thống,
  // để trang Admin và các lần đăng nhập sau thấy đúng thông tin mới. Ảnh Admin luôn khóa theo logo hệ thống.
  const handleUpdateUser = (next: User) => {
    const normalizedRole = normalizeUserRole(next.role);
    const enforced: User = {
      ...next,
      role: normalizedRole,
      avatar: isAdminRole(normalizedRole) ? SYSTEM_LOGO_AVATAR : next.avatar,
    };
    setUser(enforced);
    setSystemUsers((prev) =>
      prev.map((su) =>
        su.email.toLowerCase() === enforced.email.toLowerCase()
          ? {
              ...su,
              name: enforced.name,
              avatar: enforced.avatar,
              phone: enforced.phone ?? '',
              birthDate: enforced.birthDate,
              city: enforced.city,
              bio: enforced.bio,
            }
          : su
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
    const groupOwner = authed && user.provider !== 'guest' ? user.email : 'guest';
    setChatGroups(loadChatGroups(groupOwner));
    setActiveChatGroupId(null);
    if (!authed || user.provider === 'guest') {
      setFriendState(emptyFriendState());
      setConversations({});
      setActiveChatFriendKey(null);
      return;
    }
    const loadedFriends = loadFriendState(user.email, people);
    setFriendState(loadedFriends);
    setConversations(loadConversations(user.email, userKey(user), loadedFriends));
  }, [authed, user.email, user.provider, people]);

  useEffect(() => {
    const groupOwner = authed && user.provider !== 'guest' ? user.email : 'guest';
    saveChatGroups(groupOwner, chatGroups);
  }, [chatGroups, authed, user.email, user.provider]);

  useEffect(() => {
    if (authed && user.provider !== 'guest') saveFriendState(user.email, friendState);
  }, [friendState, authed, user.email, user.provider]);

  useEffect(() => {
    if (authed && user.provider !== 'guest') saveConversations(user.email, conversations);
  }, [conversations, authed, user.email, user.provider]);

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
    setActiveChatFriendKey((prev) => (prev === key ? null : prev));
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

  const unreadMessagesCount = useMemo(
    () => (authed ? countTotalUnreadMessages(conversations, friendState, selfKey) : 0),
    [authed, conversations, friendState, selfKey]
  );

  const openChatWithFriend = (friendKey: string) => {
    if (!requireAuth('Đăng nhập để nhắn tin với bạn bè.', 'Sign in to message friends.')) return;
    if (!canMessageFriend(friendState, friendKey)) {
      notify(
        'community',
        {
          titleVi: 'Chưa là bạn bè',
          titleEn: 'Friends only',
          bodyVi: 'Bạn chỉ có thể nhắn tin khi hai người đã kết bạn.',
          bodyEn: 'You can only send messages after becoming friends.',
          tone: 'warning',
        },
        true
      );
      return;
    }
    setPublicPersonKey(null);
    setActiveChatFriendKey(friendKey);
    setConversations((prev) => markConversationRead(prev, friendKey, selfKey));
    setCurrentTab('messages');
  };

  const handleSendDirectMessage = (friendKey: string, text: string) => {
    if (!requireAuth('Đăng nhập để nhắn tin với bạn bè.', 'Sign in to message friends.')) return;
    setConversations((prev) => {
      const result = sendDirectMessage(prev, friendState, selfKey, friendKey, text);
      if (!result.ok) {
        if (result.reason === 'not_friends') {
          notify(
            'community',
            {
              titleVi: 'Không thể gửi tin nhắn',
              titleEn: 'Cannot send message',
              bodyVi: 'Bạn chỉ có thể nhắn tin khi hai người là bạn bè.',
              bodyEn: 'Messaging is only available between friends.',
              tone: 'warning',
            },
            true
          );
        }
        return prev;
      }
      return result.conversations;
    });
  };

  const handleMarkConversationRead = useCallback(
    (friendKey: string) => {
      setConversations((prev) => markConversationRead(prev, friendKey, selfKey));
    },
    [selfKey]
  );

  const handleCreateChatGroup = (name: string, extraMembers: ChatGroupMember[]) => {
    const result = createChatGroup(
      chatGroups,
      name,
      { key: selfKey, name: user.name || 'Bạn', avatar: user.avatar },
      extraMembers
    );
    if (!result.ok || !result.group) return;
    setChatGroups(result.groups);
    setActiveChatFriendKey(null);
    setActiveChatGroupId(result.group.id);
    notify(
      'community',
      {
        titleVi: `Đã tạo nhóm "${result.group.name}"`,
        titleEn: `Created group "${result.group.name}"`,
        bodyVi: 'Bạn có thể nhắn tin và gửi món ăn từ Bếp Gia Đình vào nhóm này.',
        bodyEn: 'You can now chat and share dishes from Family Kitchen to this group.',
        tone: 'success',
      },
      true
    );
  };

  const handleAddChatGroupMembers = (groupId: string, newMembers: ChatGroupMember[]) => {
    setChatGroups((prev) => addMembersToChatGroup(prev, groupId, newMembers));
  };

  const handleSendGroupText = (groupId: string, text: string) => {
    setChatGroups((prev) => {
      const result = sendGroupMessage(
        prev,
        groupId,
        { key: selfKey, name: user.name || 'Bạn' },
        text
      );
      return result.ok ? result.groups : prev;
    });
  };

  const handleDeleteChatGroup = (groupId: string) => {
    setChatGroups((prev) => deleteChatGroup(prev, groupId));
    setActiveChatGroupId((prev) => (prev === groupId ? null : prev));
  };

  const openGroupInMessages = (groupId: string) => {
    setActiveChatFriendKey(null);
    setActiveChatGroupId(groupId);
    setCurrentTab('messages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendDishToGroup = (groupId: string, recipe: Recipe) => {
    const targetGroup = chatGroups.find((g) => g.id === groupId);
    if (!targetGroup) return;
    const dishTitle = language === 'en' ? recipe.titleEn || recipe.title : recipe.title;
    const result = sendGroupMessage(
      chatGroups,
      groupId,
      { key: selfKey, name: user.name || 'Bạn' },
      language === 'en'
        ? `How about cooking "${dishTitle}" tonight?`
        : `Cả nhà thấy tối nay nấu món "${dishTitle}" thế nào?`,
      {
        recipeId: recipe.id,
        title: recipe.title,
        titleEn: recipe.titleEn,
        image: recipe.image,
        calories: recipe.calories,
        cookTimeMinutes: recipe.cookTimeMinutes + recipe.prepTimeMinutes,
      }
    );
    if (!result.ok) return;
    setChatGroups(result.groups);
    notify(
      'community',
      {
        titleVi: `Đã gửi món lên nhóm "${targetGroup.name}"`,
        titleEn: `Sent dish to "${targetGroup.name}"`,
        bodyVi: `Món "${recipe.title}" đã được gửi vào nhóm. Bấm để mở Tin nhắn.`,
        bodyEn: `"${recipe.titleEn || recipe.title}" was posted to the group. Click to open Messages.`,
        tone: 'success',
        action: {
          labelVi: 'Mở nhóm ngay',
          labelEn: 'Open group',
          onClick: () => openGroupInMessages(groupId),
        },
      },
      true
    );
  };

  const handleCreateGroupAndSendDish = (groupName: string, recipe: Recipe) => {
    const created = createChatGroup(
      chatGroups,
      groupName,
      { key: selfKey, name: user.name || 'Bạn', avatar: user.avatar },
      []
    );
    if (!created.ok || !created.group) return;
    const dishTitle = language === 'en' ? recipe.titleEn || recipe.title : recipe.title;
    const posted = sendGroupMessage(
      created.groups,
      created.group.id,
      { key: selfKey, name: user.name || 'Bạn' },
      language === 'en'
        ? `How about cooking "${dishTitle}" tonight?`
        : `Cả nhà thấy tối nay nấu món "${dishTitle}" thế nào?`,
      {
        recipeId: recipe.id,
        title: recipe.title,
        titleEn: recipe.titleEn,
        image: recipe.image,
        calories: recipe.calories,
        cookTimeMinutes: recipe.cookTimeMinutes + recipe.prepTimeMinutes,
      }
    );
    setChatGroups(posted.ok ? posted.groups : created.groups);
    const createdGroupId = created.group.id;
    const createdGroupName = created.group.name;
    notify(
      'community',
      {
        titleVi: `Đã tạo nhóm "${createdGroupName}" & gửi món`,
        titleEn: `Created "${createdGroupName}" & sent dish`,
        bodyVi: `Món "${recipe.title}" đã có trong nhóm. Bấm để mở Tin nhắn.`,
        bodyEn: `"${recipe.titleEn || recipe.title}" is now in the group. Click to open Messages.`,
        tone: 'success',
        action: {
          labelVi: 'Mở nhóm ngay',
          labelEn: 'Open group',
          onClick: () => openGroupInMessages(createdGroupId),
        },
      },
      true
    );
  };

  // Trang đăng nhập / đăng ký riêng: chỉ mở khi người dùng bấm nút, không chặn lúc mới vào.
  if (authScreen !== null) {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-stone-100 dark:bg-stone-950">
            <UtensilsCrossed className="w-10 h-10 text-amber-600" />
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
    <AppMotionProvider reducedMotion={prefs.reduceMotion}>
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
          onOpenSettings={() => openSettings()}
          onOpenCreateRecipe={openCreateRecipe}
          isAdmin={hasAdminAccess}
          isOffline={isOffline}
          language={language}
          onToggleLanguage={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          unreadMessages={unreadMessagesCount}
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
            <section className="relative rounded-3xl overflow-hidden bg-stone-900 shadow-lg border border-stone-800/80">
              <div className="relative min-h-[280px] sm:min-h-0 sm:aspect-[21/9] md:aspect-[24/9] w-full flex items-end">
                <img
                  src={HERO_FEAST.src}
                  srcSet={HERO_FEAST.srcSet}
                  sizes="(min-width: 1536px) 1536px, (min-width: 1280px) 1216px, 100vw"
                  alt={language === 'en' ? 'Vietnamese family dinner table' : 'Mâm cơm gia đình Việt Nam'}
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover object-center hero-settle"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-stone-950/85 via-stone-950/45 to-stone-950/10" />
                <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-transparent to-transparent" />

                <div className="relative z-10 p-6 sm:p-10 flex flex-col justify-end max-w-3xl text-white">
                  <h1 className="text-2xl sm:text-4xl md:text-5xl font-heading font-semibold tracking-[-0.025em] leading-[1.12]">
                    {language === 'en'
                      ? 'Home cooking, balanced every day'
                      : 'Nấu cơm nhà, đậm đà tình thân'}
                  </h1>

                  <p className="mt-2.5 text-stone-200 text-xs sm:text-base leading-relaxed line-clamp-2 sm:line-clamp-none max-w-xl">
                    {language === 'en'
                      ? 'Explore Vietnamese and world recipes with automatic calorie tracking and one-tap grocery lists.'
                      : 'Khám phá công thức món mặn, canh, xào từ 3 miền và thế giới, tính calo tự động và gom danh sách đi chợ trong một chạm.'}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      onClick={openCase}
                      className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl border border-transparent text-xs sm:text-sm font-semibold shadow-sm transition-colors inline-flex items-center justify-center"
                    >
                      <span>{t.dailyMenuTitle}</span>
                    </button>

                    <button
                      onClick={() => setIsOpenOnboarding(true)}
                      className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-sm transition-colors border border-white/25 inline-flex items-center justify-center gap-2"
                    >
                      <span>{language === 'vi' ? 'Thiết lập bếp (60s)' : 'Kitchen Setup (60s)'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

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

            {/* Seasonal, Weather & Vietnamese Lunar Calendar Banner */}
            <SeasonalContextBanner
              activeMood={weatherMood}
              onSelectMood={setWeatherMood}
              onApplyVegetarianMenu={() => {
                setMealPlan(
                  generateDailyMealPlan(catalogRecipes, {
                    targetCalories: user.healthProfile.targetDailyCalories,
                    cuisine: 'vietnam',
                    diet: 'vegetarian',
                  })
                );
                setCurrentTab('daily-menu');
              }}
              language={language}
            />

            {/* Smart Search & Fridge Ingredients Engine (Public recipes only) */}
            <div data-reveal>
              <SmartSearch
                recipes={publicRecipes}
                onFilteredResults={setFilteredRecipes}
                language={language}
                canDownloadOffline={authed}
                pantryItems={pantryItems}
                pantryMatchMap={pantryMatchMap}
                cookFromPantryOnly={cookFromPantryOnly}
                onToggleCookFromPantry={setCookFromPantryOnly}
                onOpenPantry={handleOpenPantryTab}
                initialAllergens={effectiveExcludedAllergens}
                initialDislikes={user.dietaryProfile?.dislikedIngredients ?? []}
                initialRegion={user.dietaryProfile?.regionPreference}
                weatherMood={weatherMood}
              />
            </div>

            {/* Recipe Grid + Responsive Pagination (PC & Mobile) */}
            <div ref={discoverPagination.topAnchorRef} className="scroll-mt-24" />
            {filteredRecipes.length > 0 ? (
              <div className="space-y-6">
                <div data-reveal-group className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                  {discoverPagination.pagedRecipes.map((recipe) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
                      isDownloaded={cachedOfflineRecipeIds.has(recipe.id)}
                      isOfflineMarked={downloadedRecipeIds.includes(recipe.id)}
                      pantryMatch={pantryMatchMap.get(recipe.id)}
                      hasPantryItems={pantryItems.length > 0}
                      onToggleFavorite={toggleFavorite}
                      onToggleDownload={toggleDownload}
                      onSelectRecipe={openRecipeDetail}
                      onStartCooking={startCooking}
                      language={language}
                    />
                  ))}
                </div>
                <PaginationBar
                  currentPage={discoverPagination.currentPage}
                  totalPages={discoverPagination.totalPages}
                  totalItems={filteredRecipes.length}
                  pageSize={discoverPagination.pageSize}
                  onPageChange={discoverPagination.goToPage}
                  language={language}
                />
                {hasMorePublished && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      disabled={loadingMorePublished}
                      onClick={() => void loadMorePublishedRecipes()}
                      className="h-9 px-4 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {loadingMorePublished
                        ? language === 'en'
                          ? 'Loading more dishes...'
                          : 'Đang tải thêm món...'
                        : language === 'en'
                          ? 'Load more from cloud catalog'
                          : 'Tải thêm món từ kho trực tuyến'}
                    </button>
                  </div>
                )}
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
                allRecipes={catalogRecipes}
                downloadedRecipeIds={downloadedRecipeIds}
                favoriteRecipeIds={user.favoriteRecipeIds}
                collections={user.recipeCollections ?? []}
                onCreateCollection={handleCreateCollection}
                onDeleteCollection={handleDeleteCollection}
                onToggleRecipeInCollection={handleToggleRecipeInCollection}
                onOpenCreateRecipe={openCreateRecipe}
                onEditRecipe={openEditRecipe}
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
                recipes={catalogRecipes}
                onUpdatePlan={setMealPlan}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onAddIngredientsToShopping={handleAddAllIngredientsToShopping}
                targetDailyCalories={user.healthProfile.targetDailyCalories}
                userBmi={user.healthProfile.bmi}
                onSwitchToNutritionTab={() => setCurrentTab('nutrition')}
                pantryItems={pantryItems}
                assumeBasicStaples={assumeBasicStaples}
                defaultHouseholdSize={user.dietaryProfile?.householdSize ?? prefs.defaultServings}
                familyKitchen={familyKitchen}
                onUpdateFamilyKitchen={setFamilyKitchen}
                chatGroups={chatGroups}
                onSendDishToGroup={handleSendDishToGroup}
                onCreateGroupAndSendDish={handleCreateGroupAndSendDish}
                onStartBackgroundTimer={handlePinBackgroundTimer}
                dietaryProfile={user.dietaryProfile}
                onEditKitchenProfile={() => setIsOpenOnboarding(true)}
                onBrowseMatchingRecipes={() => {
                  setCurrentTab('discover');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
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
                recipes={catalogRecipes}
                onApplyMealCombo={handleApplyWeightLossCombo}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onAddIngredientsToShopping={handleAddAllIngredientsToShopping}
                onAddXP={handleAddXP}
                mealPlan={mealPlan}
                onKitchenActivity={handleKitchenActivity}
                language={language}
                portionPreset={prefs.portionPreset}
                calorieWarnPercent={prefs.calorieWarnPercent}
                onOpenPrivacy={() => setIsOpenPolicy(true)}
              />
            </div>
          )}

          {/* TAB 4: SHOPPING LIST & VIRTUAL FRIDGE */}
          {currentTab === 'shopping' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <ShoppingListView
                items={shoppingList}
                onToggleItem={handleToggleShoppingItem}
                onUpdateItem={handleUpdateShoppingItem}
                onDeleteItem={handleDeleteShoppingItem}
                onAddItem={handleAddShoppingItem}
                onClearChecked={handleClearCheckedShopping}
                pantryItems={pantryItems}
                assumeBasicStaples={assumeBasicStaples}
                onToggleAssumeBasicStaples={setAssumeBasicStaples}
                onAddPantryItems={handleAddPantryItems}
                onUpdatePantryItem={handleUpdatePantryItem}
                onDeletePantryItem={handleDeletePantryItem}
                onClearExpiredPantry={handleClearExpiredPantry}
                onMoveCheckedToPantry={handleMoveCheckedToPantry}
                onCookFromPantry={handleCookFromPantry}
                recipes={catalogRecipes}
                pantryMatchMap={pantryMatchMap}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                suggestedIngredientNames={suggestedIngredientNames}
                initialSubTab={shoppingSubTab}
                kitchenFinance={kitchenFinance}
                onUpdateMonthlyBudget={(budgetVnd) =>
                  setKitchenFinance((prev) => ({ ...prev, monthlyBudgetVnd: budgetVnd }))
                }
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
                authed={authed}
                downloadedRecipeIds={downloadedRecipeIds}
                onOpenCreateRecipe={openCreateRecipe}
                onCreateCommunityPost={handleCreateCommunityPost}
                onDeletePost={handleDeleteRecipe}
                onRequireAuth={requireAuth}
                onToggleFavorite={toggleFavorite}
                onToggleLike={handleToggleLike}
                onSelectReaction={handleSelectReaction}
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

          {/* TAB 5a: FRIENDS-ONLY MESSAGES */}
          {currentTab === 'messages' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <MessagesView
                authed={authed}
                selfKey={selfKey}
                selfName={user.name || 'Bạn'}
                friends={friendState}
                conversations={conversations}
                activeFriendKey={activeChatFriendKey}
                chatGroups={chatGroups}
                activeGroupId={activeChatGroupId}
                language={language}
                onSelectFriend={(key) => {
                  if (key) setActiveChatGroupId(null);
                  setActiveChatFriendKey(key);
                  if (key) handleMarkConversationRead(key);
                }}
                onSendMessage={handleSendDirectMessage}
                onMarkRead={handleMarkConversationRead}
                onSelectGroup={(groupId) => {
                  if (groupId) setActiveChatFriendKey(null);
                  setActiveChatGroupId(groupId);
                }}
                onCreateGroup={handleCreateChatGroup}
                onAddGroupMembers={handleAddChatGroupMembers}
                onSendGroupMessage={handleSendGroupText}
                onDeleteGroup={handleDeleteChatGroup}
                onOpenRecipe={(recipeId) => {
                  const found = allRecipes.find((r) => r.id === recipeId);
                  if (found) openRecipeDetail(found);
                }}
                onOpenPerson={openPublicProfile}
                onGoCommunity={() => setCurrentTab('community')}
                onOpenLogin={openLogin}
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
                onSelectReaction={handleSelectReaction}
                onToggleFavorite={toggleFavorite}
                onToggleDownload={toggleDownload}
                onShare={handleSharePost}
                onOpenPost={(r) => openCommunityPost(r, false)}
                onOpenComments={(r) => openCommunityPost(r, true)}
                onPreviewPost={openPreviewPost}
                onHide={handleHidePost}
                onReport={(r) => setReportPost(r)}
                onUnshare={handleUnshare}
                onDeletePost={handleDeleteRecipe}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onOpenCreateRecipe={openCreateRecipe}
                onGoCommunity={() => setCurrentTab('community')}
                friends={friendState}
                onAcceptFriend={handleAcceptFriend}
                onDeclineFriend={handleDeclineFriend}
                onCancelFriend={handleCancelFriend}
                onRemoveFriend={handleRemoveFriend}
                onMessageFriend={openChatWithFriend}
                onOpenPerson={openPublicProfile}
                onOpenAuthor={handleOpenAuthor}
                verificationVersion={verificationVersion}
                onVerificationChange={() => setVerificationVersion((value) => value + 1)}
                onOpenPrivacy={() => setIsOpenPolicy(true)}
                onOpenAccountSettings={() => openSettings('account')}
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
                  allRecipes={catalogRecipes}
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
                  dishSyncState={dishSyncState}
                  syncingDishes={syncingDishes}
                  onSyncDailyDishes={handleSyncDailyDishes}
                  verificationVersion={verificationVersion}
                  onVerificationChange={() => setVerificationVersion((value) => value + 1)}
                />
              ) : (
                <div className="p-12 text-center bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 space-y-4">
                  <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                    Yêu Cầu Quyền Quản Trị Viên
                  </h3>
                  <p className="text-xs text-stone-500 max-w-md mx-auto">
                    Bạn cần đăng nhập bằng tài khoản Quản Trị Viên (Admin) để truy cập trang này.
                  </p>
                  <button
                    type="button"
                    onClick={openLogin}
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-md transition-[color,background-color,border-color,box-shadow,transform]"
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
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-center sm:text-left">
            <div className="w-6 h-6 rounded-lg bg-amber-600 text-white flex items-center justify-center font-semibold text-xs shrink-0">
              BV
            </div>
            <span className="font-semibold text-stone-800 dark:text-stone-200 whitespace-nowrap">
              {t.appName} &copy; 2026
            </span>
            <span className="text-stone-500 dark:text-stone-400">
              {language === 'en' ? 'Home cooking & family nutrition' : 'Cẩm nang ẩm thực & dinh dưỡng gia đình'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-2">
            <button onClick={() => selectTab('discover')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
              {t.navDiscover}
            </button>
            <button onClick={() => selectTab('daily-menu')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
              {t.navDailyMenu}
            </button>
            <button onClick={() => selectTab('nutrition')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
              {t.navNutrition}
            </button>
            <button onClick={() => selectTab('shopping')} className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
              {t.navShopping}
            </button>
            <button
              onClick={() => setIsOpenPolicy(true)}
              className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
            >
              {language === 'vi' ? 'Chính sách riêng tư' : 'Privacy policy'}
            </button>
            {hasAdminAccess && (
              <button
                onClick={() => selectTab('admin')}
                className="text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors font-medium"
                title="Bảng Quản Trị Hệ Thống"
              >
                Admin
              </button>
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
            onMessageFriend={() => openChatWithFriend(publicPerson.key)}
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
            pantryMatch={pantryMatchMap.get(selectedRecipeForDetail.id)}
            hasPantryItems={pantryItems.length > 0}
            onDeductPantry={handleDeductPantry}
            onToggleFavorite={toggleFavorite}
            onToggleDownload={toggleDownload}
            onStartCooking={(r, scaledServings) => {
              setSelectedRecipeForDetail(null);
              startCooking(r, scaledServings);
            }}
            onQuickFinishCook={(r, scaledServings, logCal) => {
              handleQuickFinishCook(r, scaledServings, logCal, false);
            }}
            onForkRecipe={openForkRecipe}
            existingCustomFork={customRecipes.find(
              (r) =>
                r.forkedFromId === selectedRecipeForDetail.id &&
                (r.author.email === user.email || r.author.id === user.id)
            )}
            onOpenCustomFork={(fork) => setSelectedRecipeForDetail(fork)}
            onAddToMealPlan={(r, slot) => handleAssignDishToTodayMenu(r, slot)}
            personalNote={user.recipeNotes?.[selectedRecipeForDetail.id] ?? ''}
            onSavePersonalNote={authed ? handleSavePersonalNote : undefined}
            onOpenPhotoVerification={(r) => {
              setSelectedRecipeForDetail(null);
              if (requireAuth('Đăng nhập để gửi ảnh thành phẩm duyệt điểm.', 'Sign in to submit photos for review.')) {
                setRecipeForVerification(r);
              }
            }}
            onAddShoppingItem={handleAddShoppingItem}
            onAddAllIngredientsToShopping={handleAddAllIngredientsToShopping}
            onAddComment={handleAddComment}
            currentUser={user}
            healthProfile={user.healthProfile}
            collections={user.recipeCollections ?? []}
            onCreateCollection={handleCreateCollection}
            onToggleRecipeInCollection={handleToggleRecipeInCollection}
            language={language}
            defaultServings={prefs.defaultServings}
          />
        )}

        {/* 2. Step-by-Step Hands-free Cooking Modal */}
        {selectedRecipeForCooking && (
          <CookingModeModal
            recipe={selectedRecipeForCooking}
            onClose={() => {
              setSelectedRecipeForCooking(null);
              setCookingServings(undefined);
            }}
            onRequestPhotoVerification={(r) => {
              setSelectedRecipeForCooking(null);
              setCookingServings(undefined);
              if (requireAuth('Đăng nhập để gửi ảnh thành phẩm duyệt điểm.', 'Sign in to submit photos for review.')) {
                setRecipeForVerification(r);
              }
            }}
            onQuickFinishCook={handleQuickFinishCook}
            onPinBackgroundTimer={handlePinBackgroundTimer}
            personalNote={user.recipeNotes?.[selectedRecipeForCooking.id]}
            pantryMatch={pantryMatchMap.get(selectedRecipeForCooking.id)}
            onDeductPantry={handleDeductPantry}
            language={language}
            defaultServings={cookingServings ?? prefs.defaultServings}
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
            onClose={() => {
              setIsOpenCreateRecipe(false);
              setRecipeModalConfig({ mode: 'create', recipe: null });
            }}
            onSaveRecipe={handleSaveCustomRecipe}
            initialRecipe={recipeModalConfig.recipe}
            mode={recipeModalConfig.mode}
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
            onOpenAccountSettings={() => {
              setIsOpenAuth(false);
              openSettings('account');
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
            user={user}
            authed={authed}
            onUpdateUser={handleUpdateUser}
            initialSection={settingsSection}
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
            pantryMatchMap={pantryMatchMap}
            excludedAllergens={effectiveExcludedAllergens}
            onClose={() => setIsOpenCaseOpening(false)}
            onSelectRecipe={(recipe) => {
              setIsOpenCaseOpening(false);
              setSelectedRecipeForDetail(recipe);
            }}
            onStartCooking={(recipe) => {
              setIsOpenCaseOpening(false);
              startCooking(recipe);
            }}
            onAssignToTodayMenu={(recipe) => {
              handleAssignDishToTodayMenu(recipe);
              notify('cooking', {
                titleVi: 'Đã gắn vào Thực đơn hôm nay',
                titleEn: 'Assigned to today menu',
                bodyVi: `"${recipe.title}" đã được đưa vào mâm cơm hôm nay.`,
                bodyEn: `"${recipe.titleEn || recipe.title}" was assigned to today's menu.`,
                tone: 'success',
              });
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
            reaction={user.postReactions?.[previewPost.id] ?? null}
            onClose={() => setPreviewPost(null)}
            onToggleLike={handleToggleLike}
            onSelectReaction={handleSelectReaction}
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
            reaction={user.postReactions?.[communityPost.id] ?? null}
            isFavorite={user.favoriteRecipeIds.includes(communityPost.id)}
            focusComments={postFocusComments}
            onClose={() => setCommunityPost(null)}
            onToggleLike={handleToggleLike}
            onSelectReaction={handleSelectReaction}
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

        {/* 11. Community post: share 1x to My Page (Public/Private) + Copy Link */}
        {shareModalRecipe && (
          <SharePostModal
            recipe={shareModalRecipe}
            existingShared={(user.sharedPosts ?? []).find((s) => s.recipeId === shareModalRecipe.id)}
            language={language}
            onClose={() => setShareModalRecipe(null)}
            onConfirmShare={(recipe, visibility, note) => {
              if (!requireAuth('Đăng nhập để chia sẻ bài viết về Trang Cá Nhân.', 'Sign in to share posts to your personal page.')) {
                return;
              }
              handleConfirmSharePost(recipe, visibility, note);
              setShareModalRecipe(null);
            }}
            onUpdateShareVisibility={(sharedId, visibility) => {
              if (!requireAuth('Đăng nhập để thay đổi chế độ chia sẻ.', 'Sign in to update share privacy.')) {
                return;
              }
              handleUpdateShareVisibility(sharedId, visibility);
            }}
            onUnshare={(sharedId) => {
              handleUnshare(sharedId);
              setShareModalRecipe(null);
            }}
          />
        )}
      </React.Suspense>

      {/* In-app notification stack: visible even without browser permission. */}
      <div
        aria-live="polite"
        className="fixed bottom-24 lg:bottom-6 right-3 sm:right-6 z-[70] flex flex-col items-end gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)]"
      >
        {notices.map((notice) => {
          const handleNoticeClick = () => {
            if (!notice.action) return;
            notice.action.onClick();
            setNotices((prev) => prev.filter((item) => item.id !== notice.id));
          };
          return (
            <div
              key={notice.id}
              onClick={notice.action ? handleNoticeClick : undefined}
              role={notice.action ? 'button' : undefined}
              tabIndex={notice.action ? 0 : undefined}
              onKeyDown={
                notice.action
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleNoticeClick();
                      }
                    }
                  : undefined
              }
              className={`pointer-events-auto w-80 max-w-full rounded-2xl bg-stone-900/95 dark:bg-stone-100/95 backdrop-blur-md text-white dark:text-stone-900 shadow-2xl border border-white/10 dark:border-stone-900/10 p-3.5 flex items-start gap-2.5 sheet-in ${
                notice.action ? 'cursor-pointer hover:bg-stone-800 dark:hover:bg-white transition-colors' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold leading-snug">{notice.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-stone-300 dark:text-stone-600">{notice.body}</p>
                {notice.action && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNoticeClick();
                    }}
                    className="mt-2 px-3 py-1 rounded-lg bg-white dark:bg-stone-900 text-stone-900 dark:text-white text-[11px] font-bold transition-colors"
                  >
                    {notice.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNotices((prev) => prev.filter((item) => item.id !== notice.id));
                }}
                aria-label={language === 'en' ? 'Dismiss notification' : 'Tắt thông báo'}
                className="w-8 h-8 -m-1 rounded-lg flex items-center justify-center text-stone-400 hover:text-white dark:hover:text-stone-900 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <KitchenOnboardingModal
        open={isOpenOnboarding}
        initialProfile={user.dietaryProfile}
        language={language}
        onComplete={handleCompleteOnboarding}
        onClose={() => setIsOpenOnboarding(false)}
      />

      <FloatingTimersBar
        timers={kitchenTimers}
        language={language}
        onToggleTimer={(id) =>
          setKitchenTimers((prev) =>
            prev.map((t) => (t.id === id ? { ...t, isRunning: !t.isRunning } : t))
          )
        }
        onAdjustTimer={(id, delta) =>
          setKitchenTimers((prev) =>
            prev.map((t) =>
              t.id === id
                ? {
                    ...t,
                    remainingSeconds: Math.max(10, t.remainingSeconds + delta),
                    totalSeconds: Math.max(t.totalSeconds, t.remainingSeconds + delta),
                    completed: false,
                  }
                : t
            )
          )
        }
        onResetTimer={(id) =>
          setKitchenTimers((prev) =>
            prev.map((t) =>
              t.id === id
                ? { ...t, remainingSeconds: t.totalSeconds, isRunning: false, completed: false }
                : t
            )
          )
        }
        onRemoveTimer={(id) => setKitchenTimers((prev) => prev.filter((t) => t.id !== id))}
        onAddCustomTimer={(label, minutes) => handlePinBackgroundTimer(label, minutes * 60)}
      />

      <React.Suspense fallback={null}>
        <BepVietChatbot
          language={language}
          recipes={publicRecipes.length > 0 ? publicRecipes : allRecipes}
          userName={authed ? user.name : undefined}
          activeRecipe={selectedRecipeForDetail ?? selectedRecipeForCooking}
          pantryItems={pantryItems}
          pantryMatchMap={pantryMatchMap}
          healthProfile={user.healthProfile}
          mealPlan={mealPlan}
          dietaryProfile={user.dietaryProfile}
          onAction={handleChatbotAction}
        />
      </React.Suspense>

      <PwaUpdatePrompt language={language} />
    </div>
    </AppMotionProvider>
  );
}
