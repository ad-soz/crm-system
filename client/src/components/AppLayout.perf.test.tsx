import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { lazy } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { api } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { resetNavigationForTests } from '@/lib/navigation';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));
vi.mock('@/components/GlobalSearch', () => ({ GlobalSearch: () => <div /> }));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.com', permissions: ['people.view', 'companies.view', 'deals.view'] },
    logout: vi.fn(),
  }),
}));

const getMock = api.get as unknown as Mock;
const empty = { data: { data: [], total: 0, page: 1, limit: 100, totalPages: 0 } };

beforeEach(() => {
  vi.clearAllMocks();
  queryClient.clear();
  resetNavigationForTests();
  getMock.mockImplementation(async (url: string) => (url === '/branding' ? { data: { name: 'CRM System', navOrder: [] } } : empty));
});

/** The layout with two simple pages, and a link to each. */
function show(extra?: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route
            path="/dashboard"
            element={
              <div>
                <p>Dashboard page</p>
                <Link to="/dashboard?filter=open">Filter</Link>
                {extra}
              </div>
            }
          />
          <Route path="/people" element={<p>People page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

/** jsdom does not scroll, so give the page area a plain scroll position we can read back. */
function scrollArea(container: HTMLElement, top: number) {
  const main = container.querySelector('main') as HTMLElement;
  Object.defineProperty(main, 'scrollTop', { value: top, writable: true, configurable: true });
  return main;
}

describe('changing page', () => {
  it('opens the new page at the top, not part-way down where the last one was scrolled to', async () => {
    const { container } = show();
    const main = scrollArea(container, 420);
    fireEvent.click(screen.getAllByRole('link', { name: 'People' })[0]);
    expect(await screen.findByText('People page')).toBeInTheDocument();
    expect(main.scrollTop).toBe(0);
  });

  it('leaves the scroll position alone when only a filter in the address changes', async () => {
    const { container } = show();
    const main = scrollArea(container, 420);
    fireEvent.click(screen.getByRole('link', { name: 'Filter' }));
    await waitFor(() => expect(screen.getByText('Dashboard page')).toBeInTheDocument());
    expect(main.scrollTop).toBe(420);
  });
});

describe('warming a page as you reach for its menu item', () => {
  it('fetches the page data when the pointer rests on the item', async () => {
    show();
    await userEvent.hover(screen.getAllByRole('link', { name: 'People' })[0]);
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/people', { params: { page: 1 } }));
  });

  it('does the same for a keyboard user who tabs to the item', async () => {
    show();
    act(() => screen.getAllByRole('link', { name: 'Companies' })[0].focus());
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/companies', { params: { page: 1 } }));
  });

  it('does the same for a touch on the item (the mobile menu)', async () => {
    show();
    fireEvent.touchStart(screen.getAllByRole('link', { name: 'People' })[1]);
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/people', { params: { page: 1 } }));
  });

  it('warms nothing the person cannot open: there is no Tasks or Contacts item for them to reach', () => {
    show();
    expect(screen.queryByRole('link', { name: 'Tasks' })).not.toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalledWith('/tasks', expect.anything());
  });
});

describe('a page whose code is still arriving', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps the menu on screen, and only shows a spinner if it takes a moment', async () => {
    let release!: () => void;
    const Slow = lazy(
      () =>
        new Promise<{ default: () => JSX.Element }>((resolve) => {
          release = () => resolve({ default: () => <p>Slow page</p> });
        }),
    );
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Link to="/slow">Go slow</Link>} />
            <Route path="/slow" element={<Slow />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Go slow' }));

    // The shell is still there, and there is no flash of "Loading..." for a quick page.
    expect(screen.getAllByRole('link', { name: 'People' }).length).toBeGreaterThan(0);
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();

    // A longer wait shows the spinner.
    act(() => void vi.advanceTimersByTime(100));
    expect(screen.getByText('Loading...')).toBeInTheDocument();

    // And it goes when the page arrives.
    await act(async () => {
      release();
    });
    expect(screen.getByText('Slow page')).toBeInTheDocument();
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });
});
