import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrganisationNameSection } from './OrganisationNameSection';
import { resetOrgNameForTests } from '@/lib/orgName';

const get = vi.fn();
const put = vi.fn();
vi.mock('@/lib/api', () => ({
  api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a) },
  getApiErrorMessage: (e: any) => e?.message ?? 'Something went wrong',
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const box = () => screen.getByLabelText('Name') as HTMLInputElement;

describe('OrganisationNameSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetOrgNameForTests();
    get.mockResolvedValue({ data: { name: 'CRM System' } });
  });

  it('starts with the current name, and Save is off until it changes', async () => {
    render(<OrganisationNameSection />);
    expect(box()).toHaveValue('CRM System');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows the name that was saved earlier', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    render(<OrganisationNameSection />);
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
  });

  it('saves a new name, trimmed, and shows it as the saved name', async () => {
    put.mockResolvedValue({ data: { name: 'Acme Sales' } });
    render(<OrganisationNameSection />);
    await userEvent.clear(box());
    await userEvent.type(box(), '  Acme Sales  ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: 'Acme Sales' }));
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
  });

  it('can be saved with the Enter key', async () => {
    put.mockResolvedValue({ data: { name: 'Acme' } });
    render(<OrganisationNameSection />);
    await userEvent.clear(box());
    await userEvent.type(box(), 'Acme{Enter}');
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: 'Acme' }));
  });

  it('treats an empty name as "use the default"', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    put.mockResolvedValue({ data: { name: 'CRM System' } });
    render(<OrganisationNameSection />);
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
    await userEvent.clear(box());
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: '' }));
  });

  it('goes back to the default with one click', async () => {
    get.mockResolvedValue({ data: { name: 'Acme Sales' } });
    put.mockResolvedValue({ data: { name: 'CRM System' } });
    render(<OrganisationNameSection />);
    await waitFor(() => expect(box()).toHaveValue('Acme Sales'));
    await userEvent.click(screen.getByRole('button', { name: 'Use default name' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/branding', { name: '' }));
  });

  it('has nothing to reset while the default name is in use', () => {
    render(<OrganisationNameSection />);
    expect(screen.getByRole('button', { name: 'Use default name' })).toBeDisabled();
  });

  it('refuses a name that is too long, without calling the server', async () => {
    render(<OrganisationNameSection />);
    await userEvent.clear(box());
    await userEvent.click(box());
    await userEvent.paste('a'.repeat(61));
    expect(await screen.findByRole('alert')).toHaveTextContent(/60 characters/);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(put).not.toHaveBeenCalled();
  });

  it("shows the server's message when the save is refused", async () => {
    put.mockRejectedValue(new Error('name must be a single line of text'));
    render(<OrganisationNameSection />);
    await userEvent.clear(box());
    await userEvent.type(box(), 'Acme');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/single line/);
  });

  it('puts the saved name back when changes are discarded', async () => {
    render(<OrganisationNameSection />);
    await userEvent.type(box(), ' Ltd');
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(box()).toHaveValue('CRM System');
  });
});