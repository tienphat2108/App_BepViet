import assert from 'node:assert/strict';
import test from 'node:test';

import {
  findUnnotifiedReviewedSubmissions,
  MAX_AWARD_XP_PER_SUBMISSION,
  normalizeAwardXp,
  normalizeReviewScore,
  reviewSubmission,
  submissionVerdictKey,
  syncUserWithSystemAccount,
} from '../src/utils/submissionReview';
import type { DishVerificationSubmission, SystemUserAccount, User } from '../src/types';
import { DEFAULT_HEALTH_PROFILE } from '../src/utils/nutrition';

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

const memberUser = (overrides: Partial<User> = {}): User => ({
  id: 'user-member',
  name: 'Người Dùng',
  email: 'user@bepviet.vn',
  avatar: '',
  provider: 'email',
  streakDays: 0,
  xpPoints: 0,
  level: 1,
  dishesCookedCount: 0,
  favoriteRecipeIds: [],
  likedRecipeIds: [],
  sharedPosts: [],
  hiddenPostIds: [],
  createdRecipeIds: [],
  unlockedBadgeIds: [],
  claimedChallengeIds: [],
  recipeCollections: [],
  healthProfile: DEFAULT_HEALTH_PROFILE,
  lastActiveDate: '2026-12-18',
  role: 'user',
  ...overrides,
});

const systemAccount = (overrides: Partial<SystemUserAccount> = {}): SystemUserAccount => ({
  id: 'user-member',
  name: 'Người Dùng',
  email: 'user@bepviet.vn',
  role: 'user',
  avatar: '',
  joinedDate: '01/01/2026',
  status: 'active',
  dishesCooked: 0,
  xpPoints: 0,
  ...overrides,
});

test('syncUserWithSystemAccount đồng bộ ngay XP, số món và cấp độ khi Admin vừa duyệt ở tab khác', () => {
  const before = memberUser({ xpPoints: 50, dishesCookedCount: 0, level: 1 });
  const updatedAccounts = [systemAccount({ xpPoints: 550, dishesCooked: 1 })];
  const synced = syncUserWithSystemAccount(before, updatedAccounts);
  assert.equal(synced.xpPoints, 550);
  assert.equal(synced.dishesCookedCount, 1);
  assert.equal(synced.level, 2);
  // Lần gọi sau với cùng dữ liệu giữ nguyên tham chiếu để tránh re-render thừa.
  assert.equal(syncUserWithSystemAccount(synced, updatedAccounts), synced);
});

test('syncUserWithSystemAccount khớp qua email và bỏ qua tài khoản khách', () => {
  const guest = memberUser({ id: 'guest', provider: 'guest', email: 'user@bepviet.vn' });
  const accounts = [systemAccount({ id: 'other-id', xpPoints: 400, dishesCooked: 2 })];
  assert.equal(syncUserWithSystemAccount(guest, accounts), guest);

  const byEmail = memberUser({ id: 'session-id', email: 'USER@BEPVIET.VN' });
  const synced = syncUserWithSystemAccount(byEmail, accounts);
  assert.equal(synced.xpPoints, 400);
  assert.equal(synced.dishesCookedCount, 2);
});

test('findUnnotifiedReviewedSubmissions báo đúng chủ ảnh sau khi Admin duyệt kể cả khác phiên đăng nhập', () => {
  const approved = reviewSubmission(pendingSubmission({ id: 'sub-a' }), {
    score: 9.5,
    xp: 200,
    feedback: 'Đẹp mắt.',
  }).nextSubmission;
  const rejected = pendingSubmission({
    id: 'sub-r',
    status: 'rejected',
    chefFeedback: 'Ảnh hơi mờ.',
  });
  const stillPending = pendingSubmission({ id: 'sub-p' });
  const otherUsersApproved = pendingSubmission({
    id: 'sub-other',
    userId: 'user-someone-else',
    userEmail: 'other@bepviet.vn',
    status: 'approved',
    xpAwarded: 150,
  });

  const user = memberUser();
  const unseenFirst = findUnnotifiedReviewedSubmissions(
    [approved, rejected, stillPending, otherUsersApproved],
    user,
    []
  );
  assert.deepEqual(
    unseenFirst.map((item) => item.id),
    ['sub-a', 'sub-r']
  );

  // Sau khi đã đánh dấu đã báo thì không lặp lại.
  const unseenAfter = findUnnotifiedReviewedSubmissions(
    [approved, rejected, stillPending, otherUsersApproved],
    user,
    unseenFirst.map(submissionVerdictKey)
  );
  assert.deepEqual(unseenAfter, []);
});
