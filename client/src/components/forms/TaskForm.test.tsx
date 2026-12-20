import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TaskForm } from './TaskForm';
import { renderWithProviders } from '@/test/utils';
import type { Task } from '@/types';

const people = [
  { id: 'p-ada', firstName: 'Ada', lastName: 'Lovelace', companyId: 'co-acme' },
  { id: 'p-cat', firstName: 'Cat', lastName: 'Free', companyId: null },
];
const deals = {
  data: [
    { id: 'd-acme', title: 'Acme ERP', companyId: 'co-acme' },
    { id: 'd-globex', title: 'Globex rollout', companyId: 'co-globex' },
  ],
};

vi.mock('@/hooks/queries', () => ({
  useAllPeople: () => ({ data: people }),
  useDeals: () => ({ data: deals }),
  useActiveReferenceValues: () => ({ values: [] }),
}));
vi.mock('@/hooks/useUsersForAssignee', () => ({ useUsersForAssignee: () => ({ assignees: [] }) }));

function show(initial?: Partial<Task>) {
  renderWithProviders(<TaskForm showAssociations initial={initial} onSubmit={vi.fn()} onCancel={() => {}} />);
}

const dealNames = () =>
  within(screen.getByLabelText('Deal')).getAllByRole('option').map((o) => o.textContent);

describe("TaskForm: a task's deal must be at its person's company", () => {
  it('offers every deal until a person is picked', () => {
    show();
    expect(dealNames()).toEqual(['None', 'Acme ERP', 'Globex rollout']);
  });

  it("offers only the deals at the person's company, and clears one that no longer fits", async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Deal'), 'd-globex');
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-ada');
    expect(dealNames()).toEqual(['None', 'Acme ERP']);
    expect(screen.getByLabelText('Deal')).toHaveValue('');
  });

  it('says why when the person has no company', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-cat');
    expect(dealNames()).toEqual(['None']);
    expect(screen.getByText("This person isn't linked to a company, so no deals can be chosen.")).toBeInTheDocument();
  });

  it('keeps the links already saved on an older task', () => {
    show({ id: 't1', title: 'Call', personId: 'p-ada', dealId: 'd-globex' });
    expect(screen.getByLabelText('Deal')).toHaveValue('d-globex');
    expect(dealNames()).toEqual(['None', 'Acme ERP', 'Globex rollout']);
  });
});
