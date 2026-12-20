import type { UserDietaryProfile } from '../types';

const key = 'bepviet_guest_kitchen_v1';

export function loadGuestProfile(): UserDietaryProfile | undefined {
  try {
    const p = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (p?.onboardingCompleted && Array.isArray(p.excludedAllergens) &&
        p.excludedAllergens.every((v: unknown) => typeof v === 'string') &&
        Array.isArray(p.kitchenAppliances) && Number.isFinite(p.monthlyBudgetVnd) &&
        Number.isInteger(p.householdSize) && p.householdSize > 0) return p;
  } catch { /* Storage may be disabled in private browsing. */ }
}

export function saveGuestProfile(profile?: UserDietaryProfile): boolean {
  try {
    if (profile) sessionStorage.setItem(key, JSON.stringify(profile));
    else sessionStorage.removeItem(key);
    return true;
  } catch { return false; }
}
