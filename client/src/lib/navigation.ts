import { useEffect, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';

// What an administrator controls about the left-hand menu: the name shown at the
// top, and the order of the items. Both live in one shared place so that saving
// in Settings changes the menu straight away, with no reload.

/** Shown until an administrator sets a name, and if the name cannot be loaded. Matches the server. */
export const DEFAULT_ORG_NAME = 'CRM System';

const NO_ORDER: readonly string[] = Object.freeze([]);

let currentName = DEFAULT_ORG_NAME;
let currentOrder: readonly string[] = NO_ORDER;
let requested = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Show a name everywhere (and in the browser tab). A blank name means the default. */
export function setOrgName(name: string | null | undefined) {
  currentName = name?.trim() || DEFAULT_ORG_NAME;
  if (typeof document !== 'undefined') document.title = currentName;
  notify();
}

/** Use this menu order. An empty list means the default order. */
export function setNavOrder(order: readonly string[] | null | undefined) {
  currentOrder = order && order.length > 0 ? [...order] : NO_ORDER;
  notify();
}

/** Apply what the server sent. */
export function setNavigation(data: { name?: string | null; navOrder?: readonly string[] | null } | null | undefined) {
  setOrgName(data?.name);
  setNavOrder(data?.navOrder);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function load() {
  if (requested) return;
  requested = true;
  api
    .get<{ name: string; navOrder: string[] }>('/branding')
    .then((res) => setNavigation(res.data))
    // Keep the defaults; the next screen that needs them will try again.
    .catch(() => {
      requested = false;
    });
}

/** The organisation name, loaded once and shared by everything that shows it. */
export function useOrgName(): string {
  useEffect(load, []);
  return useSyncExternalStore(
    subscribe,
    () => currentName,
    () => DEFAULT_ORG_NAME,
  );
}

/** The saved menu order (item keys, first to last). Empty means the default order. */
export function useNavOrder(): readonly string[] {
  useEffect(load, []);
  return useSyncExternalStore(
    subscribe,
    () => currentOrder,
    () => NO_ORDER,
  );
}

/**
 * Put menu items in the saved order. Items the order does not mention (such as
 * one added after it was saved) go last, in their default order, and keys that
 * match no item are ignored, so a stale saved order can never hide anything.
 */
export function orderNavItems<T extends { key: string }>(items: readonly T[], order: readonly string[]): T[] {
  const rank = new Map<string, number>();
  order.forEach((key, i) => {
    if (!rank.has(key)) rank.set(key, i);
  });
  return items
    .map((item, index) => ({ item, at: rank.get(item.key) ?? order.length + index }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.item);
}

/** Forget what was loaded. Used by tests so they do not leak into each other. */
export function resetNavigationForTests() {
  currentName = DEFAULT_ORG_NAME;
  currentOrder = NO_ORDER;
  requested = false;
  notify();
}