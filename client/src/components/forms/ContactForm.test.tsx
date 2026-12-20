import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ContactForm } from './ContactForm';
import { renderWithProviders } from '@/test/utils';

const people = [
  { id: 'p-ada', firstName: 'Ada', lastName: 'Lovelace', companyId: 'co-acme' },
  { id: 'p-bob', firstName: 'Bob', lastName: 'Byrne', companyId: 'co-globex' },
  { id: 'p-cat', firstName: 'Cat', lastName: 'Free', companyId: null },
];
const deals = {
  data: [
    { id: 'd-acme', title: 'Acme ERP', companyId: 'co-acme', personId: null },
    { id: 'd-acme-2', title: 'Acme support', companyId: 'co-acme', personId: 'p-bob' },
    { id: 'd-globex', title: 'Globex rollout', companyId: 'co-globex', personId: null },
    { id: 'd-none', title: 'Unlinked deal', companyId: null, personId: null },
  ],
};

vi.mock('@/hooks/queries', () => ({
  useAllPeople: () => ({ data: people }),
  useDeals: () => ({ data: deals }),
  useActiveReferenceValues: () => ({ values: [] }),
}));

function show() {
  const onSubmit = vi.fn();
  renderWithProviders(<ContactForm showAssociations onSubmit={onSubmit} onCancel={() => {}} />);
  return onSubmit;
}

const dealNames = () =>
  within(screen.getByLabelText('Deal')).getAllByRole('option').map((o) => o.textContent);

describe('ContactForm deal choices', () => {
  it('offers every deal until a person is picked', () => {
    show();
    expect(dealNames()).toEqual(['None', 'Acme ERP', 'Acme support', 'Globex rollout', 'Unlinked deal']);
  });

  it("offers only the deals of the person's company once a person is picked", async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-ada');
    expect(dealNames()).toEqual(['None', 'Acme ERP', 'Acme support']);
  });

  it("leaves out a deal the person is on at another company", async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-bob');
    expect(dealNames()).toEqual(['None', 'Globex rollout']);
  });

  it('offers no deals, and says why, when the person has no company', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-cat');
    expect(dealNames()).toEqual(['None']);
    expect(screen.getByText("This person isn't linked to a company, so no deals can be chosen.")).toBeInTheDocument();
  });

  it('clears a chosen deal that no longer fits the person', async () => {
    const onSubmit = show();
    await userEvent.selectOptions(screen.getByLabelText('Deal'), 'd-globex');
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-ada');
    expect(screen.getByLabelText('Deal')).toHaveValue('');

    await userEvent.type(screen.getByLabelText('Subject *'), 'Intro call');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(onSubmit).toHaveBeenCalled();
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ personId: 'p-ada', dealId: '' });
  });
});
