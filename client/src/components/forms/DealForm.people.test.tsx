import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DealForm } from './DealForm';
import { renderWithProviders } from '@/test/utils';
import type { Deal } from '@/types';

const companies = [
  { id: 'co-acme', name: 'Acme' },
  { id: 'co-globex', name: 'Globex' },
  { id: 'co-empty', name: 'Empty Ltd' },
];
const people = [
  { id: 'p-ada', firstName: 'Ada', lastName: 'Lovelace', companyId: 'co-acme' },
  { id: 'p-bob', firstName: 'Bob', lastName: 'Byrne', companyId: 'co-globex' },
  { id: 'p-cat', firstName: 'Cat', lastName: 'Free', companyId: null },
];

vi.mock('@/hooks/queries', () => ({
  useAllCompanies: () => ({ data: companies }),
  useAllPeople: () => ({ data: people }),
  useActiveReferenceValues: () => ({ values: [] }),
}));

function show(initial?: Partial<Deal>) {
  const onSubmit = vi.fn();
  renderWithProviders(<DealForm initial={initial} onSubmit={onSubmit} onCancel={() => {}} />);
  return onSubmit;
}

const personNames = () =>
  within(screen.getByLabelText('Person')).getAllByRole('option').map((o) => o.textContent);

describe("DealForm: the deal's person must be at its company", () => {
  it('asks for a company before a person can be picked', () => {
    show();
    expect(personNames()).toEqual(['None']);
    expect(screen.getByText('Choose a company to pick a person from it.')).toBeInTheDocument();
  });

  it('offers only the people at the chosen company', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Company'), 'co-acme');
    expect(personNames()).toEqual(['None', 'Ada Lovelace']);
    await userEvent.selectOptions(screen.getByLabelText('Company'), 'co-empty');
    expect(screen.getByText('Nobody at this company yet.')).toBeInTheDocument();
  });

  it('clears a picked person when the company changes to one they are not at', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Company'), 'co-acme');
    await userEvent.selectOptions(screen.getByLabelText('Person'), 'p-ada');
    await userEvent.selectOptions(screen.getByLabelText('Company'), 'co-globex');
    expect(screen.getByLabelText('Person')).toHaveValue('');
    expect(personNames()).toEqual(['None', 'Bob Byrne']);
  });

  it('keeps the person already on a deal being edited, even if the deal moves company', async () => {
    show({ id: 'd1', title: 'ERP', amount: 1, stageId: 's1', companyId: 'co-acme', personId: 'p-ada' });
    expect(screen.getByLabelText('Person')).toHaveValue('p-ada');
    await userEvent.selectOptions(screen.getByLabelText('Company'), 'co-globex');
    expect(screen.getByLabelText('Person')).toHaveValue('p-ada');
    expect(personNames()).toEqual(['None', 'Ada Lovelace', 'Bob Byrne']);
  });

  it('does not carry a person who does not fit onto a copy of a deal', () => {
    // A duplicate is a new deal, so it follows the rule.
    show({ title: 'ERP copy', amount: 1, companyId: 'co-globex', personId: 'p-ada' });
    expect(screen.getByLabelText('Person')).toHaveValue('');
  });
});
