import React from 'react';

interface AppErrorBoundaryState {
  error: Error | null;
}

function isOfflineChunkError(error: Error): boolean {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const msg = `${error.name || ''} ${error.message || ''}`;
  return (
    offline ||
    /dynamically imported module|Loading chunk|Importing a module script failed|Failed to fetch/i.test(msg)
  );
}

function readIsEnglish(): boolean {
  try {
    return localStorage.getItem('bepviet_lang_v1') === 'en';
  } catch {
    return false;
  }
}

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(): void {
    // Keep the fallback self-contained so it can render without app context.
  }

  private handleBackToDiscover = () => {
    try {
      localStorage.setItem('bepviet_active_tab_v1', 'discover');
      if (typeof window !== 'undefined' && window.location.hash !== '#discover') {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#discover`);
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage/history.
    }
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const isEn = readIsEnglish();
      const offlineChunk = isOfflineChunkError(this.state.error);
      return (
        <main className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 p-6 text-stone-900 dark:text-stone-100">
          <section
            role="alert"
            className="w-full max-w-md rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 text-center shadow-xl"
          >
            <h1 className="text-xl font-bold">
              {offlineChunk
                ? isEn
                  ? 'This section needs internet on first open'
                  : 'Mục này cần kết nối mạng ở lần mở đầu'
                : isEn
                  ? 'Something went wrong opening the app'
                  : 'Đã có lỗi khi mở ứng dụng'}
            </h1>
            <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
              {offlineChunk
                ? isEn
                  ? 'You can return to Discover to search recipes, view saved dishes, and cook offline.'
                  : 'Bạn vẫn có thể quay về Khám phá để tìm công thức, xem món đã lưu và nấu ăn ngoại tuyến.'
                : isEn
                  ? 'You can reload the page to continue using Bep Viet.'
                  : 'Bạn có thể tải lại trang để tiếp tục sử dụng Bếp Việt.'}
            </p>
            {import.meta.env.DEV && (
              <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-100 dark:bg-stone-800 p-3 text-left text-xs text-rose-700 dark:text-rose-300">
                {this.state.error.stack || this.state.error.message}
              </pre>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {offlineChunk && (
                <button
                  type="button"
                  onClick={this.handleBackToDiscover}
                  className="min-h-11 rounded-xl bg-amber-600 px-5 text-sm font-bold text-white hover:bg-amber-700 transition-colors"
                >
                  {isEn ? 'Back to Discover' : 'Quay về Khám phá'}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={
                  offlineChunk
                    ? 'min-h-11 rounded-xl border border-stone-300 dark:border-stone-700 px-5 text-sm font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors'
                    : 'min-h-11 rounded-xl bg-amber-500 px-5 text-sm font-bold text-white hover:bg-amber-600 transition-colors'
                }
              >
                {offlineChunk ? (isEn ? 'Retry' : 'Thử tải lại') : (isEn ? 'Reload page' : 'Tải lại trang')}
              </button>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
