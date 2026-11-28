import React, { useEffect, useState } from 'react';
import { Award, BadgeCheck, CalendarClock, ChefHat, Crown, Flame, Heart, Share2, ShieldCheck, Store, TrendingUp, UtensilsCrossed, PencilLine, Check, X, Users, UserCheck, UserMinus, UserRound, Clock } from 'lucide-react';
import { FriendRequest, FriendState, Language, Recipe, User, VerificationRecord } from '../types';
import { EditableAvatar } from './UserAvatar';
import { CommunityPostCard } from './CommunityPostCard';
import { RecipeCard } from './RecipeCard';
import { VerifiedBadge } from './VerifiedBadge';
import { VerificationModal } from './VerificationModal';
import { isRecipeOwnedBy } from '../utils/recipeOwnership';
import { formatTimeAgo } from '../utils/time';
import { estimateEngagement, getPlanStatus, getVerification } from '../services/verification';

interface ProfileViewProps {
  user: User;
  recipes: Recipe[];
  language: Language;
  downloadedRecipeIds: string[];
  onUpdateUser: (user: User) => void;
  onToggleLike: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload: (recipeId: string) => void;
  onShare: (recipe: Recipe) => void;
  onOpenPost: (recipe: Recipe) => void;
  onOpenComments: (recipe: Recipe) => void;
  onPreviewPost: (recipe: Recipe) => void;
  onHide: (recipeId: string) => void;
  onReport: (recipe: Recipe) => void;
  onUnshare: (sharedId: string) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onOpenCreateRecipe: () => void;
  onGoCommunity: () => void;
  friends: FriendState;
  onAcceptFriend: (request: FriendRequest) => void;
  onDeclineFriend: (request: FriendRequest) => void;
  onCancelFriend: (request: FriendRequest) => void;
  onRemoveFriend: (key: string) => void;
  onOpenPerson: (key: string) => void;
  onOpenAuthor?: (author: Recipe['author']) => void;
  verificationVersion: number;
  onVerificationChange: () => void;
  onOpenPrivacy: () => void;
}

type ProfileTab = 'shares' | 'recipes' | 'favorites' | 'friends';

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  recipes,
  language,
  downloadedRecipeIds,
  onUpdateUser,
  onToggleLike,
  onToggleFavorite,
  onToggleDownload,
  onShare,
  onOpenPost,
  onOpenComments,
  onPreviewPost,
  onHide,
  onReport,
  onUnshare,
  onSelectRecipe,
  onStartCooking,
  onOpenCreateRecipe,
  onGoCommunity,
  friends,
  onAcceptFriend,
  onDeclineFriend,
  onCancelFriend,
  onRemoveFriend,
  onOpenPerson,
  onOpenAuthor,
  verificationVersion,
  onVerificationChange,
  onOpenPrivacy,
}) => {
  const isEn = language === 'en';
  const [tab, setTab] = useState<ProfileTab>('shares');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(user.name);
  const [nameError, setNameError] = useState('');
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(user.bio ?? '');
  const [removingFriendKey, setRemovingFriendKey] = useState<string | null>(null);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [verificationRecord, setVerificationRecord] = useState<VerificationRecord | null>(() =>
    getVerification(user.email),
  );

  useEffect(() => {
    setVerificationRecord(getVerification(user.email));
  }, [user.email, verificationVersion]);

  const saveName = () => {
    const clean = nameDraft.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 40) {
      setNameError(isEn ? 'Name must be 2-40 characters.' : 'Tên cần từ 2 đến 40 ký tự.');
      return;
    }
    onUpdateUser({ ...user, name: clean });
    setEditingName(false);
    setNameError('');
  };

  const saveBio = () => {
    onUpdateUser({ ...user, bio: bioDraft.trim() || undefined });
    setEditingBio(false);
  };

  const hiddenIds = user.hiddenPostIds ?? [];
  const sharedPosts = (user.sharedPosts ?? []).filter((s) => !hiddenIds.includes(s.recipeId));
  const likedIds = user.likedRecipeIds ?? [];
  const myRecipes = recipes.filter(
    (r) => user.createdRecipeIds.includes(r.id) || isRecipeOwnedBy(r, user)
  );
  const favoriteRecipes = recipes.filter((r) => user.favoriteRecipeIds.includes(r.id));

  const tabs: { id: ProfileTab; label: string; count: number }[] = [
    { id: 'shares', label: isEn ? 'Shared posts' : 'Bài chia sẻ', count: sharedPosts.length },
    { id: 'recipes', label: isEn ? 'My recipes' : 'Công thức của tôi', count: myRecipes.length },
    { id: 'favorites', label: isEn ? 'Favorites' : 'Yêu thích', count: favoriteRecipes.length },
    { id: 'friends', label: isEn ? 'Friends' : 'Bạn bè', count: friends.friends.length },
  ];

  const stats = [
    { icon: Award, label: `${user.xpPoints} XP`, tint: 'text-amber-600 dark:text-amber-400' },
    { icon: TrendingUp, label: `Lvl ${user.level}`, tint: 'text-emerald-600 dark:text-emerald-400' },
    { icon: Flame, label: `${user.streakDays} ${isEn ? 'day streak' : 'ngày chuỗi'}`, tint: 'text-orange-600 dark:text-orange-400' },
    { icon: ChefHat, label: `${user.dishesCookedCount} ${isEn ? 'dishes cooked' : 'món đã nấu'}`, tint: 'text-rose-600 dark:text-rose-400' },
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
      ? 'Register as a chef for a blue check, or open a separate restaurant page. Plans are simulated and approved by an admin.'
      : 'Đăng ký Đầu bếp để nhận tích xanh, hoặc mở trang Nhà hàng riêng. Gói tháng mô phỏng, quản trị viên duyệt.'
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
        >
          <UtensilsCrossed className="absolute right-6 bottom-4 w-16 h-16 text-white/20" />
        </div>

        <div className="relative z-10 -mt-12 mx-3 sm:mx-6 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-lg p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <EditableAvatar
              user={user}
              onUpdateUser={onUpdateUser}
              language={language}
              sizeClass="w-24 h-24 rounded-full ring-4 ring-white dark:ring-stone-900 shadow-md"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                {editingName ? (
                  <span className="flex items-center gap-1.5 min-w-0 flex-1">
                    <input
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={40}
                      autoFocus
                      aria-label={isEn ? 'Display name' : 'Tên hiển thị'}
                      className="min-w-0 flex-1 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-stone-800 text-sm font-bold text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
                    />
                    <button
                      onClick={saveName}
                      title={isEn ? 'Save name' : 'Lưu tên'}
                      className="p-1.5 shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingName(false);
                        setNameError('');
                      }}
                      title={isEn ? 'Cancel' : 'Hủy'}
                      className="p-1.5 shrink-0 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ) : (
                  <>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100 tracking-tight truncate">
                      {user.name}
                    </h2>
                    <button
                      onClick={() => {
                        setNameDraft(user.name);
                        setNameError('');
                        setEditingName(true);
                      }}
                      title={isEn ? 'Change display name' : 'Đổi tên hiển thị'}
                      className="p-1.5 shrink-0 rounded-lg text-stone-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      <PencilLine className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                {verificationApproved && (
                  <VerifiedBadge kind={verificationRecord?.kind} language={language} size="md" />
                )}
                {user.role === 'super_admin' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Crown className="w-3 h-3" /> Super Admin
                  </span>
                ) : user.role === 'admin' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Admin
                  </span>
                ) : !verificationApproved ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase">
                    {isEn ? 'Member' : 'Thành viên'}
                  </span>
                ) : null}
              </div>
              {nameError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{nameError}</p>
              )}
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">{user.email}</p>
              <div className="flex flex-wrap gap-2">
                {stats.map((stat) => (
                  <span
                    key={stat.label}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-300"
                  >
                    <stat.icon className={`w-3.5 h-3.5 ${stat.tint}`} />
                    <span className="tabular-nums">{stat.label}</span>
                  </span>
                ))}
              </div>
              <div className="pt-2 border-t border-stone-200/80 dark:border-stone-700/80">
                {editingBio ? (
                  <div className="space-y-2">
                    <textarea
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      maxLength={160}
                      rows={3}
                      autoFocus
                      placeholder={isEn ? 'A few lines about you and your kitchen…' : 'Vài dòng về bạn và căn bếp của bạn…'}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-700 dark:text-stone-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 resize-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-stone-400 tabular-nums">{bioDraft.length}/160</span>
                      <span className="flex items-center gap-1.5">
                        <button
                          onClick={() => setEditingBio(false)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
                        >
                          {isEn ? 'Cancel' : 'Hủy'}
                        </button>
                        <button
                          onClick={saveBio}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-amber-600 hover:bg-amber-700 transition-colors flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          {isEn ? 'Save bio' : 'Lưu mô tả'}
                        </button>
                      </span>
                    </div>
                  </div>
                ) : user.bio ? (
                  <div className="flex items-start gap-2">
                    <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-wrap break-words min-w-0 flex-1">
                      {user.bio}
                    </p>
                    <button
                      onClick={() => {
                        setBioDraft(user.bio ?? '');
                        setEditingBio(true);
                      }}
                      title={isEn ? 'Edit bio' : 'Sửa mô tả'}
                      className="p-1.5 shrink-0 rounded-lg text-stone-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      <PencilLine className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setBioDraft('');
                      setEditingBio(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 text-[11px] font-semibold text-stone-500 dark:text-stone-400 hover:border-amber-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    {isEn ? 'Add a short bio about yourself' : 'Thêm mô tả ngắn về bản thân'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Verification & monthly plan - quản trị viên đã có huy hiệu vai trò, chỉ hiện khi còn hồ sơ cũ để hủy */}
      {(user.role === 'user' || verificationRecord) && user.email && (
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                verificationRecord?.kind === 'restaurant' && verificationApproved
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                  : 'bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400'
              }`}
            >
              {verificationRecord?.kind === 'restaurant' && verificationApproved ? (
                <Store className="w-5 h-5" />
              ) : (
                <BadgeCheck className="w-5 h-5" />
              )}
            </span>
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
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors shrink-0"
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
              <p className="text-[10px] text-stone-400 dark:text-stone-500 leading-relaxed flex items-start gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {planStatus.state === 'active'
                    ? `${isEn ? 'Plan active until' : 'Gói hoạt động đến'} ${planUntilLabel} (${planStatus.daysLeft} ${
                        isEn ? 'days left' : 'ngày còn lại'
                      }). `
                    : isEn
                      ? 'Plan expired, waiting for admin renewal. '
                      : 'Gói đã hết hạn, chờ quản trị viên gia hạn. '}
                  {isEn
                    ? 'Income and fees are simulated, no real money is transferred.'
                    : 'Thu nhập và phí là mô phỏng, chưa chuyển tiền thật.'}
                </span>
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
            className={`flex items-center gap-1.5 whitespace-nowrap px-4 py-2 rounded-full text-xs font-bold transition-colors ${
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

      {/* Tab: shared posts */}
      {tab === 'shares' && (
        <div className="space-y-5">
          {sharedPosts.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
              <Share2 className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto" />
              <h3 className="text-sm font-bold text-stone-700 dark:text-stone-300">
                {isEn ? 'No shared posts yet' : 'Chưa có bài chia sẻ nào'}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                {isEn
                  ? 'Share a community post and it will appear on your page.'
                  : 'Chia sẻ một bài viết từ Cộng đồng và bài sẽ xuất hiện tại đây.'}
              </p>
              <button
                onClick={onGoCommunity}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
              >
                {isEn ? 'Browse the community' : 'Khám phá Cộng đồng'}
              </button>
            </div>
          ) : (
            sharedPosts.map((shared) => {
              const recipe = recipes.find((r) => r.id === shared.recipeId);
              if (!recipe) return null;
              return (
                <CommunityPostCard
                  key={shared.id}
                  recipe={recipe}
                  language={language}
                  isLiked={likedIds.includes(recipe.id)}
                  isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
                  isDownloaded={Boolean(recipe.isDownloadedOffline)}
                  onToggleLike={onToggleLike}
                  onToggleFavorite={onToggleFavorite}
                  onToggleDownload={onToggleDownload}
                  onShare={onShare}
                  onOpenPost={onOpenPost}
                  onOpenComments={onOpenComments}
                  onPreviewPost={onPreviewPost}
                  onHide={onHide}
                  onReport={onReport}
                  onOpenAuthor={onOpenAuthor}
                  sharedPost={shared}
                  onUnshare={onUnshare}
                />
              );
            })
          )}
        </div>
      )}

      {/* Tab: my recipes */}
      {tab === 'recipes' && (
        <div>
          {myRecipes.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
              <ChefHat className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto" />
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {myRecipes.map((recipe) => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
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

      {/* Tab: favorites */}
      {tab === 'favorites' && (
        <div>
          {favoriteRecipes.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
              <Heart className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto" />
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
                <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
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
              <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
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
              <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {isEn ? 'Your friends' : 'Bạn bè của bạn'}
              <span className="px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-[10px] tabular-nums text-stone-600 dark:text-stone-300">
                {friends.friends.length}
              </span>
            </h3>
            {friends.friends.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-8 text-center space-y-3">
                <Users className="w-9 h-9 text-stone-300 dark:text-stone-700 mx-auto" />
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
                      <span className="flex items-center gap-1.5">
                        <button
                          onClick={() => onOpenPerson(friend.key)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors flex items-center gap-1"
                        >
                          <UserRound className="w-3 h-3" />
                          {isEn ? 'View page' : 'Xem trang'}
                        </button>
                        <button
                          onClick={() => setRemovingFriendKey(friend.key)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center gap-1"
                        >
                          <UserMinus className="w-3 h-3" />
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
    </div>
  );
};
