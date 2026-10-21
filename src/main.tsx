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
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
