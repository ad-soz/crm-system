import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { Pages, prefetchRoute, warmUpPages } from '@/lib/routes';
import People from '@/pages/People';
import Companies from '@/pages/Companies';
import Deals from '@/pages/Deals';
import Tasks from '@/pages/Tasks';
import Contacts from '@/pages/Contacts';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      firstName: 'A',
      lastName: 'B',
      email: 'a@b.com',
      permissions: ['people.view', 'people.create', 'companies.view', 'deals.view', 'tasks.view', 'contacts.view', 'data.export', 'data.import'],
    },
  }),
}));

const getMock = api.get as unknown as Mock;
const allowAll = () => true;
const settle = () => waitFor(() => expect(queryClient.isFetching()).toBe(0));
const empty = { data: { data: [], total: 0, page: 1, limit: 100, totalPages: 0 } };

beforeEach(() => {
  vi.clearAllMocks();
  queryClient.clear();
  getMock.mockImplementation(async (url: string) => {
    if (url.startsWith('/reference/')) return { data: { key: url.slice('/reference/'.length), values: [] } };
    return empty;
  });
});

describe('prefetchRoute: warming a menu item as the pointer reaches it', () => {
  it.each([
    ['dashboard', [['/dashboard']]],
    ['people', [['/people', { params: { page: 1 } }], ['/companies', { params: { limit: 500, fields: 'options' } }]]],
    ['companies', [['/companies', { params: { page: 1 } }]]],
    ['deals', [['/deals', { params: { limit: 500 } }], ['/reference/deal-stages']]],
    ['tasks', [['/tasks', { params: {} }], ['/reference/task-statuses'], ['/deals', { params: { limit: 500 } }]]],
    ['contacts', [['/contacts', { params: {} }], ['/reference/contact-types']]],
  ])('%s asks for its first data', async (key, calls) => {
    prefetchRoute(key as string, allowAll);
    await settle();
    for (const call of calls as unknown[][]) expect(getMock).toHaveBeenCalledWith(...call);
    expect(getMock).toHaveBeenCalledTimes((calls as unknown[]).length);
  });

  it('only warms the code for Reports, which is deliberately re-read every time it opens', async () => {
    prefetchRoute('reports', allowAll);
    await settle();
    expect(getMock).not.toHaveBeenCalled();
  });

  it('does nothing for a menu item it does not know, and for Settings (no data to fetch)', async () => {
    prefetchRoute('settings', allowAll);
    prefetchRoute('not-a-real-item', allowAll);
    await settle();
    expect(getMock).not.toHaveBeenCalled();
  });

  it('does not fetch deals for the Tasks page when the person cannot see deals', async () => {
    prefetchRoute('tasks', (permission) => permission !== 'deals.view');
    await settle();
    expect(getMock).toHaveBeenCalledWith('/tasks', { params: {} });
    expect(getMock).not.toHaveBeenCalledWith('/deals', expect.anything());
  });

  it('does not ask again while the answer is still fresh, however often the pointer passes', async () => {
    prefetchRoute('people', allowAll);
    await settle();
    prefetchRoute('people', allowAll);
    prefetchRoute('people', allowAll);
    await settle();
    expect(getMock.mock.calls.filter(([url]) => url === '/people')).toHaveLength(1);
  });

  it('never throws when a request fails, and keeps no failure in the cache: the page simply asks again when opened', async () => {
    getMock.mockRejectedValue(new Error('offline'));
    expect(() => prefetchRoute('people', allowAll)).not.toThrow();
    // Warming retries once (the app's normal setting), roughly a second apart, before giving up quietly.
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 5000 });
    expect(queryClient.getQueryData(['people', { page: 1 }])).toBeUndefined();
  }, 10_000);
});

describe('a warmed page opens without asking for the same thing twice', () => {
  const pages = [
    ['people', People, 'People'],
    ['companies', Companies, 'Companies'],
    ['deals', Deals, 'Deals'],
    ['tasks', Tasks, 'Tasks'],
    ['contacts', Contacts, 'Contacts'],
  ] as const;

  it.each(pages)('%s', async (key, Page, title) => {
    prefetchRoute(key, allowAll);
    await settle();
    const warmed = getMock.mock.calls.map((call) => JSON.stringify(call));
    expect(warmed.length).toBeGreaterThan(0);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Page />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByRole('heading', { level: 1, name: title });
    await settle();

    // Every request made while warming was reused by the page: none was made a second time.
    const all = getMock.mock.calls.map((call) => JSON.stringify(call));
    for (const call of warmed) expect(all.filter((c) => c === call)).toHaveLength(1);
  });
});

describe('warmUpPages: fetching the common pages quietly, once the app is idle', () => {
  const order = [
    Pages.People,
    Pages.Deals,
    Pages.Companies,
    Pages.Tasks,
    Pages.Contacts,
    Pages.DealDetail,
    Pages.PersonDetail,
    Pages.CompanyDetail,
    Pages.Reports,
    Pages.Analyse,
  ];
  let spies: ReturnType<typeof vi.spyOn>[];

  beforeEach(() => {
    vi.useFakeTimers();
    // Safari has no requestIdleCallback, and neither does the test browser: this exercises the timer path.
    Object.defineProperty(window, 'requestIdleCallback', { value: undefined, configurable: true });
    spies = order.map((page) => vi.spyOn(page, 'preload').mockImplementation(() => {}));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (navigator as unknown as { connection?: unknown }).connection;
  });

  it('waits until the browser is idle, so it never competes with the first screen', () => {
    const cancel = warmUpPages();
    expect(spies.every((spy) => !spy.mock.calls.length)).toBe(true);
    cancel();
  });

  it('then fetches one page at a time, the most used first, until all are done', () => {
    warmUpPages();
    for (let i = 0; i < order.length; i++) {
      vi.advanceTimersByTime(2000);
      expect(spies.filter((spy) => spy.mock.calls.length).length).toBe(i + 1);
      // In order: page i has been fetched, page i + 1 has not.
      expect(spies[i]).toHaveBeenCalledTimes(1);
      if (i + 1 < order.length) expect(spies[i + 1]).not.toHaveBeenCalled();
    }
    vi.advanceTimersByTime(60_000);
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
  });

  it('stops when told to', () => {
    const cancel = warmUpPages();
    vi.advanceTimersByTime(2000);
    cancel();
    vi.advanceTimersByTime(60_000);
    expect(spies.filter((spy) => spy.mock.calls.length)).toHaveLength(1);
  });

  it('does nothing for someone who has asked their browser to save data', () => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    warmUpPages();
    vi.advanceTimersByTime(60_000);
    expect(spies.every((spy) => !spy.mock.calls.length)).toBe(true);
  });
});
