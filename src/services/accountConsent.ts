import { IS_LEGAL_OWNER_CONFIGURED, LEGAL_OWNER, PRIVACY_CONTACT } from '../data/legal';
import { MIN_ACCOUNT_AGE, validateMinimumAge } from '../utils/ageVerification';

export const ACCOUNT_CONSENT_PREFIX = 'bepviet_account_consent_v1:';
export const purposes = {
  phone: {
    vi: 'Lưu số điện thoại để tôi xem và sửa trong Cài đặt trên trình duyệt này.',
    en: 'Store my phone number so I can view and edit it in Settings in this browser.',
  },
  birthDate: {
    vi: `Lưu ngày sinh để tôi xem và sửa trong Cài đặt trên trình duyệt này. Khi lưu, ứng dụng kiểm tra tuổi tối thiểu là ${MIN_ACCOUNT_AGE}.`,
    en: `Store my date of birth for me to view and edit in Settings in this browser. Saving validates the minimum age of ${MIN_ACCOUNT_AGE}.`,
  },
};
export type AccountField = keyof typeof purposes;
const version = 'account-local-v1';
type Decision = {
  field: AccountField;
  purpose: string;
  owner: string;
  contact: string;
  version: string;
  at: string;
  action: 'grant' | 'withdraw';
};
interface RecordData {
  account: string;
  values: Partial<Record<AccountField, string>>;
  history: Decision[];
}

export function readAccountConsent(account: string): RecordData {
  if (!account || account === 'guest') throw Error('account');
  const raw = localStorage.getItem(ACCOUNT_CONSENT_PREFIX + account);
  if (raw === null) return { account, values: {}, history: [] };
  const data: RecordData = JSON.parse(raw);
  if (data?.account !== account || !data.values || typeof data.values !== 'object' ||
      Array.isArray(data.values) || !Array.isArray(data.history)) throw Error('record');
  return data;
}

export function currentDecision(data: RecordData, field: AccountField) {
  const last = data.history.filter(event => event.field === field).at(-1);
  if (last?.action !== 'grant' || !IS_LEGAL_OWNER_CONFIGURED || last.version !== version ||
      last.owner !== LEGAL_OWNER || last.contact !== PRIVACY_CONTACT ||
      !Object.values(purposes[field]).includes(last.purpose) || !Number.isFinite(Date.parse(last.at))) return;
  return last;
}

// One write keeps the local values and their decisions together, outside the synced user profile.
export function changeAccountConsent(account: string, field: AccountField | 'all', grant?: {
  value: string; agreed: boolean; language: 'vi' | 'en';
}) {
  const data = readAccountConsent(account);
  if (grant && (field === 'all' || !IS_LEGAL_OWNER_CONFIGURED || grant.agreed !== true)) throw Error('consent');
  const fields: AccountField[] = field === 'all' ? ['phone', 'birthDate'] : [field];
  let changed = false;
  for (const key of fields) {
    const previous = data.history.filter(event => event.field === key).at(-1);
    const at = new Date().toISOString();
    if (grant) {
      const value = key === 'phone' ? grant.value.replace(/[\s.-]/g, '') : grant.value;
      if (key === 'phone' ? !/^(?:\+?84|0)\d{9}$/.test(value) : !validateMinimumAge(value).ok) throw Error(key);
      data.values[key] = value;
      data.history.push({ field: key, purpose: purposes[key][grant.language], owner: LEGAL_OWNER,
        contact: PRIVACY_CONTACT, version, at, action: 'grant' });
    } else {
      if (previous?.action !== 'grant' && !Object.hasOwn(data.values, key)) continue;
      delete data.values[key];
      if (previous?.action === 'grant') data.history.push({ ...previous, action: 'withdraw', at });
    }
    changed = true;
  }
  if (changed) {
    localStorage.setItem(ACCOUNT_CONSENT_PREFIX + account, JSON.stringify(data));
    window.dispatchEvent(new Event('bepviet-account-consent'));
  }
  return data;
}
