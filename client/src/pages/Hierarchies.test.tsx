import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Hierarchies from './Hierarchies';
import HierarchyDetail from './HierarchyDetail';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';
import { Route, Routes } from 'react-router-dom';
import type { Hierarchy, HierarchyDetail as Detail } from '@/types';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});
let permissions = ['hierarchies.view', 'hierarchies.manage'];
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ can: (p: string) => permissions.includes(p) }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const kind = (id: string, name: string) => ({ id, name, colour: 'secondary' as const, isActive: true });
const types = [
  { ...kind('htype-finance', 'Finance'), sortOrder: 0 },
  { ...kind('htype-line', 'Line'), sortOrder: 1 },
  { ...kind('htype-project', 'Project'), sortOrder: 2 },
];
const subtypes = [{ ...kind('hsub-abs', 'ABS'), sortOrder: 0, hierarchyTypeId: 'htype-project' }];
const hierarchy = (over: Partial<Hierarchy>): Hierarchy => ({
  id: 'h1', name: 'ABS delivery', typeId: 'htype-project', subtypeId: 'hsub-abs', isActive: true,
  type: kind('htype-project', 'Project'), subtype: kind('hsub-abs', 'ABS'), createdAt: '', updatedAt: '', _count: { members: 3 }, ...over,
});
const list = [hierarchy({}), hierarchy({ id: 'h2', name: 'Old finance', typeId: 'htype-finance', subtypeId: null, type: kind('htype-finance', 'Finance'), subtype: null, isActive: false })];

const detail: Detail = {
  ...hierarchy({}),
  members: [
    { id: 'm-acme', hierarchyId: 'h1', parentId: null, personId: null, companyId: 'c1', company: { id: 'c1', name: 'Acme' }, person: null },
    {
      id: 'm-ann', hierarchyId: 'h1', parentId: 'm-acme', personId: 'p1', companyId: null, company: null,
      person: { id: 'p1', firstName: 'Ann', lastName: 'Lee', title: 'Sponsor', companyId: 'c1', company: { id: 'c1', name: 'Acme' } },
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  permissions = ['hierarchies.view', 'hierarchies.manage'];
  (api.get as any).mockImplementation((url: string) => {
    if (url === '/reference/hierarchy-types') return Promise.resolve({ data: { key: 'hierarchy-types', values: types } });
    if (url === '/reference/hierarchy-subtypes') return Promise.resolve({ data: { key: 'hierarchy-subtypes', values: subtypes } });
    if (url === '/hierarchies') return Promise.resolve({ data: list });
    if (url === '/hierarchies/h1') return Promise.resolve({ data: detail });
    return Promise.resolve({ data: { data: [] } });
  });
});

describe('Hierarchies menu', () => {
  it('lists active hierarchies with their type and sub-type, and shows retired ones on request', async () => {
    renderWithProviders(<Hierarchies />);
    expect(await screen.findByText('ABS delivery')).toBeInTheDocument();
    expect(screen.queryByText('Old finance')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/show retired \(1\)/i));
    expect(screen.getByText('Old finance')).toBeInTheDocument();
  });

  it('creates a hierarchy, offering only sub-types of the chosen type', async () => {
    (api.post as any).mockResolvedValue({ data: { id: 'h9' } });
    renderWithProviders(<Hierarchies />);
    await userEvent.click(await screen.findByRole('button', { name: /new hierarchy/i }));
    const form = within(screen.getByLabelText('Name *').closest('form')!);
    await userEvent.type(form.getByLabelText('Name *'), 'ABS team');
    await userEvent.selectOptions(form.getByLabelText('Type *'), 'htype-line');
    expect(within(form.getByLabelText('Sub-type')).getAllByRole('option').map((o) => o.textContent)).toEqual(['None']);
    await userEvent.selectOptions(form.getByLabelText('Type *'), 'htype-project');
    await userEvent.selectOptions(form.getByLabelText('Sub-type'), 'hsub-abs');
    await userEvent.click(form.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hierarchies', { name: 'ABS team', typeId: 'htype-project', subtypeId: 'hsub-abs' }));
  });

  it('retires a hierarchy from the list', async () => {
    (api.patch as any).mockResolvedValue({ data: {} });
    renderWithProviders(<Hierarchies />);
    await screen.findByText('ABS delivery');
    await userEvent.click(screen.getByRole('button', { name: 'Retire' }));
    expect(api.patch).toHaveBeenCalledWith('/hierarchies/h1', { isActive: false });
  });

  it('offers no changes to people who can only view', async () => {
    permissions = ['hierarchies.view'];
    renderWithProviders(<Hierarchies />);
    await screen.findByText('ABS delivery');
    expect(screen.queryByRole('button', { name: /new hierarchy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retire' })).not.toBeInTheDocument();
  });
});

describe('One hierarchy', () => {
  const show = () =>
    renderWithProviders(
      <Routes>
        <Route path="/settings/hierarchies/:id" element={<HierarchyDetail />} />
      </Routes>,
      { route: '/settings/hierarchies/h1' },
    );

  it('shows firms and people in their structure', async () => {
    show();
    const acme = await screen.findByRole('treeitem', { name: 'Acme' });
    expect(within(acme).getByRole('treeitem', { name: 'Ann Lee' })).toBeInTheDocument();
    expect(within(acme).getByText('Sponsor, Acme')).toBeInTheDocument();
  });

  it('asks before removing a placement, and says what happens to those under it', async () => {
    (api.delete as any).mockResolvedValue({ data: { success: true } });
    show();
    const acme = await screen.findByRole('treeitem', { name: 'Acme' });
    await userEvent.click(within(acme).getAllByRole('button', { name: 'Remove' })[0]);
    expect(screen.getByText(/anything placed under them moves up a level/i)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove' }).at(-1)!);
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/hierarchies/h1/members/m-acme'));
  });

  it('will not offer a placement, or anything below it, as somewhere to move it', async () => {
    show();
    const acme = await screen.findByRole('treeitem', { name: 'Acme' });
    await userEvent.click(within(acme).getAllByRole('button', { name: 'Move' })[0]);
    const options = within(screen.getByLabelText('Sits under')).getAllByRole('option').map((o) => o.textContent?.trim());
    expect(options).toEqual(['Top level']);
  });

  it('places a person found by name, under the placement chosen', async () => {
    (api.get as any).mockImplementation((url: string, config?: any) => {
      if (url === '/hierarchies/h1') return Promise.resolve({ data: detail });
      if (url === '/people' && config?.params?.search) return Promise.resolve({ data: { data: [{ id: 'p2', firstName: 'Bob', lastName: 'Byrne' }] } });
      return Promise.resolve({ data: { data: [], values: [] } });
    });
    (api.post as any).mockResolvedValue({ data: {} });
    show();
    const ann = await screen.findByRole('treeitem', { name: 'Ann Lee' });
    await userEvent.click(within(ann).getByRole('button', { name: 'Place under' }));
    const form = within(screen.getByLabelText('Find a person').closest('form')!);
    await userEvent.type(form.getByLabelText('Find a person'), 'Bob');
    await userEvent.click(await form.findByRole('button', { name: /Bob Byrne/ }));
    await userEvent.click(form.getByRole('button', { name: 'Place' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hierarchies/h1/members', { personId: 'p2', parentId: 'm-ann' }));
  });
});
