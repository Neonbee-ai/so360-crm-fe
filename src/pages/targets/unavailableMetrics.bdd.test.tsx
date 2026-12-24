import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import TargetsOverviewPage from './TargetsOverviewPage';
import MyTargetsPage from './MyTargetsPage';
import TeamTargetsPage from './TeamTargetsPage';

const svc = vi.hoisted(() => ({
  setTenantId: vi.fn(),
  setOrgId: vi.fn(),
  setAccessToken: vi.fn(),
  myOverview: vi.fn(),
  listPlans: vi.fn(),
  teamScorecard: vi.fn(),
  overviewFor: vi.fn(),
}));

vi.mock('@so360/design-system', async () => ({ ...(await import('../../test/__mocks__/design-system')) }));
vi.mock('../../services/targetPlanService', () => ({ targetPlanService: svc }));
vi.mock('../../services/crmService', () => ({
  crmService: { getSalesReps: vi.fn().mockResolvedValue([]) },
}));
vi.mock('@so360/shell-context', () => ({
  useShellBridge: () => ({
    currentTenant: { id: 't1' },
    currentOrg: { id: 'o1' },
    accessToken: 'token',
    hasPermission: () => true,
  }),
}));

/** What the API sends for a metric it could not read: everything derived is null. */
const UNREADABLE = {
  actual: null,
  remaining: null,
  attainment: null,
  status: null,
  status_label: null,
  elapsed_fraction: null,
  days_remaining: null,
  projection: null,
};

const metric = (over: Record<string, any> = {}) => ({
  target_line_id: 'l1',
  task_type_id: 'tt1',
  metric_name: 'Revenue',
  unit: 'calls',
  kind: 'SUM',
  dimension_key: null,
  dimension_value: null,
  actual: 5,
  target: 10,
  remaining: 5,
  attainment: 0.5,
  status: 'on_track',
  status_label: 'On track',
  elapsed_fraction: 0.4,
  days_remaining: 10,
  projection: null,
  period_start: '2026-08-01',
  period_end: '2026-08-31',
  ...over,
});

const overviewOf = (m: any) => ({
  person_id: 'p1',
  plans: [{ id: 'pl1', name: 'August plan' }],
  headline: m,
  metrics: [m],
  needs_attention: [],
  trend: null,
});

const ZERO = metric({
  actual: 0,
  remaining: 10,
  attainment: 0,
  status: 'behind',
  status_label: 'Behind',
});

beforeEach(() => vi.clearAllMocks());

describe('Feature: Targets overview with an unreadable metric', () => {
  it('Given every derived field is null / When the page renders / Then it does not crash and shows the headline name', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric(UNREADABLE)));
    render(<TargetsOverviewPage />);
    expect(await screen.findByRole('heading', { name: 'Revenue' })).toBeTruthy();
  });

  it('Given an unreadable headline / When the page renders / Then it shows "—" and an "Unavailable" badge', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric(UNREADABLE)));
    render(<TargetsOverviewPage />);
    // Once in the headline card, once in the "All metrics" list.
    expect(await screen.findAllByText('Unavailable')).toHaveLength(2);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('Given an unreadable headline / When the page renders / Then there is no attainment progress bar', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric(UNREADABLE)));
    render(<TargetsOverviewPage />);
    await screen.findAllByText('Unavailable');
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });

  it('Given a real zero / When the page renders / Then it shows 0, its status, a progress bar and no "Unavailable"', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(ZERO));
    render(<TargetsOverviewPage />);
    await screen.findByRole('heading', { name: 'Revenue' });
    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Behind').length).toBeGreaterThan(0);
    expect(screen.queryByText('Unavailable')).toBeNull();
    expect(screen.queryAllByRole('progressbar').length).toBeGreaterThan(0);
  });

  it('Given elapsed_fraction is null / When the page renders / Then "Period elapsed" is not shown', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric({ elapsed_fraction: null })));
    render(<TargetsOverviewPage />);
    await screen.findByRole('heading', { name: 'Revenue' });
    expect(screen.queryByText(/Period elapsed/)).toBeNull();
  });

  it('Given elapsed_fraction is 0.4 / When the page renders / Then "Period elapsed" shows 40%', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric({ elapsed_fraction: 0.4 })));
    render(<TargetsOverviewPage />);
    expect(await screen.findByText(/Period elapsed · 40%/)).toBeTruthy();
  });

  it('Given elapsed_fraction is exactly 0 / When the page renders / Then "Period elapsed" is shown at 0%', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric({ elapsed_fraction: 0 })));
    render(<TargetsOverviewPage />);
    expect(await screen.findByText(/Period elapsed · 0%/)).toBeTruthy();
  });
});

describe('Feature: My Targets with an unreadable metric', () => {
  it('Given an unreadable metric / When the page renders / Then it shows "—" and "Unavailable" without a crash', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric(UNREADABLE)));
    render(<MyTargetsPage />);
    expect(await screen.findByText('Unavailable')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('Given an unreadable metric / When the page renders / Then there is no attainment progress bar and no "achieved" text', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric(UNREADABLE)));
    render(<MyTargetsPage />);
    await screen.findByText('Unavailable');
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
    expect(screen.queryByText(/% achieved/)).toBeNull();
  });

  it('Given a real zero / When the page renders / Then it shows 0, "0% achieved" and the status, not "Unavailable"', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(ZERO));
    render(<MyTargetsPage />);
    expect(await screen.findByText(/0% achieved/)).toBeTruthy();
    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Behind').length).toBeGreaterThan(0);
    expect(screen.queryByText('Unavailable')).toBeNull();
  });

  it('Given elapsed_fraction is null / When the page renders / Then "Period elapsed" is not shown', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric({ elapsed_fraction: null })));
    render(<MyTargetsPage />);
    await screen.findByText('Revenue');
    expect(screen.queryByText(/Period elapsed/)).toBeNull();
  });

  it('Given elapsed_fraction is 0.4 / When the page renders / Then "Period elapsed" is shown', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric({ elapsed_fraction: 0.4 })));
    render(<MyTargetsPage />);
    expect(await screen.findByText(/Period elapsed/)).toBeTruthy();
  });

  it('Given elapsed_fraction is exactly 0 / When the page renders / Then "Period elapsed" is still shown', async () => {
    svc.myOverview.mockResolvedValue(overviewOf(metric({ elapsed_fraction: 0 })));
    render(<MyTargetsPage />);
    expect(await screen.findByText(/Period elapsed/)).toBeTruthy();
  });
});

describe('Feature: Team Targets with unreadable values', () => {
  const unreadableRow = {
    person_id: 'person-bbb',
    metric_name: 'Revenue',
    target: 100,
    actual: null,
    attainment: null,
    status: null,
    status_label: null,
    projection: null,
  };
  const noTargetRow = {
    person_id: 'person-ccc',
    metric_name: null,
    target: 0,
    actual: null,
    attainment: null,
    status: null,
    status_label: null,
    projection: null,
  };
  const okRow = {
    person_id: 'person-aaa',
    metric_name: 'Revenue',
    target: 100,
    actual: 50,
    attainment: 0.5,
    status: 'on_track',
    status_label: 'On track',
    projection: null,
  };

  const load = (rows: any[], totals: any) => {
    svc.listPlans.mockResolvedValue(
      rows.map((r) => ({ owner_type: 'rep', owner_id: r.person_id })),
    );
    svc.teamScorecard.mockResolvedValue({ rows, totals });
    render(<TeamTargetsPage />);
  };

  it('Given a person whose actual is unreadable / When the table renders / Then their row shows "Unavailable" and does not crash', async () => {
    load([unreadableRow, okRow], { target: 100, actual: 50, attainment: 0.5 });
    const row = await screen.findByTestId('team-row-person-bbb');
    expect(within(row).getAllByText('Unavailable').length).toBeGreaterThan(0);
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0);
  });

  it('Given a person with no target / When the table renders / Then their row shows "—" and not "Unavailable"', async () => {
    load([noTargetRow, okRow], { target: 100, actual: 50, attainment: 0.5 });
    const row = await screen.findByTestId('team-row-person-ccc');
    expect(within(row).queryByText('Unavailable')).toBeNull();
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0);
  });

  it('Given a readable person / When the table renders / Then their row has no "Unavailable"', async () => {
    load([okRow], { target: 100, actual: 50, attainment: 0.5 });
    const row = await screen.findByTestId('team-row-person-aaa');
    expect(within(row).queryByText('Unavailable')).toBeNull();
  });

  it('Given an unreadable team total / When the page renders / Then the total shows as unavailable, not "0 of 0"', async () => {
    load([unreadableRow], { target: 0, actual: null, attainment: null });
    expect(await screen.findByText(/Team total/)).toBeTruthy();
    const total = screen.getByText(/Team total/);
    expect(within(total).getByText('Unavailable')).toBeTruthy();
    expect(screen.queryByText(/0 of 0/)).toBeNull();
  });

  it('Given a real total of 0 / When the page renders / Then it shows the total with a progress bar, not unavailable', async () => {
    load([okRow], { target: 100, actual: 0, attainment: 0 });
    expect(await screen.findByText(/0 of .*100/)).toBeTruthy();
    expect(screen.queryByText(/Team total/)).toBeNull();
  });
});
