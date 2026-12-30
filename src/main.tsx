import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AppBootSplash } from './components/ui/MotionPrimitives';
import './index.css';

const PRELOAD_RELOAD_KEY = 'bepviet_preload_reload_at';
window.addEventListener('vite:preloadError', (event) => {
  // Khi mất mạng không ép tải lại trang liên tục; để AppErrorBoundary hiện thông báo ngoại tuyến.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const now = Date.now();
    const lastReload = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || 0);
    // Chỉ tải lại một lần khi đổi bản build, sau đó để React hiển thị lỗi.
    if (lastReload > 0 && now - lastReload < 10000) return;
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
    window.location.reload();
    event.preventDefault();
  } catch {
    // Khi trình duyệt chặn sessionStorage, giữ nguyên lỗi tải mô-đun.
  }
});

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <AppBootSplash />
    <App />
  </AppErrorBoundary>,
);
