import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';

const mockGetDashboardStats = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../services/crmService', () => ({
  crmService: {
    getDashboardStats: (...args: any[]) => mockGetDashboardStats(...args),
    getCommerceKPIs: vi.fn(),
  },
}));
vi.mock('react-router-dom', () => ({
  Link: ({ children, to, ...props }: any) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => mockNavigate,
}));
const BASE_BRIDGE = { effectiveFlagsLoaded: true, isFeatureEnabled: () => false, isFeatureHidden: () => false };
const bridge = vi.hoisted(() => ({ value: null as any }));
vi.mock('@so360/shell-context', () => ({
  useShellBridge: () => bridge.value ?? { effectiveFlagsLoaded: true, isFeatureEnabled: () => false, isFeatureHidden: () => false },
  useBusinessSettings: () => ({ settings: { base_currency: 'USD', document_language: 'en-US' } }),
  useShell: () => ({ isModuleEnabled: () => false, isFeatureHidden: () => false }),
  useActivity: () => ({ recordActivity: async () => {} }),
  useQuota: () => ({ quotas: [], isLoading: false, error: null, isExceeded: () => false, getQuota: () => null, getPercentage: () => 0, refresh: async () => {} }),
}));

import DashboardPage from './DashboardPage';

const RANGE = { start: '2026-01-01T00:00:00.000Z', end: '2026-12-31T23:59:59.000Z' };
const data = (range?: typeof RANGE) => ({
  financials: { totalRevenue: 50000, pipelineValue: 100000, avgDealSize: 25000, winRate: 65.5 },
  counts: { leads: 10, deals: 5, tasks: 3, reminders: 1 },
  teamStats: [], monthlyRevenue: Array(12).fill(0),
  chartLabels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
  reminders: [],
  ...(range ? { range } : {}),
});

beforeEach(() => { vi.clearAllMocks(); bridge.value = null; mockGetDashboardStats.mockResolvedValue(data(RANGE)); });

describe('Given the Executive Overview KPI cards (Pulse ee6837f2)', () => {
  it.each([
    ['Deal Revenue', 'status=won'],
    ['Pipeline Value', 'status=open'],
    ['Win Rate', 'status=closed'],
    ['Avg Deal Size', 'status=won'],
  ])('When %s is clicked / Then the pipeline board opens filtered (%s)', async (label, expected) => {
    render(<DashboardPage />);
    const card = await screen.findByRole('button', { name: new RegExp(label, 'i') });
    fireEvent.click(card);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const target = mockNavigate.mock.calls[0][0] as string;
    expect(target.startsWith('../pipeline?')).toBe(true);
    expect(target).toContain(expected);
  });

  it('When Deal Revenue is clicked / Then the selected period window is carried', async () => {
    render(<DashboardPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Deal Revenue/i }));
    const q = new URLSearchParams((mockNavigate.mock.calls[0][0] as string).split('?')[1]);
    expect(q.get('closed_from')).toBe(RANGE.start);
    expect(q.get('closed_to')).toBe(RANGE.end);
  });

  it('When Pipeline Value is clicked / Then no date window is carried', async () => {
    render(<DashboardPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Pipeline Value/i }));
    expect(mockNavigate.mock.calls[0][0]).toBe('../pipeline?status=open&kpi=pipeline');
  });

  it('When the server sent no range / Then the card still navigates with the outcome only', async () => {
    mockGetDashboardStats.mockResolvedValue(data());
    render(<DashboardPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Avg Deal Size/i }));
    expect(mockNavigate.mock.calls[0][0]).toBe('../pipeline?status=won&kpi=avgDealSize');
  });
});

describe('Given KPI drill-down permissions (Pulse ee6837f2, AC7)', () => {
  it('When permissions are loaded without deals.read / Then the KPI cards are not buttons and do not navigate', async () => {
    bridge.value = { ...BASE_BRIDGE, permissionsLoaded: true, hasPermission: (p: string) => p !== 'deals.read' };
    render(<DashboardPage />);
    await screen.findByText(/Pipeline Value/i);
    expect(screen.queryByRole('button', { name: /Pipeline Value/i })).toBeNull();
    fireEvent.click(screen.getByText(/Pipeline Value/i));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('When permissions are loaded with deals.read / Then the Win Rate card drills into won + lost deals', async () => {
    bridge.value = { ...BASE_BRIDGE, permissionsLoaded: true, hasPermission: (p: string) => p === 'deals.read' };
    render(<DashboardPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Win Rate/i }));
    const q = new URLSearchParams(mockNavigate.mock.calls[0][0].split('?')[1]);
    expect(q.get('status')).toBe('closed');
    expect(q.get('kpi')).toBe('winRate');
  });
});
