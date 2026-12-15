import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import DealDetail from './DealDetail';
import { TaskActions } from '@/components/tasks/TaskActions';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';
import type { Task } from '@/types';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});
const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast }) }));
let permissions: string[] = [];
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.com', permissions } }),
}));

const stage = { id: 'stage-lead', name: 'Lead', colour: 'secondary', sortOrder: 0, isActive: true, isDefault: true };
const noteType = { id: 'type-note', name: 'Note', colour: 'secondary', sortOrder: 0, isActive: true };
const deal = {
  id: 'd1',
  title: 'Acme ERP',
  amount: 5000,
  stageId: 'stage-lead',
  stage,
  personId: 'p1',
  companyId: 'c1',
  person: { id: 'p1', firstName: 'Alice', lastName: 'Johnson' },
  company: { id: 'c1', name: 'Acme Ltd' },
  contacts: [],
  tasks: [],
  createdAt: '',
  updatedAt: '',
};
const savedNote = { id: 'n1', deal: { id: 'd1', title: 'Acme ERP' }, person: deal.person, company: deal.company };

function route(url: string) {
  if (url === '/reference/contact-types') return Promise.resolve({ data: { key: 'contact-types', values: [noteType] } });
  if (url === '/reference/deal-stages') return Promise.resolve({ data: { key: 'deal-stages', values: [stage] } });
  if (url === '/deals/d1') return Promise.resolve({ data: deal });
  if (url === '/deals/d1/stage-moves') return Promise.resolve({ data: { blocked: {} } });
  return Promise.resolve({ data: { data: [], values: [] } });
}

describe('Add note from a deal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions = ['deals.view', 'deals.edit', 'contacts.view', 'contacts.create'];
    (api.get as any).mockImplementation(route);
    (api.post as any).mockResolvedValue({ data: savedNote });
  });

  const show = () =>
    renderWithProviders(
      <Routes>
        <Route path="/deals/:id" element={<DealDetail />} />
      </Routes>,
      { route: '/deals/d1' },
    );

  it('has an Add note button in the deal header', async () => {
    show();
    expect(await screen.findByRole('button', { name: 'Add note' })).toBeInTheDocument();
  });

  it('logs the note against the deal and shows the deal, person and company it will go to', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Add note' }));
    expect(screen.getByText('Acme ERP · Alice Johnson · Acme Ltd')).toBeInTheDocument();
    const form = screen.getByLabelText('Note *').closest('form') as HTMLFormElement;
    await userEvent.type(within(form).getByLabelText('Note *'), 'Alice is happy with the proposal');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(within(form).getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const [url, body] = (api.post as any).mock.calls[0];
    expect(url).toBe('/contacts');
    expect(body).toMatchObject({ dealId: 'd1', subject: 'Alice is happy with the proposal' });
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Note added to Acme ERP · Alice Johnson · Acme Ltd'));
  });

  it('is not offered to someone who cannot log contacts', async () => {
    permissions = ['deals.view'];
    show();
    await screen.findByRole('heading', { name: 'Acme ERP' });
    expect(screen.queryByRole('button', { name: 'Add note' })).not.toBeInTheDocument();
  });
});

describe('Add note from a task', () => {
  const task = (over: Partial<Task> = {}): Task =>
    ({
      id: 't1',
      title: 'Send contract',
      statusId: 's1',
      priorityId: 'pr1',
      status: { id: 's1', name: 'To do' },
      priority: { id: 'pr1', name: 'High' },
      dealId: 'd1',
      personId: 'p1',
      deal: { id: 'd1', title: 'Acme ERP' },
      person: { id: 'p1', firstName: 'Alice', lastName: 'Johnson', company: { id: 'c1', name: 'Acme Ltd' } },
      createdAt: '',
      updatedAt: '',
      ...over,
    }) as unknown as Task;

  beforeEach(() => {
    vi.clearAllMocks();
    permissions = ['contacts.create', 'tasks.edit', 'tasks.delete'];
    (api.get as any).mockImplementation(route);
    (api.post as any).mockResolvedValue({ data: savedNote });
  });

  it("logs the note against the task's deal and person, and shows their company", async () => {
    renderWithProviders(<TaskActions task={task()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add note: Send contract' }));
    expect(screen.getByText('Acme ERP · Alice Johnson · Acme Ltd')).toBeInTheDocument();
    const form = screen.getByLabelText('Note *').closest('form') as HTMLFormElement;
    await userEvent.type(within(form).getByLabelText('Note *'), 'Sent it over');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(within(form).getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect((api.post as any).mock.calls[0][1]).toMatchObject({ dealId: 'd1', personId: 'p1', subject: 'Sent it over' });
  });

  it('works for a task about a person only', async () => {
    renderWithProviders(<TaskActions task={task({ dealId: null, deal: null })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add note: Send contract' }));
    const form = screen.getByLabelText('Note *').closest('form') as HTMLFormElement;
    await userEvent.type(within(form).getByLabelText('Note *'), 'Spoke briefly');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(within(form).getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const body = (api.post as any).mock.calls[0][1];
    expect(body.personId).toBe('p1');
    expect(body.dealId).toBeUndefined();
  });

  it('has no note button for a task about neither a deal nor a person', () => {
    renderWithProviders(<TaskActions task={task({ dealId: null, personId: null, deal: null, person: null })} />);
    expect(screen.queryByRole('button', { name: /Add note/ })).not.toBeInTheDocument();
    // Edit and Delete are still there.
    expect(screen.getByRole('button', { name: 'Edit task: Send contract' })).toBeInTheDocument();
  });

  it('has no note button without permission to log contacts, but keeps Edit and Delete', () => {
    permissions = ['tasks.edit', 'tasks.delete'];
    renderWithProviders(<TaskActions task={task()} />);
    expect(screen.queryByRole('button', { name: /Add note/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete task: Send contract' })).toBeInTheDocument();
  });

  it('shows just the note button to someone who can log contacts but not edit tasks', () => {
    permissions = ['contacts.create'];
    renderWithProviders(<TaskActions task={task()} />);
    expect(screen.getByRole('button', { name: 'Add note: Send contract' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit task/ })).not.toBeInTheDocument();
  });
});