// Chạy đồng bộ trước lượt vẽ đầu tiên để không chớp nền sáng ở chế độ tối
// và đảm bảo tương thích với Content-Security-Policy không dùng 'unsafe-inline' cho script.
(function () {
  try {
    var originalFetch = window.fetch;
    var activeFetch = originalFetch ? originalFetch.bind(window) : undefined;
    Object.defineProperty(window, 'fetch', {
      get: function () {
        return activeFetch;
      },
      set: function (newFetch) {
        activeFetch = newFetch;
      },
      configurable: true,
      enumerable: true,
    });
  } catch (e) {
    // Bỏ qua nếu trình duyệt đã cấu hình sẵn.
  }

  try {
    var stored = localStorage.getItem('bepviet_theme_v1');
    var dark =
      stored === 'dark' ||
      (stored === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    if (dark) root.classList.add('dark');
    root.style.colorScheme = dark ? 'dark' : 'light';
  } catch (e) {
    // Bỏ qua lỗi đọc bộ nhớ trình duyệt.
  }
})();
