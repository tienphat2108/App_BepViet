import { localDateKey } from '../utils/localDate';

export const outcomes = ['balanced', 'too_salty', 'too_bland', 'too_spicy', 'overcooked', 'undercooked'] as const;

export interface CookEntry {
  id: string;
  recipeId: string;
  cookedAt: string;
  rating: number;
  tasteOutcome: typeof outcomes[number];
  nextTimeNote: string;
  servings: number;
}

function key(userId: string | undefined, recipeId: string) {
  return 'cookJournal:' + JSON.stringify([userId ?? 'guest', recipeId]);
}

function valid(entry: CookEntry, recipeId: string) {
  return entry && entry.recipeId === recipeId && typeof entry.id === 'string' && entry.id.length > 0 &&
    typeof entry.cookedAt === 'string' && Number.isFinite(Date.parse(entry.cookedAt)) &&
    Number.isInteger(entry.rating) && entry.rating >= 1 && entry.rating <= 5 &&
    outcomes.includes(entry.tasteOutcome) && typeof entry.nextTimeNote === 'string' && entry.nextTimeNote.length <= 500 &&
    Number.isInteger(entry.servings) && entry.servings > 0;
}

export function parseJournal(raw: string, recipeId: string): CookEntry[] | null {
  try {
    const entries = JSON.parse(raw);
    if (Array.isArray(entries) && entries.every(e => valid(e, recipeId)) &&
      new Set(entries.map(e => e.id)).size === entries.length) return entries;
  } catch { /* Keep unreadable history intact. */ }
  return null;
}

export function journalOwner(key: string): [string, string] | null {
  if (!key.startsWith('cookJournal:')) return null;
  try {
    const pair = JSON.parse(key.slice('cookJournal:'.length));
    if (Array.isArray(pair) && pair.length === 2 && pair.every(x => typeof x === 'string' && x) &&
      key === 'cookJournal:' + JSON.stringify(pair)) return [pair[0], pair[1]];
  } catch { return null; }
  return null;
}

export function journalActivity(userId: string | undefined) {
  const ids = new Set<string>();
  const days = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const pair = journalOwner(localStorage.key(i) ?? '');
      if (!pair || pair[0] !== (userId ?? 'guest')) continue;
      const entries = loadJournal(userId, pair[1]);
      if (!entries?.length) continue;
      ids.add(pair[1]);
      for (const entry of entries) days.add(localDateKey(new Date(entry.cookedAt)));
    }
  } catch { /* Keep entries already read if storage becomes unavailable. */ }
  return { ids, days };
}

export function loadJournal(userId: string | undefined, recipeId: string) {
  try {
    return parseJournal(localStorage.getItem(key(userId, recipeId)) ?? '[]', recipeId);
  } catch { return null; }
}

export function deleteCook(userId: string | undefined, recipeId: string, id: string) {
  const entries = loadJournal(userId, recipeId);
  if (!entries) return null;
  const remaining = entries.filter(entry => entry.id !== id);
  if (remaining.length === entries.length) return entries;
  try {
    if (remaining.length) localStorage.setItem(key(userId, recipeId), JSON.stringify(remaining));
    else localStorage.removeItem(key(userId, recipeId));
    return remaining;
  } catch { return null; }
}

export function recordCook(userId: string | undefined, input: Omit<CookEntry, 'id' | 'cookedAt'>) {
  const entries = loadJournal(userId, input.recipeId);
  if (!entries) return null;
  try {
    const entry = { ...input, id: crypto.randomUUID(), cookedAt: new Date().toISOString() };
    if (!valid(entry, input.recipeId)) return null;
    entries.unshift(entry);
    localStorage.setItem(key(userId, entry.recipeId), JSON.stringify(entries));
    return entries;
  } catch { return null; }
}

export function mastery(entries: CookEntry[]) {
  const count = entries.length;
  if (!count) return 'none';
  if (count < 3) return 'beginner';
  return count >= 6 || entries.reduce((sum,e) => sum + e.rating, 0) >= 4.5 * count
    ? 'signature' : 'familiar';
}

export function reminder(entries: CookEntry[]) {
  return entries.find(e => e.nextTimeNote.trim())?.nextTimeNote;
}
