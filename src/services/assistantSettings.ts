import type { AppPreferences } from '../types';
import { foldForMatch } from './chatbotEngine';

const settings = {
  water: ['nhắc uống nước mỗi 2 giờ', 'water reminders every 2 hours', /^(?:nhac(?: nho)? uong nuoc(?: (?:moi |cu )?(?:2|hai) (?:gio|tieng)(?: mot lan)?)?|water reminders?(?: every (?:2|two) hours)?)$/],
  sound: ['âm thanh', 'sound', /^(?:(?:toan bo )?am thanh|sounds?)$/],
  contrast: ['tương phản cao', 'high contrast', /^(?:tuong phan cao|high contrast)$/],
  reduceMotion: ['giảm chuyển động', 'reduced motion', /^(?:giam chuyen dong|giam hieu ung|reduced? motion)$/],
  cooking: ['nhắc giờ nấu ăn', 'cooking reminders', /^(?:nhac (?:gio )?nau an|cooking reminders?)$/],
  community: ['thông báo cộng đồng', 'community notifications', /^(?:thong bao (?:tuong tac )?cong dong|community notifications)$/],
  news: ['thông báo tin tức', 'news notifications', /^(?:thong bao tin tuc(?: cap nhat)?|news notifications)$/],
} as const;

export type SettingRequest = { key: keyof typeof settings; enabled: boolean };

export function parseSettingRequest(text: string): SettingRequest | 'unsupported' | null {
  const match = foldForMatch(text).match(/^(?:hay |vui long |please )?(bat|tat|turn on|turn off|enable|disable) (.+)$/);
  if (!match || /\b(o dau|nhu the nao|bang cach nao|the nao)\b/.test(match[2])) return null;
  const target = match[2].replace(/^che do /, '').replace(/ (?:giup minh|giup toi|please)$/, '');
  for (const key of Object.keys(settings) as SettingRequest['key'][]) {
    if (settings[key][2].test(target)) return { key, enabled: ['bat', 'turn on', 'enable'].includes(match[1]) };
  }
  return /\b(nhac|thong bao|am thanh|tuong phan|chuyen dong|cai dat|reminders?|notifications?|settings?|sound|contrast|motion)\b/.test(target) ? 'unsupported' : null;
}

export function settingLabel({ key }: SettingRequest, en: boolean) {
  return settings[key][en ? 1 : 0];
}

export function settingValue(prefs: AppPreferences, { key }: SettingRequest) {
  if (key === 'contrast') return prefs.contrast === 'high';
  if (key === 'sound' || key === 'reduceMotion') return prefs[key];
  return prefs.notifications[key];
}

export function applySetting(prefs: AppPreferences, { key, enabled }: SettingRequest): AppPreferences {
  if (key === 'contrast') return { ...prefs, contrast: enabled ? 'high' : 'normal' };
  if (key === 'sound' || key === 'reduceMotion') return { ...prefs, [key]: enabled };
  return { ...prefs, notifications: { ...prefs.notifications, [key]: enabled } };
}
