import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export const PAGE_RELOAD_KEY = 'crm_page_reload';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Load a page's code. Each page is a separate file named after its contents, so
 * when a newer version of the app is published, a tab that was opened before
 * can ask for a file that no longer exists. In that case, reload once to pick up
 * the new version. If it fails again straight after (for example, there is no
 * connection), give up and let the error show, rather than reloading forever.
 */
export async function loadWithRecovery<T>(
  load: () => Promise<T>,
  { storage = sessionStorage, reload = () => window.location.reload() }: { storage?: Store; reload?: () => void } = {},
): Promise<T> {
  try {
    const loaded = await load();
    storage.removeItem(PAGE_RELOAD_KEY);
    return loaded;
  } catch (error) {
    if (storage.getItem(PAGE_RELOAD_KEY)) {
      // Already reloaded once for this and it still failed.
      storage.removeItem(PAGE_RELOAD_KEY);
      throw error;
    }
    storage.setItem(PAGE_RELOAD_KEY, '1');
    reload();
    // The page is about to reload; keep waiting rather than show an error flash.
    return new Promise<T>(() => {});
  }
}

export type PageComponent<T extends ComponentType<any>> = LazyExoticComponent<T> & {
  /** Start fetching this page's code now, so it is ready when it is opened. Never throws. */
  preload: () => void;
};

/** A page that is only downloaded when it is first needed (or warmed up beforehand with `preload`). */
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>): PageComponent<T> {
  const page = lazy(() => loadWithRecovery(load)) as PageComponent<T>;
  page.preload = () => {
    load().catch(() => {
      // Warming up is only a head start. If it fails, opening the page tries again, with recovery.
    });
  };
  return page;
}
