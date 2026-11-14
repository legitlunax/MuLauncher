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
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#010A13] p-6 text-center text-[#F0E6D2]">
          <h1 className="font-display text-xl font-bold text-[#C8AA6E]">
            Launcher Interface Recovery
          </h1>
          <p className="mt-2 max-w-md text-sm text-[#A09B8C]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-sm bg-[#C8AA6E] px-5 py-2.5 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82]"
          >
            Reload Interface
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
