import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Recipe, RecipeComment, SystemUserAccount, VerificationRecord } from '../types';
import { CORE_VIETNAMESE_RECIPES } from '../data/coreRecipes';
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
import {
  fetchPublishedWorldRecipesPage,
  fetchPublishedWorldRecipesSince,
  isRecipeCatalogConfigured,
  mergePublishedRecipesById,
  mergeWorldCatalog,
  PUBLISHED_PAGE_SIZE,
  type PublishedWorldCursor,
} from '../services/worldCatalog';
import { listCachedOfflineImageUrls } from '../services/offlineDownloads';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { isAdminRole } from '../utils/roles';
import { isNonRecipeCommunityPost, isVisibleInDiscoverCatalog } from '../utils/communityPosts';
import { localizeRecipe, recipeNeedsVietnameseTranslation } from '../utils/recipeLocalization';
import { translateRecipesToVietnamese, translateRecipeToVietnamese } from '../services/recipeTranslator';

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
  const [extendedRecipes, setExtendedRecipes] = useState<Recipe[]>([]);
  const [extendedCatalogReady, setExtendedCatalogReady] = useState(false);
  const [dishSyncState, setDishSyncState] = useState<DishSyncState>(() => loadDishSyncState());
  const [syncingDishes, setSyncingDishes] = useState(false);
  const [publishedWorldRecipes, setPublishedWorldRecipes] = useState<Recipe[]>([]);
  const [publishedCursor, setPublishedCursor] = useState<PublishedWorldCursor | null>(null);
  const [hasMorePublished, setHasMorePublished] = useState(false);
  const [loadingMorePublished, setLoadingMorePublished] = useState(false);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [cachedOfflineRecipeIds, setCachedOfflineRecipeIds] = useState<Set<string>>(() => new Set());

  const catalogRequestRef = useRef(0);
  const lastReviewedAtRef = useRef<string | null>(null);
  const loadingMoreRef = useRef(false);
  const dishSyncInFlightRef = useRef(false);
  const lastLivePollRef = useRef(0);
  const translationAttemptedIdsRef = useRef<Set<string>>(new Set());
  const [translationWave, setTranslationWave] = useState(0);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  useEffect(() => {
    saveWorldRecipes(worldRecipes);
  }, [worldRecipes]);

  // Dịch ưu tiên ngay lập tức khi người dùng mở một công thức vẫn còn sót tiếng Anh.
  const ensureRecipeVietnamese = useCallback(async (recipe: Recipe): Promise<Recipe> => {
    if (!recipe || recipe.isCustom || !recipeNeedsVietnameseTranslation(recipe)) return recipe;
    translationAttemptedIdsRef.current.add(recipe.id);
    const translated = await translateRecipeToVietnamese(recipe, { forceStepsFromEn: true });
    if (translated === recipe) return recipe;
    const applyOne = (prev: Recipe[]) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id === translated.id) {
          changed = true;
          return translated;
        }
        return item;
      });
      return changed ? next : prev;
    };
    if (isRecipeCatalogConfigured) {
      setPublishedWorldRecipes(applyOne);
    } else {
      setWorldRecipes(applyOne);
    }
    return translated;
  }, []);

  // Tự động nâng cấp sang tiếng Việt đầy đủ cho mọi món quốc tế / tự đồng bộ còn sót tiếng Anh
  // (bao gồm cả món cũ đã lưu sẵn trong localStorage và món vừa tải về từ máy chủ).
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const targetList = isRecipeCatalogConfigured ? publishedWorldRecipes : worldRecipes;
    const candidates = targetList.filter(
      (r) => !translationAttemptedIdsRef.current.has(r.id) && recipeNeedsVietnameseTranslation(r)
    );
    if (candidates.length === 0) return;

    const batch = candidates.slice(0, 10);
    for (const item of batch) {
      translationAttemptedIdsRef.current.add(item.id);
    }
    const hasMoreWaves = candidates.length > batch.length;

    let cancelled = false;
    void translateRecipesToVietnamese(batch, { forceStepsFromEn: true, concurrency: 3 })
      .then((translatedBatch) => {
        if (cancelled) return;
        const byId = new Map(translatedBatch.map((r) => [r.id, r]));
        const applyUpdate = (prev: Recipe[]) => {
          let changed = false;
          const next = prev.map((item) => {
            const replacement = byId.get(item.id);
            if (replacement && replacement !== item) {
              changed = true;
              return replacement;
            }
            return item;
          });
          return changed ? next : prev;
        };
        if (isRecipeCatalogConfigured) {
          setPublishedWorldRecipes(applyUpdate);
        } else {
          setWorldRecipes(applyUpdate);
        }
        if (hasMoreWaves) {
          window.setTimeout(() => {
            if (!cancelled) setTranslationWave((w) => w + 1);
          }, 150);
        }
      })
      .catch(() => {
        // Mất mạng hoặc lỗi tạm thời: giữ nguyên bản Việt hóa cục bộ, không chặn giao diện.
      });

    return () => {
      cancelled = true;
    };
  }, [worldRecipes, publishedWorldRecipes, translationWave]);

  // Tải trễ kho món mở rộng (~150+ món Việt & quốc tế) ngay sau lần vẽ đầu tiên
  // để giảm mạnh kích thước gói khởi chạy mà không ảnh hưởng trải nghiệm duyệt món.
  useEffect(() => {
    let active = true;
    const load = () => {
      import('../data/extendedRecipes')
        .then((mod) => {
          if (!active) return;
          startTransition(() => {
            setExtendedRecipes(mod.EXTENDED_RECIPES);
            setExtendedCatalogReady(true);
          });
        })
        .catch(() => {
          if (active) setExtendedCatalogReady(true);
        });
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(load, { timeout: 500 });
      return () => {
        active = false;
        w.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(load, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const builtInRecipes = useMemo(
    () => (extendedRecipes.length > 0 ? [...CORE_VIETNAMESE_RECIPES, ...extendedRecipes] : CORE_VIETNAMESE_RECIPES),
    [extendedRecipes]
  );

  const prevAllRecipesRef = useRef<Recipe[]>([]);
  const allRecipes = useMemo(() => {
    const accountByEmail = new Map(
      systemUsers.map((acc) => [acc.email.trim().toLowerCase(), acc])
    );
    const rootAdminAccount = systemUsers.find(
      (acc) => acc.id === ROOT_ADMIN_ID || acc.email.trim().toLowerCase() === ROOT_ADMIN_EMAIL
    );
    const nextList = mergeWorldCatalog(
      builtInRecipes,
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
      const localized = r.isCustom ? r : localizeRecipe(r);
      const nextAuthorName = matchedAccount?.name || localized.author.name;
      const nextAuthorAvatar = isAdminAuthor
        ? SYSTEM_LOGO_AVATAR
        : matchedAccount?.avatar || localized.author.avatar;
      const record = email ? verificationStore[email] : undefined;
      const verification = record?.status === 'approved' ? record.kind : undefined;
      const isDownloadedOffline = cachedOfflineRecipeIds.has(localized.id);
      const extraComments = postComments[localized.id];

      const sameAuthor =
        nextAuthorName === localized.author.name &&
        nextAuthorAvatar === localized.author.avatar &&
        Boolean(localized.author.isVerified) === Boolean(verification) &&
        localized.author.verification === verification;
      const sameOffline = Boolean(localized.isDownloadedOffline) === isDownloadedOffline;
      // Tái sử dụng nguyên tham chiếu món tĩnh khi không có thay đổi để tránh nhân bản 400+ object & phá vỡ WeakMap cache.
      if (sameAuthor && sameOffline && (!extraComments || extraComments.length === 0)) {
        return localized;
      }
      const nextAuthor = sameAuthor
        ? localized.author
        : verification
          ? { ...localized.author, name: nextAuthorName, avatar: nextAuthorAvatar, isVerified: true, verification }
          : { ...localized.author, name: nextAuthorName, avatar: nextAuthorAvatar };
      return {
        ...localized,
        isDownloadedOffline,
        comments:
          extraComments && extraComments.length > 0
            ? [...extraComments, ...(localized.comments ?? [])]
            : localized.comments,
        author: nextAuthor,
      };
    });

    const prev = prevAllRecipesRef.current;
    if (prev.length === nextList.length && prev.every((item, idx) => item === nextList[idx])) {
      return prev;
    }
    prevAllRecipesRef.current = nextList;
    return nextList;
  }, [
    builtInRecipes,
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
    void listCachedOfflineImageUrls().then((cachedUrls) => {
      if (!active) return;
      const nextIds = new Set<string>();
      if (cachedUrls.size > 0) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        for (const recipe of allRecipesRef.current) {
          const img = recipe.image;
          if (!img) continue;
          if (cachedUrls.has(img) || (origin && img.startsWith('/') && cachedUrls.has(origin + img))) {
            nextIds.add(recipe.id);
          }
        }
      }
      setCachedOfflineRecipeIds((prev) => {
        if (prev.size === nextIds.size) {
          let same = true;
          for (const id of nextIds) {
            if (!prev.has(id)) {
              same = false;
              break;
            }
          }
          if (same) return prev;
        }
        return nextIds;
      });
    });
    return () => {
      active = false;
    };
  }, [extendedCatalogReady, worldRecipes, publishedWorldRecipes, customRecipes, offlineCacheVersion]);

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

  const refreshPublishedRecipes = useCallback(async (options?: { incremental?: boolean }) => {
    if (!isRecipeCatalogConfigured) return;
    const request = ++catalogRequestRef.current;
    try {
      const canIncremental = Boolean(options?.incremental && lastReviewedAtRef.current);
      if (canIncremental && lastReviewedAtRef.current) {
        const delta = await fetchPublishedWorldRecipesSince(lastReviewedAtRef.current);
        if (request !== catalogRequestRef.current) return;
        if (delta.latestReviewedAt) {
          lastReviewedAtRef.current = delta.latestReviewedAt;
        }
        if (delta.recipes.length > 0) {
          setPublishedWorldRecipes((prev) => mergePublishedRecipesById(prev, delta.recipes));
        }
        setCatalogUnavailable(false);
        return;
      }

      const firstPage = await fetchPublishedWorldRecipesPage({ pageSize: PUBLISHED_PAGE_SIZE });
      if (request !== catalogRequestRef.current) return;
      setPublishedWorldRecipes(firstPage.recipes);
      setPublishedCursor(firstPage.nextCursor);
      setHasMorePublished(firstPage.hasMore);
      lastReviewedAtRef.current = firstPage.latestReviewedAt;
      setCatalogUnavailable(false);
    } catch (error) {
      if (request === catalogRequestRef.current) setCatalogUnavailable(true);
      throw error;
    }
  }, []);

  const loadMorePublishedRecipes = useCallback(async () => {
    if (!isRecipeCatalogConfigured || !hasMorePublished || !publishedCursor || loadingMoreRef.current) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMorePublished(true);
    try {
      const nextPage = await fetchPublishedWorldRecipesPage({
        pageSize: PUBLISHED_PAGE_SIZE,
        cursor: publishedCursor,
      });
      setPublishedWorldRecipes((prev) => mergePublishedRecipesById(prev, nextPage.recipes));
      setPublishedCursor(nextPage.nextCursor);
      setHasMorePublished(nextPage.hasMore);
      if (
        nextPage.latestReviewedAt &&
        (!lastReviewedAtRef.current || nextPage.latestReviewedAt > lastReviewedAtRef.current)
      ) {
        lastReviewedAtRef.current = nextPage.latestReviewedAt;
      }
      setCatalogUnavailable(false);
    } catch {
      setCatalogUnavailable(true);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMorePublished(false);
    }
  }, [hasMorePublished, publishedCursor]);

  useEffect(() => {
    if (!isRecipeCatalogConfigured) return;
    let lastRefresh = 0;
    let initialized = false;
    const refresh = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine || Date.now() - lastRefresh < 60_000) return;
      lastRefresh = Date.now();
      const incremental = initialized;
      initialized = true;
      void refreshPublishedRecipes({ incremental }).catch(() => {});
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
    handleDeleteRecipe,
    ensureRecipeVietnamese,
  };
}
