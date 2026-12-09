import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const mockGetPipeline = vi.fn();
const flags = vi.hoisted(() => ({ on: true }));

vi.mock('../services/crmService', () => ({
  crmService: { getPipeline: (...a: any[]) => mockGetPipeline(...a), updateDealStage: vi.fn(), logActivity: vi.fn() },
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(window.location.search), vi.fn()],
}));
vi.mock('@so360/shell-context', async (importOriginal) => ({ ...(await importOriginal<any>()),
  useBusinessSettings: () => ({ settings: { base_currency: 'USD', document_language: 'en-US', timezone: 'UTC' } }),
  useNotify: () => ({ emitNotification: vi.fn() }),
  useActivity: () => ({ recordActivity: vi.fn() }),
  useShellBridge: () => ({
    effectiveFlagsLoaded: true, permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true,
    isFeatureEnabled: (k: string) => (k === 'submodule:crm:kpi_drilldown_basis' ? flags.on : true), isFeatureHidden: () => false,
  }),
  useQuota: () => ({ quotas: [], isLoading: false, error: null, isExceeded: () => false, getQuota: () => null, getPercentage: () => 0, refresh: async () => {} }),
}));
let kanbanProps: any = {};
vi.mock('../components/kanban/KanbanBoard', () => ({
  KanbanBoard: (props: any) => { kanbanProps = props; return <div data-testid="kanban" />; },
}));
vi.mock('../components/kanban/StageTransitionModal', () => ({ StageTransitionModal: () => null }));
vi.mock('./components/DealFilters', () => ({
  useDealFilterConfig: () => ({ fields: [], values: {}, onChange: () => undefined, onClear: () => undefined }),
}));

import PipelinePage from './PipelinePage';

const board = {
  stages: [
    { id: 'new', name: 'New', is_terminal: false, stage_type: 'OPEN', probability: 50, deals: [
      { id: 'd1', name: 'A', value: 1000, status: 'open', current_flow_state: 'new' },
      { id: 'd4', name: 'D', value: 400, status: 'lost', current_flow_state: 'new' },
    ] },
    { id: 'won', name: 'Won', is_terminal: true, stage_type: 'WON', deals: [
      { id: 'd2', name: 'B', value: 3000, status: 'won', current_flow_state: 'won' },
    ] },
  ],
};

beforeEach(() => { vi.clearAllMocks(); flags.on = true; localStorage.clear(); mockGetPipeline.mockResolvedValue(board); });
afterEach(() => { window.history.pushState({}, '', '/'); });

describe('Given the Pipeline board opened from a dashboard KPI card (Pulse ee6837f2)', () => {
  it('When opened from Win Rate / Then the banner shows numerator, denominator and rate', async () => {
    window.history.pushState({}, '', '/pipeline?status=closed&kpi=winRate');
    render(<PipelinePage />);
    const banner = await screen.findByTestId('pipeline-kpi-basis');
    expect(banner).toHaveTextContent('How Win Rate is calculated');
    expect(banner).toHaveTextContent('1 won ÷ 2 closed (1 won + 1 lost) = 50.0%.');
  });

  it('When opened from Pipeline Value / Then stage probability reaches the board and the weighted value is explained', async () => {
    window.history.pushState({}, '', '/pipeline?status=open&kpi=pipeline');
    render(<PipelinePage />);
    const banner = await screen.findByTestId('pipeline-kpi-basis');
    expect(banner).toHaveTextContent('Sum of 1 open deal (Won and Lost excluded)');
    expect(banner).toHaveTextContent('Weighted by stage probability');
    expect(kanbanProps.showProbability).toBe(true);
    expect(kanbanProps.stages[0].probability).toBe(50);
  });

  it('When the flag is off / Then there is no banner and no probability badge', async () => {
    flags.on = false;
    window.history.pushState({}, '', '/pipeline?status=won&kpi=revenue');
    render(<PipelinePage />);
    await waitFor(() => expect(mockGetPipeline).toHaveBeenCalled());
    await screen.findByTestId('kanban');
    expect(screen.queryByTestId('pipeline-kpi-basis')).toBeNull();
    expect(kanbanProps.showProbability).toBe(false);
  });

  it('When the board is opened without a KPI / Then there is no banner', async () => {
    window.history.pushState({}, '', '/pipeline?status=won');
    render(<PipelinePage />);
    await screen.findByTestId('kanban');
    expect(screen.queryByTestId('pipeline-kpi-basis')).toBeNull();
  });
});
