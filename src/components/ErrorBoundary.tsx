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

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected UI rendering error.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#111318] p-6 text-center text-[#E3E2E6]">
          <h1 className="font-display text-xl font-bold text-[#A8C7FA]">
            Launcher Interface Recovery
          </h1>
          <p className="mt-2 max-w-md text-sm text-[#C4C6D0]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="gaming-btn-gold mt-5 px-5 py-2.5 text-xs font-semibold text-[#062E6F]"
          >
            Reload Interface
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
