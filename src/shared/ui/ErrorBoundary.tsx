import { Component, type ErrorInfo, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-md px-6 py-24">
        <h1 className="font-display text-4xl font-bold">Something went wrong</h1>
        <p className="mt-4 text-gray-600">The page hit an unexpected error. Reloading usually fixes it.</p>
        <button type="button" className="mt-8 underline underline-offset-4" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </main>
    );
  }
}
