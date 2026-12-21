import React, { useEffect, useState } from 'react';
import { AlertCircle, BadgeCheck, Check, Clock3, Store, X } from 'lucide-react';
import {
  Language,
  User,
  VerificationKind,
  VerificationProfile,
  VerificationRecord,
} from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { localDateKey } from '../utils/localDate';
import {
  VERIFICATION_PLANS,
  VerificationFieldError,
  getPlanStatus,
  submitVerification,
  validateVerificationDraft,
  withdrawVerification,
} from '../services/verification';
import { VerifiedBadge } from './VerifiedBadge';

interface VerificationModalProps {
  user: User;
  language: Language;
  record: VerificationRecord | null;
  onClose: () => void;
  onChanged: (record: VerificationRecord | null) => void;
  onOpenPrivacy: () => void;
}

const inputClass =
  'w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50';
const labelClass = 'text-[11px] font-bold text-stone-700 dark:text-stone-300';
const noteClass = 'text-[10px] text-stone-500 dark:text-stone-400 leading-relaxed';

function formatDate(value?: string, isEn = false): string {
  if (!value) return '';
  const date = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(isEn ? 'en-GB' : 'vi-VN') : value;
}

export const VerificationModal: React.FC<VerificationModalProps> = ({
  user,
  language,
  record,
  onClose,
  onChanged,
  onOpenPrivacy,
}) => {
  const isEn = language === 'en';
  useModalA11y(true, onClose);

  const [current, setCurrent] = useState<VerificationRecord | null>(record);
  const [formOpen, setFormOpen] = useState(!record);
  const [kind, setKind] = useState<VerificationKind | null>(
    record && record.status !== 'approved' ? record.kind : null,
  );

  const [fullName, setFullName] = useState(record?.profile.fullName ?? user.name ?? '');
  const [phone, setPhone] = useState(record?.profile.phone ?? '');
  const [birthDate, setBirthDate] = useState(record?.profile.birthDate ?? '');
  const [specialty, setSpecialty] = useState(record?.profile.specialty ?? '');
  const [bio, setBio] = useState(record?.profile.bio ?? '');
  const [restaurantName, setRestaurantName] = useState(record?.profile.restaurantName ?? '');
  const [address, setAddress] = useState(record?.profile.address ?? '');
  const [openingDate, setOpeningDate] = useState(record?.profile.openingDate ?? '');
  const [cuisine, setCuisine] = useState(record?.profile.cuisine ?? '');
  const [description, setDescription] = useState(record?.profile.description ?? '');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<VerificationFieldError | null>(null);
  const [confirmingWithdraw, setConfirmingWithdraw] = useState(false);

  useEffect(() => {
    setCurrent(record);
  }, [record]);

  const errorText: Record<VerificationFieldError, string> = {
    name: isEn ? 'Full name must be 2-60 characters.' : 'Họ tên cần từ 2 đến 60 ký tự.',
    phone: isEn
      ? 'Phone must be 10 digits starting with 0, or +84 followed by 9 digits.'
      : 'Số điện thoại phải gồm 10 số bắt đầu bằng 0, hoặc +84 và 9 số.',
    birthDate: isEn
      ? 'Birth date is invalid, in the future, or under 16.'
      : 'Ngày sinh chưa hợp lệ, ở tương lai hoặc chưa đủ 16 tuổi.',
    restaurantName: isEn
      ? 'Restaurant name must be 2-80 characters.'
      : 'Tên nhà hàng cần từ 2 đến 80 ký tự.',
    openingDate: isEn ? 'Opening date cannot be in the future.' : 'Ngày mở cửa không được ở tương lai.',
    consent: isEn
      ? 'Please agree to the data use statement below.'
      : 'Vui lòng đồng ý với mục đích xử lý dữ liệu bên dưới.',
  };

  const today = localDateKey();
  const plan = kind ? VERIFICATION_PLANS[kind] : null;
  const planStatus = getPlanStatus(current);
  const approved = current?.status === 'approved';
  const showStatus = Boolean(current) && !formOpen;

  const startForm = (nextKind: VerificationKind, prefill?: VerificationProfile) => {
    setKind(nextKind);
    if (prefill) {
      setFullName(prefill.fullName);
      setPhone(prefill.phone);
      setBirthDate(prefill.birthDate);
      setSpecialty(prefill.specialty ?? '');
      setBio(prefill.bio ?? '');
      setRestaurantName(prefill.restaurantName ?? '');
      setAddress(prefill.address ?? '');
      setOpeningDate(prefill.openingDate ?? '');
      setCuisine(prefill.cuisine ?? '');
      setDescription(prefill.description ?? '');
    }
    setConsent(false);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = () => {
    if (!kind) return;
    const profile: VerificationProfile = {
      fullName,
      phone,
      birthDate,
      specialty,
      bio,
      restaurantName,
      address,
      openingDate,
      cuisine,
      description,
    };
    const fieldError = validateVerificationDraft(kind, profile, consent);
    if (fieldError) {
      setError(fieldError);
      return;
    }
    const next = submitVerification(user.email, kind, profile);
    if (!next) return;
    setCurrent(next);
    setFormOpen(false);
    setError(null);
    onChanged(next);
  };

  const handleWithdraw = () => {
    withdrawVerification(user.email);
    setCurrent(null);
    setKind(null);
    onChanged(null);
    onClose();
  };

  const restart = () => {
    setCurrent(null);
    setKind(null);
    setFormOpen(true);
    setConsent(false);
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-sm p-0 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Chef and restaurant verification' : 'Xác minh đầu bếp và nhà hàng'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto custom-scrollbar bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl"
      >
        <div className="sticky top-0 z-10 px-5 py-4 bg-white/95 dark:bg-stone-900/95 backdrop-blur border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100 truncate">
              {isEn ? 'Verification & monthly plan' : 'Xác minh & gói tháng'}
            </h2>
            <p className="text-[10px] text-stone-500 dark:text-stone-400">
              {isEn ? 'Preview mode, no real payment' : 'Bản trải nghiệm, chưa thu phí'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {showStatus && current?.status === 'pending' && (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/70 p-3.5">
                <Clock3 className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    {isEn ? 'Application pending review' : 'Hồ sơ đang chờ duyệt'}
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                    {current.kind === 'restaurant'
                      ? isEn ? 'Restaurant page' : 'Trang nhà hàng'
                      : isEn ? 'Verified chef' : 'Đầu bếp xác minh'}
                    {' · '}
                    {isEn ? 'submitted' : 'gửi ngày'} {formatDate(current.submittedAt, isEn)}
                  </p>
                </div>
              </div>
              <p className={noteClass}>
                {isEn
                  ? 'An admin reviews and activates the 30-day plan in the admin dashboard. You can withdraw this application now.'
                  : 'Quản trị viên duyệt và kích hoạt gói 30 ngày trong bảng quản trị. Bạn có thể rút hồ sơ lúc này.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleWithdraw}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                >
                  {isEn ? 'Withdraw application' : 'Rút hồ sơ'}
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
                >
                  {isEn ? 'Close' : 'Đóng'}
                </button>
              </div>
            </div>
          )}

          {showStatus && current?.status === 'approved' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <VerifiedBadge kind={current.kind} language={language} size="md" />
                <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  {current.kind === 'restaurant'
                    ? isEn ? 'Restaurant page verified' : 'Đã xác minh trang nhà hàng'
                    : isEn ? 'Chef verified' : 'Đã xác minh đầu bếp'}
                </p>
              </div>
              <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold text-stone-700 dark:text-stone-200">
                  {isEn ? 'Monthly plan' : 'Gói tháng'}:{' '}
                  {VERIFICATION_PLANS[current.kind].priceVnd.toLocaleString('vi-VN')} đ
                </p>
                {planStatus.state === 'active' ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                    {isEn ? 'Active until' : 'Hoạt động đến'} {formatDate(current.planActiveUntil, isEn)} ·{' '}
                    {isEn ? `${planStatus.daysLeft} days left` : `còn ${planStatus.daysLeft} ngày`}
                  </p>
                ) : planStatus.state === 'expired' ? (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                    {isEn
                      ? 'Plan expired. An admin renews it manually.'
                      : 'Gói đã hết hạn. Quản trị viên gia hạn thủ công.'}
                  </p>
                ) : (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {isEn ? 'Plan not activated yet.' : 'Gói chưa được kích hoạt.'}
                  </p>
                )}
                {current.reviewNote && (
                  <p className="text-[11px] text-stone-600 dark:text-stone-300">
                    {isEn ? 'Admin note: ' : 'Ghi chú quản trị: '}
                    {current.reviewNote}
                  </p>
                )}
              </div>
              <p className={noteClass}>
                {isEn
                  ? 'Engagement income shown on your profile is an estimate for preview. No money is transferred in this version. You can cancel verification at any time and the record is deleted immediately.'
                  : 'Số liệu thu nhập hiển thị ở trang cá nhân chỉ mang tính ước tính trải nghiệm, chưa phát sinh giao dịch thật. Bạn có thể hủy xác minh bất cứ lúc nào.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
                >
                  {isEn ? 'Close' : 'Đóng'}
                </button>
                <button
                  onClick={() => setConfirmingWithdraw(true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                >
                  {isEn ? 'Cancel verification' : 'Hủy xác minh'}
                </button>
              </div>
              {confirmingWithdraw && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {isEn
                      ? 'Cancelling removes the badge and the monthly plan right away. Continue?'
                      : 'Hủy xác minh sẽ gỡ huy hiệu và gói tháng ngay. Tiếp tục?'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleWithdraw}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors"
                    >
                      {isEn ? 'Yes, cancel' : 'Chắc chắn hủy'}
                    </button>
                    <button
                      onClick={() => setConfirmingWithdraw(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
                    >
                      {isEn ? 'Keep' : 'Không'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {showStatus && current?.status === 'rejected' && (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/70 p-3.5">
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                    {isEn ? 'Application rejected' : 'Hồ sơ bị từ chối'}
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                    {current.reviewNote ||
                      (isEn
                        ? 'The reviewer did not leave a reason.'
                        : 'Quản trị viên không để lại lý do.')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => startForm(current.kind, current.profile)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                >
                  {isEn ? 'Resubmit application' : 'Gửi lại hồ sơ'}
                </button>
                <button
                  onClick={restart}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
                >
                  {isEn ? 'Choose another type' : 'Chọn loại khác'}
                </button>
              </div>
            </div>
          )}

          {!showStatus && kind === null && (
            <div className="space-y-3">
              <p className={noteClass}>
                {isEn
                  ? 'Choose how you want to be shown on Bếp Việt. Regular members keep no badge; admins keep their own role badge.'
                  : 'Chọn cách bạn xuất hiện trên Bếp Việt. Thành viên thường không có tích; quản trị viên giữ huy hiệu vai trò riêng.'}
              </p>
              {(['chef', 'restaurant'] as VerificationKind[]).map((option) => {
                const optionPlan = VERIFICATION_PLANS[option];
                return (
                  <button
                    key={option}
                    onClick={() => startForm(option)}
                    className="w-full text-left rounded-2xl border border-stone-200 dark:border-stone-700 hover:border-amber-400 dark:hover:border-amber-700 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 p-3.5 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      {option === 'chef' ? (
                        <BadgeCheck className="w-5 h-5 text-sky-500 shrink-0" />
                      ) : (
                        <Store className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                      <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        {option === 'chef'
                          ? isEn ? 'Verified chef' : 'Đầu bếp xác minh'
                          : isEn ? 'Restaurant page' : 'Trang nhà hàng'}
                      </span>
                      <span className="ml-auto text-[11px] font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
                        {optionPlan.priceVnd.toLocaleString('vi-VN')} đ/{isEn ? 'mo' : 'tháng'}
                      </span>
                    </span>
                    <span className="block mt-1.5 text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                      {option === 'chef'
                        ? isEn
                          ? 'Blue check next to your name, chef badge on posts, engagement income estimate.'
                          : 'Tích xanh cạnh tên, huy hiệu đầu bếp trên bài đăng, ước tính thu nhập theo tương tác.'
                        : isEn
                          ? 'Separate restaurant badge and page with address, opening date and cuisine. Costs more than chef.'
                          : 'Huy hiệu nhà hàng riêng và trang có địa chỉ, ngày mở cửa, ẩm thực. Giá cao hơn gói đầu bếp.'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!showStatus && kind !== null && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  {kind === 'chef'
                    ? isEn ? 'Chef application' : 'Hồ sơ đầu bếp'
                    : isEn ? 'Restaurant application' : 'Hồ sơ nhà hàng'}
                </p>
                <button
                  onClick={() => setKind(null)}
                  className="text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  {isEn ? 'Change type' : 'Đổi loại'}
                </button>
              </div>

              <p className={noteClass}>
                {isEn
                  ? 'Required: full name, phone, birth date. Restaurant fields are optional except the name. CCCD is not collected.'
                  : 'Bắt buộc: họ tên, số điện thoại, ngày sinh. Riêng nhà hàng chỉ bắt buộc tên; các mục khác tùy chọn. Không thu CCCD.'}
              </p>

              {error && (
                <p
                  role="alert"
                  className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-start gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  {errorText[error]}
                </p>
              )}

              <div className="space-y-1.5">
                <label htmlFor="verif-fullname" className={labelClass}>
                  {isEn ? 'Full name' : 'Họ và tên'} <span className="text-rose-500">*</span>
                </label>
                <input
                  id="verif-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={60}
                  autoComplete="name"
                  aria-invalid={error === 'name'}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="verif-phone" className={labelClass}>
                    {isEn ? 'Phone number' : 'Số điện thoại'} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="verif-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={15}
                    autoComplete="tel"
                    placeholder={isEn ? '0901 234 567' : '0901 234 567'}
                    aria-invalid={error === 'phone'}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="verif-birthdate" className={labelClass}>
                    {isEn ? 'Date of birth' : 'Ngày sinh'} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="verif-birthdate"
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    max={today}
                    aria-invalid={error === 'birthDate'}
                    className={inputClass}
                  />
                </div>
              </div>

              {kind === 'chef' ? (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="verif-specialty" className={labelClass}>
                      {isEn ? 'Specialty (optional)' : 'Chuyên môn (tùy chọn)'}
                    </label>
                    <input
                      id="verif-specialty"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      maxLength={80}
                      placeholder={isEn ? 'Vietnamese home cooking, baking…' : 'Món Việt gia đình, bánh ngọt…'}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="verif-bio" className={labelClass}>
                      {isEn ? 'Short introduction (optional)' : 'Giới thiệu ngắn (tùy chọn)'}
                    </label>
                    <textarea
                      id="verif-bio"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      maxLength={240}
                      rows={2}
                      className={`${inputClass} resize-none`}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="verif-restaurant" className={labelClass}>
                      {isEn ? 'Restaurant name' : 'Tên nhà hàng'} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="verif-restaurant"
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                      maxLength={80}
                      aria-invalid={error === 'restaurantName'}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="verif-address" className={labelClass}>
                      {isEn ? 'Address (optional)' : 'Địa chỉ (tùy chọn)'}
                    </label>
                    <input
                      id="verif-address"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      maxLength={160}
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="verif-opening" className={labelClass}>
                        {isEn ? 'Opening date (optional)' : 'Ngày mở cửa (tùy chọn)'}
                      </label>
                      <input
                        id="verif-opening"
                        type="date"
                        value={openingDate}
                        onChange={(e) => setOpeningDate(e.target.value)}
                        max={today}
                        aria-invalid={error === 'openingDate'}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="verif-cuisine" className={labelClass}>
                        {isEn ? 'Cuisine (optional)' : 'Ẩm thực (tùy chọn)'}
                      </label>
                      <input
                        id="verif-cuisine"
                        value={cuisine}
                        onChange={(e) => setCuisine(e.target.value)}
                        maxLength={80}
                        placeholder={isEn ? 'Seafood, vegetarian…' : 'Hải sản, món chay…'}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="verif-description" className={labelClass}>
                      {isEn ? 'Restaurant description (optional)' : 'Mô tả nhà hàng (tùy chọn)'}
                    </label>
                    <textarea
                      id="verif-description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={240}
                      rows={2}
                      className={`${inputClass} resize-none`}
                    />
                  </div>
                </>
              )}

              <label className="flex items-start gap-2 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0"
                />
                <span className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                  {isEn
                    ? 'I agree that Bếp Việt stores my full name, phone and birth date to review this application and manage the monthly plan. For a restaurant page, the restaurant name, representative name and details I enter are shown publicly. I can withdraw or cancel at any time. '
                    : 'Tôi đồng ý để Bếp Việt lưu họ tên, số điện thoại và ngày sinh nhằm xét duyệt hồ sơ và quản lý gói tháng. Với trang nhà hàng, tên quán, tên người đại diện và thông tin tôi nhập được hiển thị công khai. Tôi có thể rút hoặc hủy bất cứ lúc nào. '}
                  <button
                    type="button"
                    onClick={onOpenPrivacy}
                    className="font-bold text-amber-700 dark:text-amber-300 hover:underline"
                  >
                    {isEn ? 'Privacy policy' : 'Chính sách riêng tư'}
                  </button>
                </span>
              </label>

              <p className={noteClass}>
                {isEn
                  ? 'Application data stays only in this browser until you withdraw or cancel. No CCCD or payment information is collected.'
                  : 'Dữ liệu hồ sơ chỉ lưu trong trình duyệt này cho đến khi bạn rút hoặc hủy. Không thu CCCD hay thông tin thanh toán.'}
              </p>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleSubmit}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {isEn ? 'Submit application' : 'Gửi hồ sơ'}
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
                >
                  {isEn ? 'Cancel' : 'Hủy'}
                </button>
              </div>
              {plan && (
                <p className={noteClass}>
                  {isEn ? 'Plan after approval' : 'Gói sau khi duyệt'}:{' '}
                  {plan.priceVnd.toLocaleString('vi-VN')} đ/{isEn ? 'month' : 'tháng'} · {plan.days}{' '}
                  {isEn ? 'days' : 'ngày'}.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
