import React from 'react';
import {AlertTriangle, RefreshCw} from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    isPermissionError: false,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'Something went wrong.';
    let isPermissionError = false;
    try {
      const parsed = JSON.parse(message) as {error?: string; operationType?: string};
      if (parsed && typeof parsed.error === 'string' && parsed.operationType) {
        message = parsed.error;
        isPermissionError = /permission|insufficient|denied/i.test(parsed.error);
      }
    } catch {
      isPermissionError = /permission|insufficient|denied/i.test(message);
    }
    return {hasError: true, message, isPermissionError};
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('RankFit ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-surface border border-line p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF3F0] text-coral flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-ink">
              {this.state.isPermissionError ? 'Cloud access paused' : 'Something hit a snag'}
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              {this.state.isPermissionError
                ? 'RankFit could not access your cloud data with the current account permissions. Reload or sign back in to continue safely.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 px-5 rounded-xl bg-ink text-volt text-sm font-bold inline-flex items-center gap-2 hover:bg-ink/90 transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> Reload RankFit
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
