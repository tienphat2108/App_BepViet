import type { Language } from '../types';
import { COUNTRIES } from '../data/countries';
import { foldVi } from './foodApi';

export interface WorldLocation {
  id: string;
  label: string;
  sublabel: string;
  countryCode: string;
}

export async function searchWorldLocations(query: string, language: Language, signal?: AbortSignal): Promise<WorldLocation[]> {
  signal?.throwIfAborted();
  const q = query.trim();
  if (q.length < 2 || q.length > 100) return [];
  if (globalThis.navigator?.onLine !== false) {
    try {
      const params = new URLSearchParams({ q, lang: language });
      const response = await fetch('/api/search-locations?' + params, { signal });
      if (response.ok) {
        const items = await response.json();
        if (Array.isArray(items) && items.length && items.every(item =>
          ['id', 'label', 'sublabel', 'countryCode'].every(key => typeof item?.[key] === 'string')
        )) return items;
      }
    } catch {
      signal?.throwIfAborted();
    }
  }

  const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(language, { type: 'region' }) : null;
  const term = foldVi(q);
  return COUNTRIES.filter(c => c.code !== 'all' && [c.name, c.nameEn, c.code, names?.of(c.code)]
    .some(value => value && foldVi(value).includes(term)))
    .slice(0, 8).map(c => ({
      id: 'country-' + c.code,
      label: names?.of(c.code) ?? (language === 'vi' ? c.name : c.nameEn),
      sublabel: language === 'vi' ? c.zoneName : c.zoneNameEn,
      countryCode: c.code,
    }));
}
