import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Contacts from './Contacts';
import { renderWithProviders } from '@/test/utils';
import type { Contact, ReferenceValue } from '@/types';

vi.mock('@/hooks/queries', () => ({
  useContacts: vi.fn(),
  useInvalidate: () => vi.fn(),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useActiveReferenceValues: () => ({ values: [] }),
}));
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/components/tasks/FollowUpButton', () => ({ FollowUpButton: () => null }));

import { useContacts } from '@/hooks/queries';

const callType: ReferenceValue = {
  id: 'type-call', name: 'Call', colour: 'success', icon: 'phone', sortOrder: 0, isActive: true,
};

const longNote = 'First line of the note.\nSecond line.\nThird line.\nFourth line that only the full view needs to show.';

const contact: Contact = {
  id: 'c1',
  typeId: 'type-call',
  type: callType,
  subject: 'Discovery call',
  description: longNote,
  person: { id: 'p1', firstName: 'Ada', lastName: 'Lovelace' },
  user: { id: 'u1', firstName: 'Sam', lastName: 'Rep' },
  createdAt: new Date().toISOString(),
};

describe('Contacts', () => {
  beforeEach(() => {
    (useContacts as any).mockReturnValue({
      isLoading: false,
      isError: false,
      data: { data: [contact, { ...contact, id: 'c2', subject: 'Quick check-in', description: null }] },
    });
  });

  it('opens the whole note when the title is clicked, and closes it again', async () => {
    renderWithProviders(<Contacts />);
    expect(screen.queryByRole('heading', { name: /discovery call/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Discovery call' }));

    const heading = screen.getByRole('heading', { name: /discovery call/i });
    const dialog = heading.closest('div.relative') as HTMLElement;
    const note = within(dialog).getByText(/Fourth line that only the full view needs to show/);
    expect(note.textContent).toBe(longNote);
    expect(within(dialog).getByRole('link', { name: 'Ada Lovelace' })).toHaveAttribute('href', '/people/p1');
    expect(within(dialog).getByText(/Sam Rep/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('heading', { name: /discovery call/i })).not.toBeInTheDocument();
  });

  it('says so when a contact has no note', async () => {
    renderWithProviders(<Contacts />);
    await userEvent.click(screen.getByRole('button', { name: 'Quick check-in' }));
    expect(screen.getByText('No note was written for this contact.')).toBeInTheDocument();
  });

  it('shortens long notes in the list', () => {
    renderWithProviders(<Contacts />);
    expect(screen.getByText(/Fourth line/)).toHaveClass('line-clamp-3');
  });
});
