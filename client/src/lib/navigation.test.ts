import { describe, it, expect } from 'vitest';
import { orderNavItems } from './navigation';
import { NAV_ITEMS } from '@/components/navItems';

const items = (...keys: string[]) => keys.map((key) => ({ key }));
const keys = (list: { key: string }[]) => list.map((i) => i.key);

describe('orderNavItems', () => {
  it('keeps the default order when no order is saved', () => {
    expect(keys(orderNavItems(items('a', 'b', 'c'), []))).toEqual(['a', 'b', 'c']);
  });

  it('puts items in the saved order', () => {
    expect(keys(orderNavItems(items('a', 'b', 'c'), ['c', 'a', 'b']))).toEqual(['c', 'a', 'b']);
  });

  it('puts items the saved order does not mention last, in their default order', () => {
    // "d" and "b" were added after the order was saved.
    expect(keys(orderNavItems(items('a', 'b', 'c', 'd'), ['c', 'a']))).toEqual(['c', 'a', 'b', 'd']);
  });

  it('ignores saved keys that match no item, so a stale order never hides anything', () => {
    expect(keys(orderNavItems(items('a', 'b'), ['gone', 'b', 'also-gone', 'a']))).toEqual(['b', 'a']);
  });

  it('shows every item exactly once, even if the saved order repeats a key', () => {
    expect(keys(orderNavItems(items('a', 'b', 'c'), ['b', 'b', 'a']))).toEqual(['b', 'a', 'c']);
  });

  it('works on the items a person is allowed to see', () => {
    // People without access to "b" have it filtered out first; the rest keep the saved order.
    expect(keys(orderNavItems(items('a', 'c'), ['c', 'b', 'a']))).toEqual(['c', 'a']);
  });

  it('does not change the list it was given', () => {
    const original = items('a', 'b', 'c');
    orderNavItems(original, ['c', 'b', 'a']);
    expect(keys(original)).toEqual(['a', 'b', 'c']);
  });
});

describe('the menu items', () => {
  it('each have their own key, in the form the server accepts', () => {
    const all = NAV_ITEMS.map((i) => i.key);
    expect(new Set(all).size).toBe(all.length);
    for (const key of all) expect(key).toMatch(/^[a-z][a-z0-9-]{0,29}$/);
  });

  it('start with the Dashboard and end with Settings', () => {
    expect(NAV_ITEMS[0].key).toBe('dashboard');
    expect(NAV_ITEMS[NAV_ITEMS.length - 1].key).toBe('settings');
  });
});