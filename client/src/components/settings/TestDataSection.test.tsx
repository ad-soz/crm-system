import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestDataSection } from './TestDataSection';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } };
});

const status = (over: object = {}) => ({
  keep: 50,
  defaultKeep: 50,
  maxKeep: 10000,
  tracked: { companies: 1000, people: 1000, deals: 1000, contacts: 1000, tasks: 100 },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  (api.get as any).mockResolvedValue({ data: status() });
  (api.put as any).mockResolvedValue({ data: {} });
  (api.post as any).mockResolvedValue({
    data: {
      removed: { Company: 950, Person: 940, Deal: 960, Contact: 955, Task: 90 },
      kept: { Company: 50, Person: 60, Deal: 40, Contact: 45, Task: 10 },
      protectedCount: 0,
    },
  });
});

describe('Settings > Test data: clean up sample data', () => {
  it('shows how much sample data there is and starts at the saved number to keep', async () => {
    renderWithProviders(<TestDataSection />);
    expect(await screen.findByTestId('sample-counts')).toHaveTextContent('1,000 companies, 1,000 people, 1,000 deals, 1,000 contacts, 100 tasks');
    expect(screen.getByLabelText(/rows to keep/i)).toHaveValue(50);
  });

  it('asks first, and only then cleans up, saying what was left', async () => {
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('sample-counts');
    await userEvent.click(screen.getByRole('button', { name: 'Clean up sample data' }));
    expect(screen.getByText(/can't be undone/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Clean up' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/setup/test-data/cleanup', {}));
    expect(await screen.findByText(/Left: 50 companies, 60 people, 40 deals, 45 contacts, 10 tasks/)).toBeInTheDocument();
    // The number was not changed, so nothing is saved.
    expect(api.put).not.toHaveBeenCalled();
  });

  it('saves a changed number to keep before cleaning up', async () => {
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('sample-counts');
    const input = screen.getByLabelText(/rows to keep/i);
    await userEvent.clear(input);
    await userEvent.type(input, '120');
    await userEvent.click(screen.getByRole('button', { name: 'Clean up sample data' }));
    expect(screen.getByText(/about 120 of each kind/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clean up' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/setup/test-data/keep', { keep: 120 }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/setup/test-data/cleanup', {}));
  });

  it('will not clean up with a number that is not a whole number from 0 up', async () => {
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('sample-counts');
    const input = screen.getByLabelText(/rows to keep/i);
    await userEvent.clear(input);
    await userEvent.type(input, '-5');
    expect(screen.getByRole('button', { name: 'Clean up sample data' })).toBeDisabled();
    expect(screen.getByText(/whole number from 0 to 10,000/i)).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, '0');
    expect(screen.getByRole('button', { name: 'Clean up sample data' })).toBeEnabled();
  });

  it('has nothing to clean up when there is no sample data', async () => {
    (api.get as any).mockResolvedValue({ data: status({ tracked: { companies: 0, people: 0, deals: 0, contacts: 0, tasks: 0 } }) });
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('sample-counts');
    expect(screen.getByRole('button', { name: 'Clean up sample data' })).toBeDisabled();
  });

  it('shows the server message when the cleanup fails', async () => {
    (api.post as any).mockRejectedValue({ isAxiosError: true, response: { data: { message: 'Database busy' } } });
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('sample-counts');
    await userEvent.click(screen.getByRole('button', { name: 'Clean up sample data' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clean up' }));
    expect(await screen.findByText(/database busy/i)).toBeInTheDocument();
  });
});
