export const MIN_ACCOUNT_AGE = 16;
export const MAX_PLAUSIBLE_AGE = 120;

export type AgeValidationResult =
  | { ok: true; age: number }
  | { ok: false; reason: 'required' | 'invalid' | 'future' | 'underage' };

/**
 * Kiểm tra ngày sinh (YYYY-MM-DD) có đạt độ tuổi tối thiểu (mặc định 16 tuổi) hay không.
 * Chỉ dùng để xác minh tại thời điểm đăng ký theo nguyên tắc tối thiểu hóa dữ liệu
 * (Điều 24 Luật 91/2025/QH15); ứng dụng không lưu ngày sinh thô vào hồ sơ tài khoản.
 */
export function validateMinimumAge(
  birthDate: string,
  minAge: number = MIN_ACCOUNT_AGE,
  now: Date = new Date(),
): AgeValidationResult {
  const clean = birthDate.trim();
  if (!clean) return { ok: false, reason: 'required' };

  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return { ok: false, reason: 'invalid' };

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(year, month - 1, day);
  if (dob.getFullYear() !== year || dob.getMonth() !== month - 1 || dob.getDate() !== day) {
    return { ok: false, reason: 'invalid' };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (dob.getTime() > today.getTime()) {
    return { ok: false, reason: 'future' };
  }

  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }

  if (age > MAX_PLAUSIBLE_AGE) {
    return { ok: false, reason: 'invalid' };
  }
  if (age < minAge) {
    return { ok: false, reason: 'underage' };
  }
  return { ok: true, age };
}
