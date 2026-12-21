import type { Recipe, User } from '../types';
import { localDateKey } from '../utils/localDate';

export const FAMILY_KITCHEN_KEY = 'bepviet_family_kitchen_v1';

export interface FamilyMember {
  id: string;
  name: string;
  roleLabel: string;
  allergens: string[];
  dislikes?: string;
}

export interface DinnerPollOption {
  recipeId: string;
  title: string;
  titleEn: string;
  image: string;
  calories: number;
  voterIds: string[];
}

export interface DinnerPoll {
  id: string;
  date: string;
  question: string;
  options: DinnerPollOption[];
  closed?: boolean;
  winnerRecipeId?: string;
}

export interface FamilyKitchenState {
  householdName: string;
  inviteCode: string;
  members: FamilyMember[];
  activePoll: DinnerPoll | null;
}

function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'BV-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function ownerKey(user: Pick<User, 'email' | 'provider'>): string {
  if (user.provider === 'guest' || !user.email) return 'guest';
  return user.email.trim().toLowerCase();
}

export function createDefaultFamilyState(user: Pick<User, 'name' | 'dietaryProfile'>): FamilyKitchenState {
  return {
    householdName: user.name ? `Bếp nhà ${user.name}` : 'Bếp Gia Đình',
    inviteCode: makeInviteCode(),
    members: [
      {
        id: 'member-owner',
        name: user.name || 'Người nấu chính',
        roleLabel: 'Chủ bếp',
        allergens: user.dietaryProfile?.excludedAllergens ?? [],
      },
    ],
    activePoll: null,
  };
}

export function loadFamilyKitchen(user: Pick<User, 'email' | 'provider' | 'name' | 'dietaryProfile'>): FamilyKitchenState {
  const key = ownerKey(user);
  if (key === 'guest') return createDefaultFamilyState(user);
  try {
    const raw = localStorage.getItem(FAMILY_KITCHEN_KEY);
    if (!raw) return createDefaultFamilyState(user);
    const map = JSON.parse(raw) as Record<string, FamilyKitchenState>;
    const saved = map[key];
    if (!saved || !Array.isArray(saved.members)) return createDefaultFamilyState(user);
    return saved;
  } catch {
    return createDefaultFamilyState(user);
  }
}

export function saveFamilyKitchen(
  user: Pick<User, 'email' | 'provider'>,
  state: FamilyKitchenState
): void {
  const key = ownerKey(user);
  if (key === 'guest') return;
  try {
    const raw = localStorage.getItem(FAMILY_KITCHEN_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, FamilyKitchenState>) : {};
    map[key] = state;
    localStorage.setItem(FAMILY_KITCHEN_KEY, JSON.stringify(map));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy
  }
}

export function collectCombinedFamilyAllergens(state: FamilyKitchenState): string[] {
  const set = new Set<string>();
  for (const member of state.members) {
    for (const allergen of member.allergens) {
      if (allergen) set.add(allergen);
    }
  }
  return Array.from(set);
}

export function createDinnerPoll(recipes: Recipe[], question = 'Tối nay nhà mình ăn món chính nào?'): DinnerPoll {
  return {
    id: `poll-${Date.now()}`,
    date: localDateKey(),
    question,
    options: recipes.slice(0, 4).map((r) => ({
      recipeId: r.id,
      title: r.title,
      titleEn: r.titleEn || r.title,
      image: r.image,
      calories: r.calories,
      voterIds: [],
    })),
    closed: false,
  };
}

export function castPollVote(poll: DinnerPoll, recipeId: string, memberId: string): DinnerPoll {
  const options = poll.options.map((opt) => {
    const filtered = opt.voterIds.filter((id) => id !== memberId);
    if (opt.recipeId === recipeId) {
      const alreadyVoted = opt.voterIds.includes(memberId);
      return { ...opt, voterIds: alreadyVoted ? filtered : [...filtered, memberId] };
    }
    return { ...opt, voterIds: filtered };
  });
  return { ...poll, options };
}

export function replacePollOption(
  poll: DinnerPoll,
  optionIndex: number,
  replacement: Recipe
): DinnerPoll {
  if (optionIndex < 0 || optionIndex >= poll.options.length) return poll;
  const options = poll.options.map((opt, idx) =>
    idx === optionIndex
      ? {
          recipeId: replacement.id,
          title: replacement.title,
          titleEn: replacement.titleEn || replacement.title,
          image: replacement.image,
          calories: replacement.calories,
          voterIds: [],
        }
      : opt
  );
  return { ...poll, options };
}

export function getPollWinner(poll: DinnerPoll): DinnerPollOption | null {
  if (poll.options.length === 0) return null;
  return [...poll.options].sort((a, b) => b.voterIds.length - a.voterIds.length)[0] ?? null;
}

export function formatPollShareText(state: FamilyKitchenState, poll: DinnerPoll): string {
  const lines = [
    `[${state.householdName}] ${poll.question}`,
    ...poll.options.map((opt, idx) => `${idx + 1}. ${opt.title} (${opt.calories} kcal) - ${opt.voterIds.length} phiếu`),
    `Mã nhóm bếp: ${state.inviteCode}`,
  ];
  return lines.join('\n');
}
