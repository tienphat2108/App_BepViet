import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ENGAGEMENT_INCOME_CAP_VND,
  VERIFICATION_PLANS,
  estimateEngagement,
  getPlanStatus,
  getVerification,
  renewVerificationPlan,
  reviewVerification,
  submitVerification,
  toRestaurantPageInfo,
  validateVerificationDraft,
  withdrawVerification,
} from '../src/services/verification';
import type { Recipe, RecipeComment, VerificationProfile } from '../src/types';

const memory = new Map<string, string>();
const fakeStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
  key: (index: number) => Array.from(memory.keys())[index] ?? null,
  get length() {
    return memory.size;
  },
};

(globalThis as unknown as { window: unknown }).window = { localStorage: fakeStorage };

const baseProfile: VerificationProfile = {
  fullName: 'Nguyễn Văn An',
  phone: '0901234567',
  birthDate: '1990-05-20',
};

const recipe = (overrides: Partial<Recipe>): Recipe =>
  ({
    id: 'r1',
    author: { name: 'Đầu bếp', avatar: '', email: 'chef@bepviet.vn' },
    likesCount: 0,
    comments: [],
    isCommunityShared: true,
    ...overrides,
  }) as unknown as Recipe;

const comment = (id: string): RecipeComment => ({
  id,
  userName: 'Khách',
  userAvatar: '',
  content: 'Ngon',
  createdAt: '2026-11-01T00:00:00.000Z',
  rating: 5,
});

test('validation accepts a chef profile with name, phone, birth date and consent', () => {
  const now = new Date('2026-11-27T00:00:00.000Z');
  assert.equal(validateVerificationDraft('chef', baseProfile, true, now), null);
  assert.equal(
    validateVerificationDraft('chef', { ...baseProfile, phone: '+84901234567' }, true, now),
    null,
  );
  assert.equal(
    validateVerificationDraft('restaurant', baseProfile, true, now),
    'restaurantName',
    'nhà hàng bắt buộc có tên',
  );
  assert.equal(
    validateVerificationDraft(
      'restaurant',
      { ...baseProfile, restaurantName: 'Bếp Việt Quận 1', openingDate: '2015-06-01' },
      true,
      now,
    ),
    null,
  );
});

test('validation rejects bad fields and missing consent', () => {
  const now = new Date('2026-11-27T00:00:00.000Z');
  assert.equal(validateVerificationDraft('chef', { ...baseProfile, fullName: 'A' }, true, now), 'name');
  assert.equal(validateVerificationDraft('chef', { ...baseProfile, phone: '01234' }, true, now), 'phone');
  assert.equal(
    validateVerificationDraft('chef', { ...baseProfile, birthDate: '2011-01-01' }, true, now),
    'birthDate',
    'dưới 16 tuổi',
  );
  assert.equal(
    validateVerificationDraft('chef', { ...baseProfile, birthDate: '2030-01-01' }, true, now),
    'birthDate',
    'ngày sinh tương lai',
  );
  assert.equal(validateVerificationDraft('chef', baseProfile, false, now), 'consent');
  assert.equal(
    validateVerificationDraft(
      'restaurant',
      { ...baseProfile, restaurantName: 'Bếp Việt', openingDate: '2030-01-01' },
      true,
      now,
    ),
    'openingDate',
  );
});

test('submitting stores a pending record under the lowercased email', () => {
  memory.clear();
  const record = submitVerification('Chef@BepViet.vn', 'chef', baseProfile);
  assert.ok(record);
  assert.equal(record.status, 'pending');
  assert.equal(record.kind, 'chef');
  assert.equal(record.profile.phone, '0901234567');

  const stored = getVerification('chef@bepviet.vn');
  assert.equal(stored?.status, 'pending');
  assert.equal(getVerification(''), null);
});

test('approval activates a 30 day plan and renew extends from the current expiry', () => {
  memory.clear();
  submitVerification('chef@bepviet.vn', 'chef', baseProfile);

  const approvedAt = new Date('2026-11-27T00:00:00.000Z');
  const approved = reviewVerification('chef@bepviet.vn', 'approved', undefined, approvedAt);
  assert.ok(approved);
  assert.equal(approved.status, 'approved');
  assert.equal(approved.planActiveUntil, '2026-12-27T00:00:00.000Z');
  assert.equal(approved.reviewNote, undefined);

  const status = getPlanStatus(approved, approvedAt);
  assert.equal(status.state, 'active');
  assert.equal(status.daysLeft, VERIFICATION_PLANS.chef.days);

  const tenDaysLater = new Date('2026-12-07T00:00:00.000Z');
  assert.equal(getPlanStatus(approved, tenDaysLater).daysLeft, 20);
  assert.equal(getPlanStatus(approved, new Date('2027-01-01T00:00:00.000Z')).state, 'expired');

  const renewed = renewVerificationPlan('chef@bepviet.vn', tenDaysLater);
  assert.ok(renewed);
  assert.equal(renewed.planActiveUntil, '2027-01-26T00:00:00.000Z');
  assert.equal(getPlanStatus(renewed, tenDaysLater).daysLeft, 50);
});

test('rejected records keep the review note and can be resubmitted', () => {
  memory.clear();
  submitVerification('chef@bepviet.vn', 'restaurant', { ...baseProfile, restaurantName: 'Bếp Việt' });

  const rejected = reviewVerification('chef@bepviet.vn', 'rejected', '  Thiếu địa chỉ nhà hàng  ');
  assert.ok(rejected);
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.reviewNote, 'Thiếu địa chỉ nhà hàng');
  assert.equal(rejected.planActiveUntil, undefined);

  const resubmitted = submitVerification('chef@bepviet.vn', 'restaurant', {
    ...baseProfile,
    restaurantName: 'Bếp Việt',
    address: '12 Lý Tự Trọng, Quận 1',
  });
  assert.equal(resubmitted?.status, 'pending');
});

test('approved records cannot be overwritten and any status can be withdrawn', () => {
  memory.clear();
  submitVerification('chef@bepviet.vn', 'chef', baseProfile);
  reviewVerification('chef@bepviet.vn', 'approved');
  const kept = submitVerification('chef@bepviet.vn', 'chef', { ...baseProfile, fullName: 'Tên Khác' });
  assert.equal(kept?.profile.fullName, baseProfile.fullName);
  assert.equal(withdrawVerification('chef@bepviet.vn'), true);
  assert.equal(getVerification('chef@bepviet.vn'), null);

  memory.clear();
  submitVerification('chef@bepviet.vn', 'chef', baseProfile);
  assert.equal(withdrawVerification('chef@bepviet.vn'), true);
  assert.equal(getVerification('chef@bepviet.vn'), null);
  assert.equal(withdrawVerification('chef@bepviet.vn'), false);
});

test('restaurant page info only exists for approved restaurant records', () => {
  memory.clear();
  submitVerification('res@bepviet.vn', 'restaurant', {
    ...baseProfile,
    restaurantName: 'Bếp Việt Quận 1',
    address: '12 Lý Tự Trọng',
    openingDate: '2015-06-01',
    cuisine: 'Món Việt',
    description: 'Quán gia đình',
  });
  assert.equal(toRestaurantPageInfo(getVerification('res@bepviet.vn')), null);

  reviewVerification('res@bepviet.vn', 'approved');
  const info = toRestaurantPageInfo(getVerification('res@bepviet.vn'));
  assert.deepEqual(info, {
    name: 'Bếp Việt Quận 1',
    ownerName: baseProfile.fullName,
    address: '12 Lý Tự Trọng',
    openingDate: '2015-06-01',
    cuisine: 'Món Việt',
    description: 'Quán gia đình',
  });

  submitVerification('chef@bepviet.vn', 'chef', baseProfile);
  reviewVerification('chef@bepviet.vn', 'approved');
  assert.equal(toRestaurantPageInfo(getVerification('chef@bepviet.vn')), null);
});

test('engagement counts only that author community posts and caps income', () => {
  const recipes = [
    recipe({ id: 'a', likesCount: 10, comments: [comment('c1'), comment('c2')] }),
    recipe({ id: 'b', likesCount: 4, comments: [comment('c3')] }),
    recipe({ id: 'c', likesCount: 999, comments: [], author: { name: 'Khác', avatar: '', email: 'khac@bepviet.vn' } }),
    recipe({ id: 'd', likesCount: 999, comments: [], isCommunityShared: false }),
  ];
  const summary = estimateEngagement(recipes, 'Chef@BepViet.vn');
  assert.equal(summary.posts, 2);
  assert.equal(summary.likes, 14);
  assert.equal(summary.comments, 3);
  assert.equal(summary.score, 14 + 3 * 3);
  assert.equal(summary.incomeVnd, 11_000);

  const huge = [
    recipe({ id: 'x', likesCount: 50_000, comments: Array.from({ length: 5_000 }, (_, i) => comment(`h${i}`)) }),
  ];
  assert.equal(estimateEngagement(huge, 'chef@bepviet.vn').incomeVnd, ENGAGEMENT_INCOME_CAP_VND);
  assert.equal(estimateEngagement(huge, '').incomeVnd, 0);
});
