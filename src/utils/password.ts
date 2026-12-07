export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordRuleCheck {
  minLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  valid: boolean;
}

export function checkPasswordRules(password: string): PasswordRuleCheck {
  const minLength = password.length >= PASSWORD_MIN_LENGTH;
  const hasLetter = /[A-Za-zÀ-ỹ]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^A-Za-zÀ-ỹ0-9\s]/.test(password);
  return {
    minLength,
    hasLetter,
    hasNumber,
    hasSpecial,
    valid: minLength && hasLetter && hasNumber && hasSpecial,
  };
}

export function passwordRuleError(password: string, isEn: boolean): string | null {
  const rules = checkPasswordRules(password);
  if (rules.valid) return null;
  return isEn
    ? 'Password must be at least 8 characters and include letters, numbers, and a special character.'
    : 'Mật khẩu phải có ít nhất 8 ký tự, gồm cả chữ, số và ký tự đặc biệt.';
}

export function isPasswordRotationDue(
  changedAtIso: string | undefined,
  months: 1 | 2,
  nowMs = Date.now()
): { due: boolean; daysSince: number; daysUntilDue: number } {
  const intervalDays = months === 2 ? 60 : 30;
  if (!changedAtIso) {
    return { due: false, daysSince: 0, daysUntilDue: intervalDays };
  }
  const changedMs = Date.parse(changedAtIso);
  if (Number.isNaN(changedMs)) {
    return { due: false, daysSince: 0, daysUntilDue: intervalDays };
  }
  const daysSince = Math.max(0, Math.floor((nowMs - changedMs) / 86_400_000));
  const daysUntilDue = Math.max(0, intervalDays - daysSince);
  return {
    due: daysSince >= intervalDays,
    daysSince,
    daysUntilDue,
  };
}
