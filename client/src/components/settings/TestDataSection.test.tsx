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

let currentStatus = status();
let recentCounts = { companies: 4, people: 6, deals: 5, contacts: 3, tasks: 0, testUsers: 13 };

beforeEach(() => {
  vi.clearAllMocks();
  currentStatus = status();
  recentCounts = { companies: 4, people: 6, deals: 5, contacts: 3, tasks: 0, testUsers: 13 };
  (api.get as any).mockImplementation((url: string, config?: any) =>
    Promise.resolve({
      data:
        url === '/setup/test-data/recent'
          ? { days: config?.params?.days, since: '2026-12-13T21:00:00.000Z', counts: recentCounts }
          : currentStatus,
    }),
  );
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
    currentStatus = status({ tracked: { companies: 0, people: 0, deals: 0, contacts: 0, tasks: 0 } });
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

describe('Settings > Test data: delete recent records', () => {
  it('shows what would be deleted for the last 7 days, before anything is changed', async () => {
    renderWithProviders(<TestDataSection />);
    expect(await screen.findByTestId('recent-counts')).toHaveTextContent(
      '4 companies, 6 people, 5 deals, 3 contacts, 0 tasks and 13 test sign-in accounts',
    );
    expect(api.get).toHaveBeenCalledWith('/setup/test-data/recent', { params: { days: 7 } });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('asks first, then deletes and says which backup was made', async () => {
    (api.post as any).mockResolvedValue({
      data: { since: '2026-12-13T21:00:00.000Z', deleted: recentCounts, backup: 'crm-manual-20261220-211500-000.db' },
    });
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('recent-counts');
    await userEvent.click(screen.getByRole('button', { name: 'Delete recent records' }));
    expect(screen.getByText(/delete records from the last 7 days\?/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/setup/test-data/delete-recent', { days: 7 }));
    expect(await screen.findByText(/crm-manual-20261220-211500-000\.db/)).toBeInTheDocument();
  });

  it('uses the number of days typed, and refuses one outside 1 to 90', async () => {
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('recent-counts');
    const input = screen.getByLabelText(/created in the last/i);
    await userEvent.clear(input);
    await userEvent.type(input, '0');
    expect(screen.getByRole('button', { name: 'Delete recent records' })).toBeDisabled();
    expect(screen.getByText(/whole number of days from 1 to 90/i)).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, '3');
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/setup/test-data/recent', { params: { days: 3 } }));
  });

  it('has nothing to delete when nothing was created in the period', async () => {
    recentCounts = { companies: 0, people: 0, deals: 0, contacts: 0, tasks: 0, testUsers: 0 };
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('recent-counts');
    expect(screen.getByRole('button', { name: 'Delete recent records' })).toBeDisabled();
  });
});
