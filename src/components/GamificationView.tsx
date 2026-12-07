import React, { useState } from 'react';
import { 
  Trophy, 
  Flame, 
  Award, 
  CheckCircle2, 
  Clock, 
  Zap, 
  Medal, 
  ChevronRight,
  Camera,
  ShieldCheck,
  Star,
  XCircle
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { prefersReducedMotion } from '../services/preferences';
import { User, Challenge, Badge, LeaderboardUser, DishVerificationSubmission, Language } from '../types';
import { getTranslation } from '../utils/i18n';
import { getUserBadgeTitle, isSubmissionOwnedByUser } from '../utils/gamificationSync';
import { UserAvatar } from './UserAvatar';

interface GamificationViewProps {
  user: User;
  challenges: Challenge[];
  badges: Badge[];
  leaderboard: LeaderboardUser[];
  submissions: DishVerificationSubmission[];
  onClaimChallenge: (challengeId: string) => void;
  onOpenPerson?: (entry: LeaderboardUser) => void;
  language: Language;
}

export const GamificationView: React.FC<GamificationViewProps> = ({
  user,
  challenges,
  badges,
  leaderboard,
  submissions,
  onClaimChallenge,
  onOpenPerson,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';
  const [submissionScope, setSubmissionScope] = useState<'all' | 'mine'>('all');

  const userTitle = getUserBadgeTitle(user, badges, language);
  const mySubmissions = submissions.filter((sub) => isSubmissionOwnedByUser(sub, user));
  const myApprovedSubmissions = mySubmissions.filter((sub) => sub.status === 'approved');
  const myApprovedXP = myApprovedSubmissions.reduce((sum, sub) => sum + sub.xpAwarded, 0);
  const communityApprovedCount = submissions.filter((sub) => sub.status === 'approved').length;
  const visibleSubmissions = submissionScope === 'mine' ? mySubmissions : submissions;

  const handleClaim = (ch: Challenge) => {
    if (!prefersReducedMotion()) {
      confetti({
        disableForReducedMotion: true,
        particleCount: 120,
        spread: 80,
        origin: { y: 0.5 },
      });
    }
    onClaimChallenge(ch.id);
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* User Progress Banner */}
      <div className="bg-gradient-to-r from-amber-600 via-orange-500 to-amber-700 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <UserAvatar
              name={user.name}
              avatar={user.avatar}
              seed={user.avatarSeed || user.id}
              isAdmin={user.role === 'admin'}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ring-4 ring-white/30 shadow-md"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold backdrop-blur-md tabular-nums">
                  {isEn ? `Level ${user.level}` : `Cấp Độ ${user.level}`}
                </span>
                <span className="text-xs text-amber-200 tabular-nums">
                  {isEn ? `${user.dishesCookedCount} dishes cooked` : `${user.dishesCookedCount} món đã nấu`}
                </span>
                {(user.streakFreezeAvailable ?? 1) > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/30 text-[11px] font-medium text-emerald-100">
                    {isEn ? '1 Streak Freeze ready' : 'Còn 1 Bảo vệ chuỗi tuần này'}
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-3xl font-heading font-semibold mt-1">
                {user.name}
              </h2>
              <p className="text-xs sm:text-sm text-amber-100 mt-0.5">
                {userTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:gap-6 bg-black/20 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <div className="text-center px-2">
              <span className="text-xs text-amber-200 block">{isEn ? 'Kitchen Streak' : 'Chuỗi Bếp'}</span>
              <div className="flex items-center justify-center gap-1 mt-1 text-2xl sm:text-3xl font-black text-amber-300">
                <Flame className="w-6 h-6 fill-current text-orange-400" />
                <span className="tabular-nums">{user.streakDays}</span>
              </div>
              <span className="text-[10px] text-amber-200">{isEn ? 'days in a row' : 'ngày liên tiếp'}</span>
            </div>

            <div className="h-10 w-px bg-white/20" />

            <div className="text-center px-2">
              <span className="text-xs text-amber-200 block">{isEn ? 'Experience' : 'Kinh Nghiệm'}</span>
              <div className="flex items-center justify-center gap-1 mt-1 text-2xl sm:text-3xl font-black text-white">
                <Zap className="w-6 h-6 fill-current text-yellow-300" />
                <span className="tabular-nums">{user.xpPoints.toLocaleString()}</span>
              </div>
              <span className="text-[10px] text-amber-200">{isEn ? 'XP points' : 'điểm XP'}</span>
            </div>

            <div className="h-10 w-px bg-white/20" />

            <div className="text-center px-2">
              <span className="text-xs text-amber-200 block">{isEn ? 'Badges' : 'Huy Hiệu'}</span>
              <div className="flex items-center justify-center gap-1 mt-1 text-2xl sm:text-3xl font-black text-amber-300">
                <Award className="w-6 h-6" />
                <span className="tabular-nums">{user.unlockedBadgeIds.length}</span>
              </div>
              <span className="text-[10px] text-amber-200">{isEn ? 'unlocked' : 'đã mở khóa'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Challenges (Left 7) & Badges Trophy Wall (Right 5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Challenges */}
        <div className="lg:col-span-7 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <h3 className="font-bold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                {t.weeklyChallengesTitle}
              </h3>
            </div>
            <span className="text-xs text-stone-400">
              {isEn ? 'Auto-rotates every Monday' : 'Tự xoay vòng mỗi thứ Hai'}
            </span>
          </div>

          <div className="space-y-4">
            {challenges.map((ch) => {
              const progressPct = Math.min(100, Math.round((ch.currentCount / ch.targetCount) * 100));
              const canClaim = ch.currentCount >= ch.targetCount && !ch.isCompleted;

              return (
                <div
                  key={ch.id}
                  className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 flex flex-col justify-between gap-3 hover:border-amber-400 dark:hover:border-amber-600 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                        {isEn && ch.titleEn ? ch.titleEn : ch.title}
                      </h4>
                      <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                        +{ch.rewardXP} XP
                      </span>
                    </div>

                    <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 leading-relaxed">
                      {isEn && ch.descriptionEn ? ch.descriptionEn : ch.description}
                    </p>
                  </div>

                  {/* Progress bar */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-stone-500 mb-1.5">
                      <span className="shrink-0">
                        {isEn ? 'Progress:' : 'Tiến độ:'}{' '}
                        <strong className="text-stone-800 dark:text-stone-200 tabular-nums">
                          {ch.currentCount}/{ch.targetCount}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] shrink-0 whitespace-nowrap">
                        <Clock className="w-3 h-3 text-stone-400 shrink-0" />
                        <span>{ch.daysRemaining} {t.daysLeft}</span>
                      </span>
                    </div>

                    <div className="w-full bg-stone-200 dark:bg-stone-700 h-2 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className={`h-full transition-[color,background-color,border-color,box-shadow,transform] duration-500 ${
                          ch.isCompleted ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    {ch.isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t.completed}</span>
                      </span>
                    ) : canClaim ? (
                      <button
                        onClick={() => handleClaim(ch)}
                        className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-sm ring-2 ring-amber-400/50 transition-colors flex items-center gap-1.5"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{t.claimBadge}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-stone-400 italic">
                        {t.inProgress}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Badges Trophy Showcase */}
        <div className="lg:col-span-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-stone-100 dark:border-stone-800">
            <h3 className="font-bold text-base sm:text-lg text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <span>Huy Hiệu Đầu Bếp ({user.unlockedBadgeIds.length}/{badges.length})</span>
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {badges.map((b) => {
              const isUnlocked = user.unlockedBadgeIds.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={`p-3.5 rounded-2xl border text-center transition-[color,background-color,border-color,box-shadow,transform] ${
                    isUnlocked
                      ? 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
                      : 'bg-stone-50 dark:bg-stone-800/40 border-stone-200/50 dark:border-stone-800 opacity-50 grayscale'
                  }`}
                >
                  <div className="w-10 h-10 mx-auto mb-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <Award className="w-5 h-5" />
                  </div>
                  <h5 className="font-bold text-xs text-stone-900 dark:text-stone-100 truncate">
                    {isEn ? b.titleEn : b.title}
                  </h5>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 mt-0.5 leading-tight">
                    {isEn ? b.descriptionEn : b.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Verified Dishes Showcase */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100 dark:border-stone-800">
          <div>
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-amber-500" />
              <h3 className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                Nhật Ký Món Nấu & Ảnh Đã Duyệt Nhận Điểm
              </h3>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Tất cả món ăn đều phải chụp ảnh và qua kiểm duyệt thẩm định của Hội Đồng Bếp Trưởng mới được cộng điểm BXH
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold">
              <Zap className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {isEn
                  ? `Yours: ${myApprovedSubmissions.length} (+${myApprovedXP} XP)`
                  : `Của bạn: ${myApprovedSubmissions.length} món (+${myApprovedXP} XP)`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span className="tabular-nums">
                {isEn
                  ? `Community: ${communityApprovedCount} approved`
                  : `Cộng đồng: ${communityApprovedCount} ảnh đã duyệt`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubmissionScope('all')}
            aria-pressed={submissionScope === 'all'}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
              submissionScope === 'all'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {isEn ? `Community (${submissions.length})` : `Cộng đồng (${submissions.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubmissionScope('mine')}
            aria-pressed={submissionScope === 'mine'}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
              submissionScope === 'mine'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {isEn ? `My photos (${mySubmissions.length})` : `Ảnh của bạn (${mySubmissions.length})`}
          </button>
        </div>

        {/* Submissions Grid */}
        {visibleSubmissions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-200 dark:border-stone-700 bg-stone-50/80 dark:bg-stone-800/40 p-6 text-center text-xs text-stone-500 dark:text-stone-400">
            {isEn
              ? 'You have not submitted any dish verification photos yet. Cook a recipe and send a photo to earn verified XP.'
              : 'Bạn chưa gửi ảnh xác nhận món nấu nào. Hãy nấu một công thức và gửi ảnh thành phẩm để nhận điểm XP xếp hạng.'}
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleSubmissions.map((sub) => (
            <div
              key={sub.id}
              className="bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
            >
              <div>
                <div className="relative aspect-[4/3] bg-stone-900 overflow-hidden">
                  <img loading="lazy" decoding="async"
                    src={sub.photoUrl}
                    alt={sub.recipeTitle}
                    className="w-full h-full object-cover"
                  />
                  <div className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md backdrop-blur-sm text-[10px] font-black uppercase flex items-center gap-1 shadow-xs ${
                    sub.status === 'approved'
                      ? 'bg-emerald-600/95 text-white'
                      : sub.status === 'pending'
                      ? 'bg-amber-500/95 text-stone-950'
                      : 'bg-rose-600/95 text-white'
                  }`}>
                    {sub.status === 'approved' ? <CheckCircle2 className="w-3 h-3" /> : sub.status === 'pending' ? <Clock className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    <span>
                      {sub.status === 'approved'
                        ? `Đã duyệt (+${sub.xpAwarded} XP)`
                        : sub.status === 'pending'
                        ? 'Đang chờ duyệt'
                        : 'Bị từ chối'}
                    </span>
                  </div>

                  {sub.status === 'approved' && (
                    <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-amber-300 text-[11px] font-bold flex items-center gap-1">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{sub.score}/10</span>
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100 truncate">
                      {isEn && sub.recipeTitleEn ? sub.recipeTitleEn : sub.recipeTitle}
                    </h4>
                    <span className="text-[10px] text-stone-400 shrink-0">
                      {Number.isFinite(new Date(sub.submittedAt).getTime())
                        ? new Date(sub.submittedAt).toLocaleDateString(isEn ? 'en-GB' : 'vi-VN')
                        : sub.submittedAt}
                    </span>
                  </div>

                  <p className="text-xs text-stone-600 dark:text-stone-300 line-clamp-2 italic">
                    "{sub.note}"
                  </p>

                  {sub.status === 'pending' ? (
                    <div className="p-2.5 bg-stone-100 dark:bg-stone-800 rounded-xl border border-stone-200/70 dark:border-stone-700/70 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                      Ảnh đã gửi, đang chờ quản trị viên duyệt. XP chỉ được cộng sau khi ảnh được duyệt.
                    </div>
                  ) : (
                    <div className={`p-2.5 rounded-xl border text-[11px] leading-relaxed ${
                      sub.status === 'approved'
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/60 dark:border-amber-800/40 text-stone-700 dark:text-stone-300'
                        : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/60 dark:border-rose-900/50 text-stone-700 dark:text-stone-300'
                    }`}>
                      <strong className={`block mb-0.5 ${sub.status === 'approved' ? 'text-amber-800 dark:text-amber-300' : 'text-rose-800 dark:text-rose-300'}`}>
                        {sub.status === 'approved' ? 'Nhận xét Bếp Trưởng:' : 'Lý do từ chối:'}
                      </strong>
                      <span className="line-clamp-2">{sub.chefFeedback}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-4 py-2.5 border-t border-stone-200/60 dark:border-stone-700/60 flex items-center justify-between text-xs text-stone-500">
                <div className="flex items-center gap-2 min-w-0">
                  <img loading="lazy" decoding="async"
                    src={sub.userAvatar}
                    alt={sub.userName}
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                  <span className="truncate text-[11px] font-medium text-stone-700 dark:text-stone-300">
                    {sub.userName}
                  </span>
                </div>
                <span className={`text-[11px] font-bold ${
                  sub.status === 'approved'
                    ? 'text-amber-600 dark:text-amber-400'
                    : sub.status === 'pending'
                    ? 'text-stone-500 dark:text-stone-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}>
                  {sub.status === 'approved' ? `+${sub.xpAwarded} XP` : sub.status === 'pending' ? 'Chờ duyệt' : 'Không cộng XP'}
                </span>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>

      {/* Daily Leaderboard Section */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-heading font-semibold text-lg text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Medal className="w-5 h-5 text-amber-500" />
              <span>{t.leaderboardTitle}</span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {t.leaderboardSubtitle}
            </p>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300 font-medium self-start sm:self-auto">
            Quy tắc: Điểm XP & thứ hạng chỉ cộng khi ảnh thành phẩm được duyệt
          </div>
        </div>

        {leaderboard.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-200 dark:border-stone-700 bg-stone-50/80 dark:bg-stone-800/40 p-6 text-center text-xs text-stone-500 dark:text-stone-400">
            {isEn
              ? 'No active chefs on the leaderboard yet. Sign in, cook a recipe and earn XP to take #1!'
              : 'Chưa có thành viên nào trên bảng xếp hạng. Đăng nhập, nấu ăn và tích lũy XP để chiếm vị trí dẫn đầu nhé!'}
          </div>
        ) : (
        <div className="divide-y divide-stone-100 dark:divide-stone-800 overflow-x-auto">
          {leaderboard.map((item) => (
            <div
              key={item.isCurrentUser ? 'current-user' : `${item.name}-${item.rank}`}
              className={`py-3.5 px-3 flex items-center justify-between gap-4 rounded-xl transition-colors ${
                item.isCurrentUser
                  ? 'bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60'
                  : 'hover:bg-stone-50 dark:hover:bg-stone-800/40'
              }`}
            >
              <button
                type="button"
                disabled={!onOpenPerson || Boolean(item.isCurrentUser)}
                onClick={() => onOpenPerson?.(item)}
                title={
                  onOpenPerson && !item.isCurrentUser
                    ? isEn
                      ? `View profile of ${item.name}`
                      : `Xem trang cá nhân của ${item.name}`
                    : undefined
                }
                className={`flex items-center gap-3 min-w-0 text-left group/rank rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
                  onOpenPerson && !item.isCurrentUser ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                    item.rank === 1
                      ? 'bg-amber-400 text-stone-900'
                      : item.rank === 2
                      ? 'bg-stone-300 text-stone-800'
                      : item.rank === 3
                      ? 'bg-amber-700 text-white'
                      : 'text-stone-400'
                  }`}
                >
                  {item.rank}
                </span>

                <UserAvatar
                  name={item.name}
                  avatar={item.avatar}
                  seed={item.isCurrentUser ? user.avatarSeed || user.id : item.name}
                  isAdmin={Boolean(item.isCurrentUser && user.role === 'admin')}
                  className="w-10 h-10 rounded-full shrink-0 ring-2 ring-stone-200 dark:ring-stone-700"
                />

                <span className="min-w-0 block">
                  <span className="flex items-center gap-2">
                    <span className="font-bold text-sm text-stone-900 dark:text-stone-100 truncate group-hover/rank:text-amber-700 dark:group-hover/rank:text-amber-400 transition-colors">
                      {item.name}
                    </span>
                    {item.isCurrentUser && (
                      <span className="px-2 py-0.2 bg-amber-500 text-white rounded text-[10px] font-bold">
                        Bạn
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-stone-500 block truncate">
                    {item.badgeTitle} · {item.dishesCooked} món đã nấu
                  </span>
                </span>
              </button>

              <div className="flex items-center gap-6 shrink-0">
                <div className="text-right">
                  <div className="flex items-center gap-1 text-xs text-orange-500 font-semibold justify-end">
                    <Flame className="w-3.5 h-3.5 fill-current" />
                    <span>{item.streakDays} ngày</span>
                  </div>
                  <span className="text-xs font-bold text-stone-800 dark:text-stone-200 tabular-nums">
                    {item.xp.toLocaleString()} XP
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
};
