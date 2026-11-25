import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MAX_AWARD_XP_PER_SUBMISSION,
  normalizeAwardXp,
  normalizeReviewScore,
  reviewSubmission,
} from '../src/utils/submissionReview';
import type { DishVerificationSubmission } from '../src/types';

const pendingSubmission = (overrides: Partial<DishVerificationSubmission> = {}): DishVerificationSubmission => ({
  id: 'sub-test-1',
  recipeId: 'thit-kho-tau',
  recipeTitle: 'Thịt Kho Tàu',
  photoUrl: 'data:image/jpeg;base64,AAAA',
  note: 'Món vừa nấu xong',
  submittedAt: '2026-11-24T10:00:00.000Z',
  status: 'pending',
  score: 0,
  chefFeedback: '',
  xpAwarded: 0,
  userId: 'user-member',
  userEmail: 'user@bepviet.vn',
  userName: 'Người Dùng',
  userAvatar: '',
  ...overrides,
});

test('duyệt ảnh đang chờ cộng XP một lần cho đúng chủ ảnh', () => {
  const { nextSubmission, award } = reviewSubmission(pendingSubmission(), {
    score: 9.5,
    xp: 200,
    feedback: 'Món đẹp, trình bày gọn.',
  });
  assert.equal(nextSubmission.status, 'approved');
  assert.equal(nextSubmission.score, 9.5);
  assert.equal(nextSubmission.xpAwarded, 200);
  assert.equal(nextSubmission.chefFeedback, 'Món đẹp, trình bày gọn.');
  assert.deepEqual(award, {
    userId: 'user-member',
    userEmail: 'user@bepviet.vn',
    xp: 200,
    dishes: 1,
  });
});

test('duyệt lại ảnh đã duyệt không đổi trạng thái và không cộng XP', () => {
  const first = reviewSubmission(pendingSubmission(), { score: 9, xp: 150, feedback: 'Đạt.' });
  assert.ok(first.award);
  const again = reviewSubmission(first.nextSubmission, { score: 10, xp: 500, feedback: 'Duyệt lại.' });
  assert.equal(again.award, null);
  assert.equal(again.nextSubmission, first.nextSubmission);
  assert.equal(again.nextSubmission.xpAwarded, 150);
  assert.equal(again.nextSubmission.score, 9);
});

test('ảnh đã từ chối không thể duyệt để nhận XP', () => {
  const rejected = pendingSubmission({ status: 'rejected', chefFeedback: 'Ảnh mờ.' });
  const { nextSubmission, award } = reviewSubmission(rejected, { score: 9, xp: 100, feedback: 'Duyệt.' });
  assert.equal(award, null);
  assert.equal(nextSubmission.status, 'rejected');
  assert.equal(nextSubmission, rejected);
});

test('XP được làm tròn, chặn âm và chặn vượt trần', () => {
  assert.equal(normalizeAwardXp(-50), 0);
  assert.equal(normalizeAwardXp(120.7), 121);
  assert.equal(normalizeAwardXp(10_000), MAX_AWARD_XP_PER_SUBMISSION);
  assert.equal(normalizeAwardXp(Number.NaN), 0);
  const { award } = reviewSubmission(pendingSubmission(), { score: 8, xp: 9999, feedback: 'Tốt.' });
  assert.equal(award?.xp, MAX_AWARD_XP_PER_SUBMISSION);
});

test('điểm đánh giá chỉ nằm trong thang 0 đến 10', () => {
  assert.equal(normalizeReviewScore(12), 10);
  assert.equal(normalizeReviewScore(-1), 0);
  assert.equal(normalizeReviewScore(9.46), 9.5);
  assert.equal(normalizeReviewScore(Number.POSITIVE_INFINITY), 0);
});
