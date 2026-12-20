import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NavigationSection } from './NavigationSection';
import { resetNavigationForTests } from '@/lib/navigation';

const get = vi.fn();
const put = vi.fn();
vi.mock('@/lib/api', () => ({
  api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a) },
  getApiErrorMessage: (e: any) => e?.message ?? 'Something went wrong',
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));
const themeContext = vi.hoisted(() => ({
  org: null,
  mine: null,
  setPreview: () => {},
  saveMine: async () => {},
  clearMine: async () => {},
  saveOrg: async () => {},
  clearOrg: async () => {},
}));
vi.mock('@/context/ThemeContext', () => ({ useTheme: () => themeContext }));

const nameCard = () => within(screen.getByRole('region', { name: 'Organisation name' }));
const orderCard = () => within(screen.getByRole('region', { name: 'Menu order' }));

const box = () => screen.getByLabelText('Name') as HTMLInputElement;

describe('NavigationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNavigationForTests();
    get.mockResolvedValue({ data: { name: 'CRM System' } });
  });

  it('starts with the current name, and Save is off until it changes', async () => {
    render(<NavigationSection />);
    expect(box()).toHaveValue('CRM System');
    expect(nameCard().getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows the name that was saved earlier', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    render(<NavigationSection />);
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
  });

  it('saves a new name, trimmed, and shows it as the saved name', async () => {
    put.mockResolvedValue({ data: { name: 'Acme Sales' } });
    render(<NavigationSection />);
    await userEvent.clear(box());
    await userEvent.type(box(), '  Acme Sales  ');
    await userEvent.click(nameCard().getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: 'Acme Sales' }));
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
  });

  it('can be saved with the Enter key', async () => {
    put.mockResolvedValue({ data: { name: 'Acme' } });
    render(<NavigationSection />);
    await userEvent.clear(box());
    await userEvent.type(box(), 'Acme{Enter}');
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: 'Acme' }));
  });

  it('treats an empty name as "use the default"', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    put.mockResolvedValue({ data: { name: 'CRM System' } });
    render(<NavigationSection />);
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
    await userEvent.clear(box());
    await userEvent.click(nameCard().getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: '' }));
  });

  it('goes back to the default with one click', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    put.mockResolvedValue({ data: { name: 'CRM System' } });
    render(<NavigationSection />);
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
    await userEvent.click(screen.getByRole('button', { name: 'Use default name' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: '' }));
  });

  it('has nothing to reset while the default name is in use', () => {
    render(<NavigationSection />);
    expect(screen.getByRole('button', { name: 'Use default name' })).toBeDisabled();
  });

  it('refuses a name that is too long, without calling the server', async () => {
    render(<NavigationSection />);
    await userEvent.clear(box());
    await userEvent.click(box());
    await userEvent.paste('a'.repeat(61));
    expect(await screen.findByRole('alert')).toHaveTextContent(/60 characters/);
    expect(nameCard().getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(put).not.toHaveBeenCalled();
  });

  it("shows the server's message when the save is refused", async () => {
    put.mockRejectedValue(new Error('name must be a single line of text'));
    render(<NavigationSection />);
    await userEvent.clear(box());
    await userEvent.type(box(), 'Acme');
    await userEvent.click(nameCard().getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/single line/);
  });

  it('puts the saved name back when changes are discarded', async () => {
    render(<NavigationSection />);
    await userEvent.type(box(), ' Ltd');
    await userEvent.click(nameCard().getByRole('button', { name: 'Discard changes' }));
    expect(box()).toHaveValue('CRM System');
  });
});

describe('NavigationSection: menu order', () => {
  const rows = () => within(screen.getByRole('list', { name: 'Menu order' })).getAllByRole('listitem');
  const order = () => rows().map((r) => r.textContent);
  const DEFAULT = ['Dashboard', 'People', 'Companies', 'Deals', 'Reports', 'Tasks', 'Contacts', 'Hierarchies', 'Settings'];

  beforeEach(() => {
    vi.clearAllMocks();
    resetNavigationForTests();
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: [] } });
  });

  it('lists every menu item in the default order, with nothing to save yet', async () => {
    render(<NavigationSection />);
    expect(order()).toEqual(DEFAULT);
    expect(orderCard().getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows the order that was saved earlier', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: ['deals', 'tasks'] } });
    render(<NavigationSection />);
    await waitFor(() => expect(order().slice(0, 3)).toEqual(['Deals', 'Tasks', 'Dashboard']));
  });

  it('moves an item up and down, and cannot move the first up or the last down', async () => {
    render(<NavigationSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    expect(order().slice(0, 4)).toEqual(['Dashboard', 'People', 'Deals', 'Companies']);
    await userEvent.click(screen.getByRole('button', { name: 'Move Dashboard down' }));
    expect(order().slice(0, 3)).toEqual(['People', 'Dashboard', 'Deals']);
    expect(screen.getByRole('button', { name: 'Move People up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Settings down' })).toBeDisabled();
  });

  it('keeps the keyboard focus on the button that was used', async () => {
    render(<NavigationSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    expect(screen.getByRole('button', { name: 'Move Deals up' })).toHaveFocus();
    // At the top, Up is switched off, so focus goes to the other button instead of being lost.
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    expect(order()[0]).toBe('Deals');
    expect(screen.getByRole('button', { name: 'Move Deals down' })).toHaveFocus();
  });

  it('says what moved, for screen readers', async () => {
    render(<NavigationSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    expect(screen.getByRole('status')).toHaveTextContent('Deals moved to position 3 of 9');
  });

  it('saves the new order', async () => {
    put.mockResolvedValue({ data: { name: 'CRM System', navOrder: [] } });
    render(<NavigationSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    await userEvent.click(orderCard().getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('/branding', {
        navOrder: ['dashboard', 'people', 'deals', 'companies', 'reports', 'tasks', 'contacts', 'hierarchies', 'settings'],
      }),
    );
  });

  it('puts the saved order back when changes are discarded', async () => {
    render(<NavigationSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    await userEvent.click(orderCard().getByRole('button', { name: 'Discard changes' }));
    expect(order()).toEqual(DEFAULT);
  });

  it('goes back to the default order with one click, and has nothing to reset when it already is', async () => {
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: ['deals'] } });
    put.mockResolvedValue({ data: { name: 'CRM System', navOrder: [] } });
    render(<NavigationSection />);
    await waitFor(() => expect(order()[0]).toBe('Deals'));
    await userEvent.click(screen.getByRole('button', { name: 'Use default order' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { navOrder: [] }));
    await waitFor(() => expect(order()).toEqual(DEFAULT));
    expect(screen.getByRole('button', { name: 'Use default order' })).toBeDisabled();
  });

  it("shows the server's message when the order is refused", async () => {
    put.mockRejectedValue(new Error('navOrder must be a list of menu item keys'));
    render(<NavigationSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Deals up' }));
    await userEvent.click(orderCard().getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/list of menu item keys/);
  });

  it('saving the name does not touch the order, and the other way round', async () => {
    put.mockResolvedValue({ data: { name: 'Acme', navOrder: [] } });
    render(<NavigationSection />);
    await userEvent.clear(screen.getByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Name'), 'Acme');
    await userEvent.click(nameCard().getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: 'Acme' }));
  });
});

describe('NavigationSection: layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNavigationForTests();
    get.mockResolvedValue({ data: { name: 'CRM System', navOrder: [] } });
  });

  it('puts the organisation appearance between the name and the menu order', () => {
    render(<NavigationSection />);
    const cards = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(cards).toEqual(['Organisation name', 'Organisation appearance', 'Menu order']);
  });
});
