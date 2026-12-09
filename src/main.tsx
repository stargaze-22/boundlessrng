import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface BoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('BoundlessRNG render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#050712] text-[#f1f5ff] p-6">
          <div className="glass-panel rounded-2xl max-w-md w-full p-8 text-center space-y-4">
            <h1 className="font-display text-2xl tracking-widest text-white">BoundlessRNG</h1>
            <p className="text-sm text-slate-300">
              The sanctum encountered a momentary rift and paused to protect your progress.
            </p>
            <p className="text-xs font-mono-num text-rose-300/90 bg-rose-950/35 border border-rose-400/20 rounded-lg px-3 py-2 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ethereal-btn px-5 py-2.5 rounded-xl text-xs font-medium cursor-pointer"
            >
              Reload Sanctum
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
