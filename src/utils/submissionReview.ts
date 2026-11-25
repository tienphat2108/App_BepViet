import type { DishVerificationSubmission } from '../types';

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
