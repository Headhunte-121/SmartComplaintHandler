import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from './Button';

/**
 * Catches render errors so one broken page never blanks the whole app.
 * Pass `resetKey` (e.g. the route path) so navigating away clears the error.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) console.error('UI error boundary caught:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="cd-root flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <AlertTriangle size={24} strokeWidth={1.5} className="text-crit" aria-hidden="true" />
        <h1 className="mt-3 text-base font-semibold">This page hit a problem</h1>
        <p className="mt-1 max-w-sm text-[13px] text-muted">
          Nothing you submitted was lost. Reload the page, or go back and try again.
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="primary" onClick={() => window.location.reload()}>Reload</Button>
          <Button onClick={() => this.setState({ error: null })}>Try again</Button>
        </div>
      </div>
    );
  }
}
