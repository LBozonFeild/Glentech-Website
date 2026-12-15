import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('StudySpace crashed:', error, info.componentStack);
    }
  }

  handleReload = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="error-page" role="alert">
        <div className="error-page-card">
          <div className="error-page-mark" aria-hidden="true">!</div>
          <h1>Something interrupted your study space</h1>
          <p>An unexpected error stopped this screen from loading. Your saved study records are safe — reloading should bring you right back.</p>
          <button type="button" className="button button-primary" onClick={this.handleReload}>
            Reload StudySpace
          </button>
          {process.env.NODE_ENV !== 'production' && this.state.error.message && (
            <p className="error-page-detail">{this.state.error.message}</p>
          )}
        </div>
      </div>
    );
  }
}
