import { notify } from '../services/notifications';

let lastQuotaWarnAt = 0;

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

/** Báo ngay cho người dùng khi trình duyệt đầy bộ nhớ ~5 MB thay vì âm thầm làm mất dữ liệu sau khi tải lại trang. */
export function handleStorageWriteError(err: unknown): void {
  if (!isQuotaExceededError(err)) return;
  const now = Date.now();
  if (now - lastQuotaWarnAt < 8000) return;
  lastQuotaWarnAt = now;
  notify(
    'cooking',
    {
      titleVi: 'Bộ nhớ thiết bị đã đầy',
      titleEn: 'Device browser storage is full',
      bodyVi: 'Không thể lưu thêm ảnh hoặc bài mới. Hãy mở Cài đặt -> Dữ liệu để sao lưu JSON hoặc dọn bớt mục cũ.',
      bodyEn: 'Cannot save new photos or posts. Open Settings -> Data to export a backup or free up space.',
      tone: 'warning',
    },
    true,
  );
}

/** Ưu tiên xuất WebP nhẹ hơn ~40-60% so với JPEG để tiết kiệm hạn mức localStorage; tự rơi về JPEG nếu trình duyệt không hỗ trợ. */
export function canvasToCompactDataUrl(canvas: HTMLCanvasElement, quality = 0.8): string {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) return webp;
  } catch {
    // Rơi về JPEG bên dưới.
  }
  return canvas.toDataURL('image/jpeg', quality);
}
