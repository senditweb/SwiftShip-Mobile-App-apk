import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  stack: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', stack: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected runtime error',
      stack: error?.stack || '',
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '', stack: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] p-6">
            <div className="flex items-center gap-3 text-[#DC2626] mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold text-[#111827]">Something went wrong</h1>
            </div>
            <p className="text-sm text-[#6B7280] mb-4">
              SwiftshipMobile encountered an unexpected error. You can recover without losing your saved session.
            </p>
            <div className="rounded-xl bg-[#F5F6FA] border border-[#E5E7EB] p-3 mb-5 overflow-auto max-h-40">
              <p className="text-xs font-mono text-[#DC2626] break-words">{this.state.message}</p>
              {this.state.stack ? (
                <pre className="mt-2 text-[11px] font-mono text-[#6B7280] whitespace-pre-wrap">
                  {this.state.stack.split('\n').slice(0, 5).join('\n')}
                </pre>
              ) : null}
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full h-12 rounded-xl bg-[#3B82F6] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#2563EB] active:scale-[0.99] transition"
            >
              <RotateCcw className="w-4 h-4" />
              Reload View
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
