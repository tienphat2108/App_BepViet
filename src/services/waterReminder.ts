export const WATER_INTERVAL_MS = 2 * 60 * 60 * 1000;

const WATER_NEXT_AT_KEY = 'bepviet_water_reminder_next_at_v1';

/** Đọc mốc thời gian (ms) của lần nhắc uống nước tiếp theo. */
export function getNextWaterReminderAt(): number | null {
  try {
    const raw = localStorage.getItem(WATER_NEXT_AT_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export const WATER_SCHEDULE_EVENT = 'bepviet:water-schedule-updated';

/** Đặt lịch lần nhắc uống nước tiếp theo đúng 2 tiếng kể từ thời điểm truyền vào. */
export function scheduleNextWaterReminder(fromMs = Date.now()): number {
  const nextAt = fromMs + WATER_INTERVAL_MS;
  try {
    localStorage.setItem(WATER_NEXT_AT_KEY, String(nextAt));
  } catch {
    // Bỏ qua nếu bộ nhớ trình duyệt bị chặn.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WATER_SCHEDULE_EVENT));
  }
  return nextAt;
}

/** Xóa lịch nhắc uống nước khi người dùng tắt tính năng. */
export function clearWaterReminderSchedule(): void {
  try {
    localStorage.removeItem(WATER_NEXT_AT_KEY);
  } catch {
    // Bỏ qua lỗi lưu trữ.
  }
}

/** Đảm bảo luôn có mốc nhắc hợp lệ khi tính năng đang bật; chưa có thì tạo mới đúng 2 tiếng. */
export function ensureWaterReminderSchedule(nowMs = Date.now()): number {
  const existing = getNextWaterReminderAt();
  if (existing !== null) return existing;
  return scheduleNextWaterReminder(nowMs);
}

/** Định dạng giờ nhắc kế tiếp (HH:MM) và thời gian còn lại để hiển thị rõ cho người dùng. */
export function formatNextWaterReminder(nextAt: number, isEn: boolean, nowMs = Date.now()): string {
  const target = new Date(nextAt);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  const remainingMin = Math.max(1, Math.ceil((nextAt - nowMs) / 60_000));
  const hours = Math.floor(remainingMin / 60);
  const mins = remainingMin % 60;

  if (isEn) {
    const parts = [hours > 0 ? `${hours}h` : '', mins > 0 ? `${mins}m` : ''].filter(Boolean).join(' ');
    return `Next reminder at ${hh}:${mm} (in ${parts || '1m'})`;
  }
  const parts = [hours > 0 ? `${hours} giờ` : '', mins > 0 ? `${mins} phút` : ''].filter(Boolean).join(' ');
  return `Lần nhắc kế tiếp lúc ${hh}:${mm} (còn ${parts || '1 phút'})`;
}
