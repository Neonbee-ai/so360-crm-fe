import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import CompensationPage from './CompensationPage';

const plans = vi.hoisted(() => ({
  setTenantId: vi.fn(),
  setOrgId: vi.fn(),
  setAccessToken: vi.fn(),
  listIncentiveRules: vi.fn(),
  calculateIncentives: vi.fn(),
  createIncentiveRule: vi.fn(),
}));

vi.mock('@so360/design-system', async () => ({
  ...(await import('../../test/__mocks__/design-system')),
  // One button that picks a person, so the Calculate button can be enabled.
  PeopleSelector: ({ onChange }: any) => (
    <button type="button" onClick={() => onChange('person-1')}>Pick person</button>
  ),
}));
vi.mock('../../services/targetPlanService', () => ({ targetPlanService: plans }));
vi.mock('../../services/salesTargetService', () => ({
  salesTargetService: {
    setTenantId: vi.fn(),
    setOrgId: vi.fn(),
    setAccessToken: vi.fn(),
    listTaskTypes: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('../../services/crmService', () => ({ crmService: { getSalesReps: vi.fn().mockResolvedValue([]) } }));
vi.mock('@so360/shell-context', () => ({
  useShellBridge: () => ({
    currentTenant: { id: 't1' },
    currentOrg: { id: 'o1' },
    accessToken: 'token',
    hasPermission: () => true,
  }),
}));

/** `YYYY-MM-DD` from LOCAL calendar parts, so the expectations hold in any time zone the tests run in. */
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dates = () => ({
  from: (document.querySelector('input[name="comp_from"]') as HTMLInputElement).value,
  to: (document.querySelector('input[name="comp_to"]') as HTMLInputElement).value,
});
/** Only `Date` is faked, so waitFor and promises keep running on real timers. */
const today = (y: number, m: number, d: number, h = 12, min = 0) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(y, m - 1, d, h, min, 0));
};

beforeEach(() => {
  vi.clearAllMocks();
  plans.listIncentiveRules.mockResolvedValue([]);
  plans.calculateIncentives.mockResolvedValue({ components: [], total_amount: 0, advisory_notice: 'Advisory' });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Feature: Compensation default period', () => {
  it('Given today is 15 Aug 2026 / When the page opens / Then From is 1 Aug and To is 31 Aug', async () => {
    today(2026, 8, 15);
    render(<CompensationPage />);
    await waitFor(() => expect(dates()).toEqual({ from: ymd(2026, 8, 1), to: ymd(2026, 8, 31) }));
  });

  it('Given it is 00:30 local on 1 Aug 2026 / When the page opens / Then From is still 1 Aug, not the 31st of July', async () => {
    today(2026, 8, 1, 0, 30);
    render(<CompensationPage />);
    await waitFor(() => expect(dates().from).toBe(ymd(2026, 8, 1)));
  });

  it('Given it is 23:30 local on 31 Aug 2026 / When the page opens / Then To is still 31 Aug, not 1 Sep', async () => {
    today(2026, 8, 31, 23, 30);
    render(<CompensationPage />);
    await waitFor(() => expect(dates().to).toBe(ymd(2026, 8, 31)));
  });

  it('Given a 30-day month (September 2026) / When the page opens / Then To is 30 Sep', async () => {
    today(2026, 9, 10);
    render(<CompensationPage />);
    await waitFor(() => expect(dates()).toEqual({ from: ymd(2026, 9, 1), to: ymd(2026, 9, 30) }));
  });

  it('Given February 2026 (28 days) / When the page opens / Then To is 28 Feb', async () => {
    today(2026, 2, 10);
    render(<CompensationPage />);
    await waitFor(() => expect(dates()).toEqual({ from: ymd(2026, 2, 1), to: ymd(2026, 2, 28) }));
  });

  it('Given February 2028 (leap year) / When the page opens / Then To is 29 Feb', async () => {
    today(2028, 2, 10);
    render(<CompensationPage />);
    await waitFor(() => expect(dates().to).toBe(ymd(2028, 2, 29)));
  });

  it('Given December / When the page opens / Then the period ends on 31 Dec of the same year', async () => {
    today(2026, 12, 24);
    render(<CompensationPage />);
    await waitFor(() => expect(dates()).toEqual({ from: ymd(2026, 12, 1), to: ymd(2026, 12, 31) }));
  });

  it('Given a person is picked / When Calculate is pressed / Then the calculation is asked for that person and the default month', async () => {
    today(2026, 8, 15);
    render(<CompensationPage />);
    await waitFor(() => expect(dates().from).toBe(ymd(2026, 8, 1)));
    fireEvent.click(screen.getByText('Pick person'));
    fireEvent.click(screen.getByRole('button', { name: 'Calculate' }));
    await waitFor(() => expect(plans.calculateIncentives).toHaveBeenCalledWith('person-1', ymd(2026, 8, 1), ymd(2026, 8, 31)));
  });
});

describe('Feature: Compensation retry', () => {
  const calculateAndFail = async (message = 'Calculation failed') => {
    today(2026, 8, 15);
    plans.calculateIncentives.mockRejectedValueOnce(new Error(message));
    render(<CompensationPage />);
    await waitFor(() => expect(dates().from).toBe(ymd(2026, 8, 1)));
    fireEvent.click(screen.getByText('Pick person'));
    fireEvent.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByText(message);
  };

  it('Given the calculation failed / When Try again is pressed / Then the calculation runs again with the same person and dates', async () => {
    await calculateAndFail();
    fireEvent.click(screen.getByText('Try again'));
    await waitFor(() => expect(plans.calculateIncentives).toHaveBeenCalledTimes(2));
    expect(plans.calculateIncentives).toHaveBeenLastCalledWith('person-1', ymd(2026, 8, 1), ymd(2026, 8, 31));
  });

  it('Given the calculation failed / When Try again is pressed / Then the rules are not reloaded instead', async () => {
    await calculateAndFail();
    expect(plans.listIncentiveRules).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Try again'));
    await waitFor(() => expect(plans.calculateIncentives).toHaveBeenCalledTimes(2));
    expect(plans.listIncentiveRules).toHaveBeenCalledTimes(1);
  });

  it('Given the retry succeeds / When the calculation returns / Then the summary shows and the error is gone', async () => {
    await calculateAndFail();
    fireEvent.click(screen.getByText('Try again'));
    expect(await screen.findByText('Incentive summary')).toBeTruthy();
    expect(screen.queryByText('Calculation failed')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('Given the retry fails too / When it returns / Then the error stays with Try again still re-running the calculation', async () => {
    await calculateAndFail();
    plans.calculateIncentives.mockRejectedValueOnce(new Error('Still failing'));
    fireEvent.click(screen.getByText('Try again'));
    await screen.findByText('Still failing');
    fireEvent.click(screen.getByText('Try again'));
    await waitFor(() => expect(plans.calculateIncentives).toHaveBeenCalledTimes(3));
    expect(plans.listIncentiveRules).toHaveBeenCalledTimes(1);
  });

  it('Given the rules failed to load / When Try again is pressed / Then the rules are loaded again and no calculation is run', async () => {
    today(2026, 8, 15);
    plans.listIncentiveRules.mockRejectedValueOnce(new Error('Rules failed'));
    render(<CompensationPage />);
    await screen.findByText('Rules failed');
    fireEvent.click(screen.getByText('Try again'));
    await waitFor(() => expect(plans.listIncentiveRules).toHaveBeenCalledTimes(2));
    expect(plans.calculateIncentives).not.toHaveBeenCalled();
  });

  it('Given a failed calculation then a successful retry / When it returns / Then the rules are not reloaded', async () => {
    await calculateAndFail();
    plans.calculateIncentives.mockResolvedValue({ components: [], total_amount: 0, advisory_notice: 'Advisory' });
    fireEvent.click(screen.getByText('Try again'));
    await screen.findByText('Incentive summary');
    expect(plans.calculateIncentives).toHaveBeenCalledTimes(2);
    expect(plans.listIncentiveRules).toHaveBeenCalledTimes(1);
  });
});
