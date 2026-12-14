import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StageRulesSection } from './StageRulesSection';

const get = vi.fn();
const put = vi.fn();
vi.mock('@/lib/api', () => ({
  api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a) },
  getApiErrorMessage: (e: any) => e?.message ?? 'Something went wrong',
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const stage = (id: string, name: string, sortOrder: number, isDefault = false) => ({
  id,
  name,
  colour: 'secondary',
  sortOrder,
  isActive: true,
  isDefault,
});
const STAGES = [
  stage('stage-lead', 'Lead', 0, true),
  stage('stage-proposal', 'Proposal', 1),
  stage('stage-won', 'Won', 2),
  stage('stage-lost', 'Lost', 3),
];

function setup(rules: { stageId: string; requiresStageIds: string[] }[]) {
  get.mockImplementation(async (url: string) => {
    if (url === '/stage-rules') return { data: { rules } };
    if (url === '/reference/deal-stages') return { data: { values: STAGES } };
    throw new Error(`unexpected GET ${url}`);
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StageRulesSection />
    </QueryClientProvider>,
  );
}

const group = (name: string) => screen.findByRole('group', { name: new RegExp(`Requirements for ${name}`) });

describe('StageRulesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the starter rule: Won needs Proposal, Lost needs nothing', async () => {
    setup([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]);
    const won = await group('Won');
    expect(won.querySelector('input[type=checkbox]:checked')?.closest('label')?.textContent).toMatch(/Proposal/);
    const lost = await group('Lost');
    expect(lost.querySelectorAll('input:checked')).toHaveLength(0);
    expect(lost.textContent).toMatch(/from any stage/);
  });

  it('has no rules for the starting stage that new deals begin in', async () => {
    setup([]);
    await group('Won');
    expect(screen.queryByRole('group', { name: /Requirements for Lead/ })).not.toBeInTheDocument();
  });

  it('keeps Save off until something changes', async () => {
    setup([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]);
    await group('Won');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('saves a changed rule', async () => {
    put.mockResolvedValue({ data: { rules: [] } });
    setup([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]);
    const won = await group('Won');
    await userEvent.click(won.querySelector('input:checked') as HTMLElement);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/stage-rules', { rules: [] }));
  });

  it('can add a requirement to another stage', async () => {
    put.mockResolvedValue({ data: { rules: [] } });
    setup([]);
    const lost = await group('Lost');
    const proposal = Array.from(lost.querySelectorAll('label')).find((l) => /Proposal/.test(l.textContent ?? ''))!;
    await userEvent.click(proposal.querySelector('input') as HTMLElement);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('/stage-rules', {
        rules: [{ stageId: 'stage-lost', requiresStageIds: ['stage-proposal'] }],
      }),
    );
  });

  it("shows the server's message when the rules are refused", async () => {
    put.mockRejectedValue(new Error('These rules go in a circle through "Won"'));
    setup([]);
    const lost = await group('Lost');
    await userEvent.click(lost.querySelector('input') as HTMLElement);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/circle/);
  });

  it('puts the draft back when changes are discarded', async () => {
    setup([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]);
    const won = await group('Won');
    await userEvent.click(won.querySelector('input:checked') as HTMLElement);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect((await group('Won')).querySelectorAll('input:checked')).toHaveLength(1);
  });
});
