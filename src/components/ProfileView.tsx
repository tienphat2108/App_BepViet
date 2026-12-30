import React, { useEffect, useMemo, useState } from 'react';
import { FriendRequest, FriendState, Language, ReactionType, Recipe, SharedPost, User, VerificationRecord } from '../types';
import { EditableAvatar } from './UserAvatar';
import { CreateCommunityPostModal, type CommunityPostDraftPayload } from './CreateCommunityPostModal';
import { CommunityPostCard } from './CommunityPostCard';
import { ConfirmDeletePostModal, ConfirmHidePostModal } from './CommunityPostModals';
import { RecipeCard } from './RecipeCard';
import { VerifiedBadge } from './VerifiedBadge';
import { VerificationModal } from './VerificationModal';
import { MonthlyInsightsPanel } from './MonthlyInsightsPanel';
import type { KitchenFinanceStore } from '../services/kitchenFinance';
import { isRecipeOwnedBy } from '../utils/recipeOwnership';
import { isAdminRecipeAuthor, isNonRecipeCommunityPost, isVisibleInCommunityFeed } from '../utils/communityPosts';
import { formatTimeAgo } from '../utils/time';
import { estimateEngagement, getPlanStatus, getVerification } from '../services/verification';

export interface ProfileTimelineItem {
  id: string;
  kind: 'shared' | 'community-recipe' | 'community-post' | 'announcement';
  recipe: Recipe;
  sharedPost?: SharedPost;
  timestamp: number;
}

/**
 * Gộp Bài chia sẻ + Bài/Công thức cộng đồng của chính người dùng trên Trang Cá Nhân.
 * Chỉ giữ các bài thực sự còn tồn tại trong hệ thống (không còn lỗi đếm thừa bài đã xóa).
 */
export function buildProfileTimelineItems(user: User, recipes: Recipe[]): ProfileTimelineItem[] {
  const hiddenSet = new Set(user.hiddenPostIds ?? []);
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const items: ProfileTimelineItem[] = [];

  for (const shared of user.sharedPosts ?? []) {
    if (hiddenSet.has(shared.recipeId)) continue;
    const recipe = recipeById.get(shared.recipeId);
    if (!recipe) continue;
    const ts = Date.parse(shared.sharedAt || '');
    items.push({
      id: `shared-${shared.id}`,
      kind: 'shared',
      recipe,
      sharedPost: shared,
      timestamp: Number.isFinite(ts) ? ts : 0,
    });
  }

  for (const recipe of recipes) {
    if (hiddenSet.has(recipe.id)) continue;
    const owned = user.createdRecipeIds.includes(recipe.id) || isRecipeOwnedBy(recipe, user);
    if (!owned) continue;

    let kind: ProfileTimelineItem['kind'] | null = null;
    const isOwnPublicRecipe =
      !recipe.isPrivate &&
      !isAdminRecipeAuthor(recipe.author) &&
      !recipe.source &&
      Array.isArray(recipe.ingredients) &&
      recipe.ingredients.length > 0 &&
      Array.isArray(recipe.steps) &&
      recipe.steps.length > 0 &&
      Boolean(recipe.isCustom || recipe.isCommunityShared);
    if (recipe.postType === 'announcement') {
      kind = 'announcement';
    } else if (recipe.postType === 'status') {
      kind = 'community-post';
    } else if (isVisibleInCommunityFeed(recipe) || isOwnPublicRecipe) {
      kind = 'community-recipe';
    }
    if (!kind) continue;

    const rawTime = recipe.createdAt || recipe.source?.addedAt || '';
    const ts = Date.parse(rawTime);
    items.push({
      id: `own-${recipe.id}`,
      kind,
      recipe,
      timestamp: Number.isFinite(ts) ? ts : 0,
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

interface ProfileViewProps {
  user: User;
  recipes: Recipe[];
  language: Language;
  downloadedRecipeIds: string[];
  onUpdateUser: (user: User) => void;
  onToggleLike: (recipeId: string) => void;
  onSelectReaction?: (recipeId: string, reaction: ReactionType | null) => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onOpenPost: (recipe: Recipe) => void;
  onOpenComments: (recipe: Recipe) => void;
  onPreviewPost: (recipe: Recipe) => void;
  onHide: (recipeId: string) => void;
  onReport: (recipe: Recipe) => void;
  onUnshare: (sharedId: string) => void;
  onRevisePost: (payload: CommunityPostDraftPayload, original: Recipe) => Promise<boolean>;
  onDeletePost?: (recipeId: string) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onOpenCreateRecipe: () => void;
  onGoCommunity: () => void;
  friends: FriendState;
  onAcceptFriend: (request: FriendRequest) => void;
  onDeclineFriend: (request: FriendRequest) => void;
  onCancelFriend: (request: FriendRequest) => void;
  onRemoveFriend: (key: string) => void;
  onMessageFriend?: (key: string) => void;
  onOpenPerson: (key: string) => void;
  onOpenAuthor?: (author: Recipe['author']) => void;
  verificationVersion: number;
  onVerificationChange: () => void;
  onOpenPrivacy: () => void;
  onOpenAccountSettings?: () => void;
  kitchenFinance?: KitchenFinanceStore;
}

type ProfileTab = 'shares' | 'recipes' | 'favorites' | 'friends' | 'insights';

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  recipes,
  language,
  downloadedRecipeIds,
  onUpdateUser,
  onToggleLike,
  onSelectReaction,
  onToggleFavorite,
  onToggleDownload,
  onShare,
  onOpenPost,
  onOpenComments,
  onPreviewPost,
  onHide,
  onReport,
  onUnshare,
  onRevisePost,
  onDeletePost,
  onSelectRecipe,
  onStartCooking,
  onOpenCreateRecipe,
  onGoCommunity,
  friends,
  onAcceptFriend,
  onDeclineFriend,
  onCancelFriend,
  onRemoveFriend,
  onMessageFriend,
  onOpenPerson,
  onOpenAuthor,
  verificationVersion,
  onVerificationChange,
  onOpenPrivacy,
  onOpenAccountSettings,
  kitchenFinance,
}) => {
  const isEn = language === 'en';
  const [tab, setTab] = useState<ProfileTab>('shares');
  const [recipePrivacyFilter, setRecipePrivacyFilter] = useState<'all' | 'public' | 'private'>('all');
  const [removingFriendKey, setRemovingFriendKey] = useState<string | null>(null);
  const [pendingHideRecipe, setPendingHideRecipe] = useState<Recipe | null>(null);
  const [revision, setRevision] = useState<Recipe | null>(null);
  const [pendingDeleteRecipe, setPendingDeleteRecipe] = useState<Recipe | null>(null);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [verificationRecord, setVerificationRecord] = useState<VerificationRecord | null>(() =>
    getVerification(user.email),
  );

  useEffect(() => {
    setVerificationRecord(getVerification(user.email));
  }, [user.email, verificationVersion]);

  const likedIds = user.likedRecipeIds ?? [];
  const timelineItems = useMemo(() => buildProfileTimelineItems(user, recipes), [user, recipes]);
  const myRecipes = useMemo(
    () =>
      recipes.filter(
        (r) => !isNonRecipeCommunityPost(r) && (user.createdRecipeIds.includes(r.id) || isRecipeOwnedBy(r, user))
      ),
    [recipes, user]
  );
  const myPublicCount = useMemo(() => myRecipes.filter((r) => !r.isPrivate).length, [myRecipes]);
  const myPrivateCount = myRecipes.length - myPublicCount;
  const visibleMyRecipes = useMemo(() => {
    if (recipePrivacyFilter === 'public') return myRecipes.filter((r) => !r.isPrivate);
    if (recipePrivacyFilter === 'private') return myRecipes.filter((r) => Boolean(r.isPrivate));
    return myRecipes;
  }, [myRecipes, recipePrivacyFilter]);

  const favoriteRecipes = useMemo(
    () => recipes.filter((r) => !isNonRecipeCommunityPost(r) && user.favoriteRecipeIds.includes(r.id)),
    [recipes, user.favoriteRecipeIds]
  );

  const tabs: { id: ProfileTab; label: string; count: number }[] = [
    {
      id: 'shares',
      label: isEn ? 'Shares & Community' : 'Bài chia sẻ & Cộng đồng',
      count: timelineItems.length,
    },
    { id: 'recipes', label: isEn ? 'My recipes' : 'Công thức của tôi', count: myRecipes.length },
    { id: 'favorites', label: isEn ? 'Favorites' : 'Yêu thích', count: favoriteRecipes.length },
    { id: 'friends', label: isEn ? 'Friends' : 'Bạn bè', count: friends.friends.length },
    { id: 'insights', label: isEn ? 'Monthly Report' : 'Tổng kết tháng', count: user.dishesCookedCount || 0 },
  ];

  const stats = [
    `${user.xpPoints.toLocaleString()} XP`,
    `Lvl ${user.level}`,
    `${user.streakDays} ${isEn ? 'day streak' : 'ngày chuỗi'}`,
    `${user.dishesCookedCount} ${isEn ? 'dishes cooked' : 'món đã nấu'}`,
  ];

  const verificationApproved = verificationRecord?.status === 'approved';
  const planStatus = getPlanStatus(verificationRecord);
  const engagement = verificationApproved ? estimateEngagement(recipes, user.email) : null;
  const planUntilLabel = verificationRecord?.planActiveUntil
    ? new Date(verificationRecord.planActiveUntil).toLocaleDateString(isEn ? 'en-GB' : 'vi-VN')
    : '';
  const verificationCta = !verificationRecord
    ? isEn ? 'Register' : 'Đăng ký'
    : verificationRecord.status === 'pending'
      ? isEn ? 'View application' : 'Xem hồ sơ'
      : verificationRecord.status === 'rejected'
        ? isEn ? 'See reason' : 'Xem lý do'
        : isEn ? 'Manage plan' : 'Quản lý gói';
  const verificationSummary = !verificationRecord
    ? isEn
      ? 'Register as a chef for a verified badge, or open a separate restaurant page.'
      : 'Đăng ký Đầu bếp để nhận tích xanh, hoặc mở trang Nhà hàng riêng.'
    : verificationRecord.status === 'pending'
      ? isEn
        ? 'Your application is waiting for admin review.'
        : 'Hồ sơ đang chờ quản trị viên duyệt.'
      : verificationRecord.status === 'rejected'
        ? isEn
          ? 'Your application was rejected. Open it to read the reason and resubmit.'
          : 'Hồ sơ bị từ chối. Mở để xem lý do và gửi lại.'
        : verificationRecord.kind === 'restaurant'
          ? isEn
            ? 'Restaurant page verified. Your public page shows the restaurant details and dishes.'
            : 'Trang nhà hàng đã xác minh. Trang công khai hiển thị thông tin nhà hàng và các món.'
          : isEn
            ? 'Verified chef. Your posts now carry the blue check.'
            : 'Đầu bếp đã xác minh. Bài đăng của bạn đã có tích xanh.';

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Cover + identity card */}
      <div className="relative">
        <div
          className="h-32 sm:h-44 rounded-3xl bg-gradient-to-r from-amber-500 via-orange-600 to-rose-600 relative overflow-hidden"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to right, #d97706, #ea580c, #e11d48)',
            backgroundSize: '18px 18px, cover',
          }}
        />

        <div className="relative z-10 -mt-12 mx-3 sm:mx-6 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-lg p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <EditableAvatar
              user={user}
              onUpdateUser={onUpdateUser}
              language={language}
              sizeClass="w-24 h-24 rounded-full ring-4 ring-white dark:ring-stone-900 shadow-md"
              showActions={false}
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-heading font-semibold text-stone-900 dark:text-stone-100 tracking-tight truncate">
                      {user.name}
                    </h2>
                    {verificationApproved && (
                      <VerifiedBadge kind={verificationRecord?.kind} language={language} size="md" />
                    )}
                    {user.role === 'admin' ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
                        Admin
                      </span>
                    ) : !verificationApproved ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase">
                        {isEn ? 'Member' : 'Thành viên'}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">{user.email}</p>
                </div>

                {onOpenAccountSettings && (
                  <button
                    type="button"
                    onClick={onOpenAccountSettings}
                    className="shrink-0 min-h-11 sm:min-h-9 px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-amber-400 dark:hover:border-amber-600 hover:text-amber-700 dark:hover:text-amber-300 text-xs font-bold text-stone-700 dark:text-stone-200 transition-colors"
                  >
                    {isEn ? 'Account settings' : 'Chỉnh sửa hồ sơ'}
                  </button>
                )}
              </div>

              {(user.phone || user.city) && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-600 dark:text-stone-300">
                  {user.city && <span>{user.city}</span>}
                  {user.city && user.phone && <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">·</span>}
                  {user.phone && (
                    <span
                      className="tabular-nums text-stone-500 dark:text-stone-400"
                      title={isEn ? 'Only visible to you' : 'Chỉ hiển thị với riêng bạn'}
                    >
                      {user.phone} ({isEn ? 'private' : 'riêng tư'})
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {stats.map((label) => (
                  <span
                    key={label}
                    className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-300 tabular-nums"
                  >
                    {label}
                  </span>
                ))}
              </div>

              {user.bio ? (
                <div className="pt-2.5 border-t border-stone-200/80 dark:border-stone-700/80">
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-wrap break-words">
                    {user.bio}
                  </p>
                </div>
              ) : onOpenAccountSettings && !user.phone ? (
                <div className="pt-2.5 border-t border-stone-200/80 dark:border-stone-700/80">
                  <button
                    type="button"
                    onClick={onOpenAccountSettings}
                    className="w-full min-h-11 sm:min-h-9 px-3 py-2 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 text-[11px] font-semibold text-stone-500 dark:text-stone-400 hover:border-amber-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                  >
                    {isEn
                      ? 'Complete your profile (phone, city, short bio...)'
                      : 'Hoàn thiện hồ sơ (số điện thoại, khu vực, giới thiệu...)'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Verification & monthly plan - quản trị viên đã có huy hiệu vai trò, chỉ hiện khi còn hồ sơ cũ để hủy */}
      {(user.role === 'user' || verificationRecord) && user.email && (
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {isEn ? 'Verification & monthly plan' : 'Xác minh & gói tháng'}
              </p>
              <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                {verificationSummary}
              </p>
            </div>
            <button
              onClick={() => setVerificationOpen(true)}
              className="min-h-11 sm:min-h-8 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors shrink-0"
            >
              {verificationCta}
            </button>
          </div>

          {verificationApproved && engagement && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/70 p-2 text-center">
                  <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                    {engagement.posts}
                  </p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">
                    {isEn ? 'Community posts' : 'Bài cộng đồng'}
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/70 p-2 text-center">
                  <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                    {engagement.score}
                  </p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">
                    {isEn ? 'Engagement points' : 'Điểm tương tác'}
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/70 p-2 text-center">
                  <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {engagement.incomeVnd.toLocaleString('vi-VN')} đ
                  </p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">
                    {isEn ? 'Estimated income' : 'Thu nhập ước tính'}
                  </p>
                </div>
              </div>
              <p className="text-[10px] text-stone-400 dark:text-stone-500 leading-relaxed">
                {planStatus.state === 'active'
                  ? `${isEn ? 'Plan active until' : 'Gói hoạt động đến'} ${planUntilLabel} (${planStatus.daysLeft} ${
                      isEn ? 'days left' : 'ngày còn lại'
                    }). `
                  : isEn
                    ? 'Plan expired, waiting for admin renewal. '
                    : 'Gói đã hết hạn, chờ quản trị viên gia hạn. '}
                {isEn
                  ? 'Estimated engagement stats for preview.'
                  : 'Số liệu ước tính theo lượt tương tác.'}
              </p>
            </>
          )}
        </div>
      )}

      {/* Profile tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-1" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`flex items-center gap-1.5 whitespace-nowrap min-h-11 sm:min-h-9 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
              tab === item.id
                ? 'bg-amber-600 text-white shadow-md'
                : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{item.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                tab === item.id ? 'bg-white/20' : 'bg-stone-100 dark:bg-stone-800'
              }`}
            >
              {item.count}
            </span>
            {item.id === 'friends' && friends.incoming.length > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] tabular-nums bg-rose-600 text-white font-bold"
                title={isEn ? 'Pending friend requests' : 'Lời mời kết bạn đang chờ'}
              >
                +{friends.incoming.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab: shared posts + own community recipes/posts (with clear type labels) */}
      {tab === 'shares' && (
        <div className="space-y-5">
          {timelineItems.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-3">
              <h3 className="text-sm font-bold text-stone-700 dark:text-stone-300">
                {isEn ? 'No shared or community posts yet' : 'Chưa có bài chia sẻ hay bài cộng đồng nào'}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                {isEn
                  ? 'Posts you share or publish to the Community will appear here with clear labels.'
                  : 'Bài bạn chia sẻ hoặc đăng lên Cộng đồng sẽ xuất hiện tại đây kèm nhãn phân loại rõ ràng.'}
              </p>
              <button
                onClick={onGoCommunity}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
              >
                {isEn ? 'Browse the community' : 'Mở Cộng đồng'}
              </button>
            </div>
          ) : (
            timelineItems.map((item) => {
              const { recipe, sharedPost } = item;
              const profileKindLabel =
                item.kind === 'shared'
                  ? { label: isEn ? 'Shared post' : 'Bài chia sẻ', tone: 'share' as const }
                  : item.kind === 'community-recipe'
                    ? { label: isEn ? 'Community recipe' : 'Công thức cộng đồng', tone: 'community-recipe' as const }
                    : item.kind === 'announcement'
                      ? { label: isEn ? 'Announcement' : 'Thông báo cộng đồng', tone: 'announcement' as const }
                      : { label: isEn ? 'Community post' : 'Bài viết cộng đồng', tone: 'community-post' as const };

              const isOwn =
                item.kind !== 'shared' ||
                Boolean(recipe.author.id && recipe.author.id === user.id) ||
                Boolean(recipe.author.email && recipe.author.email.toLowerCase() === user.email.toLowerCase());
              const allowHide = !isOwn && !isAdminRecipeAuthor(recipe.author) && recipe.postType !== 'announcement';
              return (
                <CommunityPostCard
                  key={item.id}
                  recipe={recipe}
                  language={language}
                  isLiked={likedIds.includes(recipe.id)}
                  reaction={user.postReactions?.[recipe.id] ?? (likedIds.includes(recipe.id) ? 'like' : null)}
                  isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
                  isDownloaded={Boolean(recipe.isDownloadedOffline)}
                  onToggleLike={onToggleLike}
                  onSelectReaction={onSelectReaction}
                  onToggleFavorite={onToggleFavorite}
                  onToggleDownload={onToggleDownload}
                  onShare={onShare}
                  onOpenPost={onOpenPost}
                  onOpenComments={onOpenComments}
                  onPreviewPost={onPreviewPost}
                  canHide={allowHide}
                  onHide={() => {
                    if (allowHide) setPendingHideRecipe(recipe);
                  }}
                  onReport={onReport}
                  onOpenAuthor={onOpenAuthor}
                  sharedPost={sharedPost}
                  sharerName={user.name}
                  onUnshare={sharedPost ? onUnshare : undefined}
                  profileKindLabel={profileKindLabel}
                  onRevise={item.kind === 'community-post' && isRecipeOwnedBy(recipe, user) ? () => setRevision(recipe) : undefined}
                  canDelete={item.kind !== 'shared' && Boolean(onDeletePost)}
                  onDelete={item.kind !== 'shared' && onDeletePost ? () => setPendingDeleteRecipe(recipe) : undefined}
                />
              );
            })
          )}
        </div>
      )}

      {/* Tab: my recipes (Public + Private clearly displayed) */}
      {tab === 'recipes' && (
        <div className="space-y-4">
          {myRecipes.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-3">
              <h3 className="text-sm font-bold text-stone-700 dark:text-stone-300">
                {isEn ? 'You have not posted a dish yet' : 'Bạn chưa đăng món nào'}
              </h3>
              <button
                onClick={onOpenCreateRecipe}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
              >
                {isEn ? 'Post your first dish' : 'Đăng món đầu tiên'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 px-0.5">
                {(
                  [
                    { id: 'all', label: isEn ? `All (${myRecipes.length})` : `Tất cả (${myRecipes.length})` },
                    { id: 'public', label: isEn ? `Public (${myPublicCount})` : `Công khai (${myPublicCount})` },
                    { id: 'private', label: isEn ? `Private (${myPrivateCount})` : `Riêng tư (${myPrivateCount})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setRecipePrivacyFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                      recipePrivacyFilter === pill.id
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {visibleMyRecipes.length === 0 ? (
                <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center text-xs text-stone-500 dark:text-stone-400">
                  {recipePrivacyFilter === 'private'
                    ? isEn ? 'No private recipes yet.' : 'Chưa có công thức riêng tư nào.'
                    : isEn ? 'No public recipes yet.' : 'Chưa có công thức công khai nào.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {visibleMyRecipes.map((recipe) => (
                    <div key={recipe.id} className="relative space-y-2">
                      <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold shadow-xs backdrop-blur-md ${
                            recipe.isPrivate
                              ? 'bg-stone-900/80 text-stone-100 border border-white/15'
                              : 'bg-emerald-600/90 text-white border border-white/20'
                          }`}
                        >
                          {recipe.isPrivate ? (isEn ? 'Private' : 'Riêng tư') : isEn ? 'Public' : 'Công khai'}
                        </span>
                        {!recipe.isPrivate && recipe.moderationStatus === 'pending' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold shadow-xs backdrop-blur-md bg-amber-500/95 text-stone-950 border border-amber-300/60">
                            {isEn ? 'Pending admin review' : 'Chờ Admin duyệt'}
                          </span>
                        )}
                        {!recipe.isPrivate && recipe.moderationStatus === 'rejected' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold shadow-xs backdrop-blur-md bg-rose-600/95 text-white border border-rose-300/40">
                            {isEn ? 'Rejected' : 'Bị từ chối'}
                          </span>
                        )}
                      </div>
                      <RecipeCard
                        recipe={recipe}
                        isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
                        onToggleFavorite={onToggleFavorite}
                        onSelectRecipe={onSelectRecipe}
                        onStartCooking={onStartCooking}
                        language={language}
                      />
                      {!recipe.isPrivate && recipe.moderationStatus === 'rejected' && recipe.moderationNote && (
                        <p className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                          <span className="font-bold">{isEn ? 'Rejection reason:' : 'Lý do từ chối:'}</span>{' '}
                          {recipe.moderationNote}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab: favorites */}
      {tab === 'favorites' && (
        <div>
          {favoriteRecipes.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-3">
              <h3 className="text-sm font-bold text-stone-700 dark:text-stone-300">
                {isEn ? 'No favorites yet' : 'Chưa có món yêu thích'}
              </h3>
              <button
                onClick={onGoCommunity}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
              >
                {isEn ? 'Find dishes to love' : 'Tìm món để yêu thích'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {favoriteRecipes.map((recipe) => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  isFavorite
                  onToggleFavorite={onToggleFavorite}
                  onSelectRecipe={onSelectRecipe}
                  onStartCooking={onStartCooking}
                  language={language}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: friends */}
      {tab === 'friends' && (
        <div className="space-y-5">
          {friends.incoming.length > 0 && (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200 flex items-center gap-2">
                {isEn ? 'Friend requests' : 'Lời mời kết bạn'}
                <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                  {friends.incoming.length}
                </span>
              </h3>
              {friends.incoming.map((request) => (
                <div
                  key={request.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80"
                >
                  <button
                    onClick={() => onOpenPerson(request.key)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    title={isEn ? `View profile of ${request.name}` : `Xem trang cá nhân của ${request.name}`}
                  >
                    <img
                      src={request.avatar}
                      alt={request.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                        {request.name}
                      </span>
                      <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                        {formatTimeAgo(request.sentAt, isEn)}
                      </span>
                    </span>
                  </button>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onAcceptFriend(request)}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                    >
                      {isEn ? 'Accept' : 'Chấp nhận'}
                    </button>
                    <button
                      onClick={() => onDeclineFriend(request)}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
                    >
                      {isEn ? 'Decline' : 'Từ chối'}
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}

          {friends.outgoing.length > 0 && (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200">
                {isEn ? 'Sent requests' : 'Lời mời đã gửi'}
              </h3>
              {friends.outgoing.map((request) => (
                <div
                  key={request.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80"
                >
                  <button
                    onClick={() => onOpenPerson(request.key)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    title={isEn ? `View profile of ${request.name}` : `Xem trang cá nhân của ${request.name}`}
                  >
                    <img
                      src={request.avatar}
                      alt={request.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                        {request.name}
                      </span>
                      <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                        {isEn ? 'Waiting for reply' : 'Đang chờ trả lời'} · {formatTimeAgo(request.sentAt, isEn)}
                      </span>
                    </span>
                  </button>
                  <button
                    onClick={() => onCancelFriend(request)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors shrink-0"
                  >
                    {isEn ? 'Withdraw' : 'Thu hồi'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200 flex items-center gap-2">
              {isEn ? 'Your friends' : 'Bạn bè của bạn'}
              <span className="px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-[10px] tabular-nums text-stone-600 dark:text-stone-300">
                {friends.friends.length}
              </span>
            </h3>
            {friends.friends.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-8 text-center space-y-3">
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                  {isEn
                    ? 'No friends yet. Open a cook’s page from the Community or the leaderboard and send a request.'
                    : 'Chưa có bạn bè. Mở trang của một đầu bếp từ Cộng đồng hoặc bảng xếp hạng để gửi lời mời.'}
                </p>
                <button
                  onClick={onGoCommunity}
                  className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
                >
                  {isEn ? 'Browse the community' : 'Khám phá Cộng đồng'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {friends.friends.map((friend) => (
                  <div
                    key={friend.key}
                    className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 space-y-2"
                  >
                    <button
                      onClick={() => onOpenPerson(friend.key)}
                      className="flex items-center gap-3 min-w-0 w-full text-left group/friend"
                      title={isEn ? `View profile of ${friend.name}` : `Xem trang cá nhân của ${friend.name}`}
                    >
                      <img
                        src={friend.avatar}
                        alt={friend.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover shrink-0 bg-stone-200 dark:bg-stone-700"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-stone-900 dark:text-stone-100 truncate group-hover/friend:text-amber-700 dark:group-hover/friend:text-amber-400 transition-colors">
                          {friend.name}
                        </span>
                        <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                          {isEn ? 'Friends since' : 'Kết bạn'} {formatTimeAgo(friend.since, isEn)}
                        </span>
                      </span>
                    </button>
                    {removingFriendKey === friend.key ? (
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          {isEn ? 'Unfriend?' : 'Hủy kết bạn?'}
                        </span>
                        <button
                          onClick={() => setRemovingFriendKey(null)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
                        >
                          {isEn ? 'Keep' : 'Giữ lại'}
                        </button>
                        <button
                          onClick={() => {
                            setRemovingFriendKey(null);
                            onRemoveFriend(friend.key);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors"
                        >
                          {isEn ? 'Unfriend' : 'Hủy kết bạn'}
                        </button>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 flex-wrap">
                        {onMessageFriend && (
                          <button
                            onClick={() => onMessageFriend(friend.key)}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                          >
                            {isEn ? 'Message' : 'Nhắn tin'}
                          </button>
                        )}
                        <button
                          onClick={() => onOpenPerson(friend.key)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
                        >
                          {isEn ? 'View page' : 'Xem trang'}
                        </button>
                        <button
                          onClick={() => setRemovingFriendKey(friend.key)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        >
                          {isEn ? 'Unfriend' : 'Hủy kết bạn'}
                        </button>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'insights' && (
        <MonthlyInsightsPanel
          user={user}
          recipes={recipes}
          kitchenFinance={kitchenFinance}
          language={language}
          onSelectRecipe={onSelectRecipe}
        />
      )}

      {verificationOpen && (
        <VerificationModal
          user={user}
          language={language}
          record={verificationRecord}
          onClose={() => setVerificationOpen(false)}
          onChanged={(next) => {
            setVerificationRecord(next);
            onVerificationChange();
          }}
          onOpenPrivacy={onOpenPrivacy}
        />
      )}

      {pendingHideRecipe && (
        <ConfirmHidePostModal
          recipe={pendingHideRecipe}
          language={language}
          onCancel={() => setPendingHideRecipe(null)}
          onConfirm={() => {
            const targetId = pendingHideRecipe.id;
            setPendingHideRecipe(null);
            onHide(targetId);
          }}
        />
      )}

      {revision && (
        <CreateCommunityPostModal
          user={user}
          language={language}
          original={revision}
          onSubmit={payload => onRevisePost(payload, revision)}
          onClose={() => setRevision(null)}
        />
      )}
      {pendingDeleteRecipe && onDeletePost && (
        <ConfirmDeletePostModal
          recipe={pendingDeleteRecipe}
          language={language}
          onCancel={() => setPendingDeleteRecipe(null)}
          onConfirm={() => {
            const targetId = pendingDeleteRecipe.id;
            setPendingDeleteRecipe(null);
            onDeletePost(targetId);
          }}
        />
      )}
    </div>
  );
};
