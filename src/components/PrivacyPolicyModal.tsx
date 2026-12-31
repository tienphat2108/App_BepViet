import { changeAccountConsent } from '../services/accountConsent';
import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  CalendarClock,
  Download,
  Mail,
  Copy,
  Check,
  AlertTriangle,
  RotateCcw,
  FileCheck2,
} from 'lucide-react';
import type { Language } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { localDateKey } from '../utils/localDate';
import { cloudSyncConsentPreferences, getCloudStatus, subscribeCloudStatus } from '../services/cloudSync';
import {
  IS_LEGAL_OWNER_CONFIGURED,
  LEGAL_ADDRESS,
  LEGAL_OWNER,
  PRIVACY_CONTACT,
  PRIVACY_PHONE,
  PRIVACY_SECTIONS,
  PRIVACY_UPDATED,
  PRIVACY_VERSION,
  buildConsentProofPayload,
  buildDataRightsTemplate,
  readConsent,
  updateConsentPurposes,
  withdrawAllConsents,
  type ConsentRecord,
  type DataSubjectRequestKind,
} from '../data/privacy';

interface PrivacyPolicyModalProps {
  account?: string;
  language: Language;
  onClose: () => void;
}

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ language, onClose, account }) => {
  const isEn = language === 'en';
  useModalA11y(true, onClose);

  const [consentRecord, setConsentRecord] = useState<ConsentRecord | null>(() => readConsent());
  const [cloud, setCloud] = useState(getCloudStatus);
  React.useEffect(() => subscribeCloudStatus(setCloud), []);
  const syncEnabled = cloud.configured && cloud.signedIn &&
    consentRecord?.version === PRIVACY_VERSION && consentRecord.purposes?.accountAndUsage === true;
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKind, setCopiedKind] = useState<DataSubjectRequestKind | null>(null);
  React.useEffect(() => {
    if (!copiedKind) return;
    const timer = window.setTimeout(() => setCopiedKind(null), 2400);
    return () => window.clearTimeout(timer);
  }, [copiedKind]);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const handleTogglePurpose = (key: 'sensitiveHealthData' | 'aiPhotoAnalysis', nextValue: boolean) => {
    const updated = updateConsentPurposes({ [key]: nextValue });
    setConsentRecord(updated);
    if (key === 'sensitiveHealthData') {
      void cloudSyncConsentPreferences();
    }
    setStatusMessage({
      ok: true,
      text: isEn
        ? 'Updated your processing preference and saved a new timestamped consent record.'
        : 'Đã cập nhật lựa chọn mục đích xử lý và lưu lại dấu thời gian bằng chứng đồng ý.',
    });
  };

  const handleExportProof = () => {
    const payload = buildConsentProofPayload(consentRecord);
    const stamp = localDateKey();
    downloadJsonFile(`bepviet-consent-receipt-${stamp}.json`, payload);
    setStatusMessage({
      ok: true,
      text: isEn
        ? 'Downloaded your verifiable consent proof (JSON).'
        : 'Đã tải xuống biên nhận bằng chứng đồng ý (JSON).',
    });
  };

  const handleWithdrawAll = () => {
    try {
      if (account && account !== 'guest') changeAccountConsent(account, 'all');
    } catch {
      setStatusMessage({
        ok: false,
        text: isEn ? 'Withdrawal not completed. Check local storage.' : 'Chưa rút được đồng ý. Hãy kiểm tra bộ nhớ trình duyệt.',
      });
      return;
    }
    const receipt = withdrawAllConsents();
    window.dispatchEvent(new Event('bepviet-consent-changed'));
    setConsentRecord(null);
    setConfirmWithdraw(false);
    const stamp = localDateKey();
    downloadJsonFile(`bepviet-consent-withdrawal-${stamp}.json`, receipt);
    setStatusMessage({
      ok: true,
      text: isEn
        ? 'All consents withdrawn on this device and withdrawal receipt downloaded. Offline recipes remain available.'
        : 'Đã rút toàn bộ đồng ý trên thiết bị này và tải biên nhận rút đồng ý. Bạn vẫn dùng được công thức ngoại tuyến bình thường.',
    });
  };

  const handleCopyRequest = async (kind: DataSubjectRequestKind) => {
    const tpl = buildDataRightsTemplate(kind, language);
    try {
      await navigator.clipboard.writeText(`${tpl.subject}\n\n${tpl.body}`);
      setCopiedKind(kind);
    } catch {
      setStatusMessage({
        ok: false,
        text: isEn ? 'Could not copy the request.' : 'Không sao chép được yêu cầu.',
      });
    }
  };

  const formattedConsentTime = consentRecord?.at
    ? new Date(consentRecord.at).toLocaleString(isEn ? 'en-US' : 'vi-VN')
    : null;

  const requestButtons: { kind: DataSubjectRequestKind; labelVi: string; labelEn: string; slaVi: string; slaEn: string }[] = [
    { kind: 'access', labelVi: 'Truy cập / Sửa dữ liệu', labelEn: 'Access / Rectify', slaVi: '10-15 ngày', slaEn: '10-15 days' },
    { kind: 'withdraw', labelVi: 'Rút đồng ý / Hạn chế', labelEn: 'Withdraw / Restrict', slaVi: '15-20 ngày', slaEn: '15-20 days' },
    { kind: 'delete', labelVi: 'Xóa toàn bộ dữ liệu', labelEn: 'Erase data', slaVi: '20-30 ngày', slaEn: '20-30 days' },
  ];

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-200"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-policy-title"
        className="bg-white dark:bg-stone-900 w-full max-w-3xl max-h-[92dvh] rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex items-start justify-between gap-3 bg-stone-50/70 dark:bg-stone-800/40">
          <div className="min-w-0">
            <h2 id="privacy-policy-title" className="font-heading font-semibold text-base sm:text-lg text-stone-900 dark:text-stone-100 leading-tight">
              {isEn ? 'Privacy Policy & Data Rights' : 'Chính sách riêng tư & Quyền dữ liệu'}
            </h2>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? `Updated ${PRIVACY_UPDATED}` : `Cập nhật ${PRIVACY_UPDATED}`} · v{PRIVACY_VERSION}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close privacy policy' : 'Đóng chính sách riêng tư'}
            className="min-w-11 min-h-11 flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 flex-1 overflow-y-auto space-y-6 text-sm leading-relaxed text-stone-700 dark:text-stone-300 custom-scrollbar">
          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-200">
            {IS_LEGAL_OWNER_CONFIGURED && <p className="font-bold">
              {isEn
                ? `Controller: ${LEGAL_OWNER} · Contact: ${PRIVACY_CONTACT}${PRIVACY_PHONE ? ` · ${PRIVACY_PHONE}` : ''}`
                : `Chủ quản: ${LEGAL_OWNER} · Liên hệ: ${PRIVACY_CONTACT}${PRIVACY_PHONE ? ` · ${PRIVACY_PHONE}` : ''}`}
            </p>}
            {LEGAL_ADDRESS && (
              <p className="mt-0.5 text-[11px] opacity-90">
                {isEn ? `Address: ${LEGAL_ADDRESS}` : `Địa chỉ: ${LEGAL_ADDRESS}`}
              </p>
            )}
            <p className="mt-1">
              {!cloud.configured
                ? isEn ? 'Local storage only. Cloud sync is not configured.' : 'Bản này lưu dữ liệu trên thiết bị. Đồng bộ đám mây chưa được cấu hình.'
                : syncEnabled
                  ? isEn ? 'Cloud sync enabled. Check Data settings for the last sync.' : 'Đã bật đồng bộ đám mây. Xem lần đồng bộ gần nhất ở Cài đặt → Dữ liệu.'
                  : isEn ? 'Sync paused. Cloud sign-in and current consent are required.' : 'Chưa đồng bộ. Cần đăng nhập tài khoản đám mây và đồng ý với chính sách hiện hành.'}
            </p>
          </div>

          {!IS_LEGAL_OWNER_CONFIGURED && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p className="leading-relaxed">
                {isEn
                  ? 'Controller details are unavailable. Verify the recipient before sending any personal data.'
                  : 'Chưa có thông tin chủ quản. Hãy xác minh người nhận trước khi gửi dữ liệu cá nhân.'}
              </p>
            </div>
          )}

          {/* Trung tâm Quyền Chủ thể Dữ liệu & Bằng chứng Đồng ý (Điều 4, 9, 10 Luật 91/2025/QH15; Điều 5, 6 NĐ 356/2025/NĐ-CP) */}
          <section
            aria-labelledby="data-rights-center-title"
            className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/40 p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="data-rights-center-title" className="font-heading font-semibold text-sm text-stone-900 dark:text-stone-100">
                    {isEn ? 'Consent Proof & Data Subject Rights' : 'Trung tâm Quyền Dữ liệu & Bằng chứng Đồng ý'}
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {consentRecord
                      ? isEn
                        ? `Recorded on ${formattedConsentTime} · v${consentRecord.version}${consentRecord.ageConfirmed16Plus ? ' · 16+ verified' : ''}`
                        : `Đã ghi nhận lúc ${formattedConsentTime} · v${consentRecord.version}${consentRecord.ageConfirmed16Plus ? ' · Đã xác minh 16+' : ''}`
                      : isEn
                        ? 'No consent record on this device. Signing in locally does not grant consent.'
                        : 'Chưa có bản ghi đồng ý trên thiết bị này. Đăng nhập cục bộ không tự cấp sự đồng ý.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportProof}
                className="min-h-9 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 hover:border-stone-900 dark:hover:border-stone-200 text-[11px] font-bold text-stone-900 dark:text-stone-100 transition-colors"
              >
                {isEn ? 'Download consent receipt' : 'Tải biên nhận đồng ý'}
              </button>
            </div>

            {consentRecord && (
              <div className="grid sm:grid-cols-2 gap-2">
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentRecord.purposes?.sensitiveHealthData === true}
                    onChange={(event) => handleTogglePurpose('sensitiveHealthData', event.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0"
                  />
                  <span className="text-[11px] leading-snug text-stone-700 dark:text-stone-300">
                    <strong className="block text-stone-900 dark:text-stone-100">
                      {isEn ? 'Sensitive health profile' : 'Hồ sơ sức khỏe (dữ liệu nhạy cảm)'}
                    </strong>
                    {isEn ? 'Allow saving BMI, weight and calorie targets.' : 'Cho phép lưu BMI, cân nặng và mục tiêu calo.'}
                  </span>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentRecord.purposes?.aiPhotoAnalysis === true}
                    onChange={(event) => handleTogglePurpose('aiPhotoAnalysis', event.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-rose-600 shrink-0"
                  />
                  <span className="text-[11px] leading-snug text-stone-700 dark:text-stone-300">
                    <strong className="block text-stone-900 dark:text-stone-100">
                      {isEn ? 'AI food photo estimation' : 'Phân tích ảnh món bằng AI'}
                    </strong>
                    {isEn ? 'Recorded per-photo opt-in (revokable anytime).' : 'Ghi nhận lịch sử đồng ý gửi ảnh AI (rút được ngay).'}
                  </span>
                </label>
              </div>
            )}

            {(consentRecord || account) && (
              <div className="flex flex-wrap items-center gap-2">
                {!confirmWithdraw ? (
                  <button
                    type="button"
                    onClick={() => setConfirmWithdraw(true)}
                    className="min-h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isEn ? 'Withdraw all consents electronically' : 'Rút toàn bộ đồng ý (điện tử)'}
                  </button>
                ) : (
                  <div className="w-full p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-rose-800 dark:text-rose-200">
                      {isEn
                        ? 'Withdraw device consent and download a receipt? This also removes optional phone and birth date saved in Settings for the current account. Decision history remains.'
                        : 'Rút đồng ý trên thiết bị và tải biên nhận? Thao tác này cũng xóa số điện thoại và ngày sinh tùy chọn đã lưu trong Cài đặt của tài khoản hiện tại. Lịch sử lựa chọn vẫn được giữ.'}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleWithdrawAll}
                        className="min-h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-colors"
                      >
                        {isEn ? 'Confirm withdrawal' : 'Xác nhận rút'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmWithdraw(false)}
                        className="min-h-8 px-3 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-[11px] font-bold"
                      >
                        {isEn ? 'Cancel' : 'Hủy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2.5 border-t border-stone-200 dark:border-stone-700 space-y-2">
              <p className="text-[11px] font-bold text-stone-700 dark:text-stone-200">
                {isEn
                  ? 'Submit an official Data Subject Request (2 business days acknowledgement - Art. 5 Decree 356/2025/ND-CP):'
                  : 'Gửi yêu cầu quyền chủ thể dữ liệu (xác nhận trong 2 ngày làm việc - Điều 5 NĐ 356/2025/NĐ-CP):'}
              </p>
              <div className="grid sm:grid-cols-3 gap-2">
                {requestButtons.map((btn) => {
                  const tpl = buildDataRightsTemplate(btn.kind, language);
                  const copied = copiedKind === btn.kind;
                  return (
                    <div
                      key={btn.kind}
                      className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 p-2.5 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <p className="text-[11px] font-bold text-stone-900 dark:text-stone-100 leading-tight">
                          {isEn ? btn.labelEn : btn.labelVi}
                        </p>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                          {isEn ? `SLA: ${btn.slaEn}` : `Hạn xử lý: ${btn.slaVi}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={IS_LEGAL_OWNER_CONFIGURED ? tpl.mailto : undefined}
                          aria-disabled={!IS_LEGAL_OWNER_CONFIGURED}
                          aria-label={
                            isEn
                              ? `Email request: ${btn.labelEn}`
                              : `Gửi email yêu cầu: ${btn.labelVi}`
                          }
                          className={`flex-1 min-h-11 px-2.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-bold inline-flex items-center justify-center transition-colors ${IS_LEGAL_OWNER_CONFIGURED ? 'hover:bg-stone-800 dark:hover:bg-white' : 'opacity-45 pointer-events-none cursor-not-allowed'}`}
                        >
                          {isEn ? 'Email' : 'Gửi email'}
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopyRequest(btn.kind)}
                          title={
                            isEn
                              ? `Copy ${btn.labelEn} request template`
                              : `Sao chép mẫu yêu cầu ${btn.labelVi}`
                          }
                          aria-label={
                            isEn
                              ? `Copy ${btn.labelEn} request template`
                              : `Sao chép mẫu yêu cầu ${btn.labelVi}`
                          }
                          className="min-h-11 min-w-11 px-3 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-[11px] font-bold inline-flex items-center justify-center transition-colors shrink-0"
                        >
                          {copied ? (isEn ? 'Copied' : 'Đã chép') : isEn ? 'Copy' : 'Mẫu'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {statusMessage && (
              <p
                role={statusMessage.ok ? 'status' : 'alert'}
                className={`text-[11px] font-bold flex items-center gap-1.5 ${statusMessage.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}
              >
                {statusMessage.ok && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{statusMessage.text}</span>
              </p>
            )}
          </section>

          {PRIVACY_SECTIONS.map((section) => (
            <section key={section.id} id={`privacy-${section.id}`} className="scroll-mt-4">
              <h3 className="font-heading font-semibold text-stone-900 dark:text-stone-100 text-sm sm:text-base mb-2">
                {isEn ? section.titleEn : section.titleVi}
              </h3>
              <ul className="space-y-2">
                {(isEn ? section.bodyEn : section.bodyVi).map((paragraph) => (
                  <li key={paragraph} className="pl-4 relative">
                    <span aria-hidden="true" className="absolute left-0 top-2 w-1.5 h-1.5 rounded-full bg-stone-400 dark:bg-stone-500" />
                    {paragraph}
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? `Version ${PRIVACY_VERSION} · ${PRIVACY_UPDATED}` : `Phiên bản ${PRIVACY_VERSION} · ${PRIVACY_UPDATED}`}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-bold transition-colors"
            >
              {isEn ? 'Close' : 'Đóng'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
