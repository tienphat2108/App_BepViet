import type { AisleType, PantryItem, ShoppingItem, User } from '../types';
import { estimateIngredientPriceVnd } from '../utils/shopping';
import { localDateKey, localMonthKey } from '../utils/localDate';
import { getExpiryStatus, subtractQuantity, type PantryDeductionInput } from '../utils/pantry';

export const KITCHEN_FINANCE_KEY = 'bepviet_kitchen_finance_v1';

export interface SpendRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amountVnd: number;
  itemCount: number;
  byAisle: Partial<Record<AisleType, number>>;
  note?: string;
  voided?: boolean;
  updatedAt?: string;
}

export interface RescuedFoodRecord {
  id: string;
  date: string; // YYYY-MM-DD
  itemName: string;
  estimatedValueVnd: number;
  recipeTitle?: string;
}

export interface KitchenFinanceStore {
  monthlyBudgetVnd: number;
  spendRecords: SpendRecord[];
  rescuedRecords: RescuedFoodRecord[];
  homeMealsCookedByMonth: Record<string, number>;
}

const DEFAULT_FINANCE_STORE: KitchenFinanceStore = {
  monthlyBudgetVnd: 4500000,
  spendRecords: [],
  rescuedRecords: [],
  homeMealsCookedByMonth: {},
};

function ownerKey(user: Pick<User, 'email' | 'provider'>): string {
  if (user.provider === 'guest' || !user.email) return 'guest';
  return user.email.trim().toLowerCase();
}

function readAll(): Record<string, KitchenFinanceStore> {
  try {
    const raw = localStorage.getItem(KITCHEN_FINANCE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(map: Record<string, KitchenFinanceStore>): void {
  try {
    localStorage.setItem(KITCHEN_FINANCE_KEY, JSON.stringify(map));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy
  }
}

export function loadKitchenFinance(user: Pick<User, 'email' | 'provider'>): KitchenFinanceStore {
  const key = ownerKey(user);
  if (key === 'guest') return { ...DEFAULT_FINANCE_STORE };
  const map = readAll();
  const saved = map[key];
  if (!saved) return { ...DEFAULT_FINANCE_STORE };
  return {
    monthlyBudgetVnd:
      typeof saved.monthlyBudgetVnd === 'number' && saved.monthlyBudgetVnd >= 500000
        ? saved.monthlyBudgetVnd
        : DEFAULT_FINANCE_STORE.monthlyBudgetVnd,
    spendRecords: Array.isArray(saved.spendRecords) ? saved.spendRecords : [],
    rescuedRecords: Array.isArray(saved.rescuedRecords) ? saved.rescuedRecords : [],
    homeMealsCookedByMonth:
      saved.homeMealsCookedByMonth && typeof saved.homeMealsCookedByMonth === 'object'
        ? saved.homeMealsCookedByMonth
        : {},
  };
}

export function saveKitchenFinance(
  user: Pick<User, 'email' | 'provider'>,
  store: KitchenFinanceStore
): void {
  const key = ownerKey(user);
  if (key === 'guest') return;
  const map = readAll();
  map[key] = store;
  writeAll(map);
}

export function recordMarketTripSpend(
  store: KitchenFinanceStore,
  boughtItems: ShoppingItem[],
  now: Date = new Date()
): KitchenFinanceStore {
  if (boughtItems.length === 0) return store;
  const byAisle: Partial<Record<AisleType, number>> = {};
  let total = 0;

  for (const item of boughtItems) {
    const price =
      typeof item.actualPriceVnd === 'number' && item.actualPriceVnd >= 0
        ? item.actualPriceVnd
        : typeof item.estimatedPriceVnd === 'number'
          ? item.estimatedPriceVnd
          : estimateIngredientPriceVnd(item.name, item.quantity, item.aisle);
    total += price;
    byAisle[item.aisle] = (byAisle[item.aisle] ?? 0) + price;
  }

  const date = localDateKey(now);
  const record: SpendRecord = {
    id: `spend-${Date.now()}`,
    date,
    amountVnd: Math.round(total),
    itemCount: boughtItems.length,
    byAisle,
    note: boughtItems.map(item => item.name + ' ' + item.quantity).join(', ').slice(0, 500),
  };

  return {
    ...store,
    spendRecords: [record, ...store.spendRecords].slice(0, 120),
  };
}

export function toggleSpend(store: KitchenFinanceStore, id: string, now = new Date()): KitchenFinanceStore {
  const matches = store.spendRecords.filter(record => record.id === id);
  if (matches.length !== 1) return store;
  return {
    ...store,
    spendRecords: store.spendRecords.map(record => record.id === id
      ? { ...record, voided: !record.voided, updatedAt: now.toISOString() }
      : record),
  };
}

export function rescuedPortions(items: PantryItem[], deductions: PantryDeductionInput[], now = new Date()) {
  const byId = new Map(deductions.map(d => [d.pantryItemId, d]));
  return items.flatMap(item => {
    const d = byId.get(item.id);
    const { daysLeft } = getExpiryStatus(item.expiresAt, now);
    if (!d || daysLeft === null || daysLeft < 0 || daysLeft > 3) return [];
    if (d.removeCompletely) return [item];
    const { remaining, depleted } = subtractQuantity(item.quantity, d.usedQuantity);
    if (depleted) return [item];
    if (!d.usedQuantity || remaining === item.quantity) return [];
    return [{ ...item, quantity: d.usedQuantity }];
  });
}

export function recordRescuedPantryItems(
  store: KitchenFinanceStore,
  items: Pick<PantryItem, 'name' | 'quantity' | 'aisle'>[],
  recipeTitle?: string,
  now: Date = new Date()
): KitchenFinanceStore {
  if (items.length === 0) return store;
  const date = localDateKey(now);
  const incoming: RescuedFoodRecord[] = items.map(item => ({
    id: 'rescue-' + crypto.randomUUID(),
    date,
    itemName: item.name,
    estimatedValueVnd: estimateIngredientPriceVnd(item.name, item.quantity, item.aisle),
    recipeTitle,
  }));
  return {
    ...store,
    rescuedRecords: [...incoming, ...store.rescuedRecords],
  };
}

export function incrementHomeMealCount(
  store: KitchenFinanceStore,
  now: Date = new Date()
): KitchenFinanceStore {
  const ym = localMonthKey(now);
  return {
    ...store,
    homeMealsCookedByMonth: {
      ...store.homeMealsCookedByMonth,
      [ym]: (store.homeMealsCookedByMonth[ym] ?? 0) + 1,
    },
  };
}

export interface MonthlyFinanceSummary {
  monthKey: string;
  monthlyBudgetVnd: number;
  totalSpentVnd: number;
  remainingBudgetVnd: number;
  spentPercent: number;
  byAisle: Record<AisleType, number>;
  rescuedCount: number;
  rescuedSavingsVnd: number;
  homeMealsCount: number;
  estimatedEatingOutSavingsVnd: number;
}

// Ước tính 1 bữa cơm nhà tiết kiệm trung bình ~45.000đ so với đặt đồ ăn ngoài.
const AVG_HOME_MEAL_SAVING_VND = 45000;

export function summarizeMonthlyFinance(
  store: KitchenFinanceStore,
  now: Date = new Date()
): MonthlyFinanceSummary {
  const monthKey = localMonthKey(now);
  const byAisle: Record<AisleType, number> = {
    meat: 0,
    seafood: 0,
    vegetable: 0,
    spice: 0,
    pantry: 0,
  };

  let totalSpentVnd = 0;
  for (const rec of store.spendRecords) {
    if (rec.voided || !rec.date.startsWith(monthKey)) continue;
    totalSpentVnd += rec.amountVnd;
    for (const aisle of Object.keys(byAisle) as AisleType[]) {
      byAisle[aisle] += rec.byAisle[aisle] ?? 0;
    }
  }

  let rescuedCount = 0;
  let rescuedSavingsVnd = 0;
  for (const rec of store.rescuedRecords) {
    if (!rec.date.startsWith(monthKey + '-') || rec.date > localDateKey(now)) continue;
    rescuedCount += 1;
    rescuedSavingsVnd += rec.estimatedValueVnd;
  }

  const homeMealsCount = store.homeMealsCookedByMonth[monthKey] ?? 0;
  const remainingBudgetVnd = store.monthlyBudgetVnd - totalSpentVnd;
  const spentPercent =
    store.monthlyBudgetVnd > 0
      ? Math.min(100, Math.round((totalSpentVnd / store.monthlyBudgetVnd) * 100))
      : 0;

  return {
    monthKey,
    monthlyBudgetVnd: store.monthlyBudgetVnd,
    totalSpentVnd,
    remainingBudgetVnd,
    spentPercent,
    byAisle,
    rescuedCount,
    rescuedSavingsVnd,
    homeMealsCount,
    estimatedEatingOutSavingsVnd: homeMealsCount * AVG_HOME_MEAL_SAVING_VND,
  };
}
