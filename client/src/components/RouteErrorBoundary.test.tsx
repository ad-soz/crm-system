import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { RouteErrorBoundary } from './RouteErrorBoundary';
import { DeferredLoading } from './states';

function Page({ fail }: { fail: boolean }) {
  if (fail) throw new Error('could not load');
  return <p>The page</p>;
}

describe('RouteErrorBoundary', () => {
  beforeEach(() => {
    // React logs a caught render error; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the page when nothing is wrong', () => {
    render(
      <RouteErrorBoundary resetKey="/a">
        <Page fail={false} />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('The page')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a clear message and a Reload button when the page cannot be loaded', () => {
    render(
      <RouteErrorBoundary resetKey="/a">
        <Page fail />
      </RouteErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('This page could not be loaded');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.queryByText('The page')).not.toBeInTheDocument();
  });

  it('lets the next page through once the address changes, without a reload', () => {
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/a">
        <Page fail />
      </RouteErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(
      <RouteErrorBoundary resetKey="/b">
        <Page fail={false} />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('The page')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps showing the error while the address stays the same', () => {
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/a">
        <Page fail />
      </RouteErrorBoundary>,
    );
    rerender(
      <RouteErrorBoundary resetKey="/a">
        <Page fail={false} />
      </RouteErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

describe('DeferredLoading', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows nothing at first, so a page that arrives in a blink never flashes "Loading..."', () => {
    render(<DeferredLoading delay={250} />);
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(249));
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });

  it('shows the spinner once the wait is long enough to notice', () => {
    render(<DeferredLoading delay={250} />);
    act(() => void vi.advanceTimersByTime(250));
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('does not show it at all if the page arrives first', () => {
    const { unmount } = render(<DeferredLoading delay={250} />);
    unmount();
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });
});
