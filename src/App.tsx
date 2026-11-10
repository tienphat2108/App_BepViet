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
  InAppNotice
} from './types';
import { INITIAL_RECIPES } from './data/recipes';
import { INITIAL_BADGES, INITIAL_CHALLENGES, INITIAL_LEADERBOARD } from './data/gamification';
import { 
  loadUser, 
  saveUser, 
  loadSystemUsers,
  saveSystemUsers,
  loadCustomRecipes, 
  saveCustomRecipes, 
  loadShoppingList, 
  saveShoppingList, 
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
  saveWorldRecipes
} from './services/storage';
import { isRecipeCatalogConfigured, fetchPublishedWorldRecipes, mergeWorldCatalog } from './services/worldCatalog';
import { getTranslation } from './utils/i18n';
import { loadPreferences, savePreferences, applyPreferences, prefersReducedMotion } from './services/preferences';
import { setSoundEnabled, playSound } from './services/sound';
import { configureNotifications, subscribeNotices, notify } from './services/notifications';
import { useScrollReveal } from './hooks/useScrollReveal';

// Components needed for the first paint stay static; everything behind a tab
// or a modal is code-split so the entry chunk only carries the catalogue.
import { Header } from './components/Header';
import { RecipeCard } from './components/RecipeCard';
import { SmartSearch } from './components/SmartSearch';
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
const CreateRecipeModal = React.lazy(() =>
  import('./components/CreateRecipeModal').then((m) => ({ default: m.CreateRecipeModal }))
);
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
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

export default function App() {
  // Persistence state
  const [user, setUser] = useState<User>(() => loadUser());
  const [systemUsers, setSystemUsers] = useState<SystemUserAccount[]>(() => loadSystemUsers());
  const [customRecipes, setCustomRecipes] = useState<Recipe[]>(() => loadCustomRecipes());
  const [worldRecipes, setWorldRecipes] = useState<Recipe[]>(() => loadWorldRecipes());
  const [publishedWorldRecipes, setPublishedWorldRecipes] = useState<Recipe[]>([]);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const catalogRequestRef = useRef(0);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() => loadShoppingList());
  const [reminders, setReminders] = useState<ReminderSettings>(() => loadReminders());
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [notices, setNotices] = useState<InAppNotice[]>([]);

  // Offline downloaded recipe IDs
  const [downloadedRecipeIds, setDownloadedRecipeIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('bepviet_downloaded_recipes');
      return saved ? JSON.parse(saved) : ['thit-kho-tau', 'canh-chua-ca-loc', 'spaghetti-bolognese-italy'];
    } catch {
      return ['thit-kho-tau', 'canh-chua-ca-loc', 'spaghetti-bolognese-italy'];
    }
  });

  // Role permissions
  const isSuperAdmin = user.role === 'super_admin';
  const isAdminSmall = user.role === 'admin';
  const hasAdminAccess = isSuperAdmin || isAdminSmall;

  // Merge built-in and user-created recipes with offline status
  const allRecipes = useMemo(() => {
    return mergeWorldCatalog(INITIAL_RECIPES, isRecipeCatalogConfigured ? publishedWorldRecipes : worldRecipes, customRecipes).map((r) => ({
      ...r,
      isDownloadedOffline: downloadedRecipeIds.includes(r.id),
    }));
  }, [worldRecipes, publishedWorldRecipes, customRecipes, downloadedRecipeIds]);

  // Public catalog recipes (hiding recipes flagged as private)
  const publicRecipes = useMemo(() => {
    return allRecipes.filter((r) => !r.isPrivate);
  }, [allRecipes]);

  const [mealPlan, setMealPlan] = useState<DailyMealPlan>(() => loadDailyMealPlan(INITIAL_RECIPES));
  const [filteredRecipes, setFilteredRecipes] = useState<Recipe[]>(publicRecipes);

  // Gamification state
  const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES);
  const [badges, setBadges] = useState<Badge[]>(INITIAL_BADGES);
  const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>(INITIAL_LEADERBOARD);
  const [submissions, setSubmissions] = useState<DishVerificationSubmission[]>(() => loadSubmissions());

  // Tab & Modal navigation
  const [currentTab, setCurrentTab] = useState<string>('discover');
  const [selectedRecipeForDetail, setSelectedRecipeForDetail] = useState<Recipe | null>(null);
  const [selectedRecipeForCooking, setSelectedRecipeForCooking] = useState<Recipe | null>(null);
  const [recipeForVerification, setRecipeForVerification] = useState<Recipe | null>(null);
  const [isOpenCreateRecipe, setIsOpenCreateRecipe] = useState(false);
  const [isOpenAuth, setIsOpenAuth] = useState(false);
  const [isOpenSettings, setIsOpenSettings] = useState(false);
  const [isOpenPolicy, setIsOpenPolicy] = useState(false);
  const [authIntent, setAuthIntent] = useState<'default' | 'recovery'>('default');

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
      setIsOpenAuth(true);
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

  // Save changes
  useEffect(() => {
    saveUser(user);
  }, [user]);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  useEffect(() => {
    saveWorldRecipes(worldRecipes);
  }, [worldRecipes]);

  useEffect(() => {
    saveShoppingList(shoppingList);
  }, [shoppingList]);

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
      timers.push(window.setTimeout(() => {
        setNotices((prev) => prev.filter((item) => item.id !== notice.id));
      }, 6500));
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

  // Progress of the signed-in profile lives on its system account record,
  // so logging back in restores the same numbers without any manual export.
  useEffect(() => {
    setSystemUsers((prev) => {
      const idx = prev.findIndex(
        (u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase()
      );
      if (idx === -1) return prev;
      const account = prev[idx];
      if (account.xpPoints === user.xpPoints && account.dishesCooked === user.dishesCookedCount) {
        return prev;
      }
      const updated = [...prev];
      updated[idx] = {
        ...account,
        xpPoints: user.xpPoints,
        dishesCooked: user.dishesCookedCount,
      };
      return updated;
    });
  }, [user.id, user.email, user.xpPoints, user.dishesCookedCount]);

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

    const target = systemUsers.find((u) => u.id === userId);
    if (!target) return;

    // Safety: Cannot delete current logged-in user
    if (target.email.toLowerCase() === user.email.toLowerCase() || target.id === user.id) {
      return;
    }

    setSystemUsers((prev) => prev.filter((u) => u.id !== userId));
  };

  // Safe hash navigation for #admin
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#admin') {
        if (hasAdminAccess) {
          setCurrentTab('admin');
        } else {
          setIsOpenAuth(true);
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

  // When a dish photo is verified and approved by the evaluation engine
  const handleApprovedVerification = (submission: DishVerificationSubmission) => {
    setSubmissions((prev) => [submission, ...prev]);

    const addedXP = submission.xpAwarded;
    const newXP = user.xpPoints + addedXP;
    const newDishesCount = user.dishesCookedCount + 1;
    const newStreak = user.streakDays + 1;
    const newLevel = Math.floor(newXP / 500) + 1;

    // 1. Update user profile
    setUser((prev) => ({
      ...prev,
      xpPoints: newXP,
      dishesCookedCount: newDishesCount,
      streakDays: newStreak,
      level: newLevel,
    }));

    // 2. Update leaderboard with new XP and re-rank all competitors
    setLeaderboard((prev) => {
      const updated = prev.map((item) => {
        if (item.isCurrentUser || item.name.includes('Bạn')) {
          return {
            ...item,
            xp: newXP,
            dishesCooked: newDishesCount,
            streakDays: newStreak,
          };
        }
        return item;
      });
      // Sort descending by XP
      updated.sort((a, b) => b.xp - a.xp);
      // Re-assign ranks 1..N
      return updated.map((item, index) => ({
        ...item,
        rank: index + 1,
      }));
    });

    // 3. Advance active cooking challenges
    setChallenges((prev) =>
      prev.map((ch) => {
        if (!ch.isCompleted && ch.currentCount < ch.targetCount) {
          const nextCount = ch.currentCount + 1;
          return {
            ...ch,
            currentCount: nextCount,
            isCompleted: nextCount >= ch.targetCount,
          };
        }
        return ch;
      })
    );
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
          const nextPrivate = !r.isPrivate;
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
    setShoppingList((prev) => [item, ...prev]);
  };

  const handleAddAllIngredientsToShopping = (items: ShoppingItem[]) => {
    setShoppingList((prev) => [...items, ...prev]);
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

  const handleToggleDownloadOffline = (recipeOrId: Recipe | string) => {
    const targetId = typeof recipeOrId === 'string' ? recipeOrId : recipeOrId.id;
    setDownloadedRecipeIds((prev) => {
      const exists = prev.includes(targetId);
      const updated = exists ? prev.filter((id) => id !== targetId) : [...prev, targetId];
      try {
        localStorage.setItem('bepviet_downloaded_recipes', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to store downloaded recipes', err);
      }
      return updated;
    });
  };

  // Leaving the console is navigation only: the role comes from the signed-in
  // account, so demoting it here would remove every entry point back to Admin.
  const handleExitAdminView = () => {
    setCurrentTab('discover');
  };

  const handleApproveSubmission = (submissionId: string, score: number, xp: number, feedback: string) => {
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId
          ? { ...sub, status: 'approved', score, xpAwarded: xp, chefFeedback: feedback }
          : sub
      )
    );
    const sub = submissions.find((s) => s.id === submissionId);
    if (sub) {
      handleAddXP(xp, 'Ảnh nấu ăn được Quản Trị Viên phê duyệt');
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

  const handleAddComment = (recipeId: string, comment: any) => {
    // If it's a built-in or custom recipe, update comment list
    setCustomRecipes((prev) =>
      prev.map((r) =>
        r.id === recipeId ? { ...r, comments: [comment, ...r.comments] } : r
      )
    );
    if (selectedRecipeForDetail?.id === recipeId) {
      setSelectedRecipeForDetail((prev) =>
        prev ? { ...prev, comments: [comment, ...prev.comments] } : null
      );
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors lg:pb-0 pb-20">
      {/* Top Bar Header */}
      <Header
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        user={user}
        onOpenAuth={() => setIsOpenAuth(true)}
        onOpenSettings={() => setIsOpenSettings(true)}
        onOpenCreateRecipe={() => setIsOpenCreateRecipe(true)}
        isAdmin={hasAdminAccess}
        isOffline={isOffline}
        language={language}
        onToggleLanguage={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      />

      {/* Main Container Content */}
      <main className="flex-1 max-w-7xl 2xl:max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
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
                      onClick={() => setCurrentTab('daily-menu')}
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center gap-2"
                    >
                      <span>{t.dailyMenuTitle}</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('my-recipes')}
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
                    isDownloaded={downloadedRecipeIds.includes(recipe.id)}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleDownload={handleToggleDownloadOffline}
                    onSelectRecipe={setSelectedRecipeForDetail}
                    onStartCooking={setSelectedRecipeForCooking}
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
                customRecipes={customRecipes}
                allRecipes={allRecipes}
                downloadedRecipeIds={downloadedRecipeIds}
                favoriteRecipeIds={user.favoriteRecipeIds}
                onOpenCreateRecipe={() => setIsOpenCreateRecipe(true)}
                onTogglePrivacy={handleToggleRecipePrivacy}
                onDeleteRecipe={handleDeleteCustomRecipe}
                onToggleFavorite={handleToggleFavorite}
                onToggleDownload={handleToggleDownloadOffline}
                onSelectRecipe={setSelectedRecipeForDetail}
                onStartCooking={setSelectedRecipeForCooking}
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
                onSelectRecipe={setSelectedRecipeForDetail}
                onStartCooking={setSelectedRecipeForCooking}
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
                onSelectRecipe={setSelectedRecipeForDetail}
                onStartCooking={setSelectedRecipeForCooking}
                onAddIngredientsToShopping={handleAddAllIngredientsToShopping}
                onAddXP={handleAddXP}
                language={language}
                portionPreset={prefs.portionPreset}
                calorieWarnPercent={prefs.calorieWarnPercent}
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
                onOpenCreateRecipe={() => setIsOpenCreateRecipe(true)}
                onSelectRecipe={setSelectedRecipeForDetail}
                onStartCooking={setSelectedRecipeForCooking}
                onToggleFavorite={handleToggleFavorite}
                language={language}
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
                  onOpenCreateRecipe={() => setIsOpenCreateRecipe(true)}
                  onSelectRecipeForDetail={setSelectedRecipeForDetail}
                  onRewardUserXP={handleRewardUserXP}
                  onExitAdmin={handleExitAdminView}
                  language={language}
                  onPublishedWorldDishes={refreshPublishedRecipes}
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
                    onClick={() => setIsOpenAuth(true)}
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

      {/* Footer */}
      <footer className="mt-16 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 py-8 text-xs text-stone-500 dark:text-stone-400">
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
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>
            <button
              onClick={() => {
                if (hasAdminAccess) {
                  setCurrentTab('admin');
                } else {
                  setIsOpenAuth(true);
                }
              }}
              className="text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors font-medium"
              title="Bảng Quản Trị Hệ Thống"
            >
              {isSuperAdmin ? 'Super Admin' : isAdminSmall ? 'Admin Nhỏ' : (language === 'vi' ? 'Quản Trị' : 'Admin Portal')}
            </button>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      <React.Suspense fallback={<ModalFallback />}>
        {/* 1. Recipe Detail & Video Modal */}
        {selectedRecipeForDetail && (
          <RecipeDetailModal
            recipe={selectedRecipeForDetail}
            onClose={() => setSelectedRecipeForDetail(null)}
            isFavorite={user.favoriteRecipeIds.includes(selectedRecipeForDetail.id)}
            isDownloaded={downloadedRecipeIds.includes(selectedRecipeForDetail.id)}
            onToggleFavorite={handleToggleFavorite}
            onToggleDownload={handleToggleDownloadOffline}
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
            onApproved={handleApprovedVerification}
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

        {/* 5. Auth & User Profile Modal */}
        {isOpenAuth && (
          <AuthModal
            user={user}
            onClose={() => {
              setIsOpenAuth(false);
              setAuthIntent('default');
            }}
            onUpdateUser={setUser}
            onNavigateToAdmin={() => setCurrentTab('admin')}
            language={language}
            onOpenPrivacy={() => setIsOpenPolicy(true)}
            initialRecovery={authIntent === 'recovery'}
            onRecoveryHandled={() => setAuthIntent('default')}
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
            onMarkDownloaded={(ids) => {
              setDownloadedRecipeIds((prev) => {
                const merged = Array.from(new Set([...prev, ...ids]));
                try {
                  localStorage.setItem('bepviet_downloaded_recipes', JSON.stringify(merged));
                } catch (error) {
                  console.error('Failed to store downloaded recipes', error);
                }
                return merged;
              });
            }}
            onOpenAuth={() => {
              setIsOpenSettings(false);
              setIsOpenAuth(true);
            }}
            onOpenPrivacy={() => setIsOpenPolicy(true)}
          />
        )}

        {isOpenPolicy && (
          <PrivacyPolicyModal language={language} onClose={() => setIsOpenPolicy(false)} />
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
    </div>
  );
}
