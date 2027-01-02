import { journalActivity } from './services/cookJournal';
import { loadGuestProfile, saveGuestProfile } from './utils/guestProfile';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { startTransition, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  UtensilsCrossed,
  Award,
  ChefHat,
  MessageCircle,
  X,
  Info
} from 'lucide-react';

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
import { INITIAL_BADGES, WEEKLY_CHALLENGE_POOL, INITIAL_LEADERBOARD } from './data/gamification';
import {
  buildSyncedLeaderboard,
  computeUserLevel,
  deriveChallengesForUser,
  collectCookingDays,
  computeCookingStreak,
  evaluateAutoBadges,
  isSubmissionOwnedByUser,
  recordDailyKitchenActivity,
  selectWeeklyChallenges,
} from './utils/gamificationSync';
import {
  findUnnotifiedReviewedSubmissions,
  reviewSubmission,
  submissionVerdictKey,
  syncUserWithSystemAccount,
} from './utils/submissionReview';
import { filterSavedPlan, generateDailyMealPlan, MEAL_PLANNER_VERSION, setRecipeSlot, type MealSlotKey } from './utils/mealRandomizer';
import { matchesKitchenProfile } from './utils/cookingHelpers';
import { decodeDailyPlanShareParam, decodeFeastShareParam } from './utils/planShareUrl';
import { decodeRecipeShareUrl } from './utils/recipeShareUrl';
import {
  removeRecipeFromCollections,
  createRecipeCollection,
  deleteRecipeCollection,
  toggleRecipeInCollection,
} from './utils/collections';
import { mergeShoppingItems, validShoppingQuantity } from './utils/shopping';
import {
  addDaysToIsoDate,
  buildPantryMatchMap,
  deductPantryAfterCooking,
  getExpiryStatus,
  mergePantryItems,
  shoppingItemsToPantryItems,
  type PantryDeductionInput,
} from './utils/pantry';
import {
  createLogEntry,
  dateKey,
  FOOD_LOG_UPDATED_EVENT,
  getTodayLoggedIntake,
  loadFoodLog,
  recipeToFoodItem,
  resolveMealSlotForRecipe,
  saveFoodLog,
} from './services/foodApi';
import { addWaterIntake, loadWellnessLog, saveWellnessLog } from './services/wellnessLog';
import {
  incrementHomeMealCount,
  loadKitchenFinance,
  summarizeMonthlyFinance,
  recordMarketTripSpend,
  toggleSpend,
  recordRescuedPantryItems,
  rescuedPortions,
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
  loadSeenSubmissionVerdicts,
  saveSeenSubmissionVerdicts,
  SUBMISSIONS_STORAGE_KEY,
  SYSTEM_USERS_STORAGE_KEY,
  loadPostComments,
  savePostComments,
  loadPostReports,
  savePostReports,
  loadAuthSession,
  loadCustomRecipes,
  saveCustomRecipes,
  saveAuthSession,
  GUEST_USER,
  ROOT_ADMIN_ID
} from './services/storage';
import { getTranslation } from './utils/i18n';
import { ADMIN_AUTHOR_NAME, isRecipeOwnedBy } from './utils/recipeOwnership';
import { isAdminRole, normalizeUserRole } from './utils/roles';
import { SYSTEM_LOGO_AVATAR } from './utils/avatar';
import type { CommunityPostDraftPayload } from './components/CreateCommunityPostModal';
import { approveModerationItem, isApproved, rejectModerationItem, submissionState, createCommunityPostRecord, isNonRecipeCommunityPost } from './utils/communityPosts';
import { useRecipeCatalog } from './hooks/useRecipeCatalog';
import { useSocialActions } from './hooks/useSocialActions';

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
import { loadPreferences, prefersReducedMotion } from './services/preferences';
import { initCloudSync, isCloudConfigured } from './services/cloudSync';
import type { ResetScope } from './services/dataManager';
import { playSound } from './services/sound';
import { notify } from './services/notifications';
import { loadVerificationStore, toRestaurantPageInfo, withdrawVerification } from './services/verification';
import { useScrollReveal } from './hooks/useScrollReveal';
import { useKitchenTimerPresence } from './hooks/useBackgroundTimers';
import { buildWorldFoodAtlas } from './utils/worldAtlas';
import { localDateKey } from './utils/localDate';
import { useKitchenReminders } from './hooks/useKitchenReminders';

// Components needed for the first paint stay static; everything behind a tab
// or a modal is code-split so the entry chunk only carries the catalogue.
import { Header } from './components/Header';
import { AppSidebar } from './components/AppSidebar';
import { GuestBanner } from './components/GuestBanner';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { DiscoverTabView } from './components/DiscoverTabView';
import { AppFooter } from './components/AppFooter';
import { InAppNoticeStack } from './components/InAppNoticeStack';
import { cacheOfflineRecipeImage, loadOfflineDownloads, removeOfflineRecipeImage, requestOfflineStoragePersistence, saveOfflineDownloads } from './services/offlineDownloads';
import { loadShoppingForUser, saveShoppingForUser } from './services/shoppingList';
import { loadPantryForUser, savePantryForUser } from './services/pantry';
import type { SettingsSectionId } from './components/SettingsModal';
import type { ChatbotAction } from './data/chatbotKnowledge';

const AuthRequiredModal = React.lazy(() =>
  import('./components/AuthRequiredModal').then((m) => ({ default: m.AuthRequiredModal }))
);
const FloatingTimersBar = React.lazy(() =>
  import('./components/FloatingTimersBar').then((m) => ({ default: m.FloatingTimersBar }))
);
const KitchenOnboardingModal = React.lazy(() =>
  import('./components/KitchenOnboardingModal').then((m) => ({ default: m.KitchenOnboardingModal }))
);
const CommandPaletteModal = React.lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);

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
const WorldFoodAtlasModal = React.lazy(() =>
  import('./components/WorldFoodAtlasModal').then((m) => ({ default: m.WorldFoodAtlasModal }))
);
const KitchenHandbookModal = React.lazy(() =>
  import('./components/KitchenHandbookModal').then((m) => ({ default: m.KitchenHandbookModal }))
);
const CookingAcademyModal = React.lazy(() =>
  import('./components/CookingAcademyModal').then((m) => ({ default: m.CookingAcademyModal }))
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
const EMPTY_PANTRY_MATCH_MAP = new Map<string, ReturnType<typeof buildPantryMatchMap> extends Map<string, infer V> ? V : never>();
const EMPTY_PEOPLE_MAP: ReturnType<typeof buildPeopleDirectory> = new Map();
const PERSISTED_TABS = ['discover', 'my-recipes', 'daily-menu', 'nutrition', 'shopping', 'community', 'messages', 'profile', 'challenges', 'admin'];
const GUEST_BLOCKED_TABS = ['daily-menu', 'shopping', 'my-recipes', 'nutrition', 'messages', 'profile', 'challenges', 'admin'];

function resolveAllowedTab(tab: string | null | undefined, isGuest: boolean, isAdmin: boolean): string | null {
  if (!tab || !PERSISTED_TABS.includes(tab)) return null;
  if (isGuest && GUEST_BLOCKED_TABS.includes(tab)) return null;
  if (tab === 'admin' && !isAdmin) return null;
  return tab;
}

export default function App() {

  // Persistence state
  const [authed, setAuthed] = useState<boolean>(() => loadAuthSession());
  const [user, setUser] = useState<User>(() => {
    if (!loadAuthSession()) return { ...GUEST_USER, dietaryProfile: loadGuestProfile() };
    const saved = loadUser();
    const isGuestSession = saved.id === 'guest' || saved.id.startsWith('guest-');
    const accounts = loadSystemUsers();
    const stillExists = accounts.some(
      (account) => account.email.toLowerCase() === saved.email.toLowerCase()
    );
    // Phiên của tài khoản mẫu đã bị xóa không được giữ lại sau khi làm mới danh sách (chỉ chế độ cục bộ; chế độ Cloud xác thực theo Supabase).
    if (!stillExists && !isGuestSession && !isCloudConfigured) {
      saveAuthSession(false);
      return GUEST_USER;
    }
    return syncUserWithSystemAccount(saved, accounts);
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
  const [recentRecipeIds, setRecentRecipeIds] = useState<string[]>([]);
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

  // Tab & Modal navigation
  // Tab đang mở được ghi nhớ theo URL hash (#tab) và localStorage để F5 & nút Back hoạt động tự nhiên.
  const [currentTab, setCurrentTab] = useState<string>(() => {
    const isGuest = user.provider === 'guest';
    const isAdmin = isAdminRole(user.role);
    try {
      const hash = window.location.hash.slice(1);
      if (isGuest && GUEST_BLOCKED_TABS.includes(hash)) return 'discover';
      const hashTab = resolveAllowedTab(hash, isGuest, isAdmin);
      if (hashTab) return hashTab;
      const saved = resolveAllowedTab(localStorage.getItem(ACTIVE_TAB_KEY), isGuest, isAdmin);
      return saved ?? 'discover';
    } catch {
      return 'discover';
    }
  });
  const {
    customRecipes,
    changeCommunity,
    refreshCommunity,
    setCustomRecipes,
    worldRecipes,
    allRecipes: unfilteredRecipes,
    archiveReady,
    communityServerReady,
    extendedCatalogReady,
    extendedCatalogFailed,
    retryExtendedCatalog,
    publicRecipes,
    dishSyncState,
    syncingDishes,
    hasMorePublished,
    loadingMorePublished,
    searchingRemoteCatalog,
    detailLoadErrorIds,
    catalogUnavailable,
    cachedOfflineRecipeIds,
    handleSyncDailyDishes,
    refreshPublishedRecipes,
    loadMorePublishedRecipes,
    searchRemoteCatalog,
    fetchCatalogRecipeById,
    handleDeleteRecipe: removeRecipeFromCatalog,
    ensureRecipeVietnamese,
    requestRecipeImageRepair,
  } = useRecipeCatalog({
    account: authed ? user.id : null,
    language,
    currentTab,
    systemUsers,
    postComments,
    verificationStore,
    offlineCacheVersion,
    downloadedRecipeIds,
    onNewWorldRecipes: handleNewWorldRecipes,
  });

  const allRecipes = useMemo(() => unfilteredRecipes.filter(r =>
    (!r.isPrivate && isApproved(r)) || isRecipeOwnedBy(r, user)
  ), [unfilteredRecipes, user]);
  const catalogRecipes = useMemo(() => allRecipes.filter(r => !isNonRecipeCommunityPost(r)), [allRecipes]);

  // Sổ tay là dữ liệu cá nhân: chỉ công thức nấu ăn tự tạo của đúng tài khoản đang đăng nhập
  // (không bao gồm bài thông báo Admin hay bài viết kiểu Facebook trên Cộng đồng).
  const ownedCustomRecipes = useMemo(
    () => customRecipes.filter((r) => !isNonRecipeCommunityPost(r) && isRecipeOwnedBy(r, user)),
    [customRecipes, user]
  );

  const hadStoredTodayPlanRef = useRef<boolean>((() => {
    try {
      const raw = localStorage.getItem('bepviet_meal_plan_v1');
      if (!raw) return false;
      const parsed = JSON.parse(raw) as { date?: string; plannerVersion?: number };
      return parsed.date === localDateKey() && parsed.plannerVersion === MEAL_PLANNER_VERSION;
    } catch {
      return false;
    }
  })());
  const mealPlanUpgradedRef = useRef(false);
  const [mealPlan, setMealPlan] = useState<DailyMealPlan>(() =>
    loadDailyMealPlan(CORE_VIETNAMESE_RECIPES, user.healthProfile.targetDailyCalories, user.dietaryProfile)
  );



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

  const tabMountRef = useRef(false);
  const fromHistoryRef = useRef(false);
  const currentTabRef = useRef(currentTab);
  currentTabRef.current = currentTab;
  const [selectedRecipeForCooking, setSelectedRecipeForCooking] = useState<Recipe | null>(null);
  const [cookingServings, setCookingServings] = useState<number | undefined>(undefined);
  const [recipeForVerification, setRecipeForVerification] = useState<Recipe | null>(null);
  const [isOpenCreateRecipe, setIsOpenCreateRecipe] = useState(false);
  const [recipeModalConfig, setRecipeModalConfig] = useState<{
    mode: 'create' | 'edit' | 'fork';
    recipe: Recipe | null;
  }>({ mode: 'create', recipe: null });
  const [isOpenOnboarding, setIsOpenOnboarding] = useState(false);
  const [isOpenCommandPalette, setIsOpenCommandPalette] = useState(false);
  const [weatherMood, setWeatherMood] = useState<WeatherMood>('auto');
  const {
    hasTimers: hasKitchenTimers,
    pinTimer: handlePinBackgroundTimer,
    toggleTimer: handleToggleBackgroundTimer,
    adjustTimer: handleAdjustBackgroundTimer,
    resetTimer: handleResetBackgroundTimer,
    removeTimer: handleRemoveBackgroundTimer,
  } = useKitchenTimerPresence();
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
  const [isOpenWorldAtlas, setIsOpenWorldAtlas] = useState(false);
  const [isOpenHandbook, setIsOpenHandbook] = useState(false);
  const [isOpenAcademy, setIsOpenAcademy] = useState(false);
  // Chỉ tải trợ lý khi mở lần đầu, giữ cuộc trò chuyện khi thu gọn.
  const [chatbotOpen, setChatbotOpen] = useState<boolean | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sharedFeastState, setSharedFeastState] = useState<{ guestCount: number; recipes: Recipe[] } | null>(null);
  const shareUrlHydratedRef = useRef(false);

  // Tự mở thực đơn / mâm tiệc khi người dùng vào bằng link chia sẻ ?plan=... hoặc ?feast=...
  useEffect(() => {
    if (shareUrlHydratedRef.current || catalogRecipes.length === 0) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const planParam = params.get('plan');
    const feastParam = params.get('feast');
    if (!planParam && !feastParam) {
      shareUrlHydratedRef.current = true;
      return;
    }
    // Chặn khách vượt rào vào Thực đơn; giữ nguyên query để nạp lại ngay sau khi đăng nhập (kể cả trên mobile).
    if (!authed) {
      const isMobileNow = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches;
      if (!isMobileNow) {
        setGatePrompt({
          vi: 'Đăng nhập để mở thực đơn hoặc mâm tiệc được chia sẻ.',
          en: 'Sign in to open the shared menu or feast plan.',
        });
      }
      return;
    }
    if (!extendedCatalogReady && catalogRecipes.length < 100) return;
    shareUrlHydratedRef.current = true;

    if (feastParam) {
      const decoded = decodeFeastShareParam(feastParam, catalogRecipes);
      if (decoded) {
        setSharedFeastState(decoded);
        setCurrentTab('daily-menu');
        params.delete('feast');
        const nextQuery = params.toString();
        window.history.replaceState(null, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
      }
      return;
    }

    if (planParam) {
      const decoded = decodeDailyPlanShareParam(planParam, catalogRecipes);
      if (decoded) {
        setMealPlan((prev) => ({
          ...prev,
          householdSize: decoded.householdSize,
          breakfast: decoded.slots.breakfast ?? prev.breakfast,
          lunch: {
            man: decoded.slots.lunchMan ?? prev.lunch.man,
            canh: decoded.slots.lunchCanh ?? prev.lunch.canh,
            xao: decoded.slots.lunchXao ?? prev.lunch.xao,
          },
          dinner: {
            man: decoded.slots.dinnerMan ?? prev.dinner.man,
            canh: decoded.slots.dinnerCanh ?? prev.dinner.canh,
            xao: decoded.slots.dinnerXao ?? prev.dinner.xao,
          },
        }));
        setCurrentTab('daily-menu');
        params.delete('plan');
        const nextQuery = params.toString();
        window.history.replaceState(null, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
      }
    }
  }, [catalogRecipes, extendedCatalogReady, authed]);

  const { cookedRecipeIds, cookingDays } = useMemo(() => {
    // Re-read the journal when the recipe dialog closes after a save or deletion.
    const { ids, days: journalDays } = journalActivity(user.id);
    for (const entry of user.cookingHistory ?? []) {
      if (entry.recipeId) ids.add(entry.recipeId);
    }
    for (const sub of submissions) {
      if (sub.status === 'approved' && isSubmissionOwnedByUser(sub, user) && sub.recipeId) {
        ids.add(sub.recipeId);
      }
    }
    return {
      cookedRecipeIds: Array.from(ids),
      cookingDays: collectCookingDays(user, journalDays, submissions),
    };
  }, [user, submissions, selectedRecipeForDetail]);
  const atlasRecipes = publicRecipes.length ? publicRecipes : allRecipes;
  const atlas = useMemo(() => buildWorldFoodAtlas(atlasRecipes, cookedRecipeIds), [atlasRecipes, cookedRecipeIds]);

  // Register before the first paint so an immediate keyboard shortcut is not lost.
  React.useLayoutEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (event.repeat) return;
        if (!authedRef.current) {
          requireAuthRef.current(
            'Đăng nhập để dùng Tìm nhanh toàn hệ thống.',
            'Sign in to use Quick Command Search.',
          );
          return;
        }
        setIsOpenCommandPalette((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  const [todayKey, setTodayKey] = useState<string>(() => localDateKey());
  useEffect(() => {
    const syncToday = () => {
      const next = localDateKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = window.setTimeout(syncToday, delay);
    document.addEventListener('visibilitychange', syncToday);
    window.addEventListener('focus', syncToday);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncToday);
      window.removeEventListener('focus', syncToday);
    };
  }, [todayKey]);

  const [todayLoggedIntake, setTodayLoggedIntake] = useState<{ calories: number; count: number }>(() =>
    getTodayLoggedIntake(),
  );
  useEffect(() => {
    const syncTodayIntake = () => setTodayLoggedIntake(getTodayLoggedIntake());
    syncTodayIntake();
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'bepviet_food_log_v1') syncTodayIntake();
    };
    window.addEventListener(FOOD_LOG_UPDATED_EVENT, syncTodayIntake);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(FOOD_LOG_UPDATED_EVENT, syncTodayIntake);
      window.removeEventListener('storage', onStorage);
    };
  }, [currentTab, todayKey]);
  const [authIntent, setAuthIntent] = useState<'default' | 'recovery'>('default');
  const cookingStreakDays = useMemo(
    () => (authed ? computeCookingStreak(cookingDays, new Date(`${todayKey}T12:00:00`)) : 0),
    [authed, cookingDays, todayKey],
  );
  // Luu ben vung tap ngay da nau (gop tu nhat ky, anh duyet, lich su, tru tu) de khong mat ngay cu.
  useEffect(() => {
    if (!authed || cookingDays.size === 0) return;
    const saved = new Set(user.cookingDays ?? []);
    let hasNew = false;
    for (const day of cookingDays) {
      if (!saved.has(day)) {
        hasNew = true;
        break;
      }
    }
    if (!hasNew) return;
    const merged = Array.from(cookingDays).sort((a, b) => b.localeCompare(a));
    setUser((prev) => ({
      ...prev,
      cookingDays: merged,
    }));
  }, [authed, cookingDays, user.cookingDays]);
  // Trang đăng nhập mở theo yêu cầu (null = đang xem app với tư cách khách hoặc thành viên)
  const [authScreen, setAuthScreen] = useState<null | 'login' | 'register'>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobileViewport(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const [gatePrompt, setGatePrompt] = useState<{ vi: string; en: string } | null>(null);
  const [previewPost, setPreviewPost] = useState<Recipe | null>(null);
  const [postFocusComments, setPostFocusComments] = useState(false);
  const [friendState, setFriendState] = useState<FriendState>(emptyFriendState);
  const [conversations, setConversations] = useState<ConversationMap>({});
  const [activeChatFriendKey, setActiveChatFriendKey] = useState<string | null>(null);
  const groupOwner = authed && user.provider !== 'guest' ? user.email : 'guest';
  const [loadedGroupOwner, setLoadedGroupOwner] = useState<string | null>(null);
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>(() => loadChatGroups(groupOwner));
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
      void initCloudSync()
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
      root.style.colorScheme = isDark ? 'dark' : 'light';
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

  // Khách có thể xem công thức công khai. Bài đăng cộng đồng vẫn cần đăng nhập.
  const deepLinkHandledRef = useRef(false);
  const pendingDeepLinkIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (allRecipes.length === 0) return;
    if (pendingDeepLinkIdRef.current && authed) {
      const targetId = pendingDeepLinkIdRef.current;
      pendingDeepLinkIdRef.current = null;
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('post');
        cleanUrl.searchParams.delete('recipe');
        window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      } catch {
        // ignore URL cleanup errors
      }
      const matched = allRecipes.find((r) => r.id === targetId);
      if (matched && ((!matched.isPrivate && isApproved(matched)) || isRecipeOwnedBy(matched, user))) {
        setCurrentTab('community');
        setCommunityPost(matched);
      }
      return;
    }
    if (deepLinkHandledRef.current) return;
    try {
      const url = new URL(window.location.href);
      const postId = url.searchParams.get('post');
      if (!postId && (url.searchParams.has('recipe') || url.searchParams.has('sharedRecipe'))) {
        const recipe = decodeRecipeShareUrl(url.searchParams, catalogRecipes);
        if (!recipe && url.searchParams.has('recipe') && (!extendedCatalogReady || !archiveReady)) return;
        const remoteId = !recipe && url.searchParams.getAll('recipe').length === 1 && !url.searchParams.has('sharedRecipe')
          ? url.searchParams.get('recipe')
          : null;
        deepLinkHandledRef.current = true;
        url.searchParams.delete('recipe');
        url.searchParams.delete('sharedRecipe');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
        const showUnavailable = () =>
          notify('news', {
            titleVi: 'Không mở được công thức', titleEn: 'Recipe unavailable',
            bodyVi: 'Kiểm tra lại liên kết hoặc quyền chia sẻ của món.',
            bodyEn: 'Check the link or the recipe visibility.',
            tone: 'warning',
          });
        if (recipe) {
          setSelectedRecipeForDetail(recipe);
        } else if (remoteId && isCloudConfigured) {
          void fetchCatalogRecipeById(remoteId).then((fetched) => {
            if (fetched) setSelectedRecipeForDetail(fetched);
            else showUnavailable();
          });
        } else {
          showUnavailable();
        }
        return;
      }
      if (!postId) {
        deepLinkHandledRef.current = true;
        return;
      }
      const matched = allRecipes.find((r) => r.id === postId);
      if (matched) {
        deepLinkHandledRef.current = true;
        const canView = (!matched.isPrivate && isApproved(matched)) || (authed && isRecipeOwnedBy(matched, user));
        if (!canView && authed) {
          url.searchParams.delete('post');
          url.searchParams.delete('recipe');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          return;
        }
        if (!authed) {
          pendingDeepLinkIdRef.current = matched.id;
          setGatePrompt({
            vi: 'Đăng nhập để mở bài viết và công thức được chia sẻ.',
            en: 'Sign in to view this shared post and recipe.',
          });
          return;
        }
        url.searchParams.delete('post');
        url.searchParams.delete('recipe');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        setCurrentTab('community');
        setCommunityPost(matched);
      }
    } catch {
      deepLinkHandledRef.current = true;
    }
  }, [allRecipes, authed, user, catalogRecipes, extendedCatalogReady, archiveReady]);

  // Danh sách đi chợ và tủ lạnh đi theo tài khoản; khách luôn bắt đầu trống và thao tác chỉ sống trong phiên.
  const shoppingIdentity = `${authed ? 'auth' : 'guest'}|${user.email.toLowerCase()}|${user.provider}`;
  const [loadedShoppingIdentity, setLoadedShoppingIdentity] = useState(shoppingIdentity);

  useEffect(() => {
    // Bỏ qua lần render đổi tài khoản khi state còn chứa danh sách của tài khoản cũ.
    if (loadedShoppingIdentity !== shoppingIdentity) return;
    saveShoppingForUser(user, shoppingList);
  }, [shoppingList, shoppingIdentity, loadedShoppingIdentity]);

  useEffect(() => {
    if (loadedShoppingIdentity !== shoppingIdentity) return;
    savePantryForUser(user, pantryItems, assumeBasicStaples);
  }, [pantryItems, assumeBasicStaples, shoppingIdentity, loadedShoppingIdentity]);

  useEffect(() => {
    if (loadedShoppingIdentity === shoppingIdentity) return;
    setShoppingList(loadShoppingForUser(user));
    const loadedPantry = loadPantryForUser(user);
    setPantryItems(loadedPantry.items);
    setAssumeBasicStaples(loadedPantry.assumeBasicStaples);
    setKitchenFinance(loadKitchenFinance(user));
    setFamilyKitchen(loadFamilyKitchen(user));
    setLoadedShoppingIdentity(shoppingIdentity);
  }, [shoppingIdentity, loadedShoppingIdentity]);

  useEffect(() => {
    if (loadedShoppingIdentity !== shoppingIdentity) return;
    saveKitchenFinance(user, kitchenFinance);
  }, [kitchenFinance, shoppingIdentity, loadedShoppingIdentity]);

  useEffect(() => {
    if (loadedShoppingIdentity !== shoppingIdentity) return;
    saveFamilyKitchen(user, familyKitchen);
  }, [familyKitchen, shoppingIdentity, loadedShoppingIdentity]);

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

  const suggestedRecipes = useMemo(() => {
    const source = publicRecipes.length > 0 ? publicRecipes : catalogRecipes;
    return source.filter((r) => matchesKitchenProfile(r, user.dietaryProfile, effectiveExcludedAllergens));
  }, [publicRecipes, catalogRecipes, user.dietaryProfile, effectiveExcludedAllergens]);

  const suggestedPlan = useMemo(
    () => filterSavedPlan(mealPlan, effectiveExcludedAllergens, suggestedRecipes, user.dietaryProfile),
    [mealPlan, effectiveExcludedAllergens, suggestedRecipes, user.dietaryProfile],
  );

  // Làm mới thực đơn ngẫu nhiên từ toàn bộ Khám phá khi sang ngày mới hoặc lần nạp đầu chưa có thực đơn hôm nay.
  useEffect(() => {
    if (!authed || isOpenSettings || !extendedCatalogReady || suggestedRecipes.length === 0) return;
    const isStaleDay = mealPlan.date !== todayKey;
    const needsFullCatalogUpgrade = !hadStoredTodayPlanRef.current && !mealPlanUpgradedRef.current;
    if (!isStaleDay && !needsFullCatalogUpgrade) return;
    mealPlanUpgradedRef.current = true;
    hadStoredTodayPlanRef.current = true;
    setMealPlan(
      generateDailyMealPlan(suggestedRecipes, {
        dateStr: todayKey,
        targetCalories: user.healthProfile.targetDailyCalories,
        cuisine: mealPlan.cuisine ?? 'all',
        diet: mealPlan.diet ?? 'balanced',
        previousPlan: isStaleDay ? mealPlan : null,
        profile: user.dietaryProfile,
      }),
    );
  }, [authed, isOpenSettings, extendedCatalogReady, suggestedRecipes, mealPlan, todayKey, user.healthProfile.targetDailyCalories, user.dietaryProfile]);

  const pantryMatchMap = useMemo(
    () => (pantryItems.length === 0 ? EMPTY_PANTRY_MATCH_MAP : buildPantryMatchMap(allRecipes, pantryItems, { assumeBasicStaples, now: new Date(todayKey + 'T12:00:00') })),
    [allRecipes, pantryItems, assumeBasicStaples, todayKey],
  );
  const dinnerBudget = useMemo(() => {
    if (!authed || loadedShoppingIdentity !== shoppingIdentity || !user.dietaryProfile) return;
    return summarizeMonthlyFinance(kitchenFinance, new Date(todayKey + 'T12:00:00')).remainingBudgetVnd;
  }, [authed, loadedShoppingIdentity, shoppingIdentity, user.dietaryProfile, kitchenFinance, todayKey]);

  // Nạp nền các màn hình chính khi trình duyệt rảnh để lần bấm đầu tiên không phải chờ tải chunk.
  useEffect(() => {
    if (!extendedCatalogReady || window.matchMedia('(pointer: coarse)').matches) return;
    let cancelled = false;
    const prefetch = () => {
      if (cancelled) return;
      void import('./components/RecipeDetailModal');
      void import('./components/DailyMenuPlanner');
      void import('./components/ShoppingListView');
      void import('./components/HealthCalculator');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 1500 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(prefetch, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [extendedCatalogReady]);

  const suggestedIngredientNames = useMemo(() => {
    if (currentTab !== 'shopping') return [];
    const seen = new Set<string>();
    for (const recipe of allRecipes) {
      for (const ing of recipe.ingredients) {
        if (ing.name) seen.add(ing.name);
      }
    }
    return Array.from(seen);
  }, [allRecipes, currentTab]);

  useEffect(() => {
    saveDailyMealPlan(mealPlan);
  }, [mealPlan]);

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    saveLanguage(language);
  }, [language]);

  const lastSubmissionsRawRef = useRef<string | null>(
    typeof window !== 'undefined' ? localStorage.getItem(SUBMISSIONS_STORAGE_KEY) : null
  );
  const lastSystemUsersRawRef = useRef<string | null>(
    typeof window !== 'undefined' ? localStorage.getItem(SYSTEM_USERS_STORAGE_KEY) : null
  );
  const authedRef = useRef(authed);
  authedRef.current = authed;

  useEffect(() => {
    saveSubmissions(submissions);
    try {
      lastSubmissionsRawRef.current = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    } catch {
      // Bỏ qua nếu bộ nhớ cục bộ bị chặn.
    }
  }, [submissions]);

  useEffect(() => {
    const syncExternalReviewState = () => {
      try {
        const nextSubmissionsRaw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
        if (nextSubmissionsRaw !== lastSubmissionsRawRef.current) {
          lastSubmissionsRawRef.current = nextSubmissionsRaw;
          setSubmissions(loadSubmissions());
        }
        const nextSystemUsersRaw = localStorage.getItem(SYSTEM_USERS_STORAGE_KEY);
        if (nextSystemUsersRaw !== lastSystemUsersRawRef.current) {
          lastSystemUsersRawRef.current = nextSystemUsersRaw;
          const freshUsers = loadSystemUsers();
          setSystemUsers(freshUsers);
          if (authedRef.current) {
            setUser((prev) => syncUserWithSystemAccount(prev, freshUsers));
          }
        }
      } catch {
        // Bỏ qua nếu trình duyệt chặn truy cập localStorage.
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === SUBMISSIONS_STORAGE_KEY ||
        event.key === SYSTEM_USERS_STORAGE_KEY
      ) {
        syncExternalReviewState();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncExternalReviewState();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncExternalReviewState);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncExternalReviewState);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useKitchenReminders({
    prefs,
    language,
    authed,
    user,
    reminders,
    setNotices,
    openSettings,
    onKitchenActivity: handleKitchenActivity,
  });

  // Báo ngay cho chủ ảnh khi Admin duyệt hoặc từ chối (cả khi đang mở 2 tab lẫn lúc đăng nhập lại).
  useEffect(() => {
    if (!authed || !user.id || user.id === 'guest') return;
    const ownerKey = (user.email || user.id).trim().toLowerCase();
    const seen = loadSeenSubmissionVerdicts(ownerKey);
    const unseen = findUnnotifiedReviewedSubmissions(submissions, user, seen);
    if (unseen.length === 0) return;

    saveSeenSubmissionVerdicts(ownerKey, [...seen, ...unseen.map(submissionVerdictKey)]);
    for (const submission of unseen) {
      if (submission.status === 'approved') {
        notify('community', {
          titleVi: 'Món của bạn đã được duyệt!',
          titleEn: 'Your dish was approved!',
          bodyVi: `"${submission.recipeTitle}" đạt ${submission.score}/10 và nhận +${submission.xpAwarded} XP.`,
          bodyEn: `"${submission.recipeTitleEn || submission.recipeTitle}" scored ${submission.score}/10 and earned +${submission.xpAwarded} XP.`,
          tone: 'success',
          action: {
            labelVi: 'Xem thành tích',
            labelEn: 'View achievements',
            onClick: () => setCurrentTab('challenges'),
          },
        });
      } else if (submission.status === 'rejected') {
        notify('community', {
          titleVi: 'Món gửi cần chỉnh lại',
          titleEn: 'Your submission needs a tweak',
          bodyVi: `"${submission.recipeTitle}": ${submission.chefFeedback || 'Xem góp ý của bếp trưởng và gửi lại nhé.'}`,
          bodyEn: `"${submission.recipeTitleEn || submission.recipeTitle}": ${submission.chefFeedback || 'Read the chef feedback and resubmit.'}`,
          tone: 'warning',
          action: {
            labelVi: 'Xem chi tiết',
            labelEn: 'View details',
            onClick: () => setCurrentTab('challenges'),
          },
        });
      }
    }
  }, [submissions, authed, user.id, user.email, user.name]);

  useEffect(() => {
    saveSystemUsers(systemUsers);
    try {
      lastSystemUsersRawRef.current = localStorage.getItem(SYSTEM_USERS_STORAGE_KEY);
    } catch {
      // Bỏ qua nếu bộ nhớ cục bộ bị chặn.
    }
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

  const handleDeleteUserAccount = (userId: string): boolean => {
    if (!isAdminRole(user.role)) return false;
    // Vai trò trong localStorage không đủ tin cậy để xoá dữ liệu trên bản phát hành;
    // thao tác phá huỷ chỉ chạy ở môi trường phát triển cho tới khi có xác thực server.
    if (!import.meta.env.DEV) {
      window.alert(
        'Chức năng xóa tài khoản hiện chưa khả dụng trên phiên bản này.'
      );
      return false;
    }

    const target = systemUsers.find((u) => u.id === userId);
    if (!target || target.id === ROOT_ADMIN_ID) return false;

    // Safety: Cannot delete current logged-in user
    if (target.email.toLowerCase() === user.email.toLowerCase() || target.id === user.id) {
      return false;
    }

    setSystemUsers((prev) => prev.filter((u) => u.id !== userId));

    // Xóa tài khoản thì xóa luôn hồ sơ xác minh gắn với email đó.
    if (withdrawVerification(target.email)) {
      setVerificationVersion((v) => v + 1);
    }
    return true;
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

  const persistRecipe = async (recipe: Recipe) => {
    if (isCloudConfigured && !recipe.isPrivate) {
      if (!await changeCommunity('submit', recipe)) return false;
      setCustomRecipes(prev => prev.filter(r => r.id !== recipe.id));
      return true;
    }
    const local = { ...recipe, serverRevision: undefined, author: { ...recipe.author, email: user.email } };
    if (recipe.serverRevision) {
      // Keep the private copy unless the server definitively refused withdrawal.
      const existing = loadCustomRecipes();
      const previous = existing.find(r => r.id === recipe.id);
      const next = [local, ...existing.filter(r => r.id !== recipe.id)];
      if (!saveCustomRecipes(next)) return false;
      setCustomRecipes(next);
      const withdrawn = await changeCommunity('withdraw', recipe);
      if (withdrawn === false) {
        setCustomRecipes(current => current.flatMap(r => r !== local ? [r] : previous ? [previous] : []));
      }
      return withdrawn === true;
    }
    setCustomRecipes(prev => [local, ...prev.filter(r => r.id !== recipe.id)]);
    return true;
  };

  const handleSaveCustomRecipe = async (draft: Recipe, isEdit = false) => {
    const newRecipe = { ...draft, ...submissionState(Boolean(draft.isPrivate), user) };
    const isPendingModeration = !newRecipe.isPrivate && newRecipe.moderationStatus === 'pending';
    if (!await persistRecipe(newRecipe)) return false;
    if (isEdit) {
      notify('community', {
        titleVi: isPendingModeration ? 'Đã cập nhật công thức (chờ duyệt)' : 'Đã cập nhật công thức',
        titleEn: isPendingModeration ? 'Recipe updated (pending review)' : 'Recipe updated',
        bodyVi: isPendingModeration
          ? `Các thay đổi cho "${newRecipe.title}" đã lưu và đang chờ Quản trị viên duyệt để hiển thị công khai.`
          : `Các thay đổi cho "${newRecipe.title}" đã được lưu vào Sổ tay.`,
        bodyEn: isPendingModeration
          ? `Changes for "${newRecipe.title}" were saved and are waiting for admin review before appearing publicly.`
          : `Changes for "${newRecipe.title}" were saved to your vault.`,
        tone: 'success',
      });
      return;
    }
    setUser((prev) => ({
      ...prev,
      createdRecipeIds: [...prev.createdRecipeIds, newRecipe.id],
    }));
    if (isPendingModeration) {
      notify(
        'community',
        {
          titleVi: 'Đã gửi công thức chờ Admin duyệt',
          titleEn: 'Recipe submitted for admin review',
          bodyVi: `"${newRecipe.title}" đã được lưu trong Sổ tay và sẽ hiển thị công khai sau khi Quản trị viên duyệt.`,
          bodyEn: `"${newRecipe.title}" is saved in your Vault and will appear publicly after admin approval.`,
          tone: 'success',
          action: {
            labelVi: 'Mở Sổ tay',
            labelEn: 'Open Vault',
            onClick: () => {
              setCurrentTab('my-recipes');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            },
          },
        },
        true
      );
    } else if (newRecipe.forkedFromId || newRecipe.isPrivate) {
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
              setCurrentTab('my-recipes');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            },
          },
        },
        true
      );
    }
    if (!prefersReducedMotion()) {
      void import('canvas-confetti').then(({ default: fireConfetti }) => {
        fireConfetti({
          disableForReducedMotion: true,
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
        });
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
    const resolvedSlot = resolveMealSlotForRecipe(recipe, mealPlan);
    if (logCalories) {
      const currentLog = loadFoodLog();
      const entry = createLogEntry(recipeToFoodItem(recipe), 1, resolvedSlot);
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
          expiresAt: addDaysToIsoDate(1),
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
    const slotLabelVi =
      resolvedSlot === 'sang' ? 'Bữa sáng' : resolvedSlot === 'trua' ? 'Bữa trưa' : resolvedSlot === 'toi' ? 'Bữa tối' : 'Bữa phụ';
    const slotLabelEn =
      resolvedSlot === 'sang' ? 'Breakfast' : resolvedSlot === 'trua' ? 'Lunch' : resolvedSlot === 'toi' ? 'Dinner' : 'Snacks';
    playSound('success');
    notify('cooking', {
      titleVi: 'Đã hoàn tất bữa nấu',
      titleEn: 'Meal completed',
      bodyVi: logCalories
        ? `Đã ghi "${recipe.title}" vào ${slotLabelVi} trong Nhật ký Calo hôm nay.`
        : `Đã lưu "${recipe.title}" vào lịch sử bếp và cập nhật chuỗi giữ lửa.`,
      bodyEn: logCalories
        ? `Logged "${recipe.titleEn || recipe.title}" to ${slotLabelEn} in today's calorie log.`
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
    const familyAllergens = collectCombinedFamilyAllergens(familyKitchen);
    const excluded = [...profile.excludedAllergens, ...familyAllergens];
    const source = publicRecipes.length > 0 ? publicRecipes : catalogRecipes;
    const candidates = source.filter((r) => matchesKitchenProfile(r, profile, familyAllergens));
    setMealPlan((prev) => ({
      ...generateDailyMealPlan(candidates, {
        dateStr: localDateKey(),
        targetCalories: user.healthProfile.targetDailyCalories,
        cuisine: 'vietnam',
        diet: profile.dietGoal,
        previousPlan: filterSavedPlan(prev, excluded, candidates, profile),
        profile,
      }),
      householdSize: profile.householdSize,
      plannerVersion: MEAL_PLANNER_VERSION,
    }));
    const persisted = authed || saveGuestProfile(profile);
    if (authed) {
      try { localStorage.setItem('bepviet_onboarding_done_v1', '1'); } catch { /* optional flag */ }
    }
    setIsOpenOnboarding(false);
    const goToKitchenMenu = () => {
      setCurrentTab('daily-menu');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    notify('news', {
      titleVi: authed ? 'Đã lưu hồ sơ bếp gia đình' : persisted ? 'Đã lưu hồ sơ đến khi đóng tab hoặc đăng nhập' : 'Hồ sơ chỉ áp dụng đến khi tải lại trang',
      titleEn: authed ? 'Kitchen profile saved' : persisted ? 'Profile saved until tab closes or you sign in' : 'Profile active only until reload',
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

  const handleToggleRecipePrivacy = async (recipeId: string) => {
    const recipe = ownedCustomRecipes.find(r => r.id === recipeId);
    if (!recipe) return false;
    const nextPrivate = !hasAdminAccess && recipe.author?.name !== ADMIN_AUTHOR_NAME && !recipe.isPrivate;
    return persistRecipe({
      ...recipe,
      ...submissionState(nextPrivate, user),
      isPrivate: nextPrivate,
      isCommunityShared: !nextPrivate,
      tags: nextPrivate
        ? recipe.tags.filter(t => t !== 'cộng đồng' && t !== 'Công khai').concat('Riêng tư')
        : recipe.tags.filter(t => t !== 'riêng tư' && t !== 'Riêng tư').concat('Công khai'),
    });
  };

  const handleDeleteCustomRecipe = async (recipeId: string) => {
    const item = customRecipes.find(r => r.id === recipeId);
    if (item?.serverRevision && !await changeCommunity('withdraw', item)) return;
    setCustomRecipes((prev) => prev.filter((r) => r.id !== recipeId));

    setSelectedRecipeForDetail((prev) => (prev?.id === recipeId ? null : prev));
    setCommunityPost((prev) => (prev?.id === recipeId ? null : prev));
    setPreviewPost((prev) => (prev?.id === recipeId ? null : prev));
    setShareModalRecipe((prev) => (prev?.id === recipeId ? null : prev));
    setUser((prev) => {
      const nextReactions = prev.postReactions ? { ...prev.postReactions } : undefined;
      if (nextReactions) delete nextReactions[recipeId];
      return {
        ...prev,
        recipeCollections: removeRecipeFromCollections(prev.recipeCollections ?? [], recipeId),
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
      date: localDateKey(),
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
    const validItems = items.filter((item) => item.name.trim().length > 0 && validShoppingQuantity(item.quantity.trim()));
    if (validItems.length === 0) return;
    setPantryItems((prev) => mergePantryItems(prev, validItems));
  };

  const handleUpdatePantryItem = (id: string, patch: Partial<PantryItem>) => {
    const nextPatch = { ...patch };
    if (nextPatch.quantity !== undefined) {
      const trimmedQty = nextPatch.quantity.trim();
      if (!trimmedQty || !validShoppingQuantity(trimmedQty)) {
        delete nextPatch.quantity;
      } else {
        nextPatch.quantity = trimmedQty;
      }
    }
    if (Object.keys(nextPatch).length === 0) return;
    setPantryItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...nextPatch } : item)));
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
    const rescuedItems = rescuedPortions(pantryItems, deductions, now);
    if (rescuedItems.length > 0) {
      setKitchenFinance((prev) =>
        recordRescuedPantryItems(prev, rescuedItems, selectedRecipeForDetail?.title || selectedRecipeForCooking?.title)
      );
    }
    setPantryItems((prev) => deductPantryAfterCooking(prev, deductions));
    if (authed && deductions.length) {
      const today = localDateKey(now);
      setUser(prev => {
        const days = prev.pantryCookingDays ?? [];
        if (days.includes(today)) return prev;
        return { ...prev, pantryCookingDays: [today, ...days] };
      });
    }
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
      await removeOfflineRecipeImage(imageUrl, targetId);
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
          const matches = isSubmissionOwnedByUser(target, account);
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
    if (!hasAdminAccess) return;
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId && sub.status === 'pending'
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
    catalogReady: extendedCatalogReady && archiveReady && communityServerReady,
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
    async (recipeId: string) => {
      const item = customRecipes.find(r => r.id === recipeId);
      if (item?.serverRevision && !await changeCommunity('withdraw', item)) return;
      removeRecipeFromCatalog(recipeId);
      pruneRecipeFromUser(recipeId);

      setSelectedRecipeForDetail((prev) => (prev?.id === recipeId ? null : prev));
      setCommunityPost((prev) => (prev?.id === recipeId ? null : prev));
      setPreviewPost((prev) => (prev?.id === recipeId ? null : prev));
      setShareModalRecipe((prev) => (prev?.id === recipeId ? null : prev));
    },
    [removeRecipeFromCatalog, pruneRecipeFromUser, customRecipes, changeCommunity]
  );

  const handleSharePost = useCallback((recipe: Recipe) => {
    if (!requireAuthRef.current(
      'Đăng nhập để chia sẻ bài viết lên Trang Cá Nhân.',
      'Sign in to share community posts.',
    )) return;
    setShareModalRecipe(recipe);
  }, []);

  const handleReportPost = useCallback(
    (recipe: Recipe, reason: string, note: string) => {
      submitPostReport(recipe, reason, note);
      setReportPost(null);
    },
    [submitPostReport]
  );

  const handleRewardUserXP = (userIdOrName: string, xpAmount: number) => {
    const targetById = systemUsers.find((account) => account.id === userIdOrName);
    const isTargetCurrentUser = targetById
      ? targetById.id === user.id || targetById.email.toLowerCase() === user.email.toLowerCase()
      : userIdOrName === user.id;

    if (isTargetCurrentUser) {
      setUser((prev) => {
        const nextXP = prev.xpPoints + xpAmount;
        return {
          ...prev,
          xpPoints: nextXP,
          level: computeUserLevel(nextXP),
        };
      });
    }

    setSystemUsers((prev) =>
      prev.map((account) =>
        (targetById ? account.id === targetById.id : account.name === userIdOrName)
          ? { ...account, xpPoints: account.xpPoints + xpAmount }
          : account
      )
    );
    const matchName = targetById?.name ?? userIdOrName;
    setCommunityLeaderboard((prev) =>
      prev.map((item) =>
        item.name === matchName ? { ...item, xp: item.xp + xpAmount } : item
      )
    );
  };

  const handleResolvePostReport = (reportId: string, status: 'reviewed' | 'dismissed') => {
    setPostReports((prev) => status === 'dismissed' ? prev.filter((rep) => rep.id !== reportId) : prev.map((rep) => (rep.id === reportId ? { ...rep, status: 'reviewed' } : rep)));
  };

  const handleDataReset = (scope: ResetScope) => {
    if (scope === 'log' || scope === 'all') {
      setTodayLoggedIntake(getTodayLoggedIntake());
      window.dispatchEvent(new Event(FOOD_LOG_UPDATED_EVENT));
    }
    if (scope === 'shopping' || scope === 'all') {
      setShoppingList(loadShoppingForUser(user));
      const loadedPantry = loadPantryForUser(user);
      setPantryItems(loadedPantry.items);
      setAssumeBasicStaples(loadedPantry.assumeBasicStaples);
    }
    if (scope === 'custom' || scope === 'all') {
      setCustomRecipes((prev) => prev.filter((r) => !isRecipeOwnedBy(r, user)));
      setDownloadedRecipeIds((prev) => { const next = loadOfflineDownloads(user); return prev.length === next.length && prev.every((id, idx) => id === next[idx]) ? prev : next; });
    }
    if (scope === 'all') {
      if (!authed) setUser(prev => ({ ...prev, dietaryProfile: loadGuestProfile() }));
      setKitchenFinance(loadKitchenFinance(user));
      setFamilyKitchen(loadFamilyKitchen(user));
      setChatGroups(loadChatGroups(groupOwner));
      setActiveChatGroupId(null);
      if (authed && user.provider !== 'guest') {
        const reloadedFriends = loadFriendState(user.email, peopleRef.current);
        setFriendState(reloadedFriends);
        setConversations(loadConversations(user.email, userKey(user), reloadedFriends));
      } else {
        setFriendState((prev) => (prev.friends.length === 0 && prev.incoming.length === 0 && prev.outgoing.length === 0 ? prev : emptyFriendState()));
        setConversations((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      }
      setActiveChatFriendKey((prev) => (prev === null ? prev : null));
      setReminders(loadReminders());
      setMealPlan(loadDailyMealPlan(allRecipes, user.healthProfile.targetDailyCalories, user.dietaryProfile));
      setSubmissions(loadSubmissions());
      setPostComments(loadPostComments());
      setPostReports(loadPostReports());
    }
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

  // Cổng tài khoản: khách chỉ xem lướt Khám Phá và đọc Cộng Đồng; mọi tính năng khác yêu cầu đăng nhập.
  const requireAuth = (vi: string, en: string): boolean => {
    if (authed) return true;
    setGatePrompt({ vi, en });
    return false;
  };
  const requireAuthRef = useRef(requireAuth);
  requireAuthRef.current = requireAuth;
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
    const targetTab = PERSISTED_TABS.includes(tab) ? tab : 'discover';
    const guestGate: Record<string, [string, string]> = {
      'daily-menu': [
        'Đăng nhập để lập và lưu Thực Đơn Hôm Nay và Thực Đơn Tuần.',
        'Sign in to plan and save Daily & Weekly Menus.',
      ],
      shopping: [
        'Đăng nhập để sử dụng Danh Sách Đi Chợ và Tủ Lạnh.',
        'Sign in to use the Shopping List and Virtual Fridge.',
      ],
      nutrition: [
        'Đăng nhập để tính BMI/TDEE và theo dõi Nhật ký Dinh dưỡng.',
        'Sign in to calculate BMI/TDEE and track your Nutrition Log.',
      ],
      messages: [
        'Đăng nhập để nhắn tin và trao đổi cùng bạn bếp.',
        'Sign in to message friends and kitchen groups.',
      ],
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
      admin: [
        'Đăng nhập bằng tài khoản quản trị để truy cập khu vực này.',
        'Sign in with an administrator account to access this section.',
      ],
    };
    if (!authed && guestGate[targetTab]) {
      const [vi, en] = guestGate[targetTab];
      requireAuth(vi, en);
      return;
    }
    fromHistoryRef.current = false;
    startTransition(() => {
      setCurrentTab(targetTab);
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  // Luôn lấy bản công thức mới nhất từ danh mục (nhận ngay bản vừa Việt hóa xong mà không cần đóng/mở lại modal).
  const activeRecipeForDetail = useMemo(
    () =>
      selectedRecipeForDetail
        ? allRecipes.find((r) => r.id === selectedRecipeForDetail.id) ?? selectedRecipeForDetail
        : null,
    [selectedRecipeForDetail, allRecipes]
  );
  const activeRecipeForCooking = useMemo(
    () =>
      selectedRecipeForCooking
        ? allRecipes.find((r) => r.id === selectedRecipeForCooking.id) ?? selectedRecipeForCooking
        : null,
    [selectedRecipeForCooking, allRecipes]
  );

  // Bất kỳ công thức nào mở lên (từ Khám phá, Thực đơn, Tìm kiếm, Cộng đồng...) còn sót tiếng Anh đều được dịch ngay.
  useEffect(() => {
    if (!activeRecipeForDetail) return;
    void ensureRecipeVietnamese(activeRecipeForDetail).then((translated) => {
      if (translated !== activeRecipeForDetail) {
        setSelectedRecipeForDetail((prev) => (prev?.id === translated.id ? translated : prev));
      }
    });
  }, [activeRecipeForDetail, ensureRecipeVietnamese]);

  useEffect(() => {
    if (!activeRecipeForCooking) return;
    void ensureRecipeVietnamese(activeRecipeForCooking).then((translated) => {
      if (translated !== activeRecipeForCooking) {
        setSelectedRecipeForCooking((prev) => (prev?.id === translated.id ? translated : prev));
      }
    });
  }, [activeRecipeForCooking, ensureRecipeVietnamese]);

  // Khách chỉ xem danh sách món trên Khám Phá; bấm mở chi tiết hoặc Chế độ nấu yêu cầu đăng nhập
  // (ngoại lệ: link chia sẻ trực tiếp ?recipe= / ?sharedRecipe= mở thẳng ở effect hydrate URL).
  const openRecipeDetail = useCallback((recipe: Recipe) => {
    if (!requireAuthRef.current(
      'Đăng nhập để xem chi tiết công thức, nguyên liệu và hướng dẫn nấu.',
      'Sign in to view full recipe details, ingredients and cooking steps.',
    )) return;
    setSelectedRecipeForDetail(recipe);
    setRecentRecipeIds((prev) => [recipe.id, ...prev.filter((id) => id !== recipe.id)].slice(0, 5));
  }, []);
  const clearRecentRecipes = useCallback(() => setRecentRecipeIds([]), []);
  const startCooking = useCallback((recipe: Recipe, servingsOverride?: number) => {
    if (!requireAuthRef.current(
      'Đăng nhập để mở Chế độ nấu từng bước và hẹn giờ bếp.',
      'Sign in to start step-by-step Cooking Mode and timers.',
    )) return;
    setCookingServings(servingsOverride);
    setSelectedRecipeForCooking(recipe);
  }, []);
  const openPreviewPost = (recipe: Recipe) => {
    if (requireAuth(
      'Đăng nhập để xem toàn bộ bài viết và bình luận cộng đồng.',
      'Sign in to view the full post and community comments.'
    )) setPreviewPost(recipe);
  };
  const toggleFavoriteImplRef = useRef<(recipeId: string) => void>(() => {});
  toggleFavoriteImplRef.current = (recipeId: string) => {
    if (requireAuth(
      'Đăng nhập để lưu món yêu thích vào hồ sơ của bạn.',
      'Sign in to save favorites to your profile.'
    )) handleToggleFavorite(recipeId);
  };
  const toggleFavorite = useCallback((recipeId: string) => {
    toggleFavoriteImplRef.current(recipeId);
  }, []);

  const toggleDownloadImplRef = useRef<
    (recipeOrId: Recipe | string, action?: 'remove' | 'download') => Promise<boolean | undefined>
  >(async () => undefined);
  toggleDownloadImplRef.current = async (recipeOrId: Recipe | string, action?: 'remove' | 'download') => {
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
  const toggleDownload = useCallback(
    (recipeOrId: Recipe | string, action?: 'remove' | 'download') =>
      toggleDownloadImplRef.current(recipeOrId, action),
    [],
  );
  const openCreateRecipe = () => {
    if (requireAuth(
      'Đăng nhập để lưu công thức vào Sổ tay.',
      'Sign in to save recipes to your vault.'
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
  const handleCreateCommunityPost = async (payload: CommunityPostDraftPayload, original?: Recipe): Promise<boolean> => {
    if (!requireAuth(
      'Đăng nhập để đăng bài viết hoặc thông báo lên Cộng đồng.',
      'Sign in to publish posts or announcements to the Community.'
    )) return false;
    if (original && (!isRecipeOwnedBy(original, user) || original.postType !== 'status' || original.moderationStatus !== 'rejected')) return false;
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
    if (original) {
      post.id = original.id;
      post.serverRevision = original.serverRevision;
      post.createdAt = original.createdAt;
    }
    const isPendingModeration = !post.isPrivate && post.moderationStatus === 'pending';
    if (!await persistRecipe(post)) return false;
    notify('community', {
      titleVi:
        post.postType === 'announcement'
          ? 'Đã đăng thông báo mới'
          : post.isPrivate
            ? 'Đã lưu bài viết riêng tư'
            : isPendingModeration
              ? 'Đã gửi bài viết chờ Admin duyệt'
              : 'Đã đăng bài viết mới',
      titleEn:
        post.postType === 'announcement'
          ? 'Announcement published'
          : post.isPrivate
            ? 'Private post saved'
            : isPendingModeration
              ? 'Post submitted for admin review'
              : 'Post published',
      bodyVi:
        post.postType === 'announcement'
          ? 'Thông báo của Admin đã xuất hiện trên Cộng đồng.'
          : post.isPrivate
            ? 'Bài viết của bạn được lưu ở chế độ Chỉ mình tôi.'
            : isPendingModeration
              ? 'Bài viết của bạn đang chờ Quản trị viên duyệt trước khi hiển thị công khai trên Cộng đồng.'
              : 'Bài viết của bạn đã xuất hiện trên Cộng đồng.',
      bodyEn:
        post.postType === 'announcement'
          ? 'Your announcement is now live in the Community.'
          : post.isPrivate
            ? 'Your post was saved privately.'
            : isPendingModeration
              ? 'Your post is pending admin review before appearing publicly in the Community.'
              : 'Your post is now live in the Community.',
      tone: 'success',
    });
    return true;
  };
  const handleApproveModerationItem = async (recipeId: string) => {
    const target = customRecipes.find((r) => r.id === recipeId);
    if (!target || !hasAdminAccess || target.moderationStatus !== 'pending') return false;
    if (isCloudConfigured) {
      if (!await changeCommunity('approve', target)) return false;
    } else setCustomRecipes((prev) => prev.map((r) => (r.id === recipeId ? approveModerationItem(r, user) : r)));
    notify('community', {
      titleVi: 'Đã phê duyệt hiển thị công khai',
      titleEn: 'Approved for public view',
      bodyVi: `"${target.title || target.description.slice(0, 48)}" đã xuất hiện công khai trên hệ thống.`,
      bodyEn: `"${target.titleEn || target.title || target.description.slice(0, 48)}" is now publicly visible.`,
      tone: 'success',
    });
    return true;
  };
  const handleRejectModerationItem = async (recipeId: string, reason: string) => {
    const cleanReason = reason.trim();
    const target = customRecipes.find((r) => r.id === recipeId);
    if (!target || !hasAdminAccess || !cleanReason || target.moderationStatus !== 'pending') return false;
    if (isCloudConfigured) {
      if (!await changeCommunity('reject', target, cleanReason)) return false;
    } else setCustomRecipes((prev) => prev.map((r) => (r.id === recipeId ? rejectModerationItem(r, user, cleanReason) : r)));
    notify('community', {
      titleVi: 'Đã từ chối bài chờ duyệt',
      titleEn: 'Submission rejected',
      bodyVi: `Đã gửi lý do từ chối tới tác giả "${target.author.name}".`,
      bodyEn: `Rejection note saved for "${target.author.name}".`,
      tone: 'info',
    });
    return true;
  };
  const openCase = () => {
    if (!requireAuth('Đăng nhập để mở Rương món ngon.', 'Sign in to open the Dish Mystery Case.')) return;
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
    const freshSystemUsers = loadSystemUsers();
    const freshSubmissions = loadSubmissions();
    try {
      lastSystemUsersRawRef.current = localStorage.getItem(SYSTEM_USERS_STORAGE_KEY);
      lastSubmissionsRawRef.current = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    } catch {
      // Bỏ qua nếu bộ nhớ cục bộ bị chặn.
    }
    setSystemUsers(freshSystemUsers);
    setSubmissions(freshSubmissions);
    const syncedUser = syncUserWithSystemAccount(
      {
        ...newUser,
        role: normalizedRole,
        avatar: hasAdminPowers ? SYSTEM_LOGO_AVATAR : newUser.avatar,
      },
      freshSystemUsers
    );
    setUser(syncedUser);
    saveAuthSession(true);
    saveGuestProfile();
    setAuthed(true);
    setAuthIntent('default');
    setAuthScreen(null);
    setGatePrompt(null);
    setIsOpenAuth(false);
    const hasPendingPlanShare = typeof window !== 'undefined' && /[?&](?:plan|feast)=/.test(window.location.search);
    setCurrentTab(hasPendingPlanShare ? 'daily-menu' : (hasAdminPowers ? 'admin' : 'discover'));
  };

  const handleSwitchAccount = () => {
    setChatbotOpen(null);
    saveAuthSession(false);
    setUser(GUEST_USER);
    setIsOpenAuth(false);
    setAuthIntent('default');
    setAuthed(false);
    setAuthScreen('login');
  };

  const handleSignOut = () => {
    setChatbotOpen(null);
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
              city: enforced.city,
              bio: enforced.bio,
            }
          : su
      )
    );
  };

  // Bạn bè và trang cá nhân công khai: lưu cục bộ theo từng tài khoản.
  const needsPeopleDirectory = authed || Boolean(publicPersonKey) || currentTab === 'community' || currentTab === 'messages' || currentTab === 'profile' || currentTab === 'admin';
  const people = useMemo(() => {
    if (!needsPeopleDirectory) return EMPTY_PEOPLE_MAP;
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
  }, [needsPeopleDirectory, allRecipes, systemUsers, leaderboard, user, verificationStore]);
  const peopleRef = useRef(people);
  peopleRef.current = people;
  const selfKey = userKey(user);

  useEffect(() => {
    setLoadedGroupOwner(groupOwner);
    setChatGroups(loadChatGroups(groupOwner));
    setActiveChatGroupId(null);
    if (!authed || user.provider === 'guest') {
      setFriendState((prev) => (prev.friends.length === 0 && prev.incoming.length === 0 && prev.outgoing.length === 0 ? prev : emptyFriendState()));
      setConversations((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      setActiveChatFriendKey((prev) => (prev === null ? prev : null));
      return;
    }
    const loadedFriends = loadFriendState(user.email, peopleRef.current);
    setFriendState(loadedFriends);
    setConversations(loadConversations(user.email, userKey(user), loadedFriends));
  }, [authed, user.email, user.provider]);

  useEffect(() => {
    if (loadedGroupOwner === groupOwner) saveChatGroups(groupOwner, chatGroups);
  }, [chatGroups, groupOwner, loadedGroupOwner]);

  useEffect(() => {
    if (loadedGroupOwner === groupOwner && authed && user.provider !== 'guest') saveFriendState(user.email, friendState);
  }, [friendState, authed, user.email, user.provider, groupOwner, loadedGroupOwner]);

  useEffect(() => {
    if (loadedGroupOwner === groupOwner && authed && user.provider !== 'guest') saveConversations(user.email, conversations);
  }, [conversations, authed, user.email, user.provider, groupOwner, loadedGroupOwner]);

  // Danh sách tải ngoại tuyến đổi theo tài khoản đang đăng nhập; khách thì danh sách trống.
  useEffect(() => {
    setDownloadedRecipeIds((prev) => { const next = loadOfflineDownloads(user); return prev.length === next.length && prev.every((id, idx) => id === next[idx]) ? prev : next; });
  }, [authed, user.email, user.provider]);

  // Ghi nhớ tab đang mở cho lần tải lại trang.
  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_TAB_KEY, currentTab);
    } catch {
      // Hết hạn mức bộ nhớ: lần sau mở lại từ Khám Phá.
    }
    if (typeof window === 'undefined') return;
    const nextHash = currentTab === 'discover' ? '' : `#${currentTab}`;
    if (!tabMountRef.current) {
      tabMountRef.current = true;
      if ((nextHash || (!authed && GUEST_BLOCKED_TABS.includes(window.location.hash.slice(1)))) && window.location.hash !== nextHash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
      }
      return;
    }
    if (fromHistoryRef.current) {
      fromHistoryRef.current = false;
      return;
    }
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }, [currentTab]);

  useEffect(() => {
    const syncFromHistory = () => {
      const rawHash = window.location.hash.replace(/^#/, '');
      if (!authed && GUEST_BLOCKED_TABS.includes(rawHash)) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      const nextTab = rawHash
        ? resolveAllowedTab(rawHash, !authed, isAdminRole(user.role)) ?? 'discover'
        : 'discover';
      if (nextTab === currentTabRef.current) return;
      fromHistoryRef.current = true;
      startTransition(() => setCurrentTab(nextTab));
    };
    window.addEventListener('popstate', syncFromHistory);
    window.addEventListener('hashchange', syncFromHistory);
    return () => {
      window.removeEventListener('popstate', syncFromHistory);
      window.removeEventListener('hashchange', syncFromHistory);
    };
  }, [authed, user.role]);

  const deletableRecipeIds = useMemo(
    () => new Set([...customRecipes.map((r) => r.id), ...worldRecipes.map((r) => r.id)]),
    [customRecipes, worldRecipes],
  );
  const chatbotRecipes = useMemo(
    () => {
      const base = publicRecipes.length > 0 ? publicRecipes : allRecipes;
      return base.filter((r) => matchesKitchenProfile(r, user.dietaryProfile, effectiveExcludedAllergens));
    },
    [publicRecipes, allRecipes, user.dietaryProfile, effectiveExcludedAllergens],
  );
  const selectTabRef = useRef(selectTab);
  selectTabRef.current = selectTab;
  const handleSelectTabStable = useCallback((tab: string) => selectTabRef.current(tab), []);
  const handleOpenPantryStable = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để quản lý Tủ Lạnh và nguyên liệu sẵn có.', 'Sign in to manage your Virtual Fridge.')) return;
    setShoppingSubTab('pantry');
    setCurrentTab('shopping');
  }, []);
  const handleOpenCommandPalette = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để dùng Tìm nhanh toàn hệ thống.', 'Sign in to use Quick Command Search.')) return;
    setIsOpenCommandPalette(true);
  }, []);
  const handleOpenWorldAtlas = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để khám phá Bản đồ & Hộ chiếu ẩm thực thế giới.', 'Sign in to explore the World Food Atlas.')) return;
    setIsOpenWorldAtlas(true);
  }, []);
  const handleOpenHandbook = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để mở Sổ tay quy đổi và kỹ thuật bếp.', 'Sign in to open the Kitchen Handbook.')) return;
    setIsOpenHandbook(true);
  }, []);
  const handleOpenAcademy = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để học và làm bài tập tại Học viện kỹ năng.', 'Sign in to access Cooking Academy.')) return;
    setIsOpenAcademy(true);
  }, []);
  const handleOpenAssistant = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để trò chuyện cùng Trợ lý Bếp Việt.', 'Sign in to chat with the Bếp Việt Assistant.')) return;
    setChatbotOpen(true);
  }, []);
  const handleOpenCaseStable = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để mở Rương món ngon.', 'Sign in to open the Dish Mystery Case.')) return;
    setIsOpenCaseOpening(true);
  }, []);
  const handleOpenOnboarding = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để thiết lập Hồ sơ bếp và dị ứng cá nhân.', 'Sign in to set up your Kitchen Profile.')) return;
    setIsOpenOnboarding(true);
  }, []);
  const handleRetryCatalog = useCallback(() => { void refreshPublishedRecipes().catch(() => {}); }, [refreshPublishedRecipes]);
  const handleLoadMorePublished = useCallback(() => { void loadMorePublishedRecipes(); }, [loadMorePublishedRecipes]);
  const handleApplyVegetarianMenu = useCallback(() => {
    if (!requireAuthRef.current('Đăng nhập để áp dụng Thực đơn Chay vào lịch ăn.', 'Sign in to apply the Vegetarian Menu.')) return;
    setMealPlan(generateDailyMealPlan(suggestedRecipes, { targetCalories: user.healthProfile.targetDailyCalories, cuisine: 'vietnam', diet: 'vegetarian' }));
    setCurrentTab('daily-menu');
  }, [suggestedRecipes, user.healthProfile.targetDailyCalories]);
  const publicPerson = publicPersonKey ? (people.get(publicPersonKey) ?? null) : null;
  const publicPersonRecipes = useMemo(
    () =>
      publicPersonKey
        ? allRecipes.filter((r) => !r.isPrivate && isApproved(r) && authorKey(r.author) === publicPersonKey)
        : [],
    [allRecipes, publicPersonKey]
  );

  const openPublicProfile = (key: string) => {
    if (!requireAuth('Đăng nhập để xem hồ sơ thành viên và tương tác cộng đồng.', 'Sign in to view member profiles and interact.')) return;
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

  const groupAccounts = useMemo(() => {
    const members = new Map<string, ChatGroupMember>();
    for (const account of systemUsers) {
      if (account.id === ROOT_ADMIN_ID || account.id === 'user-member') continue;
      if (account.status !== 'active' || !account.id || !account.name?.trim() || !account.email?.trim()) continue;
      const key = emailKey(account.email);
      if (key !== selfKey && account.id !== user.id) members.set(key, { key, name: account.name.trim(), avatar: account.avatar });
    }
    return Array.from(members.values());
  }, [systemUsers, selfKey, user.id]);

  const resolveMembers = (requested: ChatGroupMember[]) =>
    groupAccounts.filter(account => requested.some(m => m.key === account.key));

  const handleCreateChatGroup = (name: string, extraMembers: ChatGroupMember[]) => {
    const result = createChatGroup(
      chatGroups,
      name,
      { key: selfKey, name: user.name || 'Bạn', avatar: user.avatar },
      resolveMembers(extraMembers)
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
    setChatGroups((prev) => addMembersToChatGroup(prev, groupId, resolveMembers(newMembers)));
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

  const forceMobileLogin = isMobileViewport && !authed;
  // Bản mobile khi chưa đăng nhập luôn khóa ở màn hình đăng nhập (không hiển thị chế độ khách như bản web).
  if (authScreen !== null || forceMobileLogin) {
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
          initialTab={authScreen ?? 'login'}
          onBack={forceMobileLogin ? undefined : () => { setAuthScreen(null); setAuthIntent('default'); }}
        />
        {isOpenPolicy && <PrivacyPolicyModal account={authed ? user.id : undefined} language={language} onClose={() => setIsOpenPolicy(false)} />}
        <PwaUpdatePrompt language={language} />
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#141210] text-stone-900 dark:text-stone-100 flex font-sans transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] focus:inline-flex focus:items-center focus:min-h-11 focus:px-4 focus:rounded-xl focus:bg-amber-600 focus:text-white focus:text-sm focus:font-bold focus:shadow-xl"
      >
        {language === 'en' ? 'Skip to main content' : 'Bỏ qua điều hướng, tới nội dung chính'}
      </a>

      <AppSidebar
        countryCount={atlas.totalCountries}
        currentTab={currentTab}
        onSelectTab={selectTab}
        onOpenWorldAtlas={handleOpenWorldAtlas}
        onOpenHandbook={handleOpenHandbook}
        onOpenAcademy={handleOpenAcademy}
        authed={authed}
        user={user}
        isAdmin={hasAdminAccess}
        unreadMessages={unreadMessagesCount}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
        language={language}
      />

      <div className="flex-1 min-w-0 flex flex-col">
      {/* Header + dải nhắc khách ghim chung một khối sticky */}
      <div className="sticky top-0 z-40">
        <Header
          onOpenAssistant={handleOpenAssistant}
          currentTab={currentTab}
          onSelectTab={selectTab}
          user={user}
          authed={authed}
          onOpenAuth={openAccount}
          onOpenLogin={openLogin}
          onOpenRegister={openRegister}
          onOpenSettings={() => openSettings()}
          onOpenCommandPalette={handleOpenCommandPalette}
          onOpenAcademy={handleOpenAcademy}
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
          <DiscoverTabView
            dinnerBudget={dinnerBudget}
            todayKey={todayKey}
            cookingDays={cookingDays}
            cookingStreakDays={cookingStreakDays}
            suggestedRecipes={suggestedRecipes}
            catalogPending={!extendedCatalogReady && !extendedCatalogFailed}
            assumeBasicStaples={assumeBasicStaples}
            onAddMissing={(items) => {
              handleAddAllIngredientsToShopping(items);
              setShoppingSubTab('shopping');
            }}
            language={language}
            authed={authed}
            user={user}
            publicRecipes={publicRecipes}


            pantryItems={pantryItems}
            pantryMatchMap={pantryMatchMap}
            cookFromPantryOnly={cookFromPantryOnly}
            onToggleCookFromPantry={setCookFromPantryOnly}
            onOpenPantry={handleOpenPantryStable}
            effectiveExcludedAllergens={effectiveExcludedAllergens}
            weatherMood={weatherMood}
            onSelectWeatherMood={setWeatherMood}
            onApplyVegetarianMenu={handleApplyVegetarianMenu}
            catalogUnavailable={catalogUnavailable}
            onRetryCatalog={handleRetryCatalog}
            extendedCatalogFailed={extendedCatalogFailed}
            onRetryExtendedCatalog={retryExtendedCatalog}
            hasMorePublished={hasMorePublished}
            loadingMorePublished={loadingMorePublished}
            onLoadMorePublished={handleLoadMorePublished}
            onRemoteSearch={searchRemoteCatalog}
            isRemoteSearching={searchingRemoteCatalog}
            cachedOfflineRecipeIds={cachedOfflineRecipeIds}
            downloadedRecipeIds={downloadedRecipeIds}
            cookedRecipeIds={cookedRecipeIds}

            todayLoggedCalories={todayLoggedIntake.calories}
            todayLoggedCount={todayLoggedIntake.count}
            shoppingCount={shoppingList.length}
            onSelectTab={handleSelectTabStable}
            onOpenCommandPalette={handleOpenCommandPalette}
            onOpenWorldAtlas={handleOpenWorldAtlas}
            onOpenHandbook={handleOpenHandbook}
            onOpenCase={handleOpenCaseStable}
            onOpenOnboarding={handleOpenOnboarding}
            onRequireAuth={requireAuth}
            onToggleFavorite={toggleFavorite}
            onToggleDownload={toggleDownload}
            onSelectRecipe={openRecipeDetail}
            onStartCooking={startCooking}
            onRepairRecipeImage={requestRecipeImageRepair}
            recentRecipeIds={recentRecipeIds}
            onClearRecentRecipes={clearRecentRecipes}
          />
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
                todayDateKey={todayKey}
                plan={suggestedPlan}
                excludedAllergens={effectiveExcludedAllergens}
                recipes={suggestedRecipes}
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
                initialSharedFeast={sharedFeastState}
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
                recipes={suggestedRecipes}
                onApplyMealCombo={handleApplyWeightLossCombo}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                onAddIngredientsToShopping={handleAddAllIngredientsToShopping}
                onSelectTab={handleSelectTabStable}
                onAddXP={handleAddXP}
                mealPlan={suggestedPlan}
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
                guest={user.provider === 'guest'}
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
                recipes={suggestedRecipes}
                pantryMatchMap={pantryMatchMap}
                onSelectRecipe={openRecipeDetail}
                onStartCooking={startCooking}
                suggestedIngredientNames={suggestedIngredientNames}
                initialSubTab={shoppingSubTab}
                kitchenFinance={kitchenFinance}
                onToggleSpend={(id) => setKitchenFinance(prev => toggleSpend(prev, id))}
                onUpdateMonthlyBudget={(budgetVnd) =>
                  setKitchenFinance((prev) => ({ ...prev, monthlyBudgetVnd: budgetVnd }))
                }
                onRecordReceiptSpend={(boughtItems) =>
                  setKitchenFinance((prev) => recordMarketTripSpend(prev, boughtItems))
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
                onToggleLike={(id) => {
                  if (requireAuth('Đăng nhập để thích bài viết cộng đồng.', 'Sign in to like community posts.')) {
                    handleToggleLike(id);
                  }
                }}
                onSelectReaction={(id, reaction) => {
                  if (requireAuth('Đăng nhập để thả cảm xúc cho bài viết.', 'Sign in to react to community posts.')) {
                    handleSelectReaction(id, reaction);
                  }
                }}
                onToggleDownload={toggleDownload}
                onShare={handleSharePost}
                onOpenPost={(r) => openCommunityPost(r, false)}
                onOpenComments={(r) => openCommunityPost(r, true)}
                onPreviewPost={openPreviewPost}
                onHide={(id) => {
                  if (requireAuth('Đăng nhập để ẩn bài viết khỏi bảng tin.', 'Sign in to hide posts from your feed.')) {
                    handleHidePost(id);
                  }
                }}
                onUnhide={handleUnhidePost}
                onReport={(r) => {
                  if (requireAuth('Đăng nhập để gửi báo cáo vi phạm.', 'Sign in to report a post.')) {
                    setReportPost(r);
                  }
                }}
                onOpenAuthor={handleOpenAuthor}
                language={language}
              />
            </div>
          )}

          {/* TAB 5a: FRIENDS-ONLY MESSAGES */}
          {currentTab === 'messages' && (
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
              <MessagesView
                accounts={groupAccounts}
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
                onRevisePost={handleCreateCommunityPost}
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
                kitchenFinance={kitchenFinance}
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
                  customRecipes={customRecipes}
                  submissions={submissions}
                  leaderboard={leaderboard}
                  onApproveSubmission={handleApproveSubmission}
                  onRejectSubmission={handleRejectSubmission}
                  onApproveModerationItem={handleApproveModerationItem}
                  onRejectModerationItem={handleRejectModerationItem}
                  onRefreshModeration={isCloudConfigured ? () => refreshCommunity(true) : undefined}
                  onDeleteRecipe={handleDeleteRecipe}
                  deletableRecipeIds={deletableRecipeIds}
                  postReports={postReports}
                  onResolveReport={handleResolvePostReport}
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
      <AppFooter
        language={language}
        hasAdminAccess={hasAdminAccess}
        onSelectTab={selectTab}
        onOpenPolicy={() => setIsOpenPolicy(true)}
      />
      </div>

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
        {activeRecipeForDetail && (
          <RecipeDetailModal
            key={activeRecipeForDetail.id}
            recipe={activeRecipeForDetail}
            detailLoadFailed={detailLoadErrorIds.has(activeRecipeForDetail.id)}
            onRetryDetailLoad={(r) => {
              void ensureRecipeVietnamese(r).then((loaded) => {
                if (loaded !== r) {
                  setSelectedRecipeForDetail((prev) => (prev?.id === loaded.id ? loaded : prev));
                }
              });
            }}
            excludedAllergens={effectiveExcludedAllergens}
            onClose={() => setSelectedRecipeForDetail(null)}
            isFavorite={user.favoriteRecipeIds.includes(activeRecipeForDetail.id)}
            isDownloaded={downloadedRecipeIds.includes(activeRecipeForDetail.id)}
            isImageCached={cachedOfflineRecipeIds.has(activeRecipeForDetail.id)}
            pantryMatch={pantryMatchMap.get(activeRecipeForDetail.id)}
            hasPantryItems={pantryItems.length > 0}
            onDeductPantry={(items) => {
              if (requireAuth('Đăng nhập để trừ nguyên liệu trong Tủ lạnh ảo.', 'Sign in to deduct ingredients from your Virtual Fridge.')) {
                handleDeductPantry(items);
              }
            }}
            onToggleFavorite={toggleFavorite}
            onToggleDownload={toggleDownload}
            onRepairImage={requestRecipeImageRepair}
            onStartCooking={(r, scaledServings) => {
              setSelectedRecipeForDetail(null);
              startCooking(r, scaledServings);
            }}
            onQuickFinishCook={(r, scaledServings, logCal) => {
              if (requireAuth('Đăng nhập để ghi nhận món đã nấu và chuỗi ngày vào bếp.', 'Sign in to log cooked dishes and kitchen streaks.')) {
                handleQuickFinishCook(r, scaledServings, logCal, false);
              }
            }}
            onForkRecipe={openForkRecipe}
            existingCustomFork={customRecipes.find(
              (r) =>
                r.forkedFromId === activeRecipeForDetail.id &&
                (r.author.email === user.email || r.author.id === user.id)
            )}
            onOpenCustomFork={(fork) => openRecipeDetail(fork)}
            onAddToMealPlan={(r, slot) => {
              if (requireAuth('Đăng nhập để thêm món vào Thực đơn hôm nay.', 'Sign in to add dishes to Today Menu.')) {
                handleAssignDishToTodayMenu(r, slot);
              }
            }}
            allRecipes={suggestedRecipes}
            onSelectRelatedRecipe={(related) => openRecipeDetail(related)}
            onApplyTrioToMealPlan={(trio, meal) => {
              if (!requireAuth('Đăng nhập để áp dụng mâm cơm vào Thực đơn hôm nay.', 'Sign in to apply this meal set to Today Menu.')) return;
              setMealPlan((prev) => ({
                ...prev,
                [meal]: {
                  man: trio.man,
                  canh: trio.canh,
                  xao: trio.xao,
                },
              }));
              notify('cooking', {
                titleVi: meal === 'dinner' ? 'Đã ghép mâm Tối 3 món' : 'Đã ghép mâm Trưa 3 món',
                titleEn: meal === 'dinner' ? '3-dish dinner applied' : '3-dish lunch applied',
                bodyVi: `${trio.man.title}, ${trio.canh.title} và ${trio.xao.title} đã vào Thực đơn hôm nay.`,
                bodyEn: `${trio.man.titleEn || trio.man.title}, ${trio.canh.titleEn || trio.canh.title} and ${trio.xao.titleEn || trio.xao.title} added to today's menu.`,
                tone: 'success',
                action: {
                  labelVi: 'Mở Thực đơn',
                  labelEn: 'Open Menu',
                  onClick: () => {
                    setSelectedRecipeForDetail(null);
                    selectTab('daily-menu');
                  },
                },
              });
            }}
            personalNote={user.recipeNotes?.[activeRecipeForDetail.id] ?? ''}
            onSavePersonalNote={authed ? handleSavePersonalNote : undefined}
            onOpenPhotoVerification={(r) => {
              setSelectedRecipeForDetail(null);
              if (requireAuth('Đăng nhập để gửi ảnh thành phẩm duyệt điểm.', 'Sign in to submit photos for review.')) {
                setRecipeForVerification(r);
              }
            }}
            onAddShoppingItem={(item) => {
              if (requireAuth('Đăng nhập để thêm nguyên liệu vào Danh sách đi chợ.', 'Sign in to add ingredients to Shopping List.')) {
                handleAddShoppingItem(item);
              }
            }}
            onAddAllIngredientsToShopping={(items) => {
              if (requireAuth('Đăng nhập để thêm nguyên liệu vào Danh sách đi chợ.', 'Sign in to add ingredients to Shopping List.')) {
                handleAddAllIngredientsToShopping(items);
              }
            }}
            onAddComment={(recipeId, comment) => {
              if (requireAuth('Đăng nhập để gửi bình luận và chia sẻ ảnh Cooksnap.', 'Sign in to post comments and Cooksnaps.')) {
                handleAddComment(recipeId, comment);
              }
            }}
            currentUser={user}
            healthProfile={user.healthProfile}
            collections={user.recipeCollections ?? []}
            onCreateCollection={(name, initialRecipeId) => {
              if (requireAuth('Đăng nhập để tạo bộ sưu tập công thức.', 'Sign in to create recipe collections.')) {
                handleCreateCollection(name, initialRecipeId);
              }
            }}
            onToggleRecipeInCollection={(colId, recipeId) => {
              if (requireAuth('Đăng nhập để lưu món vào bộ sưu tập.', 'Sign in to save dishes to collections.')) {
                handleToggleRecipeInCollection(colId, recipeId);
              }
            }}
            language={language}
            defaultServings={prefs.defaultServings}
          />
        )}

        {/* 2. Step-by-Step Hands-free Cooking Modal */}
        {activeRecipeForCooking && (
          <CookingModeModal
            recipe={activeRecipeForCooking}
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
            personalNote={user.recipeNotes?.[activeRecipeForCooking.id]}
            pantryMatch={pantryMatchMap.get(activeRecipeForCooking.id)}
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
            submissions={submissions}
            onClose={() => setRecipeForVerification(null)}
            onSubmitted={handleSubmitVerification}
            onViewGamification={() => {
              setRecipeForVerification(null);
              setCurrentTab('challenges');
            }}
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
            personalVault={currentTab === 'my-recipes'}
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
            onOpenKitchenProfile={() => {
              setIsOpenAuth(false);
              setIsOpenOnboarding(true);
            }}
            onOpenNutrition={() => {
              setIsOpenAuth(false);
              selectTab('nutrition');
            }}
            onOpenVault={() => {
              setIsOpenAuth(false);
              selectTab('my-recipes');
            }}
            onOpenChallenges={() => {
              setIsOpenAuth(false);
              selectTab('challenges');
            }}
            onOpenMessages={() => {
              setIsOpenAuth(false);
              selectTab('messages');
            }}
            onOpenDataSettings={() => {
              setIsOpenAuth(false);
              openSettings('data');
            }}
            unreadMessagesCount={unreadMessagesCount}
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
            onDataReset={handleDataReset}
          />
        )}

        {isOpenPolicy && (
          <PrivacyPolicyModal account={authed ? user.id : undefined} language={language} onClose={() => setIsOpenPolicy(false)} />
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

        {/* 7b. World Food Atlas & Culinary Passport */}
        {isOpenWorldAtlas && (
          <WorldFoodAtlasModal
            open={isOpenWorldAtlas}
            onClose={() => setIsOpenWorldAtlas(false)}
            atlas={atlas}
            cookedRecipeIds={cookedRecipeIds}
            language={language}
            onSelectRecipe={(recipe) => {
              setIsOpenWorldAtlas(false);
              setSelectedRecipeForDetail(recipe);
            }}
            onStartCooking={(recipe) => {
              setIsOpenWorldAtlas(false);
              startCooking(recipe);
            }}
          />
        )}

        {isOpenHandbook && (
          <KitchenHandbookModal
            open={isOpenHandbook}
            onClose={() => setIsOpenHandbook(false)}
            onStartTimer={(label, seconds) => handlePinBackgroundTimer(label, seconds)}
            language={language}
          />
        )}

        {isOpenAcademy && (
          <CookingAcademyModal
            open={isOpenAcademy}
            onClose={() => setIsOpenAcademy(false)}
            userId={user?.id}
            recipes={allRecipes}
            language={language}
            onSelectRecipe={(recipe) => openRecipeDetail(recipe)}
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
      <InAppNoticeStack
        notices={notices}
        language={language}
        onDismiss={(id) => setNotices((prev) => prev.filter((item) => item.id !== id))}
      />

      <React.Suspense fallback={null}>
        {isOpenOnboarding && (
          <KitchenOnboardingModal
            open={isOpenOnboarding}
            initialProfile={user.dietaryProfile}
            language={language}
            onComplete={handleCompleteOnboarding}
            onClose={() => setIsOpenOnboarding(false)}
          />
        )}

        {isOpenCommandPalette && (
          <CommandPaletteModal
            countryCount={atlas.totalCountries}
            open={isOpenCommandPalette}
            onClose={() => setIsOpenCommandPalette(false)}
            language={language}
            theme={theme}
            recipes={publicRecipes.length > 0 ? publicRecipes : allRecipes}
            hasAdminAccess={hasAdminAccess}
            onSelectRecipe={openRecipeDetail}
            onSelectTab={handleSelectTabStable}
            onOpenWorldAtlas={handleOpenWorldAtlas}
            onOpenHandbook={handleOpenHandbook}
            onOpenAcademy={handleOpenAcademy}
            onOpenCase={handleOpenCaseStable}
            onOpenOnboarding={handleOpenOnboarding}
            onOpenSettings={() => openSettings()}
            onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            onToggleLanguage={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          />
        )}

        {hasKitchenTimers && (
          <FloatingTimersBar
            language={language}
            onToggleTimer={handleToggleBackgroundTimer}
            onAdjustTimer={handleAdjustBackgroundTimer}
            onResetTimer={handleResetBackgroundTimer}
            onRemoveTimer={handleRemoveBackgroundTimer}
            onAddCustomTimer={(label, minutes) => handlePinBackgroundTimer(label, minutes * 60)}
          />
        )}

        {chatbotOpen !== null && (
          <BepVietChatbot
            prefs={prefs}
            onUpdatePrefs={setPrefs}
            onCookingReminderChange={enabled => setReminders(prev => ({ ...prev, enabled }))}
            key={authed ? user.id : 'guest'}
            account={authed && isCloudConfigured ? user.id : undefined}
            language={language}
            recipes={chatbotRecipes}
            userName={authed ? user.name : undefined}
            storageOwner={authed ? (user.email || user.id) : 'guest'}
            activeRecipe={selectedRecipeForDetail ?? selectedRecipeForCooking}
            pantryItems={pantryItems}
            pantryMatchMap={pantryMatchMap}
            healthProfile={user.healthProfile}
            mealPlan={suggestedPlan}
            dietaryProfile={user.dietaryProfile}
            open={chatbotOpen}
            setOpen={setChatbotOpen}
            onAction={handleChatbotAction}
          />
        )}
      </React.Suspense>

      {/* Nút mở Trợ lý nhẹ: chỉ tải chunk chatbot (~75 KB + foodApi) khi người dùng bấm vào */}
      {chatbotOpen === null && (
        <button
          type="button"
          onClick={handleOpenAssistant}
          aria-label={language === 'en' ? 'Open Bếp Việt Assistant' : 'Mở Trợ lý Bếp Việt'}
          title={language === 'en' ? 'Bếp Việt Assistant' : 'Trợ lý Bếp Việt'}
          className="fixed z-30 right-3 bottom-20 lg:bottom-4 w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600 text-white shadow-xl shadow-amber-950/25 border border-white/25 hidden sm:flex items-center justify-center hover:brightness-110 hover:shadow-2xl transition-[box-shadow,filter] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2"
        >
          <ChefHat className="w-6 h-6" />
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-white dark:bg-stone-900 text-amber-600 dark:text-amber-400 shadow-sm flex items-center justify-center border border-amber-200 dark:border-stone-700"
          >
            <MessageCircle className="w-3 h-3 fill-current" />
          </span>
        </button>
      )}

      <PwaUpdatePrompt language={language} />
    </div>
  );
}
