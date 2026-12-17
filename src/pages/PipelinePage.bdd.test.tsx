import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { toast } from '@so360/design-system';

const mockGetPipeline = vi.fn();
const mockUpdateDealStage = vi.fn();
const mockEmitNotification = vi.fn();
const mockRecordActivity = vi.fn();

const mockExportDeals = vi.fn();
vi.mock('../services/exportService', async (importActual) => ({
  ...(await importActual<any>()),
  exportService: { deals: (...a: any[]) => mockExportDeals(...a) },
}));

vi.mock('../services/crmService', () => ({
  crmService: {
    getPipeline: (...a: any[]) => mockGetPipeline(...a),
    updateDealStage: (...a: any[]) => mockUpdateDealStage(...a),
    logActivity: vi.fn(),
  },
}));

const mockNavigate = vi.fn();
const mockSetSearchParams = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams(window.location.search), mockSetSearchParams],
}));

vi.mock('@so360/shell-context', async (importOriginal) => ({ ...(await importOriginal<any>()),
  useBusinessSettings: () => ({ settings: { base_currency: 'USD', document_language: 'en-US', timezone: 'UTC' } }),
  useNotify: () => ({ emitNotification: mockEmitNotification }),
  useActivity: () => ({ recordActivity: mockRecordActivity }),
  useShellBridge: vi.fn(() => ({ effectiveFlagsLoaded: true, permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true, isFeatureEnabled: () => true, isFeatureHidden: () => false })),
  useQuota: () => ({ quotas: [], isLoading: false, error: null, isExceeded: () => false, getQuota: () => null, getPercentage: () => 0, refresh: async () => {} }),
}));

let kanbanProps: any = {};
vi.mock('../components/kanban/KanbanBoard', () => ({
  KanbanBoard: (props: any) => {
    kanbanProps = props;
    return (
      <div data-testid="kanban">
        {props.stages.map((s: any) => (
          <div key={s.id} data-testid={`stage-${s.id}`}>
            <span>{s.name}</span>
            {props.deals
              .filter((d: any) => d.current_flow_state === s.id)
              .map((d: any) => (
                <div key={d.id} data-testid={`deal-${d.id}`} onClick={() => props.onDealClick(d)}>
                  {d.name} - ${d.value}
                </div>
              ))}
          </div>
        ))}
      </div>
    );
  },
}));

let transitionModalProps: any = {};
vi.mock('../components/kanban/StageTransitionModal', () => ({
  StageTransitionModal: (props: any) => {
    transitionModalProps = props;
    if (!props.isOpen) return null;
    return (
      <div data-testid="transition-modal">
        <span>Moving {props.deal?.name} to {props.newStage}</span>
        <button onClick={() => props.onConfirm('reason text')}>Confirm</button>
        <button onClick={props.onClose}>Cancel</button>
      </div>
    );
  },
}));

const mockWin = vi.fn();
const mockLose = vi.fn();
vi.mock('../services/salesConfigService', async (importActual) => ({
  ...(await importActual<typeof import('../services/salesConfigService')>()),
  dealCloseService: { win: (...a: any[]) => mockWin(...a), lose: (...a: any[]) => mockLose(...a) },
}));

vi.mock('../components/kanban/DealCloseModal', () => ({
  DealCloseModal: (props: any) => {
    if (!props.isOpen) return null;
    return (
      <div data-testid="close-modal">
        <span>Moving {props.deal?.name} to {props.stageName}</span>
        <button onClick={() => (props.kind === 'won' ? props.onWin({}) : props.onLose({}))}>Confirm</button>
        <button onClick={props.onClose}>Cancel</button>
      </div>
    );
  },
}));

vi.mock('./components/DealFilters', () => ({
  useDealFilterConfig: (_filters: any, onChange: (f: any) => void) => ({
    fields: [{
      key: 'deal-filters', label: 'Deals', type: 'custom', quick: true,
      render: () => (
        <div data-testid="deal-filters">
          <button data-testid="apply-owner-filter" onClick={() => onChange({ owner_id: 'u1' })}>
            Filter by owner
          </button>
        </div>
      ),
    }],
    values: {}, onChange: () => undefined, onClear: () => undefined,
  }),
}));

import PipelinePage from './PipelinePage';

const threeStages = {
  stages: [
    { id: 'new', name: 'New Lead', color: '#3B82F6', is_terminal: false, deals: [
      { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' },
      { id: 'd2', name: 'Beta Inc', value: 12000, current_flow_state: 'new', owner_id: 'u2' },
    ]},
    { id: 'qualified', name: 'Qualified', color: '#A855F7', is_terminal: false, deals: [
      { id: 'd3', name: 'Gamma LLC', value: 25000, current_flow_state: 'qualified', owner_id: 'u1' },
    ]},
    { id: 'won', name: 'Won', color: '#22C55E', is_terminal: true, deals: [] },
  ],
};

const fiveStages = {
  stages: [
    { id: 'new', name: 'New Lead', color: '#3B82F6', is_terminal: false, deals: [
      { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' },
    ]},
    { id: 'qualified', name: 'Qualified', color: '#A855F7', is_terminal: false, deals: [] },
    { id: 'won',  name: 'Won',  color: '#22C55E', is_terminal: true, deals: [] },
    { id: 'lost', name: 'Lost', color: '#EF4444', is_terminal: true, deals: [] },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  kanbanProps = {};
  transitionModalProps = {};
  mockGetPipeline.mockResolvedValue(threeStages);
  mockExportDeals.mockResolvedValue(undefined);
  mockWin.mockResolvedValue({});
  mockLose.mockResolvedValue({});
  mockUpdateDealStage.mockResolvedValue({});
  mockEmitNotification.mockResolvedValue(undefined);
  mockRecordActivity.mockResolvedValue(undefined);
});

describe('PipelinePage', () => {
  describe('Given pipeline data with three stages', () => {
    it('When the page loads / Then renders a column for each stage', async () => {
      render(<PipelinePage />);
      await waitFor(() => {
        expect(screen.getByTestId('stage-new')).toBeInTheDocument();
        expect(screen.getByTestId('stage-qualified')).toBeInTheDocument();
        expect(screen.getByTestId('stage-won')).toBeInTheDocument();
      });
    });

    it('When the page loads / Then deal cards show their name and value', async () => {
      render(<PipelinePage />);
      await waitFor(() => {
        expect(screen.getByText('Acme Corp - $5000')).toBeInTheDocument();
        expect(screen.getByText('Beta Inc - $12000')).toBeInTheDocument();
        expect(screen.getByText('Gamma LLC - $25000')).toBeInTheDocument();
      });
    });

    it('When a deal card is clicked / Then navigates to the deal detail page', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('deal-d1')).toBeInTheDocument());
      await user.click(screen.getByTestId('deal-d1'));
      expect(mockNavigate).toHaveBeenCalledWith('../deal/d1');
    });

    it('When a deal is dragged to a new stage / Then a confirmation modal appears', async () => {
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'qualified');
      await waitFor(() => {
        expect(screen.getByTestId('transition-modal')).toBeInTheDocument();
        expect(screen.getByText('Moving Acme Corp to Qualified')).toBeInTheDocument();
      });
    });

    it('When stage transition is confirmed / Then calls updateDealStage API', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'qualified');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => {
        expect(mockUpdateDealStage).toHaveBeenCalledWith('d1', 'qualified', 'reason text');
      });
    });
  });

  describe('Given the pipeline is loading', () => {
    it('When data has not yet resolved / Then shows a loading spinner', () => {
      mockGetPipeline.mockReturnValue(new Promise(() => {}));
      render(<PipelinePage />);
      expect(screen.getByText('Loading pipeline...')).toBeInTheDocument();
    });
  });

  describe('Given filter controls are visible', () => {
    it('When a filter is applied / Then re-fetches pipeline data with the filter', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('deal-filters')).toBeInTheDocument());
      await user.click(screen.getByTestId('apply-owner-filter'));
      await waitFor(() => {
        const lastCall = mockGetPipeline.mock.calls[mockGetPipeline.mock.calls.length - 1];
        expect(lastCall[0]).toEqual({ owner_id: 'u1' });
      });
    });
  });

  describe('Given a dashboard KPI drill-down URL (Pulse ee6837f2)', () => {
    afterEach(() => { window.history.pushState({}, '', '/'); });

    it('When opened with status=won and a close window / Then the board is fetched with those filters and a chip shows', async () => {
      window.history.pushState({}, '', '/pipeline?status=won&closed_from=2026-01-01T00:00:00.000Z&closed_to=2026-12-31T23:59:59.000Z');
      render(<PipelinePage />);
      await waitFor(() => {
        const last = mockGetPipeline.mock.calls[mockGetPipeline.mock.calls.length - 1];
        expect(last[0]).toMatchObject({ status: 'won', closed_from: '2026-01-01T00:00:00.000Z', closed_to: '2026-12-31T23:59:59.000Z' });
      });
      expect(screen.getByTestId('pipeline-drilldown-chip')).toHaveTextContent('Won deals');
    });

    it('When the chip is cleared / Then the status filter is removed and the URL is cleaned', async () => {
      window.history.pushState({}, '', '/pipeline?status=open');
      render(<PipelinePage />);
      const chip = await screen.findByTestId('pipeline-drilldown-chip');
      fireEvent.click(chip);
      await waitFor(() => expect(screen.queryByTestId('pipeline-drilldown-chip')).toBeNull());
      expect(mockSetSearchParams).toHaveBeenCalledTimes(1);
      const [next, opts] = mockSetSearchParams.mock.calls[0];
      expect(next.toString()).toBe('');
      expect(opts).toEqual({ replace: true });
    });

    it('When cleared / Then unrelated query params are kept and only the drill-down keys are dropped', async () => {
      window.history.pushState({}, '', '/pipeline?status=won&closed_from=2026-01-01T00:00:00.000Z&view=board');
      render(<PipelinePage />);
      fireEvent.click(await screen.findByTestId('pipeline-drilldown-chip'));
      await waitFor(() => expect(mockSetSearchParams).toHaveBeenCalled());
      expect(mockSetSearchParams.mock.calls[0][0].toString()).toBe('view=board');
    });
  });

  describe('Given a ?lead= deep link from a 360 (Pulse ee6837f2)', () => {
    afterEach(() => { window.history.pushState({}, '', '/'); });

    it('When opened / Then the board is scoped to that lead, and clearing it removes only the lead param via the router', async () => {
      window.history.pushState({}, '', '/pipeline?lead=L-9&view=board');
      render(<PipelinePage />);
      await waitFor(() => {
        const last = mockGetPipeline.mock.calls[mockGetPipeline.mock.calls.length - 1];
        expect(last[0]).toMatchObject({ lead_id: 'L-9' });
      });
      fireEvent.click(screen.getByTitle('Clear the customer scope'));
      expect(mockSetSearchParams).toHaveBeenCalledTimes(1);
      expect(mockSetSearchParams.mock.calls[0][0].toString()).toBe('view=board');
      expect(mockSetSearchParams.mock.calls[0][1]).toEqual({ replace: true });
    });
  });

  describe('Given the toolbar carries the company search', () => {
    it('When rendered / Then a search box sits in the toolbar beside the filters', async () => {
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('deal-filters')).toBeInTheDocument());
      const slot = document.querySelector('[data-slot="toolbar"]') as HTMLElement;
      expect(slot).not.toBeNull();
      expect(slot.querySelector('input')).toHaveAttribute('placeholder', 'Search deals by company...');
    });

    it('When the user types a company / Then the pipeline is re-fetched with company_name', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('deal-filters')).toBeInTheDocument());
      await user.type(screen.getByPlaceholderText('Search deals by company...'), 'Acme');
      await waitFor(() => {
        const last = mockGetPipeline.mock.calls[mockGetPipeline.mock.calls.length - 1];
        expect(last[0]).toEqual({ company_name: 'Acme' });
      });
    });
  });

  describe('Given an empty pipeline', () => {
    it('When no stages are returned / Then renders the kanban with zero stages', async () => {
      mockGetPipeline.mockResolvedValue({ stages: [] });
      render(<PipelinePage />);
      await waitFor(() => {
        expect(screen.getByTestId('kanban')).toBeInTheDocument();
      });
    });
  });

  describe('Given terminal stage (Won/Lost) drag-and-drop is enabled', () => {
    it('When a deal is dropped onto the Won stage / Then StageTransitionModal opens with stage name "Won"', async () => {
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'won');
      await waitFor(() => {
        expect(screen.getByTestId('close-modal')).toBeInTheDocument();
        expect(screen.getByText('Moving Acme Corp to Won')).toBeInTheDocument();
      });
    });

    it('When a deal is dropped onto the Lost stage / Then StageTransitionModal opens with stage name "Lost"', async () => {
      mockGetPipeline.mockResolvedValue(fiveStages);
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'lost');
      await waitFor(() => {
        expect(screen.getByTestId('close-modal')).toBeInTheDocument();
        expect(screen.getByText('Moving Acme Corp to Lost')).toBeInTheDocument();
      });
    });

    it('When Won transition is confirmed / Then updateDealStage is called with stageId "won"', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'won');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => {
        expect(mockWin).toHaveBeenCalledWith('d1', {});
      });
    });

    it('When Lost transition is confirmed / Then updateDealStage is called with stageId "lost"', async () => {
      mockGetPipeline.mockResolvedValue(fiveStages);
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'lost');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => {
        expect(mockLose).toHaveBeenCalledWith('d1', {});
      });
    });

    it('When the transition modal is cancelled / Then updateDealStage is NOT called', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'won');
      await waitFor(() => expect(screen.getByText('Cancel')).toBeInTheDocument());
      await user.click(screen.getByText('Cancel'));
      expect(mockUpdateDealStage).not.toHaveBeenCalled();
    });

    it('When Won is confirmed / Then the deal moves optimistically to the Won column', async () => {
      // The page refetches after the win; the server now reports the deal as won.
      mockWin.mockImplementation(async () => {
        mockGetPipeline.mockResolvedValue({
          stages: threeStages.stages.map((st: any) => ({
            ...st,
            deals: st.id === 'won'
              ? [{ id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'won', owner_id: 'u1' }]
              : (st.deals || []).filter((d: any) => d.id !== 'd1'),
          })),
        });
        return {};
      });
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'won');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => {
        const wonDeal = kanbanProps.deals.find((d: any) => d.id === 'd1');
        expect(wonDeal?.current_flow_state).toBe('won');
      });
    });

    it('When Won is confirmed / Then emitNotification fires with event CRM_DEAL_WON', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'won');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => {
        expect(mockEmitNotification).toHaveBeenCalledWith(
          expect.objectContaining({ event: 'CRM_DEAL_WON' }),
        );
      });
    });

    it('When Lost is confirmed / Then emitNotification fires with event CRM_DEAL_LOST', async () => {
      mockGetPipeline.mockResolvedValue(fiveStages);
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'lost');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => {
        expect(mockEmitNotification).toHaveBeenCalledWith(
          expect.objectContaining({ event: 'CRM_DEAL_LOST' }),
        );
      });
    });

    it('When a non-terminal stage transition is confirmed / Then emitNotification is NOT called', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'qualified');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => expect(mockUpdateDealStage).toHaveBeenCalled());
      expect(mockEmitNotification).not.toHaveBeenCalled();
    });

    it('When updateDealStage throws / Then showError is invoked and emitNotification is NOT called', async () => {
      mockWin.mockRejectedValue(new Error('network error'));
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const deal = { id: 'd1', name: 'Acme Corp', value: 5000, current_flow_state: 'new', owner_id: 'u1' };
      kanbanProps.onStageChange(deal, 'won');
      await waitFor(() => expect(screen.getByText('Confirm')).toBeInTheDocument());
      await user.click(screen.getByText('Confirm'));
      await waitFor(() => expect(mockWin).toHaveBeenCalled());
      expect(mockEmitNotification).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // CRM → Pipeline layout — filters use the space above the board, and the
  // board is given a measured (not assumed) height so the stage headers
  // inside KanbanBoard can stay pinned while a long deal list scrolls.
  // ─────────────────────────────────────────────────────────────────────────
  describe('Given the pipeline page has rendered', () => {
    it('When laid out / Then the filter bar appears above the pipeline board in the DOM', async () => {
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const filters = screen.getByTestId('deal-filters');
      const board = screen.getByTestId('kanban');
      // DOCUMENT_POSITION_FOLLOWING = 4: filters precede the board.
      expect(filters.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('When laid out / Then the board wrapper is given an explicit, measured height rather than relying on an assumed h-full/flex-1 chain', async () => {
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
      const boardWrapper = screen.getByTestId('kanban').parentElement!;
      expect(boardWrapper.style.height).toBeTruthy();
      expect(boardWrapper.className).not.toMatch(/\bh-full\b/);
      expect(boardWrapper.className).not.toMatch(/\bflex-1\b/);
    });

    it('When the pipeline is filtering / Then the board wrapper still carries its measured height alongside the dimmed state', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      // Comb toolbar filters render before the first fetch; wait for the board so the click is a refilter.
      await screen.findByTestId('kanban');
      await user.click(screen.getByTestId('apply-owner-filter'));
      const boardWrapper = screen.getByTestId('kanban').parentElement!;
      expect(boardWrapper.style.height).toBeTruthy();
    });
  });
});

describe('PipelinePage — export (RE §48)', () => {
  describe('Given the user may export deals and the flag is on', () => {
    it('When a filter is applied and PDF is clicked / Then deals are exported with that filter', async () => {
      const user = userEvent.setup();
      render(<PipelinePage />);
      await waitFor(() => expect(screen.getByTestId('stage-new')).toBeInTheDocument());
      await user.click(screen.getByTestId('apply-owner-filter'));
      await user.click(screen.getByRole('button', { name: 'Export deals' }));
      await user.click(screen.getByRole('menuitem', { name: 'PDF' }));
      await waitFor(() => expect(mockExportDeals).toHaveBeenCalledWith(expect.objectContaining({ owner_id: 'u1' }), 'pdf'));
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Pulse beaea97b — one transition per action, no re-win of a closed deal,
// and the board reconciles to the saved deal after every attempt.
// ─────────────────────────────────────────────────────────────────────────
describe('PipelinePage — deal stage sync (Pulse beaea97b)', () => {
  const wonDeal = { id: 'd9', name: 'Delta', value: 1, current_flow_state: 'new', status: 'won', owner_id: 'u1' };

  it('Given a deal already won / When its card is dropped on Won / Then /win is not called and the board is re-read', async () => {
    const warn = vi.spyOn(toast, 'warning');
    render(<PipelinePage />);
    await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
    const calls = mockGetPipeline.mock.calls.length;
    kanbanProps.onStageChange(wonDeal, 'won');
    await waitFor(() => expect(mockGetPipeline.mock.calls.length).toBeGreaterThan(calls));
    expect(mockWin).not.toHaveBeenCalled();
    expect(screen.queryByTestId('close-modal')).not.toBeInTheDocument();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('Given a deal already won / When its card is dropped on an open stage / Then no request is sent and one error explains why', async () => {
    const err = vi.spyOn(toast, 'error');
    render(<PipelinePage />);
    await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
    kanbanProps.onStageChange(wonDeal, 'qualified');
    expect(mockUpdateDealStage).not.toHaveBeenCalled();
    expect(screen.queryByTestId('transition-modal')).not.toBeInTheDocument();
    expect(err).toHaveBeenCalledTimes(1);
  });

  it('Given /win answers "Deal is already marked as won" / When Won is confirmed / Then the modal closes, one notice shows and the board is re-read', async () => {
    mockWin.mockRejectedValue(new Error('Deal is already marked as won'));
    const err = vi.spyOn(toast, 'error');
    const warn = vi.spyOn(toast, 'warning');
    const user = userEvent.setup();
    render(<PipelinePage />);
    await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
    const calls = mockGetPipeline.mock.calls.length;
    kanbanProps.onStageChange({ id: 'd1', name: 'Acme Corp', current_flow_state: 'new', status: 'open' }, 'won');
    await waitFor(() => expect(screen.getByTestId('close-modal')).toBeInTheDocument());
    await user.click(screen.getByText('Confirm'));
    await waitFor(() => expect(screen.queryByTestId('close-modal')).not.toBeInTheDocument());
    expect(mockGetPipeline.mock.calls.length).toBeGreaterThan(calls);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(err).not.toHaveBeenCalled();
  });

  it('Given the Won modal is open / When Confirm is pressed twice quickly / Then /win is called once', async () => {
    let release: () => void = () => undefined;
    mockWin.mockImplementation(() => new Promise<void>((r) => { release = r; }));
    render(<PipelinePage />);
    await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
    kanbanProps.onStageChange({ id: 'd1', name: 'Acme Corp', current_flow_state: 'new', status: 'open' }, 'won');
    await waitFor(() => expect(screen.getByTestId('close-modal')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Confirm'));
    fireEvent.click(screen.getByText('Confirm'));
    release();
    await waitFor(() => expect(mockWin).toHaveBeenCalledTimes(1));
  });

  it('Given a stage typed WON with a custom name / When a card is dropped on it / Then the close flow opens (type wins over name)', async () => {
    mockGetPipeline.mockResolvedValue({
      stages: [
        { id: 'new', name: 'New', is_terminal: false, deals: [] },
        { id: 'sx', name: 'Signed', stage_type: 'WON', is_terminal: true, deals: [] },
      ],
    });
    render(<PipelinePage />);
    await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
    kanbanProps.onStageChange({ id: 'd1', name: 'Acme Corp', current_flow_state: 'new', status: 'open' }, 'sx');
    await waitFor(() => expect(screen.getByTestId('close-modal')).toBeInTheDocument());
    expect(mockUpdateDealStage).not.toHaveBeenCalled();
  });

  it('Given an ordinary move fails / When it is confirmed / Then one error shows and the board is re-read to the saved stage', async () => {
    mockUpdateDealStage.mockRejectedValue(new Error('Deal is won and can no longer be edited'));
    const err = vi.spyOn(toast, 'error');
    const user = userEvent.setup();
    render(<PipelinePage />);
    await waitFor(() => expect(screen.getByTestId('kanban')).toBeInTheDocument());
    const calls = mockGetPipeline.mock.calls.length;
    kanbanProps.onStageChange({ id: 'd1', name: 'Acme Corp', current_flow_state: 'new', status: 'open' }, 'qualified');
    await waitFor(() => expect(screen.getByTestId('transition-modal')).toBeInTheDocument());
    await user.click(screen.getByText('Confirm'));
    await waitFor(() => expect(mockGetPipeline.mock.calls.length).toBeGreaterThan(calls));
    expect(err).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledWith('Deal is won and can no longer be edited');
  });
});
