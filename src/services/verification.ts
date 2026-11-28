import {
  Recipe,
  RestaurantPageInfo,
  VerificationKind,
  VerificationProfile,
  VerificationRecord,
} from '../types';
import { PRIVACY_VERSION } from '../data/privacy';

export const VERIFICATION_STORAGE_KEY = 'bepviet_verifications_v1';

export const VERIFICATION_PLANS: Record<VerificationKind, { priceVnd: number; days: number }> = {
  chef: { priceVnd: 99_000, days: 30 },
  restaurant: { priceVnd: 299_000, days: 30 },
};

export type VerificationFieldError =
  | 'name'
  | 'phone'
  | 'birthDate'
  | 'restaurantName'
  | 'openingDate'
  | 'consent';

export type PlanState = 'none' | 'active' | 'expired';

export interface PlanStatus {
  state: PlanState;
  daysLeft: number;
}

export interface EngagementSummary {
  posts: number;
  likes: number;
  comments: number;
  score: number;
  incomeVnd: number;
}

/** Điểm tương tác: 1 điểm mỗi lượt thích, 3 điểm mỗi bình luận. */
export const ENGAGEMENT_COMMENT_WEIGHT = 3;
export const ENGAGEMENT_INCOME_PER_POINT = 500;
export const ENGAGEMENT_INCOME_CAP_VND = 3_000_000;

type VerificationStore = Record<string, VerificationRecord>;

const DAY_MS = 86_400_000;

export function normalizeVerificationEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s.-]/g, '');
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isVerificationRecord(value: unknown): value is VerificationRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<VerificationRecord>;
  const profile = record.profile as Partial<VerificationProfile> | undefined;
  return (
    (record.kind === 'chef' || record.kind === 'restaurant') &&
    (record.status === 'pending' || record.status === 'approved' || record.status === 'rejected') &&
    !!profile &&
    typeof profile.fullName === 'string' &&
    typeof profile.phone === 'string'
  );
}

export function loadVerificationStore(): VerificationStore {
  const store = storage();
  if (!store) return {};
  try {
    const raw = store.getItem(VERIFICATION_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const result: VerificationStore = {};
    for (const [email, record] of Object.entries(parsed as Record<string, unknown>)) {
      if (email && isVerificationRecord(record)) result[normalizeVerificationEmail(email)] = record;
    }
    return result;
  } catch {
    return {};
  }
}

function saveVerificationStore(store: VerificationStore): void {
  const target = storage();
  if (!target) return;
  try {
    target.setItem(VERIFICATION_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: bỏ qua, dữ liệu xác minh chỉ là cục bộ.
  }
}

export function getVerification(email: string): VerificationRecord | null {
  if (!email) return null;
  return loadVerificationStore()[normalizeVerificationEmail(email)] ?? null;
}

export function getVerifiedKind(email: string): VerificationKind | null {
  const record = getVerification(email);
  return record?.status === 'approved' ? record.kind : null;
}

/** Danh sách cho Admin: hồ sơ chờ duyệt trước, sau đó mới nhất trước. */
export function listVerifications(): Array<{ email: string; record: VerificationRecord }> {
  return Object.entries(loadVerificationStore())
    .map(([email, record]) => ({ email, record }))
    .sort((a, b) => {
      const aPending = a.record.status === 'pending' ? 0 : 1;
      const bPending = b.record.status === 'pending' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return new Date(b.record.submittedAt).getTime() - new Date(a.record.submittedAt).getTime();
    });
}

export function countPendingVerifications(): number {
  return Object.values(loadVerificationStore()).filter((record) => record.status === 'pending').length;
}

function ageFromBirthDate(birthDate: string, now: Date): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const date = new Date(`${birthDate}T00:00:00`);
  if (!Number.isFinite(date.getTime())) return null;
  if (date > now) return null;
  let age = now.getFullYear() - date.getFullYear();
  const monthDiff = now.getMonth() - date.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < date.getDate())) age -= 1;
  return age;
}

export function validateVerificationDraft(
  kind: VerificationKind,
  profile: VerificationProfile,
  consent: boolean,
  now: Date = new Date(),
): VerificationFieldError | null {
  const fullName = profile.fullName.trim();
  if (fullName.length < 2 || fullName.length > 60) return 'name';

  const phone = normalizePhone(profile.phone);
  if (!/^(?:\+84|0)\d{9}$/.test(phone)) return 'phone';

  const age = ageFromBirthDate(profile.birthDate, now);
  if (age === null || age < 16 || age > 110) return 'birthDate';

  if (kind === 'restaurant') {
    const restaurantName = (profile.restaurantName ?? '').trim();
    if (restaurantName.length < 2 || restaurantName.length > 80) return 'restaurantName';
    const openingDate = (profile.openingDate ?? '').trim();
    if (openingDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(openingDate)) return 'openingDate';
      const opened = new Date(`${openingDate}T00:00:00`);
      if (!Number.isFinite(opened.getTime()) || opened > now) return 'openingDate';
    }
  }

  if (!consent) return 'consent';
  return null;
}

function normalizeProfile(profile: VerificationProfile): VerificationProfile {
  const clean = (value?: string) => {
    const trimmed = (value ?? '').trim();
    return trimmed ? trimmed : undefined;
  };
  return {
    fullName: profile.fullName.trim(),
    phone: normalizePhone(profile.phone),
    birthDate: profile.birthDate.trim(),
    specialty: clean(profile.specialty),
    bio: clean(profile.bio),
    restaurantName: clean(profile.restaurantName),
    address: clean(profile.address),
    openingDate: clean(profile.openingDate),
    cuisine: clean(profile.cuisine),
    description: clean(profile.description),
  };
}

function addDays(base: Date, days: number): string {
  return new Date(base.getTime() + days * DAY_MS).toISOString();
}

export function submitVerification(
  email: string,
  kind: VerificationKind,
  profile: VerificationProfile,
): VerificationRecord | null {
  const key = normalizeVerificationEmail(email);
  if (!key) return null;

  const store = loadVerificationStore();
  const existing = store[key];
  if (existing?.status === 'approved') return existing;

  const now = new Date().toISOString();
  const record: VerificationRecord = {
    kind,
    status: 'pending',
    profile: normalizeProfile(profile),
    consentAt: now,
    policyVersion: PRIVACY_VERSION,
    submittedAt: now,
  };
  store[key] = record;
  saveVerificationStore(store);
  return record;
}

export function withdrawVerification(email: string): boolean {
  const key = normalizeVerificationEmail(email);
  if (!key) return false;
  const store = loadVerificationStore();
  if (!store[key]) return false;
  delete store[key];
  saveVerificationStore(store);
  return true;
}

export function reviewVerification(
  email: string,
  decision: 'approved' | 'rejected',
  note?: string,
  now: Date = new Date(),
): VerificationRecord | null {
  const key = normalizeVerificationEmail(email);
  if (!key) return null;
  const store = loadVerificationStore();
  const record = store[key];
  if (!record) return null;

  const reviewed: VerificationRecord = {
    ...record,
    status: decision,
    reviewedAt: now.toISOString(),
    reviewNote: decision === 'rejected' ? note?.trim() || undefined : undefined,
    planActiveUntil:
      decision === 'approved' ? addDays(now, VERIFICATION_PLANS[record.kind].days) : undefined,
  };
  store[key] = reviewed;
  saveVerificationStore(store);
  return reviewed;
}

export function renewVerificationPlan(
  email: string,
  now: Date = new Date(),
  days?: number,
): VerificationRecord | null {
  const key = normalizeVerificationEmail(email);
  if (!key) return null;
  const store = loadVerificationStore();
  const record = store[key];
  if (!record || record.status !== 'approved') return null;

  const currentUntil = record.planActiveUntil ? new Date(record.planActiveUntil).getTime() : NaN;
  const base = Number.isFinite(currentUntil) && currentUntil > now.getTime() ? new Date(currentUntil) : now;
  const renewed: VerificationRecord = {
    ...record,
    planActiveUntil: addDays(base, days ?? VERIFICATION_PLANS[record.kind].days),
  };
  store[key] = renewed;
  saveVerificationStore(store);
  return renewed;
}

export function getPlanStatus(record: VerificationRecord | null | undefined, now: Date = new Date()): PlanStatus {
  if (!record || record.status !== 'approved' || !record.planActiveUntil) {
    return { state: 'none', daysLeft: 0 };
  }
  const until = new Date(record.planActiveUntil).getTime();
  if (!Number.isFinite(until)) return { state: 'none', daysLeft: 0 };
  const diff = until - now.getTime();
  if (diff <= 0) return { state: 'expired', daysLeft: 0 };
  return { state: 'active', daysLeft: Math.ceil(diff / DAY_MS) };
}

export function toRestaurantPageInfo(record: VerificationRecord | null | undefined): RestaurantPageInfo | null {
  if (!record || record.kind !== 'restaurant' || record.status !== 'approved') return null;
  const { profile } = record;
  if (!profile.restaurantName) return null;
  return {
    name: profile.restaurantName,
    ownerName: profile.fullName,
    address: profile.address,
    openingDate: profile.openingDate,
    cuisine: profile.cuisine,
    description: profile.description,
  };
}

export function estimateEngagement(recipes: Recipe[], email: string): EngagementSummary {
  const key = normalizeVerificationEmail(email);
  const mine = key
    ? recipes.filter(
        (recipe) =>
          recipe.isCommunityShared &&
          normalizeVerificationEmail(recipe.author?.email ?? '') === key,
      )
    : [];

  const likes = mine.reduce((sum, recipe) => sum + Math.max(0, recipe.likesCount || 0), 0);
  const comments = mine.reduce((sum, recipe) => sum + (recipe.comments?.length ?? 0), 0);
  const score = likes + comments * ENGAGEMENT_COMMENT_WEIGHT;
  const raw = score * ENGAGEMENT_INCOME_PER_POINT;
  const incomeVnd = Math.min(ENGAGEMENT_INCOME_CAP_VND, Math.floor(raw / 1000) * 1000);

  return { posts: mine.length, likes, comments, score, incomeVnd };
}
