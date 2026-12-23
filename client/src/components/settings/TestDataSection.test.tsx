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

describe('Settings > Test data', () => {
  it('has no "Clean up sample data" section', async () => {
    renderWithProviders(<TestDataSection />);
    await screen.findByTestId('recent-counts');
    expect(screen.queryByText('Clean up sample data')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/rows to keep/i)).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith('/setup/test-data');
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
