import { timeLabel } from '../utils/mealDbReview';
import { getFallbackDishImage, handleRecipeImageError, resolveLocalImage } from '../assets/images';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CustomSelect } from './ui/CustomSelect';
import { 
  BadgeCheck,
  CheckCircle2, 
  XCircle, 
  Users, 
  Trash2, 
  Search, 
  Globe, 
  RefreshCw, 
  Store,
  Check, 
  ChevronRight,
  Filter,
  ShieldAlert
} from 'lucide-react';
import { 
  Recipe, 
  User, 
  DishVerificationSubmission, 
  LeaderboardUser, 
  Language, 
  CuisineZone,
  SystemUserAccount,
  UserRole,
  PostReport
} from '../types';
import { ROOT_ADMIN_ID } from '../services/storage';
import { COUNTRIES, CUISINE_ZONES } from '../data/countries';
import { WorldDishQueue } from './WorldDishQueue';
import { GITHUB_RECIPE_SOURCES, type DishSyncState } from '../services/dishSync';
import { LIVE_WORLD_RECIPE_SOURCES } from '../services/liveRecipeFeed';
import { VerifiedBadge } from './VerifiedBadge';
import confetti from 'canvas-confetti';
import { prefersReducedMotion } from '../services/preferences';
import {
  VERIFICATION_PLANS,
  getPlanStatus,
  listVerifications,
  renewVerificationPlan,
  reviewVerification,
} from '../services/verification';
import { useModalA11y } from '../hooks/useModalA11y';
import { UserAvatar } from './UserAvatar';
import { isNonRecipeCommunityPost } from '../utils/communityPosts';

function formatSubmissionTime(value: string, language: Language, compact = false): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value || (language === 'en' ? 'Not recorded' : 'Chưa ghi nhận');
  return date.toLocaleString(language === 'en' ? 'en-GB' : 'vi-VN', compact
    ? { day: '2-digit', month: '2-digit', year: 'numeric' }
    : { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

interface AdminDashboardProps {
  user: User;
  systemUsers: SystemUserAccount[];
  onUpdateUserRole: (userId: string, newRole: UserRole) => void;
  onToggleUserStatus?: (userId: string) => void;
  onDeleteUserAccount?: (userId: string) => boolean | void;
  allRecipes: Recipe[];
  customRecipes?: Recipe[];
  submissions: DishVerificationSubmission[];
  leaderboard: LeaderboardUser[];
  onApproveSubmission: (submissionId: string, score: number, xp: number, feedback: string) => void;
  onRejectSubmission: (submissionId: string, reason: string) => void;
  onApproveModerationItem?: (recipeId: string) => Promise<boolean | void> | void;
  onRejectModerationItem?: (recipeId: string, reason: string) => Promise<boolean | void> | void;
  onRefreshModeration?: () => Promise<void> | void;
  onDeleteRecipe: (recipeId: string) => void;
  deletableRecipeIds?: Set<string>;
  postReports?: PostReport[];
  onResolveReport?: (reportId: string, status: 'reviewed' | 'dismissed') => void;
  onOpenCreateRecipe: () => void;
  onSelectRecipeForDetail: (recipe: Recipe) => void;
  onRewardUserXP: (userIdOrName: string, xpAmount: number) => void;
  onExitAdmin: () => void;
  language: Language;
  onPublishedWorldDishes: () => Promise<void>;
  dishSyncState?: DishSyncState;
  syncingDishes?: boolean;
  onSyncDailyDishes?: () => Promise<void>;
  verificationVersion: number;
  onVerificationChange: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  systemUsers,
  onUpdateUserRole,
  onToggleUserStatus,
  onDeleteUserAccount,
  allRecipes,
  customRecipes = [],
  submissions,
  leaderboard,
  onApproveSubmission,
  onRejectSubmission,
  onApproveModerationItem,
  onRejectModerationItem,
  onRefreshModeration,
  onDeleteRecipe,
  deletableRecipeIds,
  postReports = [],
  onResolveReport,
  onOpenCreateRecipe,
  onSelectRecipeForDetail,
  onRewardUserXP,
  onExitAdmin,
  language,
  onPublishedWorldDishes,
  dishSyncState,
  syncingDishes = false,
  onSyncDailyDishes,
  verificationVersion,
  onVerificationChange,
}) => {
  const isEn = language === 'en';
  const isAdmin = user.role === 'admin';

  const [activeAdminTab, setActiveAdminTab] = useState<'verifications' | 'moderation' | 'memberships' | 'recipes' | 'world' | 'reports' | 'rbac' | 'analytics'>('verifications');

  // Community post & member recipe moderation queue
  const [moderationFilter, setModerationFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [rejectingModerationKey, setRejectingModerationKey] = useState<string | null>(null);
  const [moderationRejectReason, setModerationRejectReason] = useState('');
  const [busyModerationId, setBusyModerationId] = useState<string | null>(null);
  const [refreshingModeration, setRefreshingModeration] = useState(false);

  const pendingModerationItems = useMemo(
    () => customRecipes.filter((r) => !r.isPrivate && r.moderationStatus === 'pending'),
    [customRecipes]
  );
  const approvedModerationItems = useMemo(
    () => customRecipes.filter((r) => !r.isPrivate && r.moderationStatus === 'approved' && r.postType !== 'announcement'),
    [customRecipes]
  );
  const rejectedModerationItems = useMemo(
    () => customRecipes.filter((r) => !r.isPrivate && r.moderationStatus === 'rejected'),
    [customRecipes]
  );
  const visibleModerationItems =
    moderationFilter === 'pending'
      ? pendingModerationItems
      : moderationFilter === 'approved'
        ? approvedModerationItems
        : rejectedModerationItems;
  const pendingReportsCount = postReports.filter((r) => r.status === 'pending').length;

  // RBAC user management filter states
  const [rbacSearch, setRbacSearch] = useState('');
  const [rbacRoleFilter, setRbacRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [roleChangeSuccessMessage, setRoleChangeSuccessMessage] = useState<string>('');
  const roleMessageTimerRef = useRef<number | null>(null);
  const flashRoleMessage = (msg: string) => {
    setRoleChangeSuccessMessage(msg);
    if (roleMessageTimerRef.current !== null) window.clearTimeout(roleMessageTimerRef.current);
    roleMessageTimerRef.current = window.setTimeout(() => setRoleChangeSuccessMessage(''), 4000);
  };
  useEffect(() => {
    return () => {
      if (roleMessageTimerRef.current !== null) window.clearTimeout(roleMessageTimerRef.current);
    };
  }, []);
  const [accountToDelete, setAccountToDelete] = useState<SystemUserAccount | null>(null);
  
  // Verification moderation state
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [reviewingSubmission, setReviewingSubmission] = useState<DishVerificationSubmission | null>(null);
  const [reviewScore, setReviewScore] = useState<number>(9.5);
  const [reviewXP, setReviewXP] = useState<number>(200);
  const [reviewFeedback, setReviewFeedback] = useState<string>('Món ăn trình bày rất bắt mắt, chuẩn định lượng và màu sắc hấp dẫn. Chúc mừng bạn đã hoàn thành xuất sắc!');
  const [rejectReason, setRejectReason] = useState<string>('Ảnh thành phẩm không rõ nét hoặc chưa khớp với công thức nấu. Bạn vui lòng chụp lại nhé.');

  useModalA11y(!!reviewingSubmission, () => setReviewingSubmission(null));
  useModalA11y(!!accountToDelete, () => setAccountToDelete(null));

  // Recipe management state
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeCountryFilter, setRecipeCountryFilter] = useState('all');
  const [recipeZoneFilter, setRecipeZoneFilter] = useState<string>('all');

  // User management state
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserForReward, setSelectedUserForReward] = useState<string | null>(null);
  const [customXPAmount, setCustomXPAmount] = useState<number>(100);

  // Filtered submissions
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      if (filterStatus === 'all') return true;
      return s.status === filterStatus;
    });
  }, [submissions, filterStatus]);

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;
  const approvedCount = submissions.filter((s) => s.status === 'approved').length;
  const rejectedCount = submissions.filter((s) => s.status === 'rejected').length;

  // Membership moderation: chef/restaurant verification and simulated monthly plans
  const [membershipRecords, setMembershipRecords] = useState(() => listVerifications());
  const [membershipFilter, setMembershipFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [rejectingMembership, setRejectingMembership] = useState<string | null>(null);
  const [membershipRejectNote, setMembershipRejectNote] = useState('');

  useEffect(() => {
    setMembershipRecords(listVerifications());
  }, [verificationVersion]);

  const membershipPendingCount = membershipRecords.filter((entry) => entry.record.status === 'pending').length;
  const visibleMemberships = membershipRecords.filter((entry) =>
    membershipFilter === 'all' ? true : entry.record.status === membershipFilter
  );

  const refreshMemberships = () => {
    setMembershipRecords(listVerifications());
    onVerificationChange();
  };

  const handleApproveMembership = (email: string) => {
    reviewVerification(email, 'approved');
    setRejectingMembership(null);
    refreshMemberships();
  };

  const handleRejectMembership = (email: string) => {
    reviewVerification(email, 'rejected', membershipRejectNote);
    setRejectingMembership(null);
    setMembershipRejectNote('');
    refreshMemberships();
  };

  const handleRenewMembership = (email: string) => {
    renewVerificationPlan(email);
    refreshMemberships();
  };

  // Filtered recipes
  const filteredRecipes = useMemo(() => {
    return allRecipes.filter((r) => {
      if (recipeSearch.trim()) {
        const query = recipeSearch.toLowerCase();
        const matchTitle = r.title.toLowerCase().includes(query) || (r.titleEn && r.titleEn.toLowerCase().includes(query));
        const matchCountry = r.country && r.country.toLowerCase().includes(query);
        const matchTag = r.tags.some((t) => t.toLowerCase().includes(query));
        if (!matchTitle && !matchCountry && !matchTag) return false;
      }
      if (recipeCountryFilter !== 'all') {
        const match =
          (r.countryCode && r.countryCode.toLowerCase() === recipeCountryFilter.toLowerCase()) ||
          (r.country && r.country.toLowerCase().includes(recipeCountryFilter.toLowerCase()));
        if (!match) return false;
      }
      if (recipeZoneFilter !== 'all' && r.cuisineZone !== recipeZoneFilter) {
        return false;
      }
      return true;
    });
  }, [allRecipes, recipeSearch, recipeCountryFilter, recipeZoneFilter]);

  // Filtered system users for RBAC management
  const filteredSystemUsers = useMemo(() => {
    return systemUsers.filter((u) => {
      if (rbacRoleFilter !== 'all' && u.role !== rbacRoleFilter) {
        return false;
      }
      if (rbacSearch.trim()) {
        const q = rbacSearch.toLowerCase();
        const matchName = u.name.toLowerCase().includes(q);
        const matchEmail = u.email.toLowerCase().includes(q);
        const matchPhone = u.phone ? u.phone.includes(q) : false;
        if (!matchName && !matchEmail && !matchPhone) return false;
      }
      return true;
    });
  }, [systemUsers, rbacRoleFilter, rbacSearch]);

  const adminCount = systemUsers.filter((u) => u.role === 'admin').length;
  const standardUserCount = systemUsers.filter((u) => u.role === 'user').length;

  // Handle Approve Submission
  const handleConfirmApproval = () => {
    if (!reviewingSubmission) return;
    onApproveSubmission(
      reviewingSubmission.id,
      reviewScore,
      reviewXP,
      reviewFeedback.trim() || 'Thành phẩm nấu ăn xuất sắc, đạt chuẩn món ngon gia đình.'
    );
    if (!prefersReducedMotion()) confetti({ disableForReducedMotion: true, particleCount: 70, spread: 60, origin: { y: 0.6 } });
    setReviewingSubmission(null);
  };

  // Handle Reject Submission
  const handleConfirmRejection = () => {
    if (!reviewingSubmission) return;
    onRejectSubmission(
      reviewingSubmission.id,
      rejectReason.trim() || 'Hình ảnh chưa đạt tiêu chuẩn phê duyệt.'
    );
    setReviewingSubmission(null);
  };

  // Handle quick reward XP
  const handleReward = (userName: string, amount: number) => {
    onRewardUserXP(userName, amount);
    if (!prefersReducedMotion()) confetti({ disableForReducedMotion: true, particleCount: 50, spread: 50, origin: { y: 0.6 } });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner: Admin Authentication and Identity */}
      <div className="bg-gradient-to-r from-stone-900 via-rose-950 to-stone-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-rose-900/40 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                    <span>{isEn ? 'Admin Portal' : 'Quản Trị Viên (Admin)'}</span>
                  </span>

                  <span className="text-xs text-rose-300">
                    {isEn ? 'Signed in as' : 'Tài khoản:'} <strong className="text-white">{user.name} ({user.email})</strong>
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-heading font-semibold tracking-tight">
                  {isEn ? 'Culinary Platform Command Center' : 'Bảng Điều Khiển Quản Trị Bếp Việt'}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-stone-300 max-w-2xl leading-relaxed">
                  {isEn
                    ? 'Full platform administration: manage recipes, world sync feeds, dish approvals, and user accounts.'
                    : 'Toàn quyền quản trị hệ thống: quản lý công thức, nguồn đồng bộ món thế giới, kiểm duyệt thành phẩm và quản lý tài khoản người dùng.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={onOpenCreateRecipe}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2"
              >
                <span>{isEn ? 'Add Global Recipe' : 'Thêm Món Mới'}</span>
              </button>
              <button
                onClick={onExitAdmin}
                className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-stone-200 hover:text-white rounded-xl text-xs sm:text-sm font-semibold transition-[color,background-color,border-color,box-shadow,transform] border border-white/15 flex items-center gap-2"
              >
                <span>{isEn ? 'Back to User View' : 'Quay Lại Giao Diện Người Dùng'}</span>
              </button>
            </div>
          </div>

          {/* Quick Summary Metrics Row */}
          <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
              <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
                {isEn ? 'Pending Submissions' : 'Ảnh Chờ Phê Duyệt'}
              </span>
              <span className="text-xl sm:text-2xl font-black text-amber-400 mt-1 block tabular-nums">
                {pendingCount}
              </span>
            </div>

            <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
              <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
                {isEn ? 'Total Recipes' : 'Tổng Số Công Thức'}
              </span>
              <span className="text-xl sm:text-2xl font-black text-rose-400 mt-1 block tabular-nums">
                {allRecipes.length}
              </span>
            </div>

            <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
              <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
                {isEn ? 'Approved Dishes' : 'Thành Phẩm Đã Duyệt'}
              </span>
              <span className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 block tabular-nums">
                {approvedCount}
              </span>
            </div>

            <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
              <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
                {isEn ? 'System Accounts' : 'Tài Khoản Hệ Thống'}
              </span>
              <span className="text-xl sm:text-2xl font-black text-sky-400 mt-1 block tabular-nums">
                {systemUsers.length}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="flex items-center gap-2 border-b border-stone-200 dark:border-stone-800 pb-2 overflow-x-auto custom-scrollbar max-sm:[&_button]:min-h-11">
          <button
            onClick={() => setActiveAdminTab('verifications')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'verifications'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'Cooking Verifications' : 'Duyệt Ảnh Nấu Ăn'}</span>
            {pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 font-black text-[11px]">
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveAdminTab('moderation')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'moderation'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'Post & Recipe Queue' : 'Duyệt Bài & Công Thức'}</span>
            {pendingModerationItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 font-black text-[11px]">
                {pendingModerationItems.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveAdminTab('memberships')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'memberships'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'Badges & Monthly Plans' : 'Xác Minh & Gói Tháng'}</span>
            {membershipPendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 font-black text-[11px]">
                {membershipPendingCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveAdminTab('recipes')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'recipes'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'Global Recipe Catalog' : 'Quản Lý Công Thức Quốc Tế'}</span>
            <span className="text-xs text-stone-400">({allRecipes.length})</span>
          </button>

          <button
            onClick={() => setActiveAdminTab('world')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'world'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'Daily World Dishes' : 'Món Thế Giới Hằng Ngày'}</span>
          </button>
          <button
            onClick={() => setActiveAdminTab('reports')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'reports'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'Community Reports' : 'Báo Cáo Vi Phạm'}</span>
            {pendingReportsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 font-black text-[11px]">
                {pendingReportsCount}
              </span>
            )}
          </button>

          {/* TAB: Phân Quyền & Quản Lý Tài Khoản */}
          {isAdmin && (
            <button
              onClick={() => setActiveAdminTab('rbac')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
                activeAdminTab === 'rbac'
                  ? 'bg-gradient-to-r from-rose-600 to-amber-600 text-white shadow-md'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border border-rose-300/80 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40'
              }`}
            >
              <span>{isEn ? 'User Permissions' : 'Phân Quyền & Quản Lý Người Dùng'}</span>
              <span className="px-2 py-0.5 rounded-full bg-black/20 text-amber-200 text-[10px] font-black">
                {systemUsers.length}
              </span>
            </button>
          )}

          <button
            onClick={() => setActiveAdminTab('analytics')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2 whitespace-nowrap ${
              activeAdminTab === 'analytics'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>{isEn ? 'System Analytics' : 'Báo Cáo & Thống Kê'}</span>
          </button>
        </div>

      {/* TAB CONTENT 1: COOKING PHOTO VERIFICATION MODERATION */}
      {activeAdminTab === 'verifications' && (
        <div className="space-y-6">
          {/* Status filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider mr-2">
                {isEn ? 'Filter Submissions:' : 'Trạng thái kiểm duyệt:'}
              </span>
              <button
                onClick={() => setFilterStatus('pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'pending'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {isEn ? 'Pending' : 'Chờ Duyệt'} ({pendingCount})
              </button>
              <button
                onClick={() => setFilterStatus('approved')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'approved'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {isEn ? 'Approved' : 'Đã Phê Duyệt'} ({approvedCount})
              </button>
              <button
                onClick={() => setFilterStatus('rejected')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'rejected'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {isEn ? 'Rejected' : 'Từ Chối'} ({rejectedCount})
              </button>
              <button
                onClick={() => setFilterStatus('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'all'
                    ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-900'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {isEn ? 'All' : 'Tất Cả'} ({submissions.length})
              </button>
            </div>

            <span className="text-xs text-stone-500 dark:text-stone-400">
              XP từ ảnh chỉ cộng sau khi duyệt. Bảng xếp hạng dùng tổng XP tài khoản, gồm cả thưởng thử thách.
            </span>
          </div>

          {/* Submissions List */}
          {filteredSubmissions.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                {isEn ? 'No submissions found in this tab' : 'Không có ảnh chụp nào trong mục này'}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-md mx-auto">
                {filterStatus === 'pending'
                  ? 'Hiện tại không còn ảnh nấu ăn nào chờ kiểm duyệt. Mọi thành phẩm của người dùng đã được xử lý.'
                  : 'Hãy chọn bộ lọc trạng thái khác để xem lịch sử kiểm duyệt.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredSubmissions.map((sub) => {
                const isPending = sub.status === 'pending';
                const isApproved = sub.status === 'approved';
                const isRejected = sub.status === 'rejected';

                return (
                  <div
                    key={sub.id}
                    className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      {/* Photo Header */}
                      <div className="relative aspect-[4/3] bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <img loading="lazy" decoding="async"
                          src={sub.photoUrl}
                          alt={sub.recipeTitle}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-3 left-3">
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm ${
                              isPending
                                ? 'bg-amber-500 text-stone-950'
                                : isApproved
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                            }`}
                          >
                            {isPending
                              ? 'Chờ Duyệt'
                              : isApproved
                              ? 'Đã Duyệt (+ ' + sub.xpAwarded + ' XP)'
                              : 'Bị Từ Chối'}
                          </span>
                        </div>
                        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-semibold backdrop-blur-sm">
                          {formatSubmissionTime(sub.submittedAt, language, true)}
                        </div>
                      </div>

                      {/* Content details */}
                      <div className="p-5 space-y-3">
                        {/* User author info */}
                        <div className="flex items-center gap-3">
                          <img loading="lazy" decoding="async"
                            src={sub.userAvatar}
                            alt={sub.userName}
                            className="w-9 h-9 rounded-full object-cover ring-2 ring-stone-200 dark:ring-stone-700"
                          />
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                              {sub.userName}
                            </h4>
                            <span className="text-[11px] text-stone-500 block truncate">
                              ID: {sub.userId}
                            </span>
                          </div>
                        </div>

                        <div>
                          <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                            Món Ăn Nấu Thành Phẩm:
                          </span>
                          <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 line-clamp-1">
                            {sub.recipeTitle}
                          </h3>
                        </div>

                        {/* Note from user */}
                        {sub.note && (
                          <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl text-xs text-stone-600 dark:text-stone-300 border border-stone-200/60 dark:border-stone-700/60">
                            <span className="font-bold block text-stone-500 text-[10px] uppercase">
                              Ghi chú từ người nấu:
                            </span>
                            <p className="mt-0.5 italic">"{sub.note}"</p>
                          </div>
                        )}

                        {/* Chef Feedback if already moderated */}
                        {sub.chefFeedback && (
                          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                            <div className="flex items-center justify-between font-bold text-[11px] mb-1">
                              <span>Nhận xét của Admin / Bếp Trưởng:</span>
                              <span>{sub.score}/10 Điểm</span>
                            </div>
                            <p>{sub.chefFeedback}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="p-5 pt-0">
                      {isPending ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setReviewingSubmission(sub);
                              setReviewScore(9.5);
                              setReviewXP(200);
                              setReviewFeedback('Món ăn trình bày chuẩn chỉnh, màu sắc hấp dẫn. Chúc mừng bạn đã hoàn thành xuất sắc!');
                            }}
                            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Duyệt & Tặng Điểm</span>
                          </button>
                          <button
                            onClick={() => {
                              setReviewingSubmission(sub);
                              setRejectReason('Ảnh chưa khớp với món ăn hoặc góc chụp không rõ. Bạn vui lòng chụp lại nhé.');
                            }}
                            className="py-2.5 px-3 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900 transition-colors"
                          >
                            Từ Chối
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-xs text-stone-500 pt-2 border-t border-stone-100 dark:border-stone-800">
                          <span>Trạng thái: <strong>{isApproved ? 'Đã cộng vào BXH' : 'Đã gửi lý do từ chối'}</strong></span>
                          <button
                            onClick={() => {
                              setReviewingSubmission(sub);
                              setReviewScore(sub.score || 9);
                              setReviewXP(sub.xpAwarded || 150);
                              setReviewFeedback(sub.chefFeedback || '');
                            }}
                            className="text-rose-600 dark:text-rose-400 font-bold hover:underline"
                          >
                            Xem Chi Tiết
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {reviewingSubmission && createPortal(
            <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overscroll-contain">
              <div role="dialog" aria-modal="true" aria-labelledby="submission-review-title" className="bg-white dark:bg-stone-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="shrink-0 px-4 py-4 sm:px-6 bg-gradient-to-r from-stone-900 to-rose-950 text-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-rose-300 block">Thẩm Định Thành Phẩm</span>
                    <h3 id="submission-review-title" className="text-base sm:text-lg font-heading font-semibold break-words">{reviewingSubmission.recipeTitle}</h3>
                  </div>
                  <button type="button" onClick={() => setReviewingSubmission(null)} aria-label="Đóng hộp duyệt ảnh" className="h-11 w-11 shrink-0 flex items-center justify-center text-stone-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors">
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                <div data-review-scroll tabIndex={0} aria-label="Nội dung duyệt ảnh, cuộn để xem thêm" className="min-h-0 flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-600">
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                    <img decoding="async" src={reviewingSubmission.photoUrl} alt={reviewingSubmission.recipeTitle} className="w-full h-full object-contain" />
                  </div>

                  <div className="flex items-center gap-3 p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl">
                    <img decoding="async" src={reviewingSubmission.userAvatar} alt={reviewingSubmission.userName} className="w-10 h-10 shrink-0 rounded-full object-cover" />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-stone-900 dark:text-stone-100 block break-words">Đầu bếp gửi ảnh: {reviewingSubmission.userName}</span>
                      <span className="text-[11px] text-stone-500 dark:text-stone-400">Thời gian gửi: {formatSubmissionTime(reviewingSubmission.submittedAt, language)}</span>
                    </div>
                  </div>

                  {reviewingSubmission.note && <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed dark:border-amber-900 dark:bg-amber-950/30">
                    <span className="font-bold text-amber-800 dark:text-amber-300">Ghi chú từ người nấu</span>
                    <p className="mt-1 whitespace-pre-wrap break-words text-stone-700 dark:text-stone-300">{reviewingSubmission.note}</p>
                  </div>}

                  {reviewingSubmission.status === 'pending' ? (
                    <>
                      <div>
                        <label htmlFor="submission-score" className="flex items-center justify-between gap-3 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                          <span>Điểm đánh giá món ăn (Thang 10):</span>
                          <span className="text-rose-600 dark:text-rose-400 text-sm font-black tabular-nums">{reviewScore} / 10</span>
                        </label>
                        <input id="submission-score" type="range" min="5" max="10" step="0.5" value={reviewScore} onChange={(e) => setReviewScore(Number(e.target.value))} className="w-full min-h-11 accent-rose-600" />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs font-bold text-stone-700 dark:text-stone-300 mb-2">
                          <span>Điểm kinh nghiệm trao thưởng (XP):</span>
                          <span className="text-amber-700 dark:text-amber-400 text-sm font-black tabular-nums">+{reviewXP} XP</span>
                        </div>
                        <div role="group" aria-label="Điểm kinh nghiệm trao thưởng" className="grid grid-cols-5 gap-1.5 sm:gap-2">
                          {[100, 150, 200, 250, 300].map((xp) => <button key={xp} type="button" aria-pressed={reviewXP === xp} onClick={() => setReviewXP(xp)} className={`min-h-11 rounded-lg text-xs font-bold transition-colors ${reviewXP === xp ? 'bg-amber-500 text-stone-950 font-black' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'}`}>+{xp}</button>)}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="submission-feedback" className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">Lời nhận xét & động viên của Bếp Trưởng:</label>
                        <textarea id="submission-feedback" rows={3} value={reviewFeedback} onChange={(e) => setReviewFeedback(e.target.value)} className="w-full p-3 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500" />
                      </div>

                      <div className="pt-3 border-t border-stone-200 dark:border-stone-800">
                        <label htmlFor="submission-rejection" className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">Nếu từ chối, lý do gửi cho người dùng:</label>
                        <input id="submission-rejection" type="text" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className="w-full min-h-11 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500" />
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 p-4 text-xs space-y-2">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${reviewingSubmission.status === 'approved' ? 'bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200' : 'bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200'}`}>
                        {reviewingSubmission.status === 'approved' ? 'Đã duyệt' : 'Đã từ chối'}
                      </span>
                      {reviewingSubmission.status === 'approved' && (
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500">Điểm và XP đã chốt:</span>
                          <strong className="text-stone-800 dark:text-stone-200 tabular-nums">{reviewingSubmission.score}/10 · +{reviewingSubmission.xpAwarded} XP</strong>
                        </div>
                      )}
                      {reviewingSubmission.chefFeedback && (
                        <p className="text-stone-700 dark:text-stone-300 leading-relaxed">"{reviewingSubmission.chefFeedback}"</p>
                      )}
                      <p className="text-stone-500">Ảnh đã xử lý xong nên không thể duyệt lại hay cộng XP thêm.</p>
                    </div>
                  )}
                </div>

                {reviewingSubmission.status === 'pending' ? (
                  <div className="shrink-0 p-3 sm:px-6 sm:py-4 bg-stone-50 dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-800 grid grid-cols-2 gap-2">
                    <button type="button" onClick={handleConfirmRejection} className="min-h-11 px-3 bg-rose-100 dark:bg-rose-950/60 hover:bg-rose-200 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-bold transition-colors">Xác Nhận Từ Chối</button>
                    <button type="button" onClick={handleConfirmApproval} className="min-h-11 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-md transition-colors flex items-center justify-center gap-1.5"><CheckCircle2 className="w-4 h-4 shrink-0" /><span>Phê Duyệt & Trao Điểm</span></button>
                  </div>
                ) : (
                  <div className="shrink-0 p-3 sm:px-6 sm:py-4 bg-stone-50 dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-800">
                    <button type="button" onClick={() => setReviewingSubmission(null)} className="w-full min-h-11 px-3 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-100 rounded-xl text-xs font-bold transition-colors">Đóng</button>
                  </div>
                )}
              </div>
            </div>, document.body
          )}
        </div>
      )}

      {/* TAB CONTENT 1a: COMMUNITY POSTS & MEMBER RECIPES MODERATION */}
      {activeAdminTab === 'moderation' && (
        <div className="space-y-4">
          <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {isEn ? 'Community Posts & Member Recipes Queue' : 'Hàng Đợi Duyệt Bài Viết Cộng Đồng & Công Thức'}
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                {isEn
                  ? 'Approve public member posts and recipes so they appear in Community and Discover.'
                  : 'Duyệt bài viết cộng đồng và công thức công khai của thành viên trước khi hiển thị công khai.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {onRefreshModeration && (
                <button
                  type="button"
                  disabled={refreshingModeration}
                  onClick={async () => {
                    if (refreshingModeration) return;
                    setRefreshingModeration(true);
                    try { await onRefreshModeration(); } finally { setRefreshingModeration(false); }
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 disabled:opacity-50 text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingModeration ? 'animate-spin' : ''}`} />
                  <span>{isEn ? 'Refresh' : 'Làm mới'}</span>
                </button>
              )}
              {(
                [
                  { id: 'pending', label: isEn ? `Pending (${pendingModerationItems.length})` : `Chờ duyệt (${pendingModerationItems.length})` },
                  { id: 'approved', label: isEn ? `Approved (${approvedModerationItems.length})` : `Đã duyệt (${approvedModerationItems.length})` },
                  { id: 'rejected', label: isEn ? `Rejected (${rejectedModerationItems.length})` : `Bị từ chối (${rejectedModerationItems.length})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setModerationFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    moderationFilter === pill.id
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {visibleModerationItems.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2.5" />
              <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {moderationFilter === 'pending'
                  ? isEn ? 'No pending posts or recipes' : 'Không có bài viết hay công thức nào chờ duyệt'
                  : isEn ? 'No items in this filter' : 'Chưa có mục nào trong bộ lọc này'}
              </h4>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleModerationItems.map((item) => {
                const isPost = isNonRecipeCommunityPost(item);
                const isPendingItem = item.moderationStatus === 'pending';
                const isRejectedItem = item.moderationStatus === 'rejected';
                const reviewKey = item.serverRevision ?? item.id;
                const isRejectingThis = rejectingModerationKey === reviewKey;
                const itemTitle = (isEn && item.titleEn ? item.titleEn : item.title) || (isPost ? (isEn ? 'Community post' : 'Bài viết cộng đồng') : (isEn ? 'Untitled recipe' : 'Công thức chưa đặt tên'));

                return (
                  <article
                    key={item.id}
                    className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3 shadow-xs flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={item.author.name}
                            avatar={item.author.avatar}
                            seed={item.author.id || item.author.name}
                            className="w-9 h-9 rounded-full shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                              {item.author.name}
                            </p>
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                              {item.author.email || item.author.id} · {formatSubmissionTime(item.updatedAt || item.createdAt || '', language)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPost
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60'
                          }`}>
                            {isPost ? (isEn ? 'Community Post' : 'Bài viết Cộng đồng') : (isEn ? 'Member Recipe' : 'Công thức nấu ăn')}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPendingItem
                              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                              : isRejectedItem
                                ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                                : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                          }`}>
                            {isPendingItem ? (isEn ? 'Pending' : 'Chờ duyệt') : isRejectedItem ? (isEn ? 'Rejected' : 'Bị từ chối') : (isEn ? 'Approved' : 'Đã duyệt')}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 break-words">
                          {itemTitle}
                        </h4>
                        {item.description && (
                          <p className="text-xs text-stone-600 dark:text-stone-300 whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed">
                            {isEn && item.descriptionEn ? item.descriptionEn : item.description}
                          </p>
                        )}
                      </div>

                      {item.image && (
                        <div className="rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 max-h-48">
                          <img
                            src={resolveLocalImage(item.image) || getFallbackDishImage(item)}
                            alt={itemTitle}
                            onError={(e) => handleRecipeImageError(e, item)}
                            className="w-full h-44 object-contain"
                          />
                        </div>
                      )}

                      {!isPost && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                          <span>{timeLabel(item, isEn)}</span>
                          <span>·</span>
                          <span>{item.ingredients.length} {isEn ? 'ingredients' : 'nguyên liệu'}</span>
                          <span>·</span>
                          <span>{item.steps.length} {isEn ? 'steps' : 'bước nấu'}</span>
                        </div>
                      )}

                      {isPost && (item.communityMeta?.location || item.communityMeta?.topic) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                          {item.communityMeta?.topic && <span>#{item.communityMeta.topic}</span>}
                          {item.communityMeta?.location && <span>{item.communityMeta.location}</span>}
                        </div>
                      )}

                      {isRejectedItem && item.moderationNote && (
                        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200">
                          <span className="font-bold">{isEn ? 'Rejection reason:' : 'Lý do từ chối:'}</span>{' '}
                          <span>{item.moderationNote}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
                      {isPendingItem && isRejectingThis && (
                        <div className="space-y-2">
                          <label htmlFor={`mod-reject-${item.id}`} className="block text-[11px] font-bold text-stone-600 dark:text-stone-300">
                            {isEn ? 'Reason for rejection (required):' : 'Lý do từ chối (bắt buộc):'}
                          </label>
                          <input
                            id={`mod-reject-${item.id}`}
                            type="text"
                            maxLength={500}
                            value={moderationRejectReason}
                            onChange={(e) => setModerationRejectReason(e.target.value)}
                            placeholder={isEn ? 'Explain what needs to be fixed...' : 'Nhập lý do để tác giả chỉnh sửa...'}
                            className="w-full min-h-10 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingModerationKey(null);
                                setModerationRejectReason('');
                              }}
                              className="min-h-9 px-3 rounded-lg text-xs font-semibold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200"
                            >
                              {isEn ? 'Cancel' : 'Hủy'}
                            </button>
                            <button
                              type="button"
                              disabled={!moderationRejectReason.trim() || busyModerationId === item.id}
                              onClick={async () => {
                                if (!moderationRejectReason.trim() || busyModerationId === item.id) return;
                                setBusyModerationId(item.id);
                                try {
                                  if (!await onRejectModerationItem?.(item.id, moderationRejectReason.trim())) return;
                                  setRejectingModerationKey(null);
                                  setModerationRejectReason('');
                                } finally {
                                  setBusyModerationId(null);
                                }
                              }}
                              className="min-h-9 px-3.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white"
                            >
                              {isEn ? 'Confirm reject' : 'Xác nhận từ chối'}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        {!isPost ? (
                          <button
                            type="button"
                            onClick={() => onSelectRecipeForDetail(item)}
                            className="min-h-9 px-3 rounded-lg text-xs font-semibold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700"
                          >
                            {isEn ? 'View recipe' : 'Xem công thức'}
                          </button>
                        ) : <span />}

                        {isPendingItem && !isRejectingThis && (
                          <div className="flex items-center gap-2 ml-auto">
                            <button
                              type="button"
                              disabled={busyModerationId === item.id}
                              onClick={() => {
                                setRejectingModerationKey(reviewKey);
                                setModerationRejectReason('');
                              }}
                              className="min-h-9 px-3 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900"
                            >
                              {isEn ? 'Reject' : 'Từ chối'}
                            </button>
                            <button
                              type="button"
                              disabled={busyModerationId === item.id}
                              onClick={async () => {
                                if (busyModerationId === item.id) return;
                                setBusyModerationId(item.id);
                                try { await onApproveModerationItem?.(item.id); } finally { setBusyModerationId(null); }
                              }}
                              className="min-h-9 px-3.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-xs inline-flex items-center gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Approve & Publish' : 'Phê duyệt công khai'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT 1b: CHEF / RESTAURANT MEMBERSHIPS */}
      {activeAdminTab === 'memberships' && (
        <div className="space-y-4">
          <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {isEn ? 'Chef & restaurant verification' : 'Xác minh đầu bếp & nhà hàng'}
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                {isEn
                  ? 'Approve to grant the badge and activate a simulated 30-day plan. No payment is processed in this version.'
                  : 'Duyệt để cấp huy hiệu và kích hoạt gói thành viên 30 ngày trải nghiệm.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setMembershipFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    membershipFilter === status
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {status === 'pending'
                    ? `${isEn ? 'Pending' : 'Chờ duyệt'} (${membershipPendingCount})`
                    : status === 'approved'
                      ? isEn ? 'Approved' : 'Đã duyệt'
                      : status === 'rejected'
                        ? isEn ? 'Rejected' : 'Từ chối'
                        : isEn ? 'All' : 'Tất cả'}
                </button>
              ))}
            </div>
          </div>

          {visibleMemberships.length === 0 ? (
            <div className="p-10 bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-center">
              <BadgeCheck className="w-8 h-8 mx-auto text-stone-300 dark:text-stone-600" />
              <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
                {isEn ? 'No applications in this list.' : 'Không có hồ sơ nào trong danh sách này.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleMemberships.map(({ email, record }) => {
                const plan = VERIFICATION_PLANS[record.kind];
                const planState = getPlanStatus(record);
                const isRejecting = rejectingMembership === email;
                const displayDate = (value?: string) =>
                  value ? value.split('-').reverse().join('/') : '';
                return (
                  <div
                    key={email}
                    className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 flex-wrap">
                          {record.kind === 'restaurant' ? (
                            <Store className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />
                          )}
                          <span className="break-words">{record.profile.fullName}</span>
                          <VerifiedBadge kind={record.kind} language={language} />
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 break-all">{email}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
                          record.status === 'pending'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                            : record.status === 'approved'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {record.status === 'pending'
                          ? isEn ? 'Pending' : 'Chờ duyệt'
                          : record.status === 'approved'
                            ? isEn ? 'Approved' : 'Đã duyệt'
                            : isEn ? 'Rejected' : 'Từ chối'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 text-[11px] text-stone-600 dark:text-stone-300">
                      <p>
                        <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Phone' : 'SĐT'}:</span>{' '}
                        <span className="font-semibold">{record.profile.phone}</span>
                      </p>
                      <p>
                        <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Birth date' : 'Ngày sinh'}:</span>{' '}
                        {displayDate(record.profile.birthDate)}
                      </p>
                      <p>
                        <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Submitted' : 'Gửi'}:</span>{' '}
                        {formatSubmissionTime(record.submittedAt, language, true)}
                      </p>
                      {record.kind === 'restaurant' && record.profile.restaurantName && (
                        <p className="sm:col-span-2">
                          <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Restaurant' : 'Nhà hàng'}:</span>{' '}
                          <span className="font-semibold">{record.profile.restaurantName}</span>
                        </p>
                      )}
                      {record.profile.specialty && (
                        <p>
                          <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Specialty' : 'Chuyên môn'}:</span>{' '}
                          {record.profile.specialty}
                        </p>
                      )}
                      {record.profile.address && (
                        <p className="sm:col-span-2">
                          <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Address' : 'Địa chỉ'}:</span>{' '}
                          {record.profile.address}
                        </p>
                      )}
                      {record.profile.openingDate && (
                        <p>
                          <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Opened' : 'Mở cửa'}:</span>{' '}
                          {displayDate(record.profile.openingDate)}
                        </p>
                      )}
                      {record.profile.cuisine && (
                        <p>
                          <span className="text-stone-400 dark:text-stone-500">{isEn ? 'Cuisine' : 'Ẩm thực'}:</span>{' '}
                          {record.profile.cuisine}
                        </p>
                      )}
                    </div>

                    {(record.profile.bio || record.profile.description) && (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                        {record.profile.bio || record.profile.description}
                      </p>
                    )}

                    {record.reviewNote && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        {isEn ? 'Reject reason: ' : 'Lý do từ chối: '}
                        {record.reviewNote}
                      </p>
                    )}

                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn ? 'Plan' : 'Gói'}: {plan.priceVnd.toLocaleString('vi-VN')} đ/
                      {isEn ? 'month' : 'tháng'} ·{' '}
                      {planState.state === 'active'
                        ? `${isEn ? 'active until' : 'hoạt động đến'} ${formatSubmissionTime(
                            record.planActiveUntil!,
                            language,
                            true,
                          )} (${planState.daysLeft} ${isEn ? 'days left' : 'ngày'})`
                        : planState.state === 'expired'
                          ? isEn ? 'expired' : 'đã hết hạn'
                          : isEn ? 'not activated' : 'chưa kích hoạt'}
                    </p>

                    {record.status === 'pending' && !isRejecting && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() => handleApproveMembership(email)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isEn ? 'Approve & activate 30 days' : 'Duyệt & kích hoạt 30 ngày'}
                        </button>
                        <button
                          onClick={() => {
                            setRejectingMembership(email);
                            setMembershipRejectNote('');
                          }}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 hover:bg-rose-200 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 transition-colors flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {isEn ? 'Reject' : 'Từ chối'}
                        </button>
                      </div>
                    )}

                    {isRejecting && (
                      <div className="space-y-2 pt-1">
                        <label
                          htmlFor={`membership-reject-${email}`}
                          className="text-[11px] font-bold text-stone-700 dark:text-stone-300"
                        >
                          {isEn ? 'Reason for rejection' : 'Lý do từ chối'}
                        </label>
                        <textarea
                          id={`membership-reject-${email}`}
                          value={membershipRejectNote}
                          onChange={(e) => setMembershipRejectNote(e.target.value)}
                          rows={2}
                          maxLength={300}
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 resize-none"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => handleRejectMembership(email)}
                            disabled={!membershipRejectNote.trim()}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors"
                          >
                            {isEn ? 'Confirm rejection' : 'Xác nhận từ chối'}
                          </button>
                          <button
                            onClick={() => {
                              setRejectingMembership(null);
                              setMembershipRejectNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
                          >
                            {isEn ? 'Cancel' : 'Hủy'}
                          </button>
                        </div>
                      </div>
                    )}

                    {record.status === 'approved' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() => handleRenewMembership(email)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {isEn ? 'Renew 30 days' : 'Gia hạn 30 ngày'}
                        </button>
                        {record.reviewedAt && (
                          <span className="text-[10px] text-stone-400 dark:text-stone-500">
                            {isEn ? 'Approved' : 'Duyệt'} {formatSubmissionTime(record.reviewedAt, language, true)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT 2: GLOBAL RECIPE CATALOG MANAGEMENT */}
      {activeAdminTab === 'recipes' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
                <input
                  type="text"
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder="Tìm theo tên món, nguyên liệu, quốc gia..."
                  className="w-full pl-10 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={onOpenCreateRecipe}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <span>Thêm Công Thức Mới</span>
                </button>
              </div>
            </div>

            {/* Country and Zone Selectors */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <span className="text-[11px] font-bold text-stone-400 flex items-center gap-1 mr-1">
                <span>Phân Vùng Quốc Gia:</span>
              </span>

              {COUNTRIES.map((c) => (
                <button
                  key={c.code}
                  onClick={() => setRecipeCountryFilter(c.code)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    recipeCountryFilter === c.code
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {isEn ? c.nameEn : c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Recipes Table / Grid */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs">
            <div className="p-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs text-stone-500 font-bold">
              <span>Hiển thị {filteredRecipes.length} công thức nấu ăn</span>
              <span>Quản lý danh mục món ăn phương Tây & toàn cầu</span>
            </div>

            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {filteredRecipes.map((r) => (
                <div
                  key={r.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <img loading="lazy" decoding="async"
                      src={resolveLocalImage(r.image) || getFallbackDishImage(r)}
                      alt={r.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleRecipeImageError(e, r)}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0 ring-1 ring-stone-200 dark:ring-stone-700"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold border border-rose-200 dark:border-rose-900">
                          {r.country || 'Việt Nam'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                          <span>{r.isPrivate ? (isEn ? 'Private' : 'Riêng Tư') : (isEn ? 'Public' : 'Công Khai')}</span>
                        </span>
                        <span className="text-xs text-stone-400">
                          {timeLabel(r, false)} · {r.calories} kcal · {r.servings} người ăn
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                        {r.title}
                      </h4>
                      <p className="text-xs text-stone-500 truncate max-w-lg mt-0.5">
                        {r.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      onClick={() => onSelectRecipeForDetail(r)}
                      className="px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
                    >
                      <span>Xem</span>
                    </button>
                    <button
                      disabled={deletableRecipeIds ? !deletableRecipeIds.has(r.id) : !r.isCustom}
                      onClick={() => {
                        if (confirm(`Bạn có chắc chắn muốn xóa công thức "${r.title}" khỏi hệ thống?`)) {
                          onDeleteRecipe(r.id);
                        }
                      }}
                      className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                      title={(deletableRecipeIds ? !deletableRecipeIds.has(r.id) : !r.isCustom) ? (isEn ? 'Built-in system recipe: cannot delete' : 'Món mặc định của hệ thống: không thể xóa') : 'Xóa công thức'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeAdminTab === 'world' && (
        <div className="space-y-5">
          <section className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  <Globe className="w-4 h-4" />
                  <span>{isEn ? 'GitHub & Open Recipe Feeds (Daily Auto-Sync)' : 'Nguồn Món Ăn Mở GitHub & TheMealDB (Cập Nhật Hằng Ngày)'}</span>
                </div>
                <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {isEn
                    ? `Catalog currently holds ${allRecipes.length} real recipes`
                    : `Kho hiện có ${allRecipes.length} công thức nấu ăn thật`}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {dishSyncState?.lastRunAt
                    ? isEn
                      ? `Last daily sync: ${formatSubmissionTime(dishSyncState.lastRunAt, language)} (+${dishSyncState.lastAddedCount} new dishes)`
                      : `Lần đồng bộ gần nhất: ${formatSubmissionTime(dishSyncState.lastRunAt, language)} (+${dishSyncState.lastAddedCount} món mới)`
                    : isEn
                      ? 'Automatically fetches fresh recipes once per day when online and via GitHub Actions.'
                      : 'Tự động lấy thêm món nấu ăn mới mỗi ngày khi trực tuyến và qua lịch GitHub Actions.'}
                </p>
              </div>
              {onSyncDailyDishes && (
                <button
                  type="button"
                  disabled={syncingDishes}
                  onClick={() => void onSyncDailyDishes()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingDishes ? 'animate-spin' : ''}`} />
                  <span>
                    {syncingDishes
                      ? isEn ? 'Syncing new recipes...' : 'Đang lấy món mới...'
                      : isEn ? 'Sync New Recipes Now' : 'Đồng bộ món mới ngay'}
                  </span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GITHUB_RECIPE_SOURCES.map((src) => (
                <a
                  key={src.id}
                  href={src.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/70 hover:border-amber-400 dark:hover:border-amber-600 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">{src.name}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">{src.repoUrl}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                </a>
              ))}
            </div>

            <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {isEn
                  ? 'Live Global New-Recipe Auto-Push Feeds (checked automatically)'
                  : 'Luồng Món Ăn Mới Ra Mắt Toàn Cầu (Tự động kiểm tra & đẩy lên Web/App)'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {LIVE_WORLD_RECIPE_SOURCES.map((src) => (
                  <a
                    key={src.id}
                    href={src.homepageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 hover:border-emerald-400 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-800 dark:text-stone-100 truncate">{src.name}</p>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400 truncate">{src.homepageUrl}</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </section>

          <WorldDishQueue language={language} onPublished={onPublishedWorldDishes} />
        </div>
      )}

      {/* TAB CONTENT 3: RBAC & USER ROLE MANAGEMENT */}
      {activeAdminTab === 'rbac' && isAdmin && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header & Success Alert */}
          <div className="p-6 bg-gradient-to-r from-stone-900 via-rose-950 to-stone-900 rounded-3xl border border-rose-800/50 text-white shadow-lg space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div>
                  <h3 className="text-lg font-heading font-semibold tracking-tight text-white flex items-center gap-2">
                    <span>Quản Lý & Phân Quyền Tài Khoản</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-[10px] font-black uppercase tracking-wider text-white">
                      Admin
                    </span>
                  </h3>
                  <p className="text-xs text-stone-300 mt-0.5 max-w-2xl leading-relaxed">
                    Quản trị hệ thống với 2 vai trò rõ ràng: <strong>Admin</strong> (Toàn quyền quản trị) và <strong>Người Dùng</strong>.
                  </p>
                </div>
              </div>
            </div>

            {/* Role Change Success Notification */}
            {roleChangeSuccessMessage && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/50 rounded-xl text-xs font-bold text-emerald-200 flex items-center gap-2 animate-in fade-in">
                <span>{roleChangeSuccessMessage}</span>
              </div>
            )}

            {/* Quick Metrics by Role */}
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10">
              <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                <span className="text-[11px] font-semibold text-stone-400 block">Tổng Tài Khoản</span>
                <span className="text-xl font-black text-white mt-0.5 block tabular-nums">{systemUsers.length}</span>
              </div>
              <div className="p-3 bg-rose-500/10 rounded-xl border border-rose-500/30">
                <span className="text-[11px] font-semibold text-rose-300 block">Admin</span>
                <span className="text-xl font-black text-rose-300 mt-0.5 block tabular-nums">{adminCount}</span>
              </div>
              <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/30">
                <span className="text-[11px] font-semibold text-emerald-300 block">Người Dùng</span>
                <span className="text-xl font-black text-emerald-300 mt-0.5 block tabular-nums">{standardUserCount}</span>
              </div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
              <input
                type="text"
                value={rbacSearch}
                onChange={(e) => setRbacSearch(e.target.value)}
                placeholder="Tìm theo tên, email hoặc SĐT..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              <span className="text-[11px] font-bold text-stone-400 mr-1 flex items-center gap-1">
                <span>Lọc vai trò:</span>
              </span>

              <button
                type="button"
                onClick={() => setRbacRoleFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  rbacRoleFilter === 'all'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                }`}
              >
                Tất cả ({systemUsers.length})
              </button>

              <button
                type="button"
                onClick={() => setRbacRoleFilter('admin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                  rbacRoleFilter === 'admin'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                }`}
              >
                <span>Admin ({adminCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setRbacRoleFilter('user')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  rbacRoleFilter === 'user'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                }`}
              >
                Người Dùng ({standardUserCount})
              </button>
            </div>
          </div>

          {/* Accounts RBAC Table */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs">
            <div className="p-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs text-stone-500 font-bold">
              <span>Danh Sách Tài Khoản Trong Hệ Thống ({filteredSystemUsers.length} tài khoản)</span>
              <span>Cấp quyền quản trị theo thời gian thực</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs lg:text-sm">
                <thead className="bg-stone-50 dark:bg-stone-800/60 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 font-bold">Thành Viên</th>
                    <th className="py-3 px-4 font-bold">Ngày Tham Gia</th>
                    <th className="py-3 px-4 font-bold">Hoạt Động</th>
                    <th className="py-3 px-4 font-bold">Vai Trò Hiện Tại</th>
                    <th className="py-3 px-4 font-bold text-center">Phân Quyền Hệ Thống</th>
                    <th className="py-3 px-4 font-bold text-right">Trạng Thái & Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {filteredSystemUsers.map((acc) => {
                    const isAccAdmin = acc.role === 'admin';
                    const isRootAdmin = acc.id === ROOT_ADMIN_ID;
                    const isCurrentActiveUser = acc.email.toLowerCase() === user.email.toLowerCase() || acc.id === user.id;

                    return (
                      <tr 
                        key={acc.id}
                        className={`hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors ${
                          isCurrentActiveUser ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''
                        }`}
                      >
                        {/* 1. Member info */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              name={acc.name}
                              avatar={acc.avatar}
                              seed={acc.id}
                              isAdmin={isAccAdmin}
                              className="w-10 h-10 rounded-full ring-2 ring-stone-200 dark:ring-stone-700"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-extrabold text-stone-900 dark:text-stone-100 text-sm">
                                  {acc.name}
                                </span>
                                {isCurrentActiveUser && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black uppercase">
                                    Bạn
                                  </span>
                                )}
                              </div>
                              <span className="text-stone-500 block text-[11px] font-mono truncate">
                                {acc.email}
                              </span>
                              {acc.phone && (
                                <span className="text-stone-400 block text-[10px]">
                                  SĐT: {acc.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. Joined Date */}
                        <td className="py-4 px-4 text-stone-600 dark:text-stone-300 text-xs">
                          <span className="font-medium block">{acc.joinedDate}</span>
                          <span className="text-[10px] text-stone-400">Cấp bởi: {acc.assignedBy || 'Admin'}</span>
                        </td>

                        {/* 3. Cooking Stats */}
                        <td className="py-4 px-4 text-stone-600 dark:text-stone-300">
                          <span className="font-bold text-stone-900 dark:text-stone-100 block">
                            {acc.dishesCooked} món đã nấu
                          </span>
                          <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                            {acc.xpPoints.toLocaleString()} XP
                          </span>
                        </td>

                        {/* 4. Current Role Badge */}
                        <td className="py-4 px-4">
                          {isAccAdmin ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white font-bold text-[11px] shadow-xs">
                              <span>Admin</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold text-[11px] border border-stone-200 dark:border-stone-700">
                              <span>Người Dùng</span>
                            </span>
                          )}
                        </td>

                        {/* 5. RBAC Action: Role Assignment Dropdown */}
                        <td className="py-4 px-4 text-center">
                          <div className="inline-flex items-center">
                            <CustomSelect<UserRole>
                              ariaLabel="Cấp quyền tài khoản"
                              size="sm"
                              align="right"
                              menuMinWidth={150}
                              value={acc.role}
                              options={[
                                { value: 'admin', label: 'Admin' },
                                { value: 'user', label: 'Người Dùng' },
                              ]}
                              onChange={(newRole) => {
                                if (isRootAdmin || newRole === acc.role) return;
                                onUpdateUserRole(acc.id, newRole);
                                if (!prefersReducedMotion()) confetti({ disableForReducedMotion: true, particleCount: 40, spread: 50, origin: { y: 0.6 } });
                                flashRoleMessage(
                                  `Đã cập nhật vai trò của "${acc.name}" thành: ${
                                    newRole === 'admin' ? 'Admin' : 'Người Dùng'
                                  }`
                                );
                                // timer managed by flashRoleMessage
                              }}
                              buttonClassName={`h-8 px-3 text-xs font-bold rounded-xl border ${
                                isAccAdmin
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800'
                                  : 'bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-300 dark:border-stone-700'
                              }`}
                            />
                          </div>
                        </td>

                        {/* 6. Status and Actions */}
                        <td className="py-4 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (!isRootAdmin && onToggleUserStatus) onToggleUserStatus(acc.id);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                acc.status === 'active'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              }`}
                              title={isRootAdmin ? 'Không thể khóa quản trị viên gốc' : (acc.status === 'active' ? 'Nhấn để tạm khóa' : 'Nhấn để kích hoạt')}
                              disabled={isRootAdmin}
                            >
                              {acc.status === 'active' ? 'Hoạt Động' : 'Tạm Khóa'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleReward(acc.id, 100)}
                              title="Tặng 100 XP"
                              className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-bold"
                            >
                              +100 XP
                            </button>

                            {isCurrentActiveUser || isRootAdmin ? (
                              <span
                                className="p-1.5 text-stone-300 dark:text-stone-600 cursor-not-allowed inline-block"
                                title="Không thể tự xóa chính tài khoản đang đăng nhập"
                              >
                                <Trash2 className="w-4 h-4 opacity-30" />
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAccountToDelete(acc)}
                                className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                                title={`Xóa tài khoản: ${acc.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 4: SYSTEM ANALYTICS & AUDIT */}
      {activeAdminTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="p-6 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 space-y-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">
                Phân Bố Món Ăn Quốc Tế
              </span>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>Việt Nam (Cơm nhà & Vùng miền)</span>
                  <span className="text-rose-600 font-bold">
                    {allRecipes.filter((r) => r.countryCode === 'VN' || r.country?.includes('Việt Nam')).length} món
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Ẩm thực Quốc Tế (Châu Âu, Châu Mỹ, Châu Á & Toàn Cầu)</span>
                  <span className="text-amber-600 font-bold">
                    {allRecipes.filter((r) => r.countryCode !== 'VN' && !r.country?.includes('Việt Nam')).length} món
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Tổng số công thức đang phục vụ</span>
                  <span className="text-sky-600 font-bold">{allRecipes.length} món</span>
                </div>
              </div>
            </div>

            <div className="p-6 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 space-y-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">
                Tiến Trình Chấm Điểm & Kiểm Duyệt
              </span>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>Tổng số lượt gửi ảnh thành phẩm:</span>
                  <span className="font-bold">{submissions.length} lượt</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Tỷ lệ duyệt thành công:</span>
                  <span className="text-emerald-600 font-bold">
                    {submissions.length > 0 ? Math.round((approvedCount / submissions.length) * 100) : 100}%
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Điểm trung bình thành phẩm:</span>
                  <span className="text-amber-600 font-bold">9.2 / 10</span>
                </div>
              </div>
            </div>

            <div className="p-6 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 space-y-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">
                Bảo Mật & Bộ Nhớ Ngoại Tuyến
              </span>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>Bộ nhớ lưu trữ thiết bị:</span>
                  <span className="text-emerald-600 font-bold">Đồng bộ liên tục</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Quyền truy cập Admin:</span>
                  <span className="text-rose-600 font-bold">Xác thực độc lập</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Cập nhật hệ thống:</span>
                  <span>Phiên bản 2026.1</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Báo Cáo Vi Phạm Cộng Đồng */}
      {activeAdminTab === 'reports' && (
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
              {isEn ? 'Community Post Reports' : 'Danh Sách Báo Cáo Bài Viết Cộng Đồng'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {isEn
                ? `${pendingReportsCount} pending / ${postReports.length} total reports`
                : `${pendingReportsCount} báo cáo chờ xử lý / ${postReports.length} tổng số báo cáo`}
            </p>
          </div>
          {postReports.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-500">
              {isEn ? 'No community reports yet.' : 'Chưa có báo cáo bài viết nào.'}
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {postReports.map((rep) => {
                const matchedRecipe = allRecipes.find((r) => r.id === rep.recipeId);
                const canDeletePost = Boolean(
                  matchedRecipe &&
                    (deletableRecipeIds ? deletableRecipeIds.has(matchedRecipe.id) : matchedRecipe.isCustom)
                );
                return (
                  <div key={rep.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          rep.status === 'pending'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : rep.status === 'reviewed'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                        }`}>
                          {rep.status === 'pending' ? (isEn ? 'Pending' : 'Chờ xử lý') : rep.status === 'reviewed' ? (isEn ? 'Resolved' : 'Đã xử lý') : (isEn ? 'Dismissed' : 'Bỏ qua')}
                        </span>
                        <span className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">{rep.recipeTitle}</span>
                      </div>
                      <p className="text-xs text-stone-600 dark:text-stone-300">
                        {isEn ? 'Reason' : 'Lý do'}: <strong>{rep.reason}</strong>{rep.note ? ` - ${rep.note}` : ''}
                      </p>
                      <p className="text-[11px] text-stone-400">
                        {isEn ? 'Reported by' : 'Người báo cáo'}: {rep.reporterName} · {formatSubmissionTime(rep.createdAt, language)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {matchedRecipe && (
                        <button type="button" onClick={() => onSelectRecipeForDetail(matchedRecipe)} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700">
                          {isEn ? 'View' : 'Xem bài'}
                        </button>
                      )}
                      {canDeletePost && matchedRecipe && (
                        <button type="button" onClick={() => { if (confirm(`Xóa bài viết "${matchedRecipe.title}" theo báo cáo này?`)) { onDeleteRecipe(matchedRecipe.id); onResolveReport?.(rep.id, 'reviewed'); } }} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          {isEn ? 'Remove post' : 'Xóa bài'}
                        </button>
                      )}
                      {rep.status === 'pending' && onResolveReport && (
                        <>
                          <button type="button" onClick={() => onResolveReport(rep.id, 'reviewed')} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700">
                            {isEn ? 'Resolve' : 'Đã xử lý'}
                          </button>
                          <button type="button" onClick={() => onResolveReport(rep.id, 'dismissed')} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200">
                            {isEn ? 'Dismiss' : 'Bỏ qua'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {accountToDelete && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setAccountToDelete(null);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overscroll-contain animate-in fade-in duration-200"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-modal="true" aria-label="Xóa tài khoản hệ thống"
            className="bg-white dark:bg-stone-900 w-full max-w-md rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-5 animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 shadow-inner">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {accountToDelete.role === 'admin' 
                    ? 'Xác Nhận Xóa Tài Khoản Admin'
                    : 'Xác Nhận Xóa Người Dùng'}
                </h3>
                <span className="text-xs text-stone-500">
                  Hành động quản trị hệ thống
                </span>
              </div>
            </div>

            {/* Target Account Preview */}
            <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700/80 flex items-center gap-3.5">
              <UserAvatar
                name={accountToDelete.name}
                avatar={accountToDelete.avatar}
                seed={accountToDelete.id}
                isAdmin={accountToDelete.role === 'admin'}
                className="w-12 h-12 rounded-2xl ring-2 ring-stone-200 dark:ring-stone-700"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-stone-900 dark:text-stone-100 truncate">
                    {accountToDelete.name}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    accountToDelete.role === 'admin'
                      ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300'
                  }`}>
                    {accountToDelete.role === 'admin' ? 'Admin' : 'Người Dùng'}
                  </span>
                </div>
                <span className="text-xs text-stone-500 block truncate font-mono mt-0.5">
                  {accountToDelete.email}
                </span>
                {accountToDelete.phone && (
                  <span className="text-[11px] text-stone-400 block mt-0.5">
                    SĐT: {accountToDelete.phone}
                  </span>
                )}
              </div>
            </div>

            {/* Warning Message */}
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-xs text-rose-800 dark:text-rose-200 leading-relaxed space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Cảnh báo xóa vĩnh viễn</span>
              </p>
              <p>
                Tài khoản <strong>{accountToDelete.name}</strong> sẽ bị xóa hoàn toàn khỏi hệ thống Bếp Việt. 
                {accountToDelete.role === 'admin' 
                  ? ' Quyền quản trị và truy cập trang Admin sẽ bị hủy bỏ ngay lập tức.' 
                  : ' Lịch sử và thông tin tài khoản sẽ không thể phục hồi.'}
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteUserAccount && accountToDelete) {
                    const name = accountToDelete.name;
                    const roleTitle = accountToDelete.role === 'admin' ? 'Admin' : 'Người Dùng';
                    const deleted = onDeleteUserAccount(accountToDelete.id);
                    setAccountToDelete(null);
                    if (deleted !== false) flashRoleMessage(`Đã xóa vĩnh viễn tài khoản "${name}" (${roleTitle}) khỏi hệ thống!`);
                    // timer managed by flashRoleMessage
                  }
                }}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác Nhận Xóa</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
