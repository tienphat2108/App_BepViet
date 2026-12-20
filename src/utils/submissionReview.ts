import type { DishVerificationSubmission, SystemUserAccount, User } from '../types';
import { computeUserLevel, isSubmissionOwnedByUser } from './gamificationSync';

export const MAX_AWARD_XP_PER_SUBMISSION = 500;

export interface SubmissionReviewInput {
  score: number;
  xp: number;
  feedback: string;
}

export interface SubmissionAward {
  userId: string;
  userEmail?: string;
  xp: number;
  dishes: number;
}

export interface SubmissionReviewResult {
  nextSubmission: DishVerificationSubmission;
  award: SubmissionAward | null;
}

export function normalizeReviewScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 10) / 10;
  return Math.min(10, Math.max(0, rounded));
}

export function normalizeAwardXp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_AWARD_XP_PER_SUBMISSION, Math.max(0, Math.round(value)));
}

/**
 * Chỉ ảnh đang chờ duyệt mới được chuyển sang đã duyệt và cộng XP.
 * Duyệt lại ảnh đã duyệt hoặc đã từ chối trả về nguyên trạng, không cộng thêm.
 */
export function reviewSubmission(
  submission: DishVerificationSubmission,
  review: SubmissionReviewInput
): SubmissionReviewResult {
  if (submission.status !== 'pending') {
    return { nextSubmission: submission, award: null };
  }
  const xp = normalizeAwardXp(review.xp);
  return {
    nextSubmission: {
      ...submission,
      status: 'approved',
      score: normalizeReviewScore(review.score),
      xpAwarded: xp,
      chefFeedback: review.feedback.trim(),
    },
    award: {
      userId: submission.userId,
      userEmail: submission.userEmail,
      xp,
      dishes: 1,
    },
  };
}

export function submissionVerdictKey(
  sub: Pick<DishVerificationSubmission, 'id' | 'status'>
): string {
  return `${sub.id}:${sub.status}`;
}

/**
 * Tìm các bài gửi ảnh của người dùng đã có kết quả duyệt/từ chối nhưng chưa báo cho chủ bài.
 */
export function findUnnotifiedReviewedSubmissions(
  submissions: DishVerificationSubmission[],
  user: Pick<User, 'id' | 'email' | 'name'>,
  seenVerdictKeys: Iterable<string>
): DishVerificationSubmission[] {
  if (!user.id || user.id === 'guest') return [];
  const seen = seenVerdictKeys instanceof Set ? seenVerdictKeys : new Set(seenVerdictKeys);
  return submissions.filter(
    (sub) =>
      (sub.status === 'approved' || sub.status === 'rejected') &&
      isSubmissionOwnedByUser(sub, user) &&
      !seen.has(submissionVerdictKey(sub))
  );
}

/**
 * Đồng bộ XP, số món đã nấu và cấp độ của phiên đăng nhập hiện tại từ sổ tài khoản hệ thống
 * khi quản trị viên vừa duyệt món ở tab khác hoặc trước khi tải lại trang.
 */
export function syncUserWithSystemAccount(
  user: User,
  systemUsers: SystemUserAccount[]
): User {
  if (!user.id || user.id === 'guest' || user.provider === 'guest') return user;
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  const account = systemUsers.find(
    (item) =>
      item.id === user.id ||
      (Boolean(normalizedEmail) && item.email.trim().toLowerCase() === normalizedEmail)
  );
  if (!account) return user;
  const nextLevel = computeUserLevel(account.xpPoints);
  if (
    user.xpPoints === account.xpPoints &&
    user.dishesCookedCount === account.dishesCooked &&
    user.level === nextLevel
  ) {
    return user;
  }
  return {
    ...user,
    xpPoints: account.xpPoints,
    dishesCookedCount: account.dishesCooked,
    level: nextLevel,
  };
}
