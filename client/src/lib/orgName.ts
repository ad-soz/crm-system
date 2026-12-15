import { useEffect, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';

// The organisation name shown at the top left of every screen. It is kept in
// one shared place so that saving a new name in Settings changes the header
// straight away, with no reload.

/** Shown until an administrator sets a name, and if the name cannot be loaded. Matches the server. */
export const DEFAULT_ORG_NAME = 'CRM System';

let current = DEFAULT_ORG_NAME;
let requested = false;
const listeners = new Set<() => void>();

/** Show a name everywhere (and in the browser tab). A blank name means the default. */
export function setOrgName(name: string | null | undefined) {
  current = name?.trim() || DEFAULT_ORG_NAME;
  if (typeof document !== 'undefined') document.title = current;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function load() {
  if (requested) return;
  requested = true;
  api
    .get<{ name: string }>('/branding')
    .then((res) => setOrgName(res.data?.name))
    // Keep the default; the next screen that needs the name will try again.
    .catch(() => {
      requested = false;
    });
}

/** The organisation name, loaded once and shared by everything that shows it. */
export function useOrgName(): string {
  useEffect(load, []);
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_ORG_NAME,
  );
}

/** Forget what was loaded. Used by tests so they do not leak a name into each other. */
export function resetOrgNameForTests() {
  current = DEFAULT_ORG_NAME;
  requested = false;
  listeners.forEach((l) => l());
}