import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Cafe Corosuel boundary caught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      let readable = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          readable = parsed.error;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#141210] text-[#F4EEE6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#1D1A17] border border-[#332E28] p-8">
            <h1 className="font-display text-3xl font-semibold mb-3">Something went wrong</h1>
            <p className="text-sm text-[#B5ABA0] leading-relaxed mb-6">{readable}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap"
            >
              Reload Cafe Corosuel
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
