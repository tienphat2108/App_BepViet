// Giới hạn tần suất trong bộ nhớ của từng function instance.
// Lưu ý: không bền vững qua cold start hay nhiều instance (xem ghi chú trong analyze-food.mjs).
export function createRateLimiter({
  dailyLimit = 20,
  burstLimit = 5,
  burstWindowMs = 60_000,
  dayWindowMs = 86_400_000,
  maxBuckets = 2000,
  now = Date.now,
} = {}) {
  const buckets = new Map();

  function pruneExpired(time) {
    let fresh = 0;
    for (const [key, entry] of buckets) {
      if (time - entry.dayStart >= dayWindowMs) {
        buckets.delete(key);
      } else {
        fresh += 1;
      }
    }
    return fresh;
  }

  function snapshot() {
    return { tracked: pruneExpired(now()) };
  }

  return {
    /**
     * Kiểm tra và tiêu một lượt cho khóa (user id hoặc mã băm IP).
     * Trả về { allowed: true } hoặc { allowed: false, retryAfter } với retryAfter tính bằng giây.
     */
    check(key) {
      const time = now();
      if (!buckets.has(key) && buckets.size >= maxBuckets) {
        pruneExpired(time);
        while (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey === undefined) break;
          buckets.delete(oldestKey);
        }
      }
      let entry = buckets.get(key);
      if (!entry || time - entry.dayStart >= dayWindowMs) {
        entry = { dayStart: time, dayCount: 0, burstStart: time, burstCount: 0 };
      }
      if (time - entry.burstStart >= burstWindowMs) {
        entry.burstStart = time;
        entry.burstCount = 0;
      }

      if (entry.dayCount >= dailyLimit) {
        const retryAfter = Math.max(1, Math.ceil((entry.dayStart + dayWindowMs - time) / 1000));
        buckets.set(key, entry);
        return { allowed: false, retryAfter, reason: 'daily' };
      }
      if (entry.burstCount >= burstLimit) {
        const retryAfter = Math.max(1, Math.ceil((entry.burstStart + burstWindowMs - time) / 1000));
        buckets.set(key, entry);
        return { allowed: false, retryAfter, reason: 'burst' };
      }

      entry.dayCount += 1;
      entry.burstCount += 1;
      buckets.set(key, entry);
      return { allowed: true };
    },
    snapshot,
  };
}
