import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { PageHeader } from '@/components/states';
import Dashboard from '@/pages/Dashboard';
import Deals from '@/pages/Deals';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';
import { NAV_ITEMS } from '@/components/navItems';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.com', permissions: ['deals.view', 'deals.create', 'deals.edit', 'people.view'] },
  }),
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe('PageHeader', () => {
  it('shows the title as the page heading, with the subtitle under it when there is one', () => {
    render(<PageHeader title="Reports" description="How your deals change over time" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByText('How your deals change over time')).toBeInTheDocument();
  });

  it('has no subtitle line when none is set', () => {
    render(<PageHeader title="Deals" />);
    expect(screen.getByRole('heading', { name: 'Deals' }).parentElement?.querySelectorAll('p')).toHaveLength(0);
  });

  it('keeps the title at the top and the same height with or without buttons, so it never moves', () => {
    const { container: bare } = render(<PageHeader title="A" />);
    const { container: withAction } = render(<PageHeader title="A" action={<button>New</button>} />);
    const { container: withSubtitle } = render(<PageHeader title="A" description="Sub" />);
    for (const c of [bare, withAction, withSubtitle]) {
      const header = c.firstElementChild as HTMLElement;
      // Top-aligned (not centred, which moves the title when a button is taller) with room reserved for a subtitle.
      expect(header).toHaveClass('items-start', 'min-h-[3.25rem]');
    }
  });

  it('puts the buttons in a row as tall as the title line, and leaves no empty row when there are none', () => {
    const { container } = render(<PageHeader title="A" action={<button>New</button>} />);
    // As tall as the title line from small screens up; allowed to wrap on a phone.
    expect(screen.getByRole('button', { name: 'New' }).parentElement).toHaveClass('sm:h-8', 'min-h-8', 'items-center');
    const { container: none } = render(<PageHeader title="A" action={false} />);
    expect(none.querySelectorAll('button')).toHaveLength(0);
    expect(none.firstElementChild?.children).toHaveLength(1);
    expect(container).toBeTruthy();
  });
});

describe('every page in the left-hand menu has the same title structure', () => {
  // Where the page behind each menu item is built.
  const FILES: Record<string, string> = {
    dashboard: 'pages/Dashboard.tsx',
    people: 'pages/People.tsx',
    companies: 'pages/Companies.tsx',
    deals: 'pages/Deals.tsx',
    reports: 'pages/Reports.tsx',
    tasks: 'pages/Tasks.tsx',
    contacts: 'pages/Contacts.tsx',
    hierarchies: 'pages/Hierarchies.tsx',
    settings: 'components/settings/SettingsLayout.tsx',
  };
  const SRC = join(__dirname, '..');
  const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

  it('knows the page behind every menu item', () => {
    expect(NAV_ITEMS.map((i) => i.key).sort()).toEqual(Object.keys(FILES).sort());
  });

  it.each(Object.entries(FILES))('%s draws its title with PageHeader, and nothing else', (_key, rel) => {
    const source = read(rel);
    expect(source).toMatch(/import\s*{[^}]*\bPageHeader\b[^}]*}\s*from\s*'@\/components\/states'/);
    expect(source).toMatch(/<PageHeader\b/);
    // A hand-written heading would not line up with the others.
    expect(source).not.toMatch(/<h1\b/);
  });

  it.each(Object.entries(FILES))('%s gives its title a subtitle, in every place the title is drawn', (_key, rel) => {
    const source = read(rel);
    const headers = source.match(/<PageHeader\b/g) ?? [];
    const withSubtitle = source.match(/<PageHeader\s+title="[^"]+"\s+description=/g) ?? [];
    expect(headers.length).toBeGreaterThan(0);
    // Including the copy shown while the page loads, or the subtitle would pop in later.
    expect(withSubtitle).toHaveLength(headers.length);
  });
});

describe('the title stays on screen while a page loads or fails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['Dashboard', Dashboard, 'Your CRM at a glance'],
    ['Deals', Deals, 'Your sales pipeline, stage by stage'],
  ])('%s keeps its title and subtitle while loading', (name, Page, subtitle) => {
    (api.get as any).mockImplementation(() => new Promise(() => {})); // never answers
    renderWithProviders(<Page />);
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(screen.getByText(subtitle)).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it.each([
    ['Dashboard', Dashboard, 'Failed to load dashboard'],
    ['Deals', Deals, 'Failed to load deals'],
  ])('%s keeps its title when loading fails', async (name, Page, message) => {
    (api.get as any).mockRejectedValue(new Error('boom'));
    renderWithProviders(<Page />);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
  });
});
