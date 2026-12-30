import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_VISION_CONSENT_KEY,
  CONSENT_STORAGE_KEY,
  IS_LEGAL_OWNER_CONFIGURED,
  PRIVACY_SECTIONS,
  PRIVACY_VERSION,
  buildConsentProofPayload,
  buildDataRightsTemplate,
  hasCurrentConsent,
  readConsent,
  saveConsent,
  updateConsentPurposes,
  withdrawAllConsents,
} from '../src/data/privacy';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('VN legal compliance helpers (Luat 91/2025/QH15 & ND 356/2025/ND-CP)', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = createMemoryStorage();
  });

  it('records granular consent purposes and defaults sensitive health data to opt-in false', () => {
    assert.equal(readConsent(), null);
    assert.equal(hasCurrentConsent(), false);

    const saved = saveConsent({
      ageConfirmed16Plus: true,
      purposes: { accountAndUsage: true, sensitiveHealthData: false },
    });

    assert.equal(saved.version, PRIVACY_VERSION);
    assert.equal(saved.ageConfirmed16Plus, true);
    assert.equal(saved.purposes?.accountAndUsage, true);
    assert.equal(saved.purposes?.sensitiveHealthData, false);
    assert.equal(saved.purposes?.aiPhotoAnalysis, false);
    assert.equal(hasCurrentConsent(), true);

    const reread = readConsent();
    assert.deepEqual(reread?.purposes, saved.purposes);
  });

  it('does not grant account consent via an unrelated choice', () => {
    localStorage.removeItem(CONSENT_STORAGE_KEY);
    updateConsentPurposes({ aiPhotoAnalysis: true });
    assert.equal(hasCurrentConsent(), false);
  });

  it('allows revoking or enabling individual purposes electronically', () => {
    saveConsent({ ageConfirmed16Plus: true, purposes: { accountAndUsage: true, sensitiveHealthData: false } });
    const afterHealthOn = updateConsentPurposes({ sensitiveHealthData: true });
    assert.equal(afterHealthOn.purposes?.sensitiveHealthData, true);
    assert.equal(afterHealthOn.ageConfirmed16Plus, true);

    const afterAiOn = updateConsentPurposes({ aiPhotoAnalysis: true });
    assert.equal(afterAiOn.purposes?.aiPhotoAnalysis, true);
    assert.ok(typeof afterAiOn.aiPhotoConsentAt === 'string' && afterAiOn.aiPhotoConsentAt.length > 0);

    const afterHealthRevoked = updateConsentPurposes({ sensitiveHealthData: false });
    assert.equal(afterHealthRevoked.purposes?.sensitiveHealthData, false);
    assert.equal(afterHealthRevoked.purposes?.aiPhotoAnalysis, true);

    const afterChatOn = updateConsentPurposes({ aiChatAssistant: true });
    assert.equal(afterChatOn.purposes?.aiChatAssistant, true);
    assert.ok(typeof afterChatOn.aiChatConsentAt === 'string' && afterChatOn.aiChatConsentAt.length > 0);
  });

  it('withdraws all consents cleanly and returns a verifiable receipt', () => {
    saveConsent({ ageConfirmed16Plus: true, purposes: { sensitiveHealthData: true, aiPhotoAnalysis: true } });
    localStorage.setItem(AI_VISION_CONSENT_KEY, '1');

    const receipt = withdrawAllConsents();
    assert.equal(receipt.action, 'consent_withdrawn');
    assert.equal(receipt.previousVersion, PRIVACY_VERSION);
    assert.equal(localStorage.getItem(CONSENT_STORAGE_KEY), null);
    assert.equal(localStorage.getItem(AI_VISION_CONSENT_KEY), null);
    assert.equal(readConsent(), null);
  });

  it('builds structured consent proof and Decree 356/2025 SLA data-rights request templates', () => {
    const rec = saveConsent({ ageConfirmed16Plus: true });
    const payload = buildConsentProofPayload(rec);
    assert.equal(payload.policyVersion, PRIVACY_VERSION);
    assert.equal(payload.consentRecord, rec);

    const accessTpl = buildDataRightsTemplate('access', 'vi', 'ban@example.com');
    assert.match(accessTpl.body, /2 ngày làm việc/);
    assert.match(accessTpl.body, /10 ngày/);
    assert.match(accessTpl.mailto, /^mailto:/);
    if (!IS_LEGAL_OWNER_CONFIGURED) {
      assert.match(accessTpl.mailto, /^mailto:\?/);
      assert.doesNotMatch(JSON.stringify([accessTpl, PRIVACY_SECTIONS]), /hotro@bepviet\.vn/);
    }

    const withdrawTpl = buildDataRightsTemplate('withdraw', 'vi');
    assert.match(withdrawTpl.body, /15 ngày/);

    const deleteTpl = buildDataRightsTemplate('delete', 'vi');
    assert.match(deleteTpl.body, /20 ngày/);
  });

  it('discloses sensitive health data, AI transparency, and optional device permissions without expired 13/2023 refs', () => {
    const allVi = PRIVACY_SECTIONS.flatMap((s) => s.bodyVi).join('\n');
    assert.equal(/13\/2023/.test(allVi), false);
    assert.match(allVi, /dữ liệu cá nhân nhạy cảm/i);
    assert.match(allVi, /134\/2025\/QH15/);
    assert.match(allVi, /142\/2026\/NĐ-CP/);
    assert.match(allVi, /micro/i);
    assert.match(allVi, /camera/i);
  });
});
