import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-[#141413] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#E6E5E0] bg-[#F9F9F7] p-8 rounded-lg">
            <h1 className="font-editorial text-2xl font-medium text-[#141413]">
              Something interrupted the board
            </h1>
            <p className="mt-3 text-sm text-[#575652] leading-relaxed">
              Your local and synced data remain safe. Reload the page to restore your Pull &amp; Flow
              workspace.
            </p>
            <p className="mt-3 text-xs font-mono text-[#8A8882] break-words">
              {this.state.message.slice(0, 240)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 text-sm font-medium bg-[#141413] text-white rounded-md hover:bg-[#2B2B28] transition-colors"
            >
              Reload board
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
