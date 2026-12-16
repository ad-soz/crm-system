import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrganisationAppearanceCard } from './OrganisationAppearanceCard';

const { setPreview, saveOrg, clearOrg, toast } = vi.hoisted(() => ({
  setPreview: vi.fn(),
  saveOrg: vi.fn(),
  clearOrg: vi.fn(),
  toast: vi.fn(),
}));
let org: Record<string, unknown> | null = null;
vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ org, mine: { preset: 'rose' }, setPreview, saveMine: vi.fn(), clearMine: vi.fn(), saveOrg, clearOrg }),
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast }) }));

const glow = () => within(screen.getByRole('group', { name: 'Glow' }));

describe('the organisation appearance card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    org = null;
    saveOrg.mockResolvedValue(undefined);
    clearOrg.mockResolvedValue(undefined);
  });

  it('is titled Appearance and offers the theme options with a preview', () => {
    render(<OrganisationAppearanceCard />);
    const card = screen.getByRole('region', { name: 'Organisation appearance' });
    expect(within(card).getByText('Appearance')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Glow' })).toBeInTheDocument();
    expect(screen.getByLabelText('Theme preview')).toBeInTheDocument();
  });

  it("is about the organisation's look, not the person's own", () => {
    render(<OrganisationAppearanceCard />);
    expect(screen.queryByText('My appearance')).not.toBeInTheDocument();
    expect(screen.queryByText('Personal settings')).not.toBeInTheDocument();
    expect(screen.getByText(/everyone who has not chosen their own/)).toBeInTheDocument();
  });

  it("does not change what the administrator sees until they change something (their own look stays)", () => {
    render(<OrganisationAppearanceCard />);
    expect(setPreview).toHaveBeenCalled();
    // Every call so far is "no preview".
    expect(setPreview.mock.calls.every(([theme]) => theme === null)).toBe(true);
  });

  it('shows the draft across the app once something is changed', async () => {
    render(<OrganisationAppearanceCard />);
    await userEvent.click(glow().getByRole('radio', { name: 'Full' }));
    const last = setPreview.mock.calls[setPreview.mock.calls.length - 1][0];
    expect(last).toMatchObject({ glow: 'full' });
  });

  it('stops previewing when the changes are discarded', async () => {
    render(<OrganisationAppearanceCard />);
    await userEvent.click(glow().getByRole('radio', { name: 'Full' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(setPreview.mock.calls[setPreview.mock.calls.length - 1][0]).toBeNull();
  });

  it('keeps Save off until something changes, then saves the organisation default', async () => {
    render(<OrganisationAppearanceCard />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(glow().getByRole('radio', { name: 'Medium' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saveOrg).toHaveBeenCalledWith(expect.objectContaining({ glow: 'medium' })));
    expect(toast).toHaveBeenCalledWith('Organisation default saved');
  });

  it('resets to the built-in default, but only when an organisation default has been saved', async () => {
    const { unmount } = render(<OrganisationAppearanceCard />);
    expect(screen.getByRole('button', { name: 'Reset to built-in default' })).toBeDisabled();
    unmount();
    org = { preset: 'blue' };
    render(<OrganisationAppearanceCard />);
    await userEvent.click(screen.getByRole('button', { name: 'Reset to built-in default' }));
    await waitFor(() => expect(clearOrg).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith('Organisation default reset');
  });

  it('starts from the saved organisation default, not from the administrator\'s own look', () => {
    org = { preset: 'blue' };
    render(<OrganisationAppearanceCard />);
    // "mine" is rose in this test; the card must show blue as chosen.
    const accent = within(screen.getByRole('group', { name: 'Accent colour' }));
    expect(accent.getByRole('radio', { name: 'Blue' })).toBeChecked();
    expect(accent.getByRole('radio', { name: 'Rose' })).not.toBeChecked();
  });
});
