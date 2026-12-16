import { describe, it, expect, vi } from 'vitest';
import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { PAGE_RELOAD_KEY, lazyPage, loadWithRecovery } from './lazyPage';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}
const missing = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('loadWithRecovery: a page whose file was replaced by a newer version', () => {
  it('hands back the loaded page, and clears any earlier marker', async () => {
    const storage = memoryStore();
    storage.setItem(PAGE_RELOAD_KEY, '1');
    await expect(loadWithRecovery(() => Promise.resolve('page'), { storage })).resolves.toBe('page');
    expect(storage.getItem(PAGE_RELOAD_KEY)).toBeNull();
  });

  it('reloads once, and keeps waiting rather than showing an error, when the file is gone', async () => {
    const storage = memoryStore();
    const reload = vi.fn();
    let settled = false;
    loadWithRecovery(missing, { storage, reload }).then(
      () => (settled = true),
      () => (settled = true),
    );
    await tick();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem(PAGE_RELOAD_KEY)).toBe('1');
    expect(settled).toBe(false);
  });

  it('does not reload again straight after: it shows the error instead of looping', async () => {
    const storage = memoryStore();
    storage.setItem(PAGE_RELOAD_KEY, '1'); // we have just reloaded for this
    const reload = vi.fn();
    await expect(loadWithRecovery(missing, { storage, reload })).rejects.toThrow(/dynamically imported module/);
    expect(reload).not.toHaveBeenCalled();
  });

  it('clears its marker after giving up, so a later new version can recover again', async () => {
    const storage = memoryStore();
    storage.setItem(PAGE_RELOAD_KEY, '1');
    await loadWithRecovery(missing, { storage, reload: vi.fn() }).catch(() => {});
    expect(storage.getItem(PAGE_RELOAD_KEY)).toBeNull();
    const reload = vi.fn();
    loadWithRecovery(missing, { storage, reload });
    await tick();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('lazyPage', () => {
  it('shows the page once its code has loaded', async () => {
    const Page = lazyPage(() => Promise.resolve({ default: () => <p>The page</p> }));
    render(
      <Suspense fallback={<p>Waiting</p>}>
        <Page />
      </Suspense>,
    );
    expect(await screen.findByText('The page')).toBeInTheDocument();
  });

  it('does not fetch anything until the page is needed, or warmed up', () => {
    const load = vi.fn(() => Promise.resolve({ default: () => <p>x</p> }));
    lazyPage(load);
    expect(load).not.toHaveBeenCalled();
  });

  it('can be warmed up ahead of time, which starts the fetch', () => {
    const load = vi.fn(() => Promise.resolve({ default: () => <p>x</p> }));
    lazyPage(load).preload();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('never throws when warming up fails: opening the page tries again', async () => {
    const load = vi.fn(missing);
    expect(() => lazyPage(load).preload()).not.toThrow();
    await tick(); // an unhandled rejection here would fail the test run
    expect(load).toHaveBeenCalledTimes(1);
  });
});
