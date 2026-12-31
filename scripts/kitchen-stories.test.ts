import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { INITIAL_USER } from '../src/services/storage';
import { applyBackup, buildBackup, resetScope, restoreSnapshot } from '../src/services/dataManager';
import { kitchenRecap, saveMemory, loadMemories, deleteMemory, leftoverIdeas, MEMORY_PREFIX } from '../src/services/kitchenStories';
import { loadKitchenFinance, recordRescuedPantryItems, rescuedPortions, summarizeMonthlyFinance } from '../src/services/kitchenFinance';
import { buildMonthlyKitchenInsights } from '../src/utils/monthlyInsights';
import { filterDishRescues } from '../src/utils/dishRescue';
import type { PantryItem } from '../src/types';

function storage() {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return data.size; }, key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null, setItem: data.set.bind(data), removeItem: data.delete.bind(data),
  } });
  return data;
}

test('Private memories isolate owners in storage, backup, reset, undo and restore', async () => {
  const data = storage();
  const input = { recipeId: 'pho', title: 'Phở của mẹ', note: 'Bí quyết riêng', photo: 'data:image/png;base64,AQ==', audio: 'data:audio/webm;base64,AQ==' };
  assert.equal(saveMemory('guest', input), null);
  const a = saveMemory('a', input)!;
  const b = saveMemory('b', { ...input, note: 'Other account' });
  assert.equal(saveMemory('a', { ...input, photo: 'https://example.org/photo.jpg' }), null);
  assert.equal(saveMemory('a', { ...input, audio: 'data:text/html;base64,AQ==' }), null);
  assert.equal(saveMemory('a', { ...input, photo: 'data:image/jpeg;base64,' + 'AAAA'.repeat(205000) }), null);
  assert.deepEqual(loadMemories('a'), a);
  const backup = buildBackup('a');
  assert.ok(!JSON.stringify(backup).includes('Other account'));
  assert.ok(!JSON.stringify(buildBackup()).includes(input.note));
  await applyBackup(backup, 'b');
  assert.deepEqual(loadMemories('b'), b);
  resetScope('all');
  assert.deepEqual(loadMemories('a'), a);
  const { snapshot } = resetScope('all', 'a');
  assert.deepEqual(loadMemories('a'), []);
  assert.deepEqual(loadMemories('b'), b);
  restoreSnapshot(snapshot);
  assert.deepEqual(loadMemories('a'), a);
  assert.deepEqual(deleteMemory('a', a[0].id), []);
  saveMemory('a', { ...input, title: 'Bản mới' });
  await applyBackup(backup, 'a');
  await applyBackup(backup, 'a');
  assert.equal(loadMemories('a')?.length, 2);
  data.set(MEMORY_PREFIX + 'a', '{');
  assert.equal(saveMemory('a', input), null);
  await assert.rejects(() => applyBackup(backup, 'a'), /invalid-memories/);
  assert.equal(data.get(MEMORY_PREFIX + 'a'), '{');
});

test('Recap uses local calendar boundaries and distinct recipe days across history and journal', () => {
  const data = storage();
  const now = new Date(2027, 0, 2, 12);
  const user = { ...INITIAL_USER, id: 'a', cookingDays: ['2026-12-27', '2027-01-03'],
    cookingHistory: [new Date(2026, 11, 31, 23), new Date(2027, 0, 1, 0, 2)].map((date, i) => ({
      id: String(i), cookedAt: date.toISOString(), recipeId: 'pho', recipeTitle: 'Phở', category: 'man' as const,
      servings: 2, caloriesLogged: false,
    })) };
  data.set('cookJournal:["a","pho"]', JSON.stringify([{ ...user.cookingHistory[1], rating: 4, tasteOutcome: 'balanced', nextTimeNote: '' }]));
  data.set('cookJournal:["a","bun"]', JSON.stringify([{ ...user.cookingHistory[1], recipeId: 'bun', rating: 4, tasteOutcome: 'balanced', nextTimeNote: '' }]));
  data.set('cookJournal:["b","com"]', JSON.stringify([{ ...user.cookingHistory[1], recipeId: 'com', rating: 4, tasteOutcome: 'balanced', nextTimeNote: '' }]));
  assert.deepEqual(kitchenRecap(user, 'week', now), {
    start: '2026-12-28', end: '2027-01-02', days: 2, recipes: 2, topRecipeId: 'pho',
  });
  assert.equal(kitchenRecap(user, 'year', now).days, 1);
  assert.equal(kitchenRecap(user, 'month', now).recipes, 2);
  assert.equal(buildMonthlyKitchenInsights({ user, now, recipes: [] }).topDishes[0].count, 1);
  assert.deepEqual(buildMonthlyKitchenInsights({ user, now: new Date(2027, 1, 2), recipes: [] }).topDishes, []);
});

test('Step context takes precedence over dish category and keeps handbook filters', () => {
  const context = { recipeCategory: 'man' as const, recipeTitle: 'Bò hầm', stepText: 'Đun cho sốt sánh lại' };
  assert.equal(filterDishRescues(context)[0].id, 'watery-sauce');
  assert.equal(filterDishRescues({ ...context, stepText: 'Kho thịt' })[0].id, 'tough-meat');
  assert.equal(filterDishRescues({ stepText: 'Skim the broth' })[0].id, 'cloudy-broth');
  assert.ok(filterDishRescues({ ...context, category: 'taste' }).every(g => g.category === 'taste'));
});

test('Only eligible leftovers and actual expiring quantities count, never an entire partial lot', () => {
  storage();
  const now = new Date(2026, 11, 30);
  const item: PantryItem = { id: '1', name: 'Cơm trắng (đồ dư)', quantity: '1 kg', aisle: 'pantry', zone: 'fridge',
    isLeftover: true, addedAt: now.toISOString(), expiresAt: '2026-12-31' };
  const dish = { ...INITIAL_RECIPES[0], title: 'Cơm rang', ingredients: [{ ...INITIAL_RECIPES[0].ingredients[0], name: 'Cơm nguội' }] };
  const items = [item, { ...item, expiresAt: '2026-12-29' }, { ...item, expiresAt: undefined }, { ...item, isLeftover: false }];
  assert.deepEqual(leftoverIdeas(items, [dish], now), [{ item, recipes: [dish] }]);
  assert.deepEqual(leftoverIdeas([item], [], now)[0].recipes, []);
  const take = (usedQuantity: string) => rescuedPortions([item], [{ pantryItemId: '1', usedQuantity }], now);
  assert.equal(take('250 g')[0].quantity, '250 g');
  assert.equal(take('2 kg')[0].quantity, '1 kg');
  assert.deepEqual(take('1 ml'), []);
  const base = loadKitchenFinance({ provider: 'guest', email: '' });
  const log = recordRescuedPantryItems(base, take('250 g'), 'Cơm rang', now);
  assert.equal(summarizeMonthlyFinance(log, now).rescuedCount, 1);
  assert.equal(summarizeMonthlyFinance(log, new Date(2027, 0, 1)).rescuedCount, 0);
});
