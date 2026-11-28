import React from 'react';

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(): void {
    // Keep the fallback self-contained so it can render without app context.
  }

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-stone-50 p-6 text-stone-900">
          <section role="alert" className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-xl">
            <h1 className="text-xl font-bold">Đã có lỗi khi mở ứng dụng</h1>
            <p className="mt-2 text-sm text-stone-600">Bạn có thể tải lại trang để tiếp tục sử dụng Bếp Việt.</p>
            {import.meta.env.DEV && (
              <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-100 p-3 text-left text-xs text-rose-700">
                {this.state.error.stack || this.state.error.message}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-11 rounded-xl bg-amber-500 px-5 text-sm font-bold text-white hover:bg-amber-600"
            >
              Tải lại trang
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
