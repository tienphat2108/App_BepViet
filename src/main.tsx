// Ensure window.fetch is writable and configurable for extensions/monitors
try {
  const originalFetch = window.fetch;
  let activeFetch = originalFetch ? originalFetch.bind(window) : undefined;
  Object.defineProperty(window, 'fetch', {
    get() {
      return activeFetch;
    },
    set(newFetch) {
      activeFetch = newFetch;
    },
    configurable: true,
    enumerable: true,
  });
} catch {
  // ignore if already defined
}

import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

const PRELOAD_RELOAD_KEY = 'bepviet_preload_reload_at';
window.addEventListener('vite:preloadError', (event) => {
  try {
    const now = Date.now();
    const lastReload = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || 0);
    if (lastReload > 0 && now - lastReload < 10000) {
      event.preventDefault();
      return;
    }
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
    window.location.reload();
  } catch {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
