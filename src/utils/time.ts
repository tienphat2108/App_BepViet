export function formatTimeAgo(iso: string, isEn: boolean): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(1, Math.round((Date.now() - then) / 60_000));
  if (minutes < 60) return isEn ? `${minutes}m ago` : `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return isEn ? `${hours}h ago` : `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 7) return isEn ? `${days}d ago` : `${days} ngày trước`;
  return new Date(then).toLocaleDateString(isEn ? 'en-US' : 'vi-VN');
}