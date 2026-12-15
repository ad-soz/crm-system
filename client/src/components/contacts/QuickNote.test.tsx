import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuickNoteButton, splitNote, MAX_SUBJECT } from './QuickNote';
import { renderWithProviders } from '@/test/utils';

const { get, post, toast } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get, post } };
});
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast }) }));
let permissions: string[] = [];
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.com', permissions } }),
}));

const type = (id: string, name: string, sortOrder: number, isDefault = false) => ({
  id,
  name,
  colour: 'secondary' as const,
  sortOrder,
  isActive: true,
  isDefault,
});
const TYPES = [type('type-email', 'Email', 0), type('type-call', 'Call', 1, true), type('type-meeting', 'Meeting', 2), type('type-note', 'Note', 3)];

function mockApi(types = TYPES) {
  get.mockImplementation(async (url: string) => {
    if (url === '/reference/contact-types') return { data: { key: 'contact-types', values: types } };
    return { data: { values: [] } };
  });
}

const target = {
  dealId: 'd1',
  labels: ['Acme ERP', 'Alice Johnson', 'Acme Ltd'],
};
const saved = {
  id: 'n1',
  deal: { id: 'd1', title: 'Acme ERP' },
  person: { id: 'p1', firstName: 'Alice', lastName: 'Johnson' },
  company: { id: 'c1', name: 'Acme Ltd' },
};

const open = async (props: Partial<React.ComponentProps<typeof QuickNoteButton>> = {}) => {
  renderWithProviders(<QuickNoteButton target={target} {...props} />);
  await userEvent.click(screen.getByRole('button', { name: /Add note/ }));
  return screen.getByLabelText('Note *').closest('form') as HTMLFormElement;
};
const submit = (form: HTMLFormElement) => within(form).getByRole('button', { name: 'Add note' });

describe('splitNote', () => {
  it('uses a short one-line note as the subject alone', () => {
    expect(splitNote('  Called Alice  ')).toEqual({ subject: 'Called Alice' });
  });

  it('keeps the whole note as the description when it has more than one line', () => {
    expect(splitNote('Called Alice\nWants a revised quote by Friday')).toEqual({
      subject: 'Called Alice',
      description: 'Called Alice\nWants a revised quote by Friday',
    });
  });

  it('skips blank lines before the first line of text', () => {
    expect(splitNote('\n\n  Hello\nthere').subject).toBe('Hello');
  });

  it('shortens a long first line for the subject, and keeps all of it in the description', () => {
    const long = 'x'.repeat(MAX_SUBJECT + 40);
    const { subject, description } = splitNote(long);
    expect(subject).toHaveLength(MAX_SUBJECT);
    expect(subject.endsWith('…')).toBe(true);
    expect(description).toBe(long);
  });

  it('does not shorten a first line of exactly the limit', () => {
    const exact = 'y'.repeat(MAX_SUBJECT);
    expect(splitNote(exact)).toEqual({ subject: exact });
  });

  it('copes with Windows line breaks', () => {
    expect(splitNote('One\r\nTwo').subject).toBe('One');
  });
});

describe('QuickNoteButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions = ['contacts.create'];
    mockApi();
  });

  it('is offered to someone who can log contacts', () => {
    renderWithProviders(<QuickNoteButton target={target} />);
    expect(screen.getByRole('button', { name: 'Add note' })).toBeInTheDocument();
  });

  it('is not offered without permission to log contacts', () => {
    permissions = ['deals.view'];
    renderWithProviders(<QuickNoteButton target={target} />);
    expect(screen.queryByRole('button', { name: /Add note/ })).not.toBeInTheDocument();
  });

  it('is not offered when there is no deal or person to log the note against', () => {
    renderWithProviders(<QuickNoteButton target={{}} />);
    expect(screen.queryByRole('button', { name: /Add note/ })).not.toBeInTheDocument();
  });

  it('names the task in its label when it is the small icon version', () => {
    renderWithProviders(<QuickNoteButton compact title="Send contract" target={target} />);
    expect(screen.getByRole('button', { name: 'Add note: Send contract' })).toBeInTheDocument();
  });
});

describe('the quick note dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions = ['contacts.create'];
    mockApi();
    post.mockResolvedValue({ data: saved });
  });

  it('starts empty, on the Note type, and says what the note will be logged against', async () => {
    const form = await open();
    expect(within(form).getByLabelText('Note *')).toHaveValue('');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    expect(screen.getByText('Acme ERP · Alice Johnson · Acme Ltd')).toBeInTheDocument();
  });

  it('asks for a note before saving, and saves nothing without one', async () => {
    const form = await open();
    await userEvent.click(submit(form));
    expect(await screen.findByRole('alert')).toHaveTextContent('Write a note first');
    await userEvent.type(within(form).getByLabelText('Note *'), '   ');
    await userEvent.click(submit(form));
    expect(post).not.toHaveBeenCalled();
  });

  it('saves a note against the deal, as a Note, and says where it went', async () => {
    const form = await open();
    await userEvent.type(within(form).getByLabelText('Note *'), 'Called Alice, happy with the proposal');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(submit(form));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/contacts', {
        typeId: 'type-note',
        subject: 'Called Alice, happy with the proposal',
        description: undefined,
        dealId: 'd1',
        personId: undefined,
      }),
    );
    // The confirmation names the deal, the person and the company the server logged it against.
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Note added to Acme ERP · Alice Johnson · Acme Ltd'));
    expect(screen.queryByLabelText('Note *')).not.toBeInTheDocument();
  });

  it('sends both the deal and the person when the note comes from a task that has both', async () => {
    const form = await open({ target: { dealId: 'd1', personId: 'p9' } });
    await userEvent.type(within(form).getByLabelText('Note *'), 'Chased the contract');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(submit(form));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toMatchObject({ dealId: 'd1', personId: 'p9' });
  });

  it('keeps every line of a longer note', async () => {
    const form = await open();
    await userEvent.type(within(form).getByLabelText('Note *'), 'Call with Alice{Shift>}{Enter}{/Shift}Wants a revised quote');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(submit(form));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toMatchObject({
      subject: 'Call with Alice',
      description: 'Call with Alice\nWants a revised quote',
    });
  });

  it('saves with Ctrl+Enter, without touching the mouse', async () => {
    const form = await open();
    await userEvent.type(within(form).getByLabelText('Note *'), 'Quick one');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  });

  it('lets the type be changed', async () => {
    const form = await open();
    await userEvent.type(within(form).getByLabelText('Note *'), 'Spoke to Alice');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.selectOptions(within(form).getByLabelText('Type'), 'type-call');
    await userEvent.click(submit(form));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].typeId).toBe('type-call');
  });

  it('falls back to the default type if there is no Note type any more', async () => {
    mockApi(TYPES.filter((t) => t.id !== 'type-note'));
    const form = await open();
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-call'));
  });

  it("keeps what was typed and shows the server's message when saving fails", async () => {
    post.mockRejectedValue(new Error('Referenced deal does not exist'));
    const form = await open();
    await userEvent.type(within(form).getByLabelText('Note *'), 'Important detail');
    await waitFor(() => expect(within(form).getByLabelText('Type')).toHaveValue('type-note'));
    await userEvent.click(submit(form));
    expect(await screen.findByRole('alert')).toHaveTextContent('Referenced deal does not exist');
    expect(within(form).getByLabelText('Note *')).toHaveValue('Important detail');
    expect(toast).not.toHaveBeenCalled();
  });

  it('closes without saving when cancelled, and starts empty the next time', async () => {
    const form = await open();
    await userEvent.type(within(form).getByLabelText('Note *'), 'Never mind');
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Note *')).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(screen.getByLabelText('Note *')).toHaveValue('');
  });
});