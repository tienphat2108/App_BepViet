import type { PantryItem, Recipe, User } from '../types';
import { collectCookingDays } from '../utils/gamificationSync';
import { localDateKey } from '../utils/localDate';
import { getMondayDateStr } from '../utils/mealRandomizer';
import { getExpiryStatus } from '../utils/pantry';
import { normalizeIngredientName } from '../utils/shopping';
import { journalActivity, loadJournal } from './cookJournal';

export function kitchenRecap(user: User, period: 'week' | 'month' | 'year', now = new Date()) {
  const end = localDateKey(now);
  const start = period === 'week' ? getMondayDateStr(now)
    : period === 'month' ? end.slice(0, 7) + '-01' : end.slice(0, 4) + '-01-01';
  const inRange = (date: string) => date >= start && date <= end;
  const journal = journalActivity(user.id);
  const dates = collectCookingDays(user, journal.days);
  // Nhật ký và lịch sử có thể cùng ghi một lần nấu. Xếp hạng theo số ngày riêng biệt.
  const cooked = new Map<string, Set<string>>();
  function count(id: string, time: string) {
    if (!id || !Number.isFinite(Date.parse(time))) return;
    const day = localDateKey(new Date(time));
    if (!inRange(day)) return;
    if (!cooked.has(id)) cooked.set(id, new Set());
    cooked.get(id)!.add(day);
  }
  for (const entry of user.cookingHistory ?? []) count(entry.recipeId, entry.cookedAt);
  for (const id of journal.ids) {
    for (const entry of loadJournal(user.id, id) ?? []) count(id, entry.cookedAt);
  }
  const topRecipeId = [...cooked].sort((a, b) => b[1].size - a[1].size)[0]?.[0] ?? null;
  return { start, end, days: [...dates].filter(inRange).length, recipes: cooked.size, topRecipeId };
}

export function leftoverIdeas(items: PantryItem[], recipes: Recipe[], now = new Date()) {
  const cookedName = (name: string) => normalizeIngredientName(name)
    .replace(/\s*\((do du|leftover)\)$/, '')
    .replace(/^com (nguoi( rao hat)?( \(de tu lanh qua dem\))?|trang|chin|nau san de phuc vu|trang nau chin de phuc vu)$/, 'com')
    .replace(/^uc ga (luoc|nau chin)(,? xe soi)?$/, 'uc ga chin');
  return items.filter(item => item.isLeftover && !!item.expiresAt &&
    ['soon', 'fresh'].includes(getExpiryStatus(item.expiresAt, now).state)).map(item => {
    const name = cookedName(item.name);
    const matches = recipes.filter(recipe => name && cookedName(recipe.title) !== name &&
      recipe.ingredients.some(i => cookedName(i.name) === name));
    return { item, recipes: matches.slice(0, 3) };
  });
}

export interface KitchenMemory {
  id: string;
  createdAt: string;
  recipeId: string;
  title: string;
  note: string;
  photo?: string;
  audio?: string;
}

export const MEMORY_PREFIX = 'bepviet_kitchen_memories_v1:';

function validMedia(value: string | undefined, type: RegExp, maxBytes: number) {
  if (value === undefined) return true;
  if (typeof value !== 'string' || value.length > maxBytes * 4 / 3 + 100) return false;
  const [header, data, extra] = value.split(',');
  if (!type.test(header) || !data || extra !== undefined || data.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) return false;
  return data.length * 3 / 4 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0) <= maxBytes;
}

function validMemory(m: KitchenMemory) {
  return m && typeof m.id === 'string' && m.id.length > 0 && typeof m.createdAt === 'string' &&
    Number.isFinite(Date.parse(m.createdAt)) && typeof m.recipeId === 'string' &&
    typeof m.title === 'string' && m.title.trim().length > 0 && m.title.length <= 160 &&
    typeof m.note === 'string' && m.note.length <= 2000 && !!(m.note.trim() || m.photo || m.audio) &&
    validMedia(m.photo, /^data:image\/(jpeg|png|webp);base64$/, 600 * 1024) &&
    validMedia(m.audio, /^data:audio\/(webm|mp4|ogg|mpeg|wav)(;codecs=opus)?;base64$/, 1024 * 1024);
}

export function parseMemories(raw: string): KitchenMemory[] | null {
  try {
    const rows = JSON.parse(raw);
    if (Array.isArray(rows) && rows.every(validMemory) && new Set(rows.map(m => m.id)).size === rows.length) return rows;
  } catch { /* Không ghi đè dữ liệu hỏng. */ }
  return null;
}

export function loadMemories(userId: string) {
  if (!userId || userId === 'guest') return null;
  try {
    return parseMemories(localStorage.getItem(MEMORY_PREFIX + userId) ?? '[]');
  } catch { return null; }
}

function writeMemories(userId: string, rows: KitchenMemory[]) {
  try {
    if (rows.length) localStorage.setItem(MEMORY_PREFIX + userId, JSON.stringify(rows));
    else localStorage.removeItem(MEMORY_PREFIX + userId);
    return rows;
  } catch { return null; }
}

export function saveMemory(userId: string, input: Omit<KitchenMemory, 'id' | 'createdAt'>) {
  const rows = loadMemories(userId);
  if (!rows) return null;
  const memory = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  if (!validMemory(memory)) return null;
  return writeMemories(userId, [memory, ...rows]);
}

export function deleteMemory(userId: string, id: string) {
  const rows = loadMemories(userId);
  return rows && writeMemories(userId, rows.filter(m => m.id !== id));
}
