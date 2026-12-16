import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';

interface Props {
  children: ReactNode;
  /** When this changes (for example, the address), a shown error is cleared so the next page gets a fresh start. */
  resetKey?: string;
}

/**
 * Catches a page that fails to load or draw, so the menu and header stay on
 * screen and the person gets a clear message and a way out, not a blank window.
 */
export class RouteErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Notice tone="error" role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4">
        <span>This page could not be loaded. Check your connection, then try again.</span>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </Notice>
    );
  }
}
