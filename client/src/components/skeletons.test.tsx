import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { BoardSkeleton, DashboardSkeleton, DetailSkeleton, ListSkeleton, TableSkeleton } from './skeletons';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';
import People from '@/pages/People';
import Companies from '@/pages/Companies';
import Tasks from '@/pages/Tasks';
import Contacts from '@/pages/Contacts';
import Deals from '@/pages/Deals';
import Dashboard from '@/pages/Dashboard';
import DealDetail from '@/pages/DealDetail';
import PersonDetail from '@/pages/PersonDetail';
import CompanyDetail from '@/pages/CompanyDetail';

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
      permissions: ['people.view', 'companies.view', 'deals.view', 'deals.edit', 'tasks.view', 'contacts.view'],
    },
  }),
}));

describe('placeholders', () => {
  it.each([
    ['table', <TableSkeleton key="t" />],
    ['list', <ListSkeleton key="l" />],
    ['board', <BoardSkeleton key="b" />],
    ['dashboard', <DashboardSkeleton key="d" />],
    ['detail', <DetailSkeleton key="r" />],
  ])('the %s placeholder tells screen readers it is loading, and fades in rather than flashing', (_name, element) => {
    render(element);
    const status = screen.getByRole('status');
    expect(within(status).getByText('Loading...')).toBeInTheDocument();
    expect(status).toHaveClass('skeleton-in');
  });

  it('draws a table with the number of rows and columns asked for', () => {
    const { container } = render(<TableSkeleton rows={3} columns={5} />);
    // A header row plus three rows, each with five cells.
    const rows = container.querySelectorAll('[role="status"] .grid');
    expect(rows).toHaveLength(4);
    rows.forEach((row) => expect(row.children).toHaveLength(5));
  });

  it('draws a board with one column per stage', () => {
    const { container } = render(<BoardSkeleton columns={4} />);
    expect(container.querySelectorAll('.w-72')).toHaveLength(4);
  });

  it('hides the grey blocks themselves from screen readers', () => {
    const { container } = render(<ListSkeleton rows={2} />);
    const blocks = container.querySelectorAll('.bg-muted');
    expect(blocks.length).toBeGreaterThan(0);
    blocks.forEach((b) => expect(b).toHaveAttribute('aria-hidden'));
  });
});

describe('each page shows a placeholder shaped like itself while its data loads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Never answers: the pages stay loading.
    (api.get as unknown as Mock).mockImplementation(() => new Promise(() => {}));
  });

  it.each([
    ['People', People, 'People'],
    ['Companies', Companies, 'Companies'],
    ['Tasks', Tasks, 'Tasks'],
    ['Contacts', Contacts, 'Contacts'],
    ['Deals', Deals, 'Deals'],
    ['Dashboard', Dashboard, 'Dashboard'],
  ])('%s keeps its title, with a placeholder below it instead of a spinner', (_name, Page, title) => {
    renderWithProviders(<Page />);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('skeleton-in');
  });

  it.each([
    ['a deal', '/deals/d1', '/deals/:id', DealDetail],
    ['a person', '/people/p1', '/people/:id', PersonDetail],
    ['a company', '/companies/c1', '/companies/:id', CompanyDetail],
  ])("%s's own page shows a placeholder while it loads", (_name, url, path, Page) => {
    renderWithProviders(
      <Routes>
        <Route path={path} element={<Page />} />
      </Routes>,
      { route: url },
    );
    expect(screen.getByRole('status')).toHaveClass('skeleton-in');
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });
});
