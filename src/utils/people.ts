import { LeaderboardUser, PublicPerson, Recipe, SystemUserAccount, User } from '../types';
import { defaultAvatarDataUrl, SYSTEM_LOGO_AVATAR } from './avatar';
import { isAdminRole } from './roles';

export const emailKey = (email: string): string => `email:${email.trim().toLowerCase()}`;
export const nameKey = (name: string): string => `name:${name.trim().toLowerCase()}`;

export const authorKey = (author: Recipe['author']): string =>
  author.email ? emailKey(author.email) : nameKey(author.name);

export const userKey = (user: User): string => emailKey(user.email);

function mergePerson(prev: PublicPerson | undefined, next: PublicPerson): PublicPerson {
  if (!prev) return next;
  return {
    ...prev,
    ...next,
    name: next.name || prev.name,
    avatar: next.avatar || prev.avatar,
  };
}

/** Gộp tác giả món, bảng xếp hạng, danh bạ tài khoản và người đang đăng nhập thành một thư mục người. */
export function buildPeopleDirectory(
  recipes: Recipe[],
  systemUsers: SystemUserAccount[],
  leaderboard: LeaderboardUser[],
  user: User
): Map<string, PublicPerson> {
  const map = new Map<string, PublicPerson>();
  const put = (person: PublicPerson) => map.set(person.key, mergePerson(map.get(person.key), person));

  recipes.forEach((recipe) => {
    const author = recipe.author;
    if (!author?.name) return;
    const person: PublicPerson = {
      key: authorKey(author),
      name: author.name,
      avatar: author.avatar || defaultAvatarDataUrl(author.name),
    };
    if (author.badgeTitle) person.badgeTitle = author.badgeTitle;
    if (author.isVerified) person.isVerified = true;
    if (author.verification) person.verification = author.verification;
    put(person);
  });

  leaderboard.forEach((entry) => {
    if (entry.isCurrentUser) return;
    put({
      key: nameKey(entry.name),
      name: entry.name,
      avatar: entry.avatar,
      badgeTitle: entry.badgeTitle,
      xp: entry.xp,
      streakDays: entry.streakDays,
      dishesCooked: entry.dishesCooked,
    });
  });

  systemUsers.forEach((account) => {
    const person: PublicPerson = {
      key: emailKey(account.email),
      name: account.name,
      avatar: isAdminRole(account.role) ? SYSTEM_LOGO_AVATAR : account.avatar || defaultAvatarDataUrl(account.name),
      joinedLabel: account.joinedDate,
      role: account.role,
      xp: account.xpPoints,
      dishesCooked: account.dishesCooked,
    };
    put(person);
  });

  const self: PublicPerson = {
    key: userKey(user),
    name: user.name,
    avatar: isAdminRole(user.role) ? SYSTEM_LOGO_AVATAR : user.avatar || defaultAvatarDataUrl(user.name),
    xp: user.xpPoints,
    streakDays: user.streakDays,
    dishesCooked: user.dishesCookedCount,
  };
  if (user.bio) self.bio = user.bio;
  if (user.joinedDate) self.joinedLabel = user.joinedDate;
  if (user.role) self.role = user.role;
  put(self);

  return map;
}