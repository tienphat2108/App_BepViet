import { isPublicPost } from '../utils/communityPosts';
import { useCallback, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { PostReport, ReactionType, Recipe, RecipeComment, SharedPost, User } from '../types';
import { COOKSNAP_REWARD_XP, isRewardableCooksnap } from '../utils/collections';

/** Cập nhật cảm xúc (Thích, Yêu thích, Haha, Wow, Khóc, Tức giận, Ngôi sao) đồng bộ với likedRecipeIds. */
export function applyPostReaction(
  user: User,
  recipeId: string,
  reaction: ReactionType | null
): User {
  const prevReactions = { ...(user.postReactions ?? {}) };
  const prevLiked = user.likedRecipeIds ?? [];

  if (!reaction) {
    delete prevReactions[recipeId];
    return {
      ...user,
      postReactions: prevReactions,
      likedRecipeIds: prevLiked.filter((id) => id !== recipeId),
    };
  }

  prevReactions[recipeId] = reaction;
  const nextLiked = prevLiked.includes(recipeId) ? prevLiked : [...prevLiked, recipeId];
  return {
    ...user,
    postReactions: prevReactions,
    likedRecipeIds: nextLiked,
  };
}

/** Chia sẻ bài viết về Trang Cá Nhân: mỗi bài chỉ được chia sẻ tối đa 1 lần, chọn Công khai hoặc Riêng tư. */
export function applySharePostOnce(
  user: User,
  recipeId: string,
  visibility: 'public' | 'private',
  note?: string
): { user: User; added: boolean; shared: SharedPost } {
  const existing = (user.sharedPosts ?? []).find((p) => p.recipeId === recipeId);
  if (existing) {
    return { user, added: false, shared: existing };
  }
  const shared: SharedPost = {
    id: `share-${Date.now()}`,
    recipeId,
    sharedAt: new Date().toISOString(),
    visibility,
    ...(note ? { note } : {}),
  };
  return {
    user: {
      ...user,
      sharedPosts: [shared, ...(user.sharedPosts ?? [])],
    },
    added: true,
    shared,
  };
}

export function updateSharedPostVisibility(
  user: User,
  sharedId: string,
  visibility: 'public' | 'private'
): User {
  return {
    ...user,
    sharedPosts: (user.sharedPosts ?? []).map((p) =>
      p.id === sharedId ? { ...p, visibility } : p
    ),
  };
}

/** Xóa sạch mọi tham chiếu (ẩn, thích, cảm xúc, yêu thích, chia sẻ, công thức tự tạo) khi bài viết bị xóa khỏi hệ thống. */
export function pruneDeletedRecipeFromUser(user: User, recipeId: string): User {
  const hasHidden = (user.hiddenPostIds ?? []).includes(recipeId);
  const hasLiked = (user.likedRecipeIds ?? []).includes(recipeId);
  const hasFav = user.favoriteRecipeIds.includes(recipeId);
  const hasShared = (user.sharedPosts ?? []).some((s) => s.recipeId === recipeId);
  const hasCreated = user.createdRecipeIds.includes(recipeId);
  const hasReaction = Boolean(user.postReactions && recipeId in user.postReactions);

  if (!hasHidden && !hasLiked && !hasFav && !hasShared && !hasCreated && !hasReaction) {
    return user;
  }

  const nextReactions = user.postReactions ? { ...user.postReactions } : undefined;
  if (nextReactions) delete nextReactions[recipeId];

  return {
    ...user,
    hiddenPostIds: (user.hiddenPostIds ?? []).filter((id) => id !== recipeId),
    likedRecipeIds: (user.likedRecipeIds ?? []).filter((id) => id !== recipeId),
    favoriteRecipeIds: user.favoriteRecipeIds.filter((id) => id !== recipeId),
    sharedPosts: (user.sharedPosts ?? []).filter((s) => s.recipeId !== recipeId),
    createdRecipeIds: user.createdRecipeIds.filter((id) => id !== recipeId),
    postReactions: nextReactions,
  };
}

import { isRecipeCatalogConfigured } from '../services/worldCatalog';

/** Tự động loại bỏ các mã bài viết ẩn không còn tồn tại trong danh sách công thức hiện hành. */
export function pruneMissingHiddenPostIds(
  user: User,
  existingRecipeIds: Set<string>,
  preserveUnloadedRemote = isRecipeCatalogConfigured,
): User {
  const hidden = user.hiddenPostIds ?? [];
  if (hidden.length === 0) return user;
  const alive = hidden.filter((id) => isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote));
  if (alive.length === hidden.length) return user;
  return {
    ...user,
    hiddenPostIds: alive,
  };
}

const REMOTE_PUBLISHED_ID_RE = /^(?:world-|mealdb-|published-)/i;

function isRecipeAlive(
  id: string,
  existingRecipeIds: Set<string>,
  preserveUnloadedRemote = isRecipeCatalogConfigured,
): boolean {
  return existingRecipeIds.has(id) || (preserveUnloadedRemote && REMOTE_PUBLISHED_ID_RE.test(id));
}

/**
 * Tự động dọn sạch mọi tham chiếu bài viết đã bị xóa (bài chia sẻ, bài ẩn, thích, cảm xúc, yêu thích, công thức đã tạo)
 * để bộ đếm trên Trang Cá Nhân và Cộng Đồng luôn khớp thực tế (về 0 ngay khi không còn bài).
 */
export function pruneMissingRecipeReferences(
  user: User,
  existingRecipeIds: Set<string>,
  preserveUnloadedRemote = isRecipeCatalogConfigured,
): User {
  const prevHidden = user.hiddenPostIds ?? [];
  const prevShared = user.sharedPosts ?? [];
  const prevLiked = user.likedRecipeIds ?? [];
  const prevFav = user.favoriteRecipeIds;
  const prevCreated = user.createdRecipeIds;
  const prevReactions = user.postReactions;

  const nextHidden = prevHidden.filter((id) => isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote));
  const nextShared = prevShared.filter((s) => isRecipeAlive(s.recipeId, existingRecipeIds, preserveUnloadedRemote));
  const nextLiked = prevLiked.filter((id) => isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote));
  const nextFav = prevFav.filter((id) => isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote));
  const nextCreated = prevCreated.filter((id) => isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote));

  let reactionsChanged = false;
  let nextReactions = prevReactions;
  if (prevReactions) {
    const keys = Object.keys(prevReactions);
    if (keys.some((id) => !isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote))) {
      reactionsChanged = true;
      nextReactions = {};
      for (const id of keys) {
        if (isRecipeAlive(id, existingRecipeIds, preserveUnloadedRemote)) {
          nextReactions[id] = prevReactions[id];
        }
      }
    }
  }

  const changed =
    nextHidden.length !== prevHidden.length ||
    nextShared.length !== prevShared.length ||
    nextLiked.length !== prevLiked.length ||
    nextFav.length !== prevFav.length ||
    nextCreated.length !== prevCreated.length ||
    reactionsChanged;

  if (!changed) return user;

  return {
    ...user,
    hiddenPostIds: nextHidden,
    sharedPosts: nextShared,
    likedRecipeIds: nextLiked,
    favoriteRecipeIds: nextFav,
    createdRecipeIds: nextCreated,
    postReactions: nextReactions,
  };
}

interface UseSocialActionsParams {
  user: User;
  setUser: Dispatch<SetStateAction<User>>;
  allRecipes: Recipe[];
  catalogReady?: boolean;
  setPostComments: Dispatch<SetStateAction<Record<string, RecipeComment[]>>>;
  setPostReports: Dispatch<SetStateAction<PostReport[]>>;
  selectedRecipeForDetail: Recipe | null;
  setSelectedRecipeForDetail: Dispatch<SetStateAction<Recipe | null>>;
  communityPost: Recipe | null;
  setCommunityPost: Dispatch<SetStateAction<Recipe | null>>;
  onAddXP: (amount: number, reason?: string) => void;
  notify: (
    category: 'cooking' | 'water' | 'community' | 'news',
    payload: {
      titleVi: string;
      titleEn: string;
      bodyVi: string;
      bodyEn: string;
      tone: 'info' | 'success' | 'warning';
      action?: { labelVi: string; labelEn: string; onClick: () => void };
    },
    always?: boolean
  ) => void;
}

export function useSocialActions({
  user,
  setUser,
  allRecipes,
  catalogReady = true,
  setPostComments,
  setPostReports,
  selectedRecipeForDetail,
  setSelectedRecipeForDetail,
  communityPost,
  setCommunityPost,
  onAddXP,
  notify,
}: UseSocialActionsParams) {
  // Khi bất kỳ bài viết nào bị xóa khỏi danh sách (bài ẩn, bài chia sẻ, thích, yêu thích...), tự động dọn sạch ngay lập tức.
  // Chờ kho món mở rộng nạp xong rồi mới dọn để tránh xóa nhầm món yêu thích/chia sẻ đang tải nền.
  useEffect(() => {
    if (!catalogReady) return;
    const aliveIds = new Set(allRecipes.map((r) => r.id));
    setUser((prev) => pruneMissingRecipeReferences(prev, aliveIds));
  }, [allRecipes, catalogReady, setUser]);

  const handleSelectReaction = useCallback(
    (recipeId: string, reaction: ReactionType | null) => {
      setUser((prev) => applyPostReaction(prev, recipeId, reaction));
    },
    [setUser]
  );

  const handleToggleLike = useCallback(
    (recipeId: string) => {
      setUser((prev) => {
        const current =
          prev.postReactions?.[recipeId] ?? ((prev.likedRecipeIds ?? []).includes(recipeId) ? 'like' : null);
        return applyPostReaction(prev, recipeId, current ? null : 'like');
      });
    },
    [setUser]
  );

  const handleConfirmSharePost = useCallback(
    (recipe: Recipe, visibility: 'public' | 'private', note: string) => {
      if (!isPublicPost(recipe)) return;
      const alreadyShared = (user.sharedPosts ?? []).some((p) => p.recipeId === recipe.id);
      if (alreadyShared) {
        notify('community', {
          titleVi: 'Bài đã có trên trang cá nhân',
          titleEn: 'Already on your page',
          bodyVi: `"${recipe.title}" đã được chia sẻ trước đó (chỉ chia sẻ 1 lần).`,
          bodyEn: `"${recipe.titleEn || recipe.title}" was already shared (once per post).`,
          tone: 'info',
        });
        return;
      }
      setUser((prev) => applySharePostOnce(prev, recipe.id, visibility, note).user);
      notify('community', {
        titleVi: visibility === 'private' ? 'Đã chia sẻ riêng tư' : 'Đã chia sẻ công khai',
        titleEn: visibility === 'private' ? 'Shared privately' : 'Shared publicly',
        bodyVi:
          visibility === 'private'
            ? `"${recipe.title}" đã lưu về Trang Cá Nhân ở chế độ riêng tư.`
            : `"${recipe.title}" đã xuất hiện công khai trên Trang Cá Nhân của bạn.`,
        bodyEn:
          visibility === 'private'
            ? `"${recipe.titleEn || recipe.title}" was saved privately on your page.`
            : `"${recipe.titleEn || recipe.title}" now appears publicly on your page.`,
        tone: 'success',
      });
    },
    [user.sharedPosts, setUser, notify]
  );

  const handleUpdateShareVisibility = useCallback(
    (sharedId: string, visibility: 'public' | 'private') => {
      setUser((prev) => updateSharedPostVisibility(prev, sharedId, visibility));
      notify('community', {
        titleVi: 'Đã đổi quyền hiển thị bài chia sẻ',
        titleEn: 'Share privacy updated',
        bodyVi: visibility === 'private' ? 'Đã chuyển sang chế độ Riêng tư.' : 'Đã chuyển sang chế độ Công khai.',
        bodyEn: visibility === 'private' ? 'Switched to Private.' : 'Switched to Public.',
        tone: 'info',
      });
    },
    [setUser, notify]
  );

  const handleUnshare = useCallback(
    (sharedId: string) => {
      setUser((prev) => ({
        ...prev,
        sharedPosts: (prev.sharedPosts ?? []).filter((p) => p.id !== sharedId),
      }));
    },
    [setUser]
  );

  const handleUnhidePost = useCallback(
    (recipeId: string) => {
      setUser((prev) => ({
        ...prev,
        hiddenPostIds: (prev.hiddenPostIds ?? []).filter((id) => id !== recipeId),
      }));
    },
    [setUser]
  );

  const handleHidePost = useCallback(
    (recipeId: string) => {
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
    },
    [allRecipes, setUser, notify, handleUnhidePost]
  );

  const handleAddComment = useCallback(
    (recipeId: string, comment: RecipeComment) => {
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
      if (isRewardableCooksnap(comment)) {
        onAddXP(COOKSNAP_REWARD_XP, 'Chia sẻ ảnh Cooksnap món đã nấu');
      }
    },
    [setPostComments, selectedRecipeForDetail, setSelectedRecipeForDetail, communityPost, setCommunityPost, onAddXP]
  );

  const handleReportPost = useCallback(
    (recipe: Recipe, reason: string, note: string) => {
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
      notify(
        'community',
        {
          titleVi: 'Đã nhận báo cáo',
          titleEn: 'Report received',
          bodyVi: 'Cảm ơn bạn. Báo cáo đã được ghi lại để kiểm tra.',
          bodyEn: 'Thank you. Your report has been recorded for review.',
          tone: 'success',
        },
        true
      );
    },
    [user.name, setPostReports, notify]
  );

  const pruneRecipeFromUser = useCallback(
    (recipeId: string) => {
      setUser((prev) => pruneDeletedRecipeFromUser(prev, recipeId));
    },
    [setUser]
  );

  return {
    handleSelectReaction,
    handleToggleLike,
    handleConfirmSharePost,
    handleUpdateShareVisibility,
    handleUnshare,
    handleHidePost,
    handleUnhidePost,
    handleAddComment,
    handleReportPost,
    pruneRecipeFromUser,
  };
}
