import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReferenceData from './ReferenceData';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});
vi.mock('@/components/RequirePermission', () => ({ RequirePermission: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const value = (id: string, name: string, extra: object = {}) => ({ id, name, colour: 'secondary', sortOrder: 0, isActive: true, ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  (api.get as any).mockImplementation((url: string) => {
    if (url === '/reference/catalog') {
      return Promise.resolve({
        data: {
          lists: [
            { key: 'hierarchy-types', label: 'Hierarchy types', noun: 'hierarchy type', required: false, extra: [], multiField: null, allowMultiple: null },
            {
              key: 'hierarchy-subtypes', label: 'Hierarchy sub-types', noun: 'hierarchy sub-type', required: false,
              extra: [{ key: 'hierarchyTypeId', label: 'Type' }], multiField: null, allowMultiple: null,
            },
          ],
        },
      });
    }
    if (url === '/reference/hierarchy-types') {
      return Promise.resolve({ data: { key: 'hierarchy-types', values: [value('htype-finance', 'Finance'), value('htype-line', 'Line'), value('htype-project', 'Project')] } });
    }
    if (url === '/reference/hierarchy-subtypes') {
      return Promise.resolve({ data: { key: 'hierarchy-subtypes', values: [value('hsub-abs', 'ABS', { hierarchyTypeId: 'htype-project' })] } });
    }
    return Promise.resolve({ data: {} });
  });
  (api.post as any).mockResolvedValue({ data: {} });
});

describe('Reference data: hierarchy types and sub-types', () => {
  it('lists Finance, Line and Project as hierarchy types, and ABS under Project', async () => {
    renderWithProviders(<ReferenceData />);
    expect(await screen.findByLabelText('Name for Finance')).toBeInTheDocument();
    expect(screen.getByLabelText('Name for Line')).toBeInTheDocument();
    expect(screen.getByLabelText('Name for Project')).toBeInTheDocument();
    expect(await screen.findByLabelText('Type for ABS')).toHaveValue('htype-project');
  });

  it('adds a sub-type only once its type is chosen, and saves the type with it', async () => {
    renderWithProviders(<ReferenceData />);
    const name = await screen.findByLabelText('Add a hierarchy sub-type');
    const card = within(name.closest('div.rounded-lg, [class*="card"]') ?? document.body);
    await userEvent.type(name, 'Apollo');
    const add = screen.getAllByRole('button', { name: /add/i }).at(-1)!;
    expect(add).toBeDisabled();
    await userEvent.selectOptions(card.getByLabelText('Type'), 'htype-project');
    expect(add).toBeEnabled();
    await userEvent.click(add);
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/reference/hierarchy-subtypes', { name: 'Apollo', hierarchyTypeId: 'htype-project' }),
    );
  });
});
