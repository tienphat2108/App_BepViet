import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Recipe, RecipeComment, SystemUserAccount, VerificationRecord } from '../types';
import { INITIAL_RECIPES } from '../data/recipes';
import {
  loadCustomRecipes,
  loadDishSyncState,
  loadWorldRecipes,
  ROOT_ADMIN_EMAIL,
  ROOT_ADMIN_ID,
  saveCustomRecipes,
  saveDishSyncState,
  saveWorldRecipes,
} from '../services/storage';
import { DAILY_DISH_LIMIT, fetchNewWorldDishes, todayKey, type DishSyncState } from '../services/dishSync';
import { pollLiveWorldNewRecipes } from '../services/liveRecipeFeed';
import { fetchPublishedWorldRecipes, isRecipeCatalogConfigured, mergeWorldCatalog } from '../services/worldCatalog';
import { hasOfflineRecipeImage } from '../services/offlineDownloads';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { isAdminRole } from '../utils/roles';
import { isNonRecipeCommunityPost, isVisibleInDiscoverCatalog } from '../utils/communityPosts';

interface UseRecipeCatalogParams {
  systemUsers: SystemUserAccount[];
  postComments: Record<string, RecipeComment[]>;
  verificationStore: Record<string, VerificationRecord>;
  offlineCacheVersion: number;
  onNewWorldRecipes?: (added: Recipe[]) => void;
  onRecipeDeleted?: (recipeId: string) => void;
}

const LIVE_POLL_INTERVAL_MS = 15 * 60 * 1000; // 15 phút kiểm tra nguồn món mới thế giới 1 lần

export function useRecipeCatalog({
  systemUsers,
  postComments,
  verificationStore,
  offlineCacheVersion,
  onNewWorldRecipes,
  onRecipeDeleted,
}: UseRecipeCatalogParams) {
  const [customRecipes, setCustomRecipes] = useState<Recipe[]>(() => loadCustomRecipes());
  const [worldRecipes, setWorldRecipes] = useState<Recipe[]>(() => loadWorldRecipes());
  const [dishSyncState, setDishSyncState] = useState<DishSyncState>(() => loadDishSyncState());
  const [syncingDishes, setSyncingDishes] = useState(false);
  const [publishedWorldRecipes, setPublishedWorldRecipes] = useState<Recipe[]>([]);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [cachedOfflineRecipeIds, setCachedOfflineRecipeIds] = useState<Set<string>>(() => new Set());

  const catalogRequestRef = useRef(0);
  const dishSyncInFlightRef = useRef(false);
  const lastLivePollRef = useRef(0);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  useEffect(() => {
    saveWorldRecipes(worldRecipes);
  }, [worldRecipes]);

  const allRecipes = useMemo(() => {
    const accountByEmail = new Map(
      systemUsers.map((acc) => [acc.email.trim().toLowerCase(), acc])
    );
    const rootAdminAccount = systemUsers.find(
      (acc) => acc.id === ROOT_ADMIN_ID || acc.email.trim().toLowerCase() === ROOT_ADMIN_EMAIL
    );
    return mergeWorldCatalog(
      INITIAL_RECIPES,
      isRecipeCatalogConfigured ? publishedWorldRecipes : worldRecipes,
      customRecipes
    ).map((r) => {
      const email = r.author?.email?.trim().toLowerCase() ?? '';
      const matchedAccount =
        (email ? accountByEmail.get(email) : undefined) ||
        (r.author?.id === ROOT_ADMIN_ID ? rootAdminAccount : undefined);
      const isAdminAuthor =
        isAdminRole(matchedAccount?.role) ||
        r.author?.id === ROOT_ADMIN_ID ||
        email === ROOT_ADMIN_EMAIL;
      const syncedAuthor = matchedAccount
        ? {
            ...r.author,
            name: matchedAccount.name || r.author.name,
            avatar: isAdminAuthor ? SYSTEM_LOGO_AVATAR : matchedAccount.avatar || r.author.avatar,
          }
        : isAdminAuthor
          ? { ...r.author, avatar: SYSTEM_LOGO_AVATAR }
          : r.author;
      const record = email ? verificationStore[email] : undefined;
      const verification = record?.status === 'approved' ? record.kind : undefined;
      return {
        ...r,
        isDownloadedOffline: cachedOfflineRecipeIds.has(r.id),
        comments: [...(postComments[r.id] ?? []), ...(r.comments ?? [])],
        author: verification ? { ...syncedAuthor, isVerified: true, verification } : syncedAuthor,
      };
    });
  }, [
    worldRecipes,
    publishedWorldRecipes,
    customRecipes,
    cachedOfflineRecipeIds,
    postComments,
    verificationStore,
    systemUsers,
  ]);

  const allRecipesRef = useRef(allRecipes);
  allRecipesRef.current = allRecipes;

  useEffect(() => {
    let active = true;
    void Promise.all(
      allRecipes.map(async (recipe) => [recipe.id, await hasOfflineRecipeImage(recipe.image)] as const)
    ).then((entries) => {
      if (active) {
        setCachedOfflineRecipeIds(new Set(entries.filter(([, cached]) => cached).map(([id]) => id)));
      }
    });
    return () => {
      active = false;
    };
  }, [worldRecipes, publishedWorldRecipes, customRecipes, offlineCacheVersion]);

  // Danh sách công thức nấu ăn thật (loại trừ bài thông báo Admin & bài đăng kiểu FB của người dùng).
  const catalogRecipes = useMemo(
    () => allRecipes.filter((r) => !isNonRecipeCommunityPost(r)),
    [allRecipes]
  );

  // Mục Khám Phá chỉ hiển thị công thức nấu ăn công khai.
  const publicRecipes = useMemo(
    () => allRecipes.filter((r) => isVisibleInDiscoverCatalog(r)),
    [allRecipes]
  );

  const prependWorldRecipes = useCallback(
    (incoming: Recipe[]) => {
      if (incoming.length === 0) return 0;
      const existingIds = new Set(allRecipesRef.current.map((r) => r.id));
      const addedItems = incoming.filter((r) => !existingIds.has(r.id));
      if (addedItems.length === 0) return 0;
      setWorldRecipes((prev) => {
        const prevIds = new Set(prev.map((r) => r.id));
        const fresh = addedItems.filter((r) => !prevIds.has(r.id));
        return fresh.length > 0 ? [...fresh, ...prev] : prev;
      });
      onNewWorldRecipes?.(addedItems);
      return addedItems.length;
    },
    [onNewWorldRecipes]
  );

  // Đồng bộ đầy đủ từ cả nguồn món mới ra mắt toàn cầu (Live RSS/TheMealDB) và kho GitHub mở.
  const handleSyncDailyDishes = useCallback(async () => {
    if (dishSyncInFlightRef.current) return;
    dishSyncInFlightRef.current = true;
    setSyncingDishes(true);
    try {
      const currentCatalog = allRecipesRef.current;
      const [liveResult, batchResult] = await Promise.allSettled([
        pollLiveWorldNewRecipes(currentCatalog, 3),
        fetchNewWorldDishes(currentCatalog, DAILY_DISH_LIMIT),
      ]);

      const combined: Recipe[] = [];
      const seen = new Set<string>();
      const collect = (list: Recipe[]) => {
        for (const item of list) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          combined.push(item);
        }
      };

      if (liveResult.status === 'fulfilled') collect(liveResult.value.added);
      if (batchResult.status === 'fulfilled') collect(batchResult.value.added);

      prependWorldRecipes(combined);

      const batchErr = batchResult.status === 'fulfilled' ? batchResult.value.error : 'network';
      const nowIso = new Date().toISOString();
      const nextState: DishSyncState = {
        lastRunDate: todayKey(),
        lastRunAt: nowIso,
        lastStatus:
          combined.length > 0
            ? 'success'
            : batchErr && batchErr !== 'no-new-dishes'
              ? 'error'
              : 'up-to-date',
        lastAddedCount: combined.length,
        ...(combined.length === 0 && batchErr ? { lastError: batchErr } : {}),
      };
      setDishSyncState(nextState);
      saveDishSyncState(nextState);
    } finally {
      dishSyncInFlightRef.current = false;
      setSyncingDishes(false);
    }
  }, [prependWorldRecipes]);

  // Luồng nền tự động kiểm tra món mới ra mắt trên thế giới và đẩy ngay lên web/app.
  const checkLiveReleases = useCallback(async () => {
    if (isRecipeCatalogConfigured) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (dishSyncInFlightRef.current) return;
    if (Date.now() - lastLivePollRef.current < 120_000) return;

    lastLivePollRef.current = Date.now();
    try {
      const res = await pollLiveWorldNewRecipes(allRecipesRef.current, 3);
      if (res.added.length > 0) {
        prependWorldRecipes(res.added);
        const nextState: DishSyncState = {
          lastRunDate: todayKey(),
          lastRunAt: new Date().toISOString(),
          lastStatus: 'success',
          lastAddedCount: res.added.length,
        };
        setDishSyncState(nextState);
        saveDishSyncState(nextState);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời, sẽ thử lại ở chu kỳ tiếp theo.
    }
  }, [prependWorldRecipes]);

  useEffect(() => {
    if (isRecipeCatalogConfigured) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const initialTimer = window.setTimeout(() => {
      if (dishSyncState.lastRunDate !== todayKey()) {
        void handleSyncDailyDishes();
      } else {
        void checkLiveReleases();
      }
    }, 2200);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkLiveReleases();
      }
    }, LIVE_POLL_INTERVAL_MS);

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        void checkLiveReleases();
      }
    };
    window.addEventListener('online', onWake);
    document.addEventListener('visibilitychange', onWake);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener('online', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [checkLiveReleases, handleSyncDailyDishes, dishSyncState.lastRunDate]);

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

  const handleDeleteRecipe = useCallback(
    (recipeId: string) => {
      setCustomRecipes((prev) => prev.filter((r) => r.id !== recipeId));
      setWorldRecipes((prev) => prev.filter((r) => r.id !== recipeId));
      onRecipeDeleted?.(recipeId);
    },
    [onRecipeDeleted]
  );

  return {
    customRecipes,
    setCustomRecipes,
    worldRecipes,
    setWorldRecipes,
    allRecipes,
    catalogRecipes,
    publicRecipes,
    dishSyncState,
    syncingDishes,
    catalogUnavailable,
    cachedOfflineRecipeIds,
    handleSyncDailyDishes,
    refreshPublishedRecipes,
    handleDeleteRecipe,
  };
}
