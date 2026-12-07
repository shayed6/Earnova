import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render() {
    if (this.state.hasError) {
      let friendlyDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error && parsed.operationType) {
          friendlyDetail = `Firestore ${parsed.operationType} on "${parsed.path || 'unknown'}": ${parsed.error}`;
        }
      } catch {
        // Not JSON, render raw sanitized message
      }

      return (
        <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-6">
          <div className="glass-surface max-w-md w-full rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#E34B5B]/10 text-[#E34B5B] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#0B1F45] mb-2">
              Something went wrong
            </h2>
            <p className="text-sm text-[#0B1F45]/70 mb-6 break-words">
              {friendlyDetail}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="glossy-primary-btn text-white text-sm font-semibold px-5 py-2.5 rounded-xl inline-flex items-center gap-2 transition-transform active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4" />
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
