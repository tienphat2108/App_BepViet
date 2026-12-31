import { isVisibleInDiscoverCatalog } from './communityPosts';
import type { DailyMealPlan, Recipe } from '../types';
import type { FeastSlot } from './feastPlanner';

const MAX_PARAM_LENGTH = 480;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeId(id: string | undefined | null): string {
  if (!id || !SAFE_ID_RE.test(id)) return '';
  return id;
}

/** Mã hóa 7 ô thực đơn ngày + số người ăn thành chuỗi gọn đặt trên query `?plan=`. */
export function encodeDailyPlanShareParam(plan: DailyMealPlan, householdSize: number): string {
  const people = Math.min(20, Math.max(1, Math.round(householdSize || 3)));
  const slots = [
    sanitizeId(plan.breakfast?.id),
    sanitizeId(plan.lunch.man?.id),
    sanitizeId(plan.lunch.canh?.id),
    sanitizeId(plan.lunch.xao?.id),
    sanitizeId(plan.dinner.man?.id),
    sanitizeId(plan.dinner.canh?.id),
    sanitizeId(plan.dinner.xao?.id),
  ];
  return `v1.${people}.${slots.join(',')}`;
}

export function decodeDailyPlanShareParam(
  raw: string | null | undefined,
  catalog: Recipe[],
): {
  householdSize: number;
  slots: {
    breakfast: Recipe | null;
    lunchMan: Recipe | null;
    lunchCanh: Recipe | null;
    lunchXao: Recipe | null;
    dinnerMan: Recipe | null;
    dinnerCanh: Recipe | null;
    dinnerXao: Recipe | null;
  };
  matchedCount: number;
} | null {
  if (!raw || raw.length > MAX_PARAM_LENGTH) return null;
  const match = raw.match(/^v1\.(\d{1,2})\.([a-zA-Z0-9_,-]*)$/);
  if (!match) return null;

  const householdSize = Math.min(20, Math.max(1, Number(match[1]) || 3));
  const ids = match[2].split(',');
  if (ids.length !== 7) return null;

  const byId = new Map(catalog.filter(isVisibleInDiscoverCatalog).map((r) => [r.id, r]));
  const resolved = ids.map((id) => (id ? byId.get(id) ?? null : null));
  const matchedCount = resolved.filter(Boolean).length;
  if (matchedCount === 0) return null;

  return {
    householdSize,
    slots: {
      breakfast: resolved[0],
      lunchMan: resolved[1],
      lunchCanh: resolved[2],
      lunchXao: resolved[3],
      dinnerMan: resolved[4],
      dinnerCanh: resolved[5],
      dinnerXao: resolved[6],
    },
    matchedCount,
  };
}

/** Mã hóa mâm tiệc (số khách + 5-8 món) thành chuỗi gọn đặt trên query `?feast=`. */
export function encodeFeastShareParam(slots: FeastSlot[], guestCount: number): string {
  const guests = Math.min(20, Math.max(6, Math.round(guestCount || 10)));
  const ids = slots
    .slice(0, 8)
    .map((s) => sanitizeId(s.recipe.id))
    .filter(Boolean);
  return `v1.${guests}.${ids.join(',')}`;
}

export function decodeFeastShareParam(
  raw: string | null | undefined,
  catalog: Recipe[],
): { guestCount: number; recipes: Recipe[] } | null {
  if (!raw || raw.length > MAX_PARAM_LENGTH) return null;
  const match = raw.match(/^v1\.(\d{1,2})\.([a-zA-Z0-9_,-]+)$/);
  if (!match) return null;

  const guestCount = Math.min(20, Math.max(6, Number(match[1]) || 10));
  const byId = new Map(catalog.filter(isVisibleInDiscoverCatalog).map((r) => [r.id, r]));
  const seen = new Set<string>();
  const recipes: Recipe[] = [];

  for (const id of match[2].split(',').slice(0, 8)) {
    const found = byId.get(id);
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      recipes.push(found);
    }
  }
  if (recipes.length < 2) return null;
  return { guestCount, recipes };
}

export function buildPlanShareUrl(
  baseHref: string,
  paramKey: 'plan' | 'feast',
  encoded: string,
): string {
  const url = new URL(baseHref);
  url.searchParams.delete('plan');
  url.searchParams.delete('feast');
  url.searchParams.set(paramKey, encoded);
  return url.toString();
}
