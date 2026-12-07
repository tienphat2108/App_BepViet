import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_BADGES, INITIAL_CHALLENGES, INITIAL_LEADERBOARD } from '../src/data/gamification';
import { INITIAL_SUBMISSIONS, INITIAL_USER } from '../src/services/storage';
import {
  buildSyncedLeaderboard,
  computeUserLevel,
  deriveChallengesForUser,
  isSubmissionOwnedByUser,
} from '../src/utils/gamificationSync';
import type { DishVerificationSubmission, User } from '../src/types';

test('computeUserLevel tính cấp độ ổn định từ XP thực tế', () => {
  assert.equal(computeUserLevel(0), 1);
  assert.equal(computeUserLevel(499), 1);
  assert.equal(computeUserLevel(500), 2);
  assert.equal(computeUserLevel(1820), 4);
  assert.equal(computeUserLevel(-100), 1);
});

test('bảng xếp hạng đồng bộ 100% với XP, số món và tên người dùng hiện tại', () => {
  const freshUser: User = {
    ...INITIAL_USER,
    id: 'user-member',
    name: 'Người Dùng',
    email: 'user@bepviet.vn',
    xpPoints: 0,
    dishesCookedCount: 0,
    streakDays: 0,
    level: 1,
  };

  const board = buildSyncedLeaderboard(INITIAL_LEADERBOARD, freshUser, INITIAL_BADGES, 'vi');
  assert.equal(INITIAL_LEADERBOARD.length, 0);
  const selfEntries = board.filter((entry) => entry.isCurrentUser);
  assert.equal(selfEntries.length, 1);
  assert.equal(selfEntries[0].name, 'Người Dùng');
  assert.equal(selfEntries[0].xp, 0);
  assert.equal(selfEntries[0].dishesCooked, 0);
  assert.equal(selfEntries[0].streakDays, 0);
  assert.equal(board.some((entry) => entry.name.includes('Ngọc Lan')), false);
  assert.equal(selfEntries[0].rank, 1);

  // Khi có tài khoản thật khác có XP cao hơn, thứ hạng tự xếp theo đúng điểm thực tế
  const boostedUser: User = {
    ...freshUser,
    xpPoints: 2500,
    dishesCookedCount: 12,
    streakDays: 5,
    level: computeUserLevel(2500),
  };
  const boostedBoard = buildSyncedLeaderboard(INITIAL_LEADERBOARD, boostedUser, INITIAL_BADGES, 'vi', [
    {
      id: 'user-admin',
      name: 'Bếp Việt',
      email: 'admin@bepviet.vn',
      role: 'admin',
      avatar: '',
      joinedDate: '01/01/2026',
      status: 'active',
      dishesCooked: 20,
      xpPoints: 3000,
    },
  ]);
  const boostedSelf = boostedBoard.find((entry) => entry.isCurrentUser);
  assert.ok(boostedSelf);
  assert.equal(boostedSelf.xp, 2500);
  assert.equal(boostedSelf.dishesCooked, 12);
  assert.equal(boostedSelf.rank, 2);
});

test('ảnh mẫu cộng đồng không bị tính nhầm là ảnh của người dùng mặc định', () => {
  const myInitial = INITIAL_SUBMISSIONS.filter((sub) => isSubmissionOwnedByUser(sub, INITIAL_USER));
  assert.equal(myInitial.length, 0);
});

test('tiến độ thử thách bám sát số món và chuỗi ngày thật, không điền sẵn số ảo', () => {
  const freshChallenges = deriveChallengesForUser(INITIAL_CHALLENGES, INITIAL_USER, INITIAL_SUBMISSIONS);
  for (const ch of freshChallenges) {
    assert.equal(ch.currentCount, 0);
    assert.equal(ch.isCompleted, false);
  }

  const activeUser: User = {
    ...INITIAL_USER,
    id: 'user-member',
    email: 'user@bepviet.vn',
    dishesCookedCount: 2,
    streakDays: 5,
    claimedChallengeIds: ['chal-family-3-dishes'],
  };
  const myCanhSub: DishVerificationSubmission = {
    id: 'sub-my-canh',
    recipeId: 'canh-chua-ca-loc',
    recipeTitle: 'Canh Chua Cá Lóc',
    photoUrl: 'data:image/jpeg;base64,AA',
    note: 'Tự nấu',
    submittedAt: '2026-12-04T09:00:00.000Z',
    status: 'approved',
    score: 9.5,
    chefFeedback: 'Ngon',
    xpAwarded: 150,
    userId: 'user-member',
    userEmail: 'user@bepviet.vn',
    userName: 'Người Dùng',
    userAvatar: '',
  };

  const derived = deriveChallengesForUser(INITIAL_CHALLENGES, activeUser, [
    ...INITIAL_SUBMISSIONS,
    myCanhSub,
  ]);
  const canhChallenge = derived.find((c) => c.id === 'chal-3-canh');
  const familyChallenge = derived.find((c) => c.id === 'chal-family-3-dishes');
  const streakChallenge = derived.find((c) => c.id === 'chal-streak-5');

  assert.equal(canhChallenge?.currentCount, 1);
  assert.equal(canhChallenge?.isCompleted, false);
  assert.equal(familyChallenge?.currentCount, 1);
  assert.equal(familyChallenge?.isCompleted, true);
  assert.equal(streakChallenge?.currentCount, 5);
  assert.equal(streakChallenge?.isCompleted, false);
});
