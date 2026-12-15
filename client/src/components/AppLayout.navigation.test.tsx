import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { resetNavigationForTests, setNavOrder, setOrgName } from '@/lib/navigation';

const get = vi.fn();
vi.mock('@/lib/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.com', permissions: [] }, logout: vi.fn() }),
}));
vi.mock('@/components/GlobalSearch', () => ({ GlobalSearch: () => <div /> }));

const show = () =>
  render(
    <MemoryRouter>
      <AppLayout />
    </MemoryRouter>,
  );

describe('the name at the top left', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNavigationForTests();
    document.title = 'CRM System';
  });

  it('shows the organisation name, in the menu for both screen sizes, and in the browser tab', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    show();
    await waitFor(() => expect(screen.getAllByText('Acme Sales')).toHaveLength(2));
    expect(screen.queryByText('CRM System')).not.toBeInTheDocument();
    expect(document.title).toBe('Acme Sales');
    expect(get).toHaveBeenCalledWith('/branding');
  });

  it('shows "CRM System" when no name has been set', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System' } });
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.getAllByText('CRM System')).toHaveLength(2);
  });

  it('keeps "CRM System" if the name cannot be loaded', async () => {
    get.mockRejectedValue(new Error('offline'));
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.getAllByText('CRM System')).toHaveLength(2);
  });

  it('changes straight away when a new name is saved in Settings', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System' } });
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    act(() => setOrgName('Globex'));
    expect(screen.getAllByText('Globex')).toHaveLength(2);
  });

  it('asks for the name once, however many screens show it', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    show();
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('the order of the menu', () => {
  const labels = () => within(screen.getAllByRole('navigation')[0]).getAllByRole('link').map((a) => a.textContent);

  beforeEach(() => {
    vi.clearAllMocks();
    resetNavigationForTests();
  });

  it('follows the saved order', async () => {
    // Items the order does not mention (here Dashboard) go last.
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: ['settings'] } });
    show();
    await waitFor(() => expect(labels()).toEqual(['Settings', 'Dashboard']));
  });

  it('uses the default order when none is saved', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: [] } });
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(labels()).toEqual(['Dashboard', 'Settings']);
  });

  it('keeps the default order if the order cannot be loaded', async () => {
    get.mockRejectedValue(new Error('offline'));
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(labels()).toEqual(['Dashboard', 'Settings']);
  });

  it('reorders straight away when a new order is saved in Settings', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: [] } });
    show();
    await waitFor(() => expect(get).toHaveBeenCalled());
    act(() => setNavOrder(['settings', 'dashboard']));
    expect(labels()).toEqual(['Settings', 'Dashboard']);
  });

  it('only orders what the person can see: a saved order never reveals an item they have no access to', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: ['deals', 'people', 'settings', 'dashboard'] } });
    show();
    await waitFor(() => expect(labels()).toEqual(['Settings', 'Dashboard']));
  });
});
