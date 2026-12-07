import type { AppPreferences, FontScale, QuietHours } from '../types';

const PREFS_KEY = 'bepviet_prefs_v1';

export const DEFAULT_PREFERENCES: AppPreferences = {
  fontScale: 'md',
  contrast: 'normal',
  reduceMotion: false,
  sound: true,
  portionPreset: 'auto',
  calorieWarnPercent: 100,
  defaultServings: 2,
  notifications: { cooking: true, community: true, news: true, water: false },
  quietHours: { enabled: false, from: '22:00', to: '06:00' },
  passwordReminderMonths: 1,
};

export const FONT_SCALE_PX: Record<FontScale, number> = { sm: 15, md: 16, lg: 17.5, xl: 19 };

const FONT_SCALES: FontScale[] = ['sm', 'md', 'lg', 'xl'];
const PORTIONS = ['auto', '100', '150', '200'] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function clampServings(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_PREFERENCES.defaultServings;
  return Math.min(8, Math.max(1, Math.round(parsed)));
}

function cleanTime(value: unknown, fallback: string): string {
  return typeof value === 'string' && TIME_RE.test(value) ? value : fallback;
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    const warn = Number(parsed.calorieWarnPercent);
    return {
      fontScale: FONT_SCALES.includes(parsed.fontScale as FontScale) ? (parsed.fontScale as FontScale) : 'md',
      contrast: parsed.contrast === 'high' ? 'high' : 'normal',
      reduceMotion: Boolean(parsed.reduceMotion),
      sound: parsed.sound !== false,
      portionPreset: PORTIONS.includes(parsed.portionPreset as never)
        ? (parsed.portionPreset as AppPreferences['portionPreset'])
        : 'auto',
      calorieWarnPercent: Number.isFinite(warn) ? Math.min(130, Math.max(70, Math.round(warn))) : 100,
      defaultServings: clampServings(parsed.defaultServings),
      notifications: {
        cooking: parsed.notifications?.cooking !== false,
        community: parsed.notifications?.community !== false,
        news: parsed.notifications?.news !== false,
        water: Boolean(parsed.notifications?.water),
      },
      quietHours: {
        enabled: Boolean(parsed.quietHours?.enabled),
        from: cleanTime(parsed.quietHours?.from, '22:00'),
        to: cleanTime(parsed.quietHours?.to, '06:00'),
      },
      passwordReminderMonths: parsed.passwordReminderMonths === 2 ? 2 : 1,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (error) {
    console.warn('Failed saving preferences', error);
  }
}

/** Ghi thẳng lên <html> để mọi rem và biến màu đổi ngay, không cần reload. */
export function applyPreferences(prefs: AppPreferences): void {
  const root = document.documentElement;
  root.style.fontSize = `${FONT_SCALE_PX[prefs.fontScale]}px`;
  root.dataset.fontScale = prefs.fontScale;
  root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full';
  root.dataset.contrast = prefs.contrast;
}

export function prefersReducedMotion(): boolean {
  if (document.documentElement.dataset.motion === 'reduced') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function portionGrams(preset: AppPreferences['portionPreset'], servingGrams?: number): number {
  return preset === 'auto' ? servingGrams || 100 : Number(preset);
}

function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Khoảng yên lặng có thể vắt qua nửa đêm (22:00 -> 06:00). */
export function isQuietNow(quiet: QuietHours, now = new Date()): boolean {
  if (!quiet.enabled) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  const from = minutesOf(quiet.from);
  const to = minutesOf(quiet.to);
  if (from === to) return true;
  return from < to ? current >= from && current < to : current >= from || current < to;
}