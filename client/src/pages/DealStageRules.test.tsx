import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEvent, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import Deals from './Deals';
import DealDetail from './DealDetail';
import { ToastProvider } from '@/context/ToastContext';
import { renderWithProviders } from '@/test/utils';
import { api } from '@/lib/api';
import type { Deal } from '@/types';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.com', permissions: ['deals.view', 'deals.edit'] },
  }),
}));

const stage = (id: string, name: string, sortOrder: number, extra = {}) => ({
  id,
  name,
  colour: 'secondary' as const,
  sortOrder,
  isActive: true,
  ...extra,
});
const stages = [
  stage('stage-lead', 'Lead', 0, { isDefault: true }),
  stage('stage-proposal', 'Proposal', 1),
  stage('stage-won', 'Won', 2),
];
const deal = {
  id: 'd1',
  title: 'Acme ERP',
  amount: 5000,
  stageId: 'stage-lead',
  stage: stages[0],
  companyId: null,
  personId: null,
  expectedCloseDate: null,
  company: { id: 'c1', name: 'Acme' },
  createdAt: '',
  updatedAt: '',
} as unknown as Deal;

const REASON = `This deal can't move to "Won" until it has been through "Proposal". Move it there first.`;
let blocked: Record<string, string> = {};

function route(url: string) {
  if (url.startsWith('/reference/deal-stages')) return Promise.resolve({ data: { key: 'deal-stages', values: stages } });
  if (url.startsWith('/reference/')) return Promise.resolve({ data: { key: 'x', values: [] } });
  if (url === '/deals') return Promise.resolve({ data: { data: [deal], total: 1, page: 1, limit: 500, totalPages: 1 } });
  if (url === '/deals/d1') return Promise.resolve({ data: { ...deal, contacts: [], tasks: [] } });
  if (url === '/deals/d1/stage-moves') return Promise.resolve({ data: { blocked } });
  if (url.endsWith('/history')) return Promise.resolve({ data: [] });
  return Promise.resolve({ data: { data: [], values: [] } });
}

function show(path: string) {
  return renderWithProviders(
    <ToastProvider>
      <Routes>
        <Route path="/deals" element={<Deals />} />
        <Route path="/deals/:id" element={<DealDetail />} />
      </Routes>
    </ToastProvider>,
    { route: path },
  );
}

/** A stand-in for the browser's DataTransfer, which jsdom does not have. */
function transfer() {
  const data: Record<string, string> = {};
  return {
    setData: (k: string, v: string) => void (data[k] = v),
    getData: (k: string) => data[k] ?? '',
  };
}

/** A dragleave that says where the pointer went. jsdom's drag events ignore relatedTarget, so it is set by hand. */
function leaveTo(from: HTMLElement, to: HTMLElement, dataTransfer: unknown) {
  const event = createEvent.dragLeave(from, { dataTransfer });
  Object.defineProperty(event, 'relatedTarget', { value: to });
  return event;
}

const column = (name: string) => screen.getByText(name, { selector: 'span' }).closest('[class*="w-72"]') as HTMLElement;
const MOVE_DIALOG = 'Move deal to another stage';

describe('Stage rules while moving a deal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    blocked = { 'stage-won': REASON };
    (api.get as any).mockImplementation(route);
  });

  describe('dragging on the board', () => {
    async function dragToDrop(target: string) {
      show('/deals');
      const card = (await screen.findByText('Acme ERP')).closest('[draggable="true"]') as HTMLElement;
      const dataTransfer = transfer();
      fireEvent.dragStart(card, { dataTransfer });
      // The board asks which stages are ruled out as soon as the drag starts.
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/deals/d1/stage-moves'));
      fireEvent.dragOver(column(target), { dataTransfer });
      return { card, dataTransfer };
    }

    it('says why a stage is ruled out while hovering over it', async () => {
      await dragToDrop('Won');
      expect(await screen.findByRole('alert')).toHaveTextContent(REASON);
    });

    it('lays the reason over the column instead of adding it to the column, so nothing moves', async () => {
      await dragToDrop('Won');
      const alert = await screen.findByRole('alert');
      // Taken out of the layout (so the cards below do not shift) and ignoring the pointer (so it cannot cause drag events).
      expect(alert).toHaveClass('absolute', 'pointer-events-none');
      expect(column('Won')).toHaveClass('relative');
    });

    it('keeps the reason showing while the pointer moves onto something inside the column', async () => {
      const { dataTransfer } = await dragToDrop('Won');
      await screen.findByRole('alert');
      const header = column('Won').querySelector('span') as HTMLElement;
      // Browsers fire a leave on the column whenever the pointer moves onto a child; the pointer has not left.
      fireEvent(column('Won'), leaveTo(column('Won'), header, dataTransfer));
      expect(screen.getByRole('alert')).toHaveTextContent(REASON);
    });

    it('hides the reason when the pointer really leaves the column', async () => {
      const { dataTransfer } = await dragToDrop('Won');
      await screen.findByRole('alert');
      fireEvent(column('Won'), leaveTo(column('Won'), column('Proposal'), dataTransfer));
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    });
    it('says nothing while hovering over a stage that is allowed', async () => {
      await dragToDrop('Proposal');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('refuses a drop on a ruled-out stage straight away: message shown, no comment dialog, no save', async () => {
      const { dataTransfer } = await dragToDrop('Won');
      await screen.findByRole('alert');
      fireEvent.drop(column('Won'), { dataTransfer });
      expect(await screen.findByText(REASON)).toBeInTheDocument();
      expect(screen.queryByText(MOVE_DIALOG)).not.toBeInTheDocument();
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('opens the comment dialog for a drop on an allowed stage', async () => {
      const { dataTransfer } = await dragToDrop('Proposal');
      fireEvent.drop(column('Proposal'), { dataTransfer });
      expect(await screen.findByText(MOVE_DIALOG)).toBeInTheDocument();
    });

    it('opens the comment dialog when no rules apply, such as dropping on Won with the rule removed', async () => {
      blocked = {};
      const { dataTransfer } = await dragToDrop('Won');
      fireEvent.drop(column('Won'), { dataTransfer });
      expect(await screen.findByText(MOVE_DIALOG)).toBeInTheDocument();
    });

    it('still lets the server decide if the check itself cannot be made', async () => {
      (api.get as any).mockImplementation((url: string) =>
        url === '/deals/d1/stage-moves' ? Promise.reject(new Error('offline')) : route(url),
      );
      show('/deals');
      const card = (await screen.findByText('Acme ERP')).closest('[draggable="true"]') as HTMLElement;
      const dataTransfer = transfer();
      fireEvent.dragStart(card, { dataTransfer });
      fireEvent.drop(column('Won'), { dataTransfer });
      expect(await screen.findByText(MOVE_DIALOG)).toBeInTheDocument();
    });
  });

  describe('"Move to" on a board card, for touch screens', () => {
    const moveTo = () => screen.findByLabelText('Move Acme ERP to');

    it('lists the other stages, not the one the deal is in', async () => {
      show('/deals');
      const list = (await moveTo()) as HTMLSelectElement;
      const options = [...list.options].map((o) => o.textContent);
      expect(options).toEqual(['Choose a stage', 'Proposal', 'Won']);
    });

    it('refuses a stage the rules rule out, with the reason, and asks for no comment', async () => {
      show('/deals');
      await userEvent.selectOptions(await moveTo(), 'stage-won');
      expect(await screen.findByText(REASON)).toBeInTheDocument();
      expect(screen.queryByText(MOVE_DIALOG)).not.toBeInTheDocument();
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('asks for the comment for a stage that is allowed, as dropping the card there would', async () => {
      show('/deals');
      await userEvent.selectOptions(await moveTo(), 'stage-proposal');
      expect(await screen.findByText(MOVE_DIALOG)).toBeInTheDocument();
    });

    it('goes back to "Choose a stage" afterwards, so the same stage can be picked again', async () => {
      show('/deals');
      const list = (await moveTo()) as HTMLSelectElement;
      await userEvent.selectOptions(list, 'stage-proposal');
      await screen.findByText(MOVE_DIALOG);
      expect(list.value).toBe('');
    });

    it('does not open the deal when the list is used', async () => {
      show('/deals');
      await userEvent.click(await moveTo());
      expect(screen.getByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();
    });
  });
  describe('clicking a stage on the deal page', () => {
    it('refuses a ruled-out stage with the reason, and does not ask for a comment', async () => {
      show('/deals/d1');
      const won = await screen.findByRole('button', { name: 'Won' });
      await waitFor(() => expect(won).toHaveAttribute('title', REASON));
      await userEvent.click(won);
      expect(await screen.findByText(REASON, { selector: 'div,p,span' })).toBeInTheDocument();
      expect(screen.queryByText(MOVE_DIALOG)).not.toBeInTheDocument();
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('opens the comment dialog for a stage that is allowed', async () => {
      show('/deals/d1');
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/deals/d1/stage-moves'));
      await userEvent.click(await screen.findByRole('button', { name: 'Proposal' }));
      expect(await screen.findByText(MOVE_DIALOG)).toBeInTheDocument();
    });
  });
});
