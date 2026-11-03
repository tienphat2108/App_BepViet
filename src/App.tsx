/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  UtensilsCrossed, 
  ChefHat, 
  Flame, 
  ShoppingCart, 
  BookOpen, 
  Heart, 
  Compass, 
  ArrowRight,
  TrendingUp,
  Award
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
  WeightLossMealCombo,
  SystemUserAccount,
  UserRole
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
  SyncDataBundle
} from './services/storage';
import { getTranslation } from './utils/i18n';

// Components
import { Header } from './components/Header';
import { RecipeCard } from './components/RecipeCard';
import { SmartSearch } from './components/SmartSearch';
import { DailyMenuPlanner } from './components/DailyMenuPlanner';
import { HealthCalculator } from './components/HealthCalculator';
import { ShoppingListView } from './components/ShoppingListView';
import { CookingModeModal } from './components/CookingModeModal';
import { RecipeDetailModal } from './components/RecipeDetailModal';
import { GamificationView } from './components/GamificationView';
import { CommunityFeed } from './components/CommunityFeed';
import { CreateRecipeModal } from './components/CreateRecipeModal';
import { AuthModal } from './components/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { PhotoVerificationModal } from './components/PhotoVerificationModal';
import { AdminDashboard } from './components/AdminDashboard';
import { MyRecipeVault } from './components/MyRecipeVault';

export default function App() {
  // Persistence state
  const [user, setUser] = useState<User>(() => loadUser());
  const [systemUsers, setSystemUsers] = useState<SystemUserAccount[]>(() => loadSystemUsers());
  const [customRecipes, setCustomRecipes] = useState<Recipe[]>(() => loadCustomRecipes());
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() => loadShoppingList());
  const [reminders, setReminders] = useState<ReminderSettings>(() => loadReminders());
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());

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
    return [...INITIAL_RECIPES, ...customRecipes].map((r) => ({
      ...r,
      isDownloadedOffline: downloadedRecipeIds.includes(r.id),
    }));
  }, [customRecipes, downloadedRecipeIds]);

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

  // Theme synchronization with html root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Save changes
  useEffect(() => {
    saveUser(user);
  }, [user]);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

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

  useEffect(() => {
    saveSubmissions(submissions);
  }, [submissions]);

  // Periodic Reminder Checker
  useEffect(() => {
    if (!reminders.enabled) return;
    const interval = setInterval(() => {
      const now = new Date();
      const currentHoursMin = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      if (
        currentHoursMin === reminders.breakfastTime ||
        currentHoursMin === reminders.lunchTime ||
        currentHoursMin === reminders.dinnerTime
      ) {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Bếp Việt: Đã đến giờ nấu cơm!', {
            body: 'Bật ứng dụng xem thực đơn hôm nay và cùng chuẩn bị mâm cơm gia đình nhé!',
          });
        }
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [reminders]);

  useEffect(() => {
    saveSystemUsers(systemUsers);
  }, [systemUsers]);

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
    confetti({
      particleCount: 80,
      spread: 60,
      origin: { y: 0.6 },
    });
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

  const handleApplyWeightLossCombo = (combo: WeightLossMealCombo) => {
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

  const handleAdminLogout = () => {
    setUser((prev) => ({
      ...prev,
      role: 'user',
    }));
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
    setFilteredRecipes((prev) => prev.filter((r) => r.id !== recipeId));
  };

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

  const handleApplySyncedData = (bundle: SyncDataBundle) => {
    setUser(bundle.user);
    setCustomRecipes(bundle.customRecipes || []);
    setShoppingList(bundle.shoppingList || []);
    if (bundle.reminders) setReminders(bundle.reminders);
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
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors">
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
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* TAB 1: DISCOVER & RECIPE CATALOG */}
        {currentTab === 'discover' && (
          <div className="space-y-8 animate-in fade-in duration-300">
            {/* Visual Editorial Hero */}
            <div className="relative rounded-3xl overflow-hidden bg-stone-900 shadow-xl border border-stone-800">
              <div className="relative aspect-[16/9] sm:aspect-[21/9] md:aspect-[24/9] w-full">
                <img
                  src="/src/assets/images/hero_vietnamese_feast_1791725993566.jpg"
                  alt="Mâm cơm gia đình Việt Nam"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-80"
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
                      <Sparkles className="w-4 h-4" />
                      <span>{t.dailyMenuTitle}</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('my-recipes')}
                      className="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-md transition-all border border-white/20 flex items-center gap-2"
                    >
                      <BookOpen className="w-4 h-4 text-amber-300" />
                      <span>{language === 'vi' ? 'Sổ Tay Công Thức' : 'My Recipes'}</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('nutrition')}
                      className="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-md transition-all border border-white/20 flex items-center gap-2"
                    >
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                      <span>{t.navNutrition}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Smart Search & Fridge Ingredients Engine (Public recipes only) */}
            <SmartSearch
              recipes={publicRecipes}
              onFilteredResults={setFilteredRecipes}
              language={language}
            />

            {/* Recipe Grid */}
            {filteredRecipes.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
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

        {/* TAB: SỔ TAY CÔNG THỨC CÁ NHÂN (Lưu giữ công thức cá nhân, cho phép chọn Công khai hoặc Riêng tư) */}
        {currentTab === 'my-recipes' && (
          <div className="animate-in fade-in duration-300">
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
          <div className="animate-in fade-in duration-300">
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
          <div className="animate-in fade-in duration-300">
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
            />
          </div>
        )}

        {/* TAB 4: SHOPPING LIST */}
        {currentTab === 'shopping' && (
          <div className="animate-in fade-in duration-300">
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
          <div className="animate-in fade-in duration-300">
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
          <div className="animate-in fade-in duration-300">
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
          <div className="animate-in fade-in duration-300">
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
                onExitAdmin={handleAdminLogout}
                language={language}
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
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 py-8 text-xs text-stone-500 dark:text-stone-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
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
          onClose={() => setIsOpenAuth(false)}
          onUpdateUser={setUser}
          onNavigateToAdmin={() => setCurrentTab('admin')}
          language={language}
        />
      )}

      {/* 6. Settings, Reminders & Sync Modal */}
      {isOpenSettings && (
        <SettingsModal
          onClose={() => setIsOpenSettings(false)}
          reminders={reminders}
          onUpdateReminders={setReminders}
          language={language}
          onUpdateLanguage={setLanguage}
          theme={theme}
          onUpdateTheme={setTheme}
          user={user}
          customRecipes={customRecipes}
          shoppingList={shoppingList}
          onApplySyncedData={handleApplySyncedData}
        />
      )}
    </div>
  );
}
