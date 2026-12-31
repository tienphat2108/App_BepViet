import React, { useEffect, useState } from 'react';
import { IS_LEGAL_OWNER_CONFIGURED, LEGAL_OWNER, PRIVACY_CONTACT } from '../data/legal';
import { changeAccountConsent, currentDecision, purposes, readAccountConsent, type AccountField } from '../services/accountConsent';
import { MIN_ACCOUNT_AGE } from '../utils/ageVerification';
import { localDateKey } from '../utils/localDate';

export function AccountDataConsent({ account, isEn }: { account: string; isEn: boolean }) {
  const language = isEn ? 'en' : 'vi';
  const [record, setRecord] = useState<ReturnType<typeof readAccountConsent>>();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const refresh = () => {
      try { setRecord(readAccountConsent(account)); }
      catch { setRecord(undefined); }
    };
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('bepviet-account-consent', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('bepviet-account-consent', refresh);
    };
  }, [account]);

  function decide(field: AccountField, form?: HTMLFormElement) {
    try {
      const input = form && new FormData(form);
      changeAccountConsent(account, field, input ? {
        agreed: input.get('agree') === 'on', value: String(input.get(field) ?? ''), language,
      } : undefined);
      setMessage({
        ok: true,
        text: form ? (isEn ? 'Saved in this browser.' : 'Đã lưu trong trình duyệt này.')
          : (isEn ? 'Consent withdrawn. Local value removed.' : 'Đã rút đồng ý và xóa giá trị tại đây.'),
      });
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof Error && error.message === field
          ? field === 'phone' ? (isEn ? 'Invalid Vietnamese phone number.' : 'Số điện thoại Việt Nam chưa hợp lệ.')
            : (isEn ? `Enter a valid birth date, age ${MIN_ACCOUNT_AGE} or older.` : `Ngày sinh phải hợp lệ và đủ ${MIN_ACCOUNT_AGE} tuổi.`)
          : (isEn ? 'Change not saved. Check consent and browser storage.' : 'Chưa lưu thay đổi. Hãy kiểm tra lựa chọn đồng ý và bộ nhớ trình duyệt.'),
      });
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-stone-200 dark:border-stone-700 p-4 text-sm leading-6 text-stone-700 dark:text-stone-200">
      <h3 className="font-semibold text-base">{isEn ? 'Optional personal details' : 'Thông tin cá nhân tùy chọn'}</h3>
      {IS_LEGAL_OWNER_CONFIGURED ? (
        <p className="break-words">{isEn ? 'Controller and contact' : 'Bên kiểm soát và đầu mối liên hệ'} - {LEGAL_OWNER} · {PRIVACY_CONTACT}</p>
      ) : (
        <p role="status">{isEn ? 'Controller and contact not configured. New entries are disabled.' : 'Chưa cấu hình bên kiểm soát và đầu mối liên hệ. Tạm khóa nhập mới.'}</p>
      )}
      <p>{isEn
        ? 'Bếp Việt processes these entries in this browser only. They are excluded from cloud sync, the admin directory and backups. Anyone with access to browser storage could read them. Declining does not affect other features.'
        : 'Ứng dụng Bếp Việt chỉ xử lý dữ liệu nhập tại đây trong trình duyệt này, không đưa vào đồng bộ, danh bạ quản trị hay bản sao lưu. Người có quyền truy cập bộ nhớ trình duyệt có thể đọc dữ liệu. Từ chối không ảnh hưởng tính năng khác.'}</p>
      <p>{isEn
        ? 'View, correct or withdraw below. Withdrawal stops future use here and deletes the local value. Prior processing, registration, earlier copies and verification records are separate. Decision history with account ID remains until browser data is cleared.'
        : 'Bạn có thể xem, sửa hoặc rút từng lựa chọn bên dưới. Rút sẽ ngừng sử dụng và xóa giá trị tại đây, không hồi tố hoặc xóa hồ sơ đăng ký, bản cũ hay hồ sơ xác minh riêng. Lịch sử lựa chọn kèm mã tài khoản còn đến khi xóa dữ liệu trình duyệt.'}</p>
      <p>{isEn
        ? 'Provide accurate information, protect your data and respect others. Contact the controller for access, correction, deletion, restriction or objections. You may complain or seek legal remedies.'
        : 'Hãy cung cấp thông tin chính xác, bảo vệ dữ liệu của mình và tôn trọng người khác. Liên hệ đầu mối để yêu cầu truy cập, sửa, xóa, hạn chế hoặc phản đối xử lý. Bạn có quyền khiếu nại, tố cáo, khởi kiện và yêu cầu bồi thường theo luật.'}</p>
      {!record && <p role="alert">{isEn ? 'Cannot read local decisions.' : 'Không đọc được lịch sử lựa chọn trên thiết bị.'}</p>}
      {record && (['phone', 'birthDate'] as const).map(field => {
        const label = field === 'phone' ? (isEn ? 'Phone number' : 'Số điện thoại') : (isEn ? 'Date of birth' : 'Ngày sinh');
        const active = currentDecision(record, field);
        const hasValue = Object.hasOwn(record.values, field);
        return (
          <form key={field + record.history.length + language} className="space-y-2 border-t border-stone-200 dark:border-stone-700 pt-3"
            onSubmit={event => { event.preventDefault(); decide(field, event.currentTarget); }}>
            <h4 className="font-semibold">{label} · {active ? (isEn ? 'Agreed' : 'Đã đồng ý') : (isEn ? 'No current consent' : 'Chưa có đồng ý hiệu lực')}</h4>
            {active && <p className="break-words">{record.values[field]}</p>}
            <label className="flex items-start gap-2">
              <input type="checkbox" name="agree" required disabled={!IS_LEGAL_OWNER_CONFIGURED}
                className="mt-1 size-4 shrink-0" onChange={e => {
                  const input = e.currentTarget.form!.elements.namedItem(field) as HTMLInputElement;
                  input.disabled = !e.currentTarget.checked;
                  input.value = e.currentTarget.checked && active ? record.values[field] ?? '' : '';
                  setMessage(null);
                }} />
              <span>{isEn ? 'I agree: ' : 'Tôi đồng ý: '}{purposes[field][language]}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <input name={field} type={field === 'phone' ? 'tel' : 'date'} aria-label={label}
                max={field === 'birthDate' ? localDateKey() : undefined} maxLength={16} required disabled autoComplete="off"
                className="min-h-11 min-w-0 w-40 flex-auto rounded-xl px-3 bg-stone-100 dark:bg-stone-900 disabled:opacity-50" />
              <button type="submit" disabled={!IS_LEGAL_OWNER_CONFIGURED} className="min-h-11 px-3 rounded-xl font-semibold bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 disabled:opacity-50">
                {isEn ? 'Save' : 'Lưu'} {label.toLowerCase()}
              </button>
              {hasValue && <button type="button" className="min-h-11 underline" onClick={() => decide(field)}>
                {isEn ? 'Withdraw and delete' : 'Rút đồng ý và xóa'} {label.toLowerCase()}
              </button>}
            </div>
          </form>
        );
      })}
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-xs font-semibold ${message.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
          {message.text}
        </p>
      )}
      {!!record?.history.length && <details>
        <summary className="cursor-pointer font-semibold">{isEn ? 'Copyable decision history' : 'Lịch sử lựa chọn có thể sao chép'}</summary>
        <pre className="whitespace-pre-wrap break-all text-xs leading-5 select-text">{JSON.stringify({ account, history: record.history }, null, 2)}</pre>
      </details>}
    </section>
  );
}
