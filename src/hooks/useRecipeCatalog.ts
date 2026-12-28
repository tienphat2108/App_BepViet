import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Recipe, RecipeComment, SystemUserAccount, VerificationRecord } from '../types';
import { CORE_VIETNAMESE_RECIPES } from '../data/coreRecipes';
import {
  loadCustomRecipes,
  loadDishSyncState,
  loadWorldRecipes,
  hydrateWorldRecipes,
  worldRecipesRaw,
  ROOT_ADMIN_EMAIL,
  ROOT_ADMIN_ID,
  saveCustomRecipes,
  saveDishSyncState,
  saveWorldRecipes,
} from '../services/storage';
import { DAILY_DISH_LIMIT, fetchNewWorldDishes, todayKey, type DishSyncState } from '../services/dishSync';
import { LIVE_WORLD_RECIPE_SOURCES, pollLiveWorldNewRecipes } from '../services/liveRecipeFeed';
import {
  fetchPublishedWorldRecipesPage,
  fetchPublishedWorldRecipesSince,
  isRecipeCatalogConfigured,
  mergePublishedRecipesById,
  mergeWorldCatalog,
  PUBLISHED_PAGE_SIZE,
  type PublishedWorldCursor,
} from '../services/worldCatalog';
import { listCachedOfflineImageUrls, preloadImage } from '../services/offlineDownloads';
import { DISH_PLACEHOLDER_IMAGE, sanitizeExternalDishImageUrl } from '../assets/images';
import { findBestDishImage } from '../services/dishImageResolver';
import { SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { isAdminRole } from '../utils/roles';
import { isNonRecipeCommunityPost, isVisibleInDiscoverCatalog } from '../utils/communityPosts';
import { hasVietnameseRecipeContent, localizeRecipe, recipeNeedsVietnameseTranslation } from '../utils/recipeLocalization';
import { translateRecipeToVietnamese } from '../services/recipeTranslator';

interface UseRecipeCatalogParams {
  language: 'vi' | 'en';
  currentTab: string;
  systemUsers: SystemUserAccount[];
  postComments: Record<string, RecipeComment[]>;
  verificationStore: Record<string, VerificationRecord>;
  offlineCacheVersion: number;
  onNewWorldRecipes?: (added: Recipe[]) => void;
  onRecipeDeleted?: (recipeId: string) => void;
}

const LIVE_POLL_INTERVAL_MS = 15 * 60 * 1000;
const REPAIRED_IMAGES_STORAGE_KEY = 'bepviet_repaired_dish_images_v1';
// The daily batch already fetches TheMealDB Latest.
const RSS_SOURCES = LIVE_WORLD_RECIPE_SOURCES.filter(source => source.kind === 'rss2json');

function loadRepairedDishImages(): Record<string, string> {
  try {
    const raw = localStorage.getItem(REPAIRED_IMAGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (typeof val !== 'string') continue;
      const safe = sanitizeExternalDishImageUrl(val);
      if (safe && safe !== DISH_PLACEHOLDER_IMAGE) out[id] = safe;
    }
    return out;
  } catch {
    return {};
  }
}

function saveRepairedDishImages(map: Record<string, string>): void {
  try {
    localStorage.setItem(REPAIRED_IMAGES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Bỏ qua khi bộ nhớ đầy; các ảnh đã sửa vẫn còn trong phiên hiện tại.
  }
}

export function useRecipeCatalog({
  language,
  currentTab,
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
  const [repairedImages, setRepairedImages] = useState<Record<string, string>>(() => loadRepairedDishImages());

  const catalogRequestRef = useRef(0);
  const lastReviewedAtRef = useRef<string | null>(null);
  const loadingMoreRef = useRef(false);
  const dishSyncInFlightRef = useRef<AbortController | null>(null);
  const lastLivePollRef = useRef(0);
  const worldRecipesRef = useRef(worldRecipes);
  worldRecipesRef.current = worldRecipes;
  const repairInFlightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const repairAttemptedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  const [archiveReady, setArchiveReady] = useState(() => worldRecipesRaw() !== undefined);
  useEffect(() => {
    if (archiveReady) return;
    let active = true;
    void hydrateWorldRecipes().then(() => {
      if (!active) return;
      const saved = loadWorldRecipes();
      setWorldRecipes(prev => mergePublishedRecipesById(saved, prev));
      setArchiveReady(true);
    }).catch(error => console.warn('Failed reading world archive', error));
    return () => { active = false; };
  }, [archiveReady]);

  useEffect(() => {
    if (archiveReady) void saveWorldRecipes(worldRecipes).catch(error => console.warn('Failed saving world recipes', error));
  }, [worldRecipes, archiveReady]);

  useEffect(() => {
    saveRepairedDishImages(repairedImages);
  }, [repairedImages]);

  const updateRecipeImage = useCallback((recipeId: string, rawUrl: string): string | null => {
    const safeUrl = sanitizeExternalDishImageUrl(rawUrl);
    if (!recipeId || !safeUrl || safeUrl === DISH_PLACEHOLDER_IMAGE) return null;
    setRepairedImages((prev) => (prev[recipeId] === safeUrl ? prev : { ...prev, [recipeId]: safeUrl }));
    const patchList = (prev: Recipe[]) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id === recipeId && item.image !== safeUrl) {
          changed = true;
          return { ...item, image: safeUrl };
        }
        return item;
      });
      return changed ? next : prev;
    };
    setWorldRecipes(patchList);
    setCustomRecipes(patchList);
    setPublishedWorldRecipes(patchList);
    return safeUrl;
  }, []);

  const requestRecipeImageRepair = useCallback(
    async (recipe: Recipe, force = false): Promise<string | null> => {
      if (!recipe?.id || !recipe.title) return null;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
      if (!force && repairAttemptedRef.current.has(recipe.id)) return null;
      const existing = repairInFlightRef.current.get(recipe.id);
      if (existing) return existing;

      const task = (async () => {
        const excludeUrls = new Set<string>();
        if (recipe.image && /^https:\/\//i.test(recipe.image)) {
          excludeUrls.add(recipe.image);
        }
        try {
          for (let attempt = 0; attempt < 2; attempt++) {
            const found = await findBestDishImage(recipe.title, { titleEn: recipe.titleEn, excludeUrls });
            if (!found) break;
            if (await preloadImage(found)) return updateRecipeImage(recipe.id, found);
            excludeUrls.add(found);
          }
          repairAttemptedRef.current.add(recipe.id);
          return null;
        } catch {
          repairAttemptedRef.current.add(recipe.id);
          return null;
        } finally {
          repairInFlightRef.current.delete(recipe.id);
        }
      })();

      repairInFlightRef.current.set(recipe.id, task);
      return task;
    },
    [updateRecipeImage]
  );

  // Chuẩn hóa bản Việt hóa cục bộ khi người dùng mở một công thức thế giới (không gọi Google Translate trực tiếp từ trình duyệt).
  const ensureRecipeVietnamese = useCallback(async (recipe: Recipe): Promise<Recipe> => {
    if (!recipe || recipe.isCustom || !recipeNeedsVietnameseTranslation(recipe)) return recipe;
    const translated = await translateRecipeToVietnamese(recipe, { forceStepsFromEn: true });
    // A local translation can clone unchanged content and retrigger the open recipe's effect forever.
    if (translated === recipe || JSON.stringify(translated) === JSON.stringify(recipe)) return recipe;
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

  // Ưu tiên hiển thị các món có sẵn trước khi tải danh mục mở rộng.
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

  // Bình luận, huy hiệu và trạng thái tải xuống không làm thay đổi danh mục gốc.
  // Luôn gộp cả món hằng ngày đã lưu cục bộ khi bật Supabase để món đã đồng bộ không bao giờ biến mất.
  const worldCatalog = useMemo(
    () => (isRecipeCatalogConfigured ? mergePublishedRecipesById(worldRecipes, publishedWorldRecipes) : worldRecipes),
    [worldRecipes, publishedWorldRecipes]
  );
  const localizedRecipes = useMemo(
    () => {
      const imported = worldCatalog.map(localizeRecipe);
      // Keep pending translations in storage so switching to English still shows the original.
      const visible = language === 'vi' ? imported.filter(hasVietnameseRecipeContent) : imported;
      const merged = mergeWorldCatalog(builtInRecipes.map(localizeRecipe), visible, customRecipes);
      if (Object.keys(repairedImages).length === 0) return merged;
      return merged.map((recipe) => {
        const repaired = repairedImages[recipe.id];
        return repaired && repaired !== recipe.image ? { ...recipe, image: repaired } : recipe;
      });
    },
    [builtInRecipes, worldCatalog, customRecipes, language, repairedImages]
  );

  const prevAllRecipesRef = useRef<Recipe[]>([]);
  const allRecipes = useMemo(() => {
    const accountByEmail = new Map(
      systemUsers.map((acc) => [acc.email.trim().toLowerCase(), acc])
    );
    const rootAdminAccount = systemUsers.find(
      (acc) => acc.id === ROOT_ADMIN_ID || acc.email.trim().toLowerCase() === ROOT_ADMIN_EMAIL
    );
    const nextList = localizedRecipes.map((localized) => {
      const email = localized.author?.email?.trim().toLowerCase() ?? '';
      const matchedAccount =
        (email ? accountByEmail.get(email) : undefined) ||
        (localized.author?.id === ROOT_ADMIN_ID ? rootAdminAccount : undefined);
      const isAdminAuthor =
        isAdminRole(matchedAccount?.role) ||
        localized.author?.id === ROOT_ADMIN_ID ||
        email === ROOT_ADMIN_EMAIL;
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
      // Giữ tham chiếu cũ để các bộ nhớ đệm theo công thức vẫn dùng được.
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
    localizedRecipes,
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

  // Loại thông báo và bài đăng không có công thức khỏi danh sách nấu ăn.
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
      for (const recipe of worldRecipesRef.current) existingIds.add(recipe.id);
      const addedItems = incoming.filter((r) => !existingIds.has(r.id)).map(localizeRecipe);
      if (addedItems.length === 0) return 0;
      setWorldRecipes((prev) => {
        const prevIds = new Set(prev.map((r) => r.id));
        const fresh = addedItems.filter((r) => !prevIds.has(r.id));
        return fresh.length > 0 ? [...fresh, ...prev] : prev;
      });
      const visible = language === 'vi' ? addedItems.filter(hasVietnameseRecipeContent) : addedItems;
      if (visible.length) onNewWorldRecipes?.(visible);
      return visible.length;
    },
    [onNewWorldRecipes, language]
  );

  // Đồng bộ đầy đủ từ cả nguồn món mới ra mắt toàn cầu (Live RSS/TheMealDB) và kho GitHub mở.
  const handleSyncDailyDishes = useCallback(async () => {
    if (dishSyncInFlightRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const controller = new AbortController();
    dishSyncInFlightRef.current = controller;
    setSyncingDishes(true);
    try {
      const currentCatalog = allRecipesRef.current;
      const [liveResult, batchResult] = await Promise.allSettled([
        pollLiveWorldNewRecipes(currentCatalog, 3, controller.signal, RSS_SOURCES),
        fetchNewWorldDishes(currentCatalog, DAILY_DISH_LIMIT, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      lastLivePollRef.current = Date.now();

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

      const addedCount = prependWorldRecipes(combined);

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
        lastAddedCount: addedCount,
        ...(combined.length === 0 && batchErr ? { lastError: batchErr } : {}),
      };
      setDishSyncState(nextState);
      saveDishSyncState(nextState);
    } finally {
      if (dishSyncInFlightRef.current === controller) {
        dishSyncInFlightRef.current = null;
        setSyncingDishes(false);
      }
    }
  }, [prependWorldRecipes]);

  // Luồng nền tự động kiểm tra món mới ra mắt trên thế giới và đẩy ngay lên web/app.
  const checkLiveReleases = useCallback(async () => {
    if (isRecipeCatalogConfigured) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (dishSyncInFlightRef.current) return;
    if (Date.now() - lastLivePollRef.current < 120_000) return;

    const controller = new AbortController();
    dishSyncInFlightRef.current = controller;
    try {
      const res = await pollLiveWorldNewRecipes(allRecipesRef.current, 3, controller.signal);
      if (controller.signal.aborted) return;
      lastLivePollRef.current = Date.now();
      if (res.added.length > 0) {
        const addedCount = prependWorldRecipes(res.added);
        const nextState: DishSyncState = {
          lastRunDate: todayKey(),
          lastRunAt: new Date().toISOString(),
          lastStatus: 'success',
          lastAddedCount: addedCount,
        };
        setDishSyncState(nextState);
        saveDishSyncState(nextState);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời, sẽ thử lại ở chu kỳ tiếp theo.
    } finally {
      if (dishSyncInFlightRef.current === controller) dishSyncInFlightRef.current = null;
    }
  }, [prependWorldRecipes]);

  useEffect(() => {
    const stop = () => {
      dishSyncInFlightRef.current?.abort();
      dishSyncInFlightRef.current = null;
      setSyncingDishes(false);
    };
    window.addEventListener('offline', stop);
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('offline', stop);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [currentTab]);

  useEffect(() => {
    if (isRecipeCatalogConfigured || currentTab !== 'discover') return;
    const onWake = () => {
      if ((typeof navigator !== 'undefined' && !navigator.onLine) || document.visibilityState !== 'visible') return;
      if (dishSyncState.lastRunDate !== todayKey()) {
        void handleSyncDailyDishes();
      } else {
        void checkLiveReleases();
      }
    };
    const initialTimer = window.setTimeout(onWake, 2200);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkLiveReleases();
      }
    }, LIVE_POLL_INTERVAL_MS);

    window.addEventListener('online', onWake);
    document.addEventListener('visibilitychange', onWake);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener('online', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [currentTab, checkLiveReleases, handleSyncDailyDishes, dishSyncState.lastRunDate]);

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
      setPublishedWorldRecipes((prev) => mergePublishedRecipesById(prev, firstPage.recipes));
      setPublishedCursor((prev) => prev ?? firstPage.nextCursor);
      setHasMorePublished((prev) => prev || firstPage.hasMore);
      if (
        firstPage.latestReviewedAt &&
        (!lastReviewedAtRef.current || firstPage.latestReviewedAt > lastReviewedAtRef.current)
      ) {
        lastReviewedAtRef.current = firstPage.latestReviewedAt;
      }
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
    updateRecipeImage,
    requestRecipeImageRepair,
  };
}
