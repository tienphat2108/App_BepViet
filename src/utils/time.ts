function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatExactDateTime(iso: string | undefined, isEn: boolean): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  if (isEn) {
    const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${datePart} at ${hh}:${mm}`;
  }
  return `${hh}:${mm}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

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

/** Định dạng thời gian rút gọn kiểu mạng xã hội: "Vừa xong", "51 phút", "2 giờ", "Hôm qua lúc 19:20", "28 thg 11 lúc 14:35". */
export function formatCompactTimeAgo(iso: string | undefined, isEn: boolean): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const diffMs = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return isEn ? 'Just now' : 'Vừa xong';
  if (minutes < 60) return isEn ? `${minutes}m` : `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return isEn ? `${hours}h` : `${hours} giờ`;

  const d = new Date(then);
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  const days = Math.floor(hours / 24);
  if (days === 1) return isEn ? `Yesterday at ${hh}:${mm}` : `Hôm qua lúc ${hh}:${mm}`;
  if (isEn) {
    const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${monthDay} at ${hh}:${mm}`;
  }
  return `${d.getDate()} thg ${d.getMonth() + 1} lúc ${hh}:${mm}`;
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Luôn trả về mốc giờ đăng ISO cụ thể cho mọi bài viết:
 * 1) createdAt của bài đăng mới
 * 2) source.addedAt của món đồng bộ
 * 3) timestamp trong id của món tự tạo cũ
 * 4) giờ đăng ổn định theo mã món cho các công thức mặc định (ổn định theo ngày, không nhảy ngẫu nhiên).
 */
export function resolveRecipeTimestamp(recipe: {
  id: string;
  createdAt?: string;
  source?: { addedAt?: string };
}): string {
  if (recipe.createdAt) return recipe.createdAt;
  if (recipe.source?.addedAt) return recipe.source.addedAt;
  const match = /^custom-recipe-(\d{13})-/.exec(recipe.id);
  if (match) {
    const ms = Number(match[1]);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  // Mốc ổn định trong vòng 15 phút đến 72 giờ gần nhất (neo theo giờ chẵn hiện tại để không nhảy khi re-render).
  const anchorHour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const h = hashString(recipe.id);
  const minutesAgo = 15 + (h % (72 * 60));
  return new Date(anchorHour - minutesAgo * 60_000).toISOString();
}
