import { localDateKey } from '../utils/localDate';
import type {
  Badge,
  Challenge,
  DishVerificationSubmission,
  Language,
  LeaderboardUser,
  SystemUserAccount,
  User,
} from '../types';

export const XP_PER_LEVEL = 500;

export function computeUserLevel(xpPoints: number): number {
  const safeXp = Number.isFinite(xpPoints) ? Math.max(0, Math.round(xpPoints)) : 0;
  return Math.floor(safeXp / XP_PER_LEVEL) + 1;
}

export function getIsoWeekKey(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getDaysUntilNextMonday(now: Date = new Date()): number {
  const day = now.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return day === 0 ? 1 : 8 - day;
}

/** A cooking streak is independent of XP, water reminders and activity freezes. */
export function computeCookingStreak(days: Iterable<string>, today = new Date()): number {
  if (!Number.isFinite(today.getTime())) return 0;
  const cooked = new Set(days);
  const cursor = new Date(today);
  cursor.setHours(12, 0, 0, 0);
  if (!cooked.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (cooked.has(localDateKey(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

export function collectCookingDays(
  user: Partial<User>,
  journalDays: Iterable<string> = [],
  submissions: readonly DishVerificationSubmission[] = [],
): Set<string> {
  const days = new Set<string>();
  const add = (day: string) => {
    if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day)) days.add(day);
  };
  const addTimestamp = (time: string) => {
    if (typeof time === 'string' && Number.isFinite(Date.parse(time))) add(localDateKey(new Date(time)));
  };
  if (Array.isArray(user.cookingDays)) user.cookingDays.forEach(add);
  if (Array.isArray(user.pantryCookingDays)) user.pantryCookingDays.forEach(add);
  if (Array.isArray(user.cookingHistory)) user.cookingHistory.forEach(entry => addTimestamp(entry?.cookedAt));
  for (const day of journalDays) add(day);
  for (const sub of submissions) {
    if (sub.status !== 'approved' || !sub.recipeId || !user.id || user.id === 'guest') continue;
    const email = normalizeEmail(sub.userEmail);
    if (email ? email === normalizeEmail(user.email) : sub.userId === user.id) addTimestamp(sub.submittedAt);
  }
  return days;
}

export function mergeCookingDays(user: Partial<User>, previous?: Partial<User>): string[] {
  const email = normalizeEmail(user.email);
  const sameAccount = previous && (email ? email === normalizeEmail(previous.email) :
    !previous.email && user.id && user.id === previous.id);
  return [...collectCookingDays(user, sameAccount ? collectCookingDays(previous) : [])].sort();
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86400000);
}

/**
 * Ghi nhận 1 hành động bếp thật trong ngày (nấu xong, ghi calo, uống nước/thói quen)
 * và tự động cập nhật chuỗi giữ lửa (streakDays) kèm 1 lượt Bảo vệ chuỗi (Streak Freeze) mỗi tuần.
 */
export function recordDailyKitchenActivity(
  user: User,
  now: Date = new Date()
): { user: User; streakChanged: boolean; freezeUsed: boolean; newlyUnlockedBadges: string[] } {
  const today = localDateKey(now);
  const weekKey = getIsoWeekKey(now);
  const currentFreezes =
    user.streakFreezeWeek === weekKey
      ? Math.max(0, user.streakFreezeAvailable ?? 1)
      : 1;

  const prevDate = user.streakLastDate;
  let nextStreak = user.streakDays || 0;
  let streakChanged = false;
  let freezeUsed = false;
  let nextFreezes = currentFreezes;

  if (!prevDate) {
    nextStreak = Math.max(1, nextStreak);
    streakChanged = true;
  } else {
    const gap = diffDaysIso(prevDate, today);
    if (gap === 0) {
      if (nextStreak === 0) {
        nextStreak = 1;
        streakChanged = true;
      }
    } else if (gap === 1) {
      nextStreak = Math.max(1, nextStreak + 1);
      streakChanged = true;
    } else if (gap === 2 && currentFreezes > 0 && nextStreak > 0) {
      // Bỏ lỡ đúng 1 ngày nhưng còn lượt Bảo vệ chuỗi trong tuần -> giữ nguyên chuỗi và cộng hôm nay!
      nextStreak += 1;
      nextFreezes = currentFreezes - 1;
      freezeUsed = true;
      streakChanged = true;
    } else if (gap > 1) {
      nextStreak = 1;
      streakChanged = true;
    }
  }

  const nextUser: User = {
    ...user,
    streakDays: nextStreak,
    streakLastDate: today,
    lastActiveDate: today,
    streakFreezeWeek: weekKey,
    streakFreezeAvailable: nextFreezes,
  };

  const withBadges = evaluateAutoBadges(nextUser);
  return {
    user: withBadges.user,
    streakChanged,
    freezeUsed,
    newlyUnlockedBadges: withBadges.newlyUnlocked,
  };
}

/**
 * Tự động mở khóa đủ cả 6/6 huy hiệu dựa trên dữ liệu sử dụng thật của người dùng.
 */
export function evaluateAutoBadges(user: User): { user: User; newlyUnlocked: string[] } {
  const existing = new Set(user.unlockedBadgeIds ?? []);
  const newlyUnlocked: string[] = [];

  const grant = (id: string) => {
    if (!existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
    }
  };

  const history = user.cookingHistory ?? [];
  const savoryCount = history.filter((h) => h.category === 'man').length;
  const greenCount = history.filter((h) => h.category === 'canh' || h.category === 'xao' || h.category === 'chay').length;

  if (user.dishesCookedCount >= 1 || history.length >= 1) grant('badge-novice');
  if (savoryCount >= 3) grant('badge-braise-master');
  if (greenCount >= 5) grant('badge-green-chef');
  if (user.streakDays >= 7) grant('badge-streak-7');
  if (user.dishesCookedCount >= 15) grant('badge-master-chef');
  if ((user.shoppingTripsCompleted ?? 0) >= 3) grant('badge-smart-shopper');

  if (newlyUnlocked.length === 0) return { user, newlyUnlocked };
  return {
    user: {
      ...user,
      unlockedBadgeIds: Array.from(existing),
    },
    newlyUnlocked,
  };
}

/**
 * Chọn 3 nhiệm vụ tuần xoay vòng tự động theo tuần ISO kèm số ngày còn lại đến Thứ Hai.
 */
export function selectWeeklyChallenges(pool: Challenge[], now: Date = new Date()): Challenge[] {
  if (pool.length <= 3) {
    const daysLeft = getDaysUntilNextMonday(now);
    return pool.map((ch) => ({ ...ch, daysRemaining: daysLeft }));
  }
  const weekKey = getIsoWeekKey(now);
  const weekNum = Number(weekKey.split('-W')[1]) || 1;
  const daysLeft = getDaysUntilNextMonday(now);
  // Luôn giữ thử thách chuỗi ngày + 2 thử thách xoay vòng theo số tuần
  const streakChal = pool.find((c) => c.id === 'chal-streak-5') ?? pool[0];
  const others = pool.filter((c) => c.id !== streakChal.id);
  const start = (weekNum * 2) % others.length;
  const picked = [
    others[start % others.length],
    others[(start + 1) % others.length],
    streakChal,
  ];
  return picked.map((ch) => ({ ...ch, daysRemaining: daysLeft }));
}

const normalizeEmail = (value?: string): string => typeof value === 'string' ? value.trim().toLowerCase() : '';
const normalizeName = (value?: string): string => typeof value === 'string' ? value.trim().toLowerCase() : '';

/**
 * Kiểm tra một bài gửi ảnh món ăn có thuộc về người dùng hiện tại không.
 * Ưu tiên so khớp theo userId hoặc email để tránh trùng tên hiển thị chung.
 */
export function isSubmissionOwnedByUser(
  sub: Pick<DishVerificationSubmission, 'userId' | 'userEmail' | 'userName'>,
  user: Pick<User, 'id' | 'email' | 'name'>
): boolean {
  if (!user.id || user.id === 'guest') return false;
  if (sub.userId && sub.userId === user.id) return true;
  const subEmail = normalizeEmail(sub.userEmail);
  const userEmail = normalizeEmail(user.email);
  if (subEmail && userEmail && subEmail === userEmail) return true;
  if (!sub.userId && !subEmail && sub.userName && user.name) {
    return normalizeName(sub.userName) === normalizeName(user.name);
  }
  return false;
}

export function getUserBadgeTitle(
  user: Pick<User, 'level' | 'unlockedBadgeIds'>,
  badges: Badge[],
  language: Language
): string {
  const isEn = language === 'en';
  const unlocked = user.unlockedBadgeIds ?? [];
  for (let i = unlocked.length - 1; i >= 0; i -= 1) {
    const found = badges.find((b) => b.id === unlocked[i]);
    if (found) return isEn ? found.titleEn : found.title;
  }
  if (user.level >= 5) return isEn ? 'Family Masterchef' : 'Bếp Trưởng Gia Đình';
  if (user.level >= 3) return isEn ? 'Home Kitchen Chef' : 'Đầu Bếp Gia Đình';
  return isEn ? 'Kitchen Apprentice' : 'Tập Sự Bếp Việt';
}

const SOUP_KEYWORDS = ['canh', 'soup', 'súp', 'lẩu', 'chua', 'khổ qua', 'kho-qua', 'ngao'];

function isSoupSubmission(sub: DishVerificationSubmission): boolean {
  const haystack = `${sub.recipeId} ${sub.recipeTitle} ${sub.recipeTitleEn ?? ''}`.toLowerCase();
  return SOUP_KEYWORDS.some((kw) => haystack.includes(kw));
}

/**
 * Đồng bộ tiến độ thử thách hàng tuần từ dữ liệu thực tế của tài khoản đang đăng nhập.
 */
export function deriveChallengesForUser(
  templates: Challenge[],
  user: Pick<User, 'id' | 'email' | 'name' | 'dishesCookedCount' | 'streakDays' | 'claimedChallengeIds' | 'cookingHistory' | 'shoppingTripsCompleted'>,
  submissions: DishVerificationSubmission[]
): Challenge[] {
  const claimedSet = new Set(user.claimedChallengeIds ?? []);
  const myApproved = submissions.filter(
    (sub) => sub.status === 'approved' && isSubmissionOwnedByUser(sub, user)
  );
  const history = user.cookingHistory ?? [];
  const historySoupCount = history.filter((h) => h.category === 'canh').length;
  const historySavoryCount = history.filter((h) => h.category === 'man').length;
  const mySoupCount = myApproved.filter(isSoupSubmission).length + historySoupCount;

  return templates.map((ch) => {
    const isCompleted = claimedSet.has(ch.id);
    let currentCount = 0;

    if (ch.id === 'chal-3-canh') {
      currentCount = Math.min(ch.targetCount, Math.max(mySoupCount, isCompleted ? ch.targetCount : 0));
    } else if (ch.id === 'chal-family-3-dishes') {
      currentCount = Math.min(
        ch.targetCount,
        Math.max(user.dishesCookedCount, myApproved.length, isCompleted ? ch.targetCount : 0)
      );
    } else if (ch.id === 'chal-streak-5') {
      currentCount = Math.min(ch.targetCount, Math.max(user.streakDays, isCompleted ? ch.targetCount : 0));
    } else if (ch.id === 'chal-smart-shopper') {
      currentCount = Math.min(
        ch.targetCount,
        Math.max(user.shoppingTripsCompleted ?? 0, isCompleted ? ch.targetCount : 0)
      );
    } else if (ch.id === 'chal-braise-2') {
      currentCount = Math.min(
        ch.targetCount,
        Math.max(historySavoryCount, isCompleted ? ch.targetCount : 0)
      );
    } else {
      currentCount = Math.min(
        ch.targetCount,
        Math.max(user.dishesCookedCount, isCompleted ? ch.targetCount : 0)
      );
    }

    return {
      ...ch,
      currentCount,
      isCompleted,
    };
  });
}

/**
 * Tạo bảng xếp hạng thống nhất từ một nguồn dữ liệu duy nhất:
 * - Giữ các đầu bếp cộng đồng (loại bỏ mọi bản ghi ảo isCurrentUser cũ)
 * - Gộp thêm các tài khoản hệ thống có XP > 0 (trừ tài khoản đang đăng nhập)
 * - Chèn đúng 1 bản ghi thật của người dùng hiện tại (nếu đã đăng nhập) khớp 100% với Header và Hồ sơ
 */
export function buildSyncedLeaderboard(
  communityEntries: LeaderboardUser[],
  user: User,
  badges: Badge[],
  language: Language,
  systemUsers: SystemUserAccount[] = []
): LeaderboardUser[] {
  const entries: LeaderboardUser[] = communityEntries
    .filter((item) => !item.isCurrentUser && !item.name.includes('(Bạn)'))
    .map((item) => ({ ...item, isCurrentUser: false }));

  const seenNames = new Set(entries.map((e) => normalizeName(e.name)));
  const currentUserEmail = normalizeEmail(user.email);

  for (const acc of systemUsers) {
    const isCurrent =
      acc.id === user.id ||
      (Boolean(currentUserEmail) && normalizeEmail(acc.email) === currentUserEmail);
    if (isCurrent) continue;
    if (acc.xpPoints <= 0 && acc.dishesCooked <= 0) continue;
    if (seenNames.has(normalizeName(acc.name))) continue;
    seenNames.add(normalizeName(acc.name));
    entries.push({
      rank: 0,
      name: acc.name,
      avatar: acc.avatar,
      xp: acc.xpPoints,
      streakDays: 0,
      dishesCooked: acc.dishesCooked,
      badgeTitle: getUserBadgeTitle(
        { level: computeUserLevel(acc.xpPoints), unlockedBadgeIds: [] },
        badges,
        language
      ),
      isCurrentUser: false,
    });
  }

  if (user.provider !== 'guest') {
    entries.push({
      rank: 0,
      name: user.name,
      avatar: user.avatar,
      xp: user.xpPoints,
      streakDays: user.streakDays,
      dishesCooked: user.dishesCookedCount,
      badgeTitle: getUserBadgeTitle(user, badges, language),
      isCurrentUser: true,
    });
  }

  entries.sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (b.dishesCooked !== a.dishesCooked) return b.dishesCooked - a.dishesCooked;
    if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
    if (Boolean(b.isCurrentUser) !== Boolean(a.isCurrentUser)) {
      return a.isCurrentUser ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'vi');
  });

  return entries.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}
