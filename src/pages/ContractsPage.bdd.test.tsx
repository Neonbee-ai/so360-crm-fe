import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Feature: Contracts list (Logistics W2.5, `submodule:crm:contracts`).
 * Filter by status and customer; loading, empty, error and filtered-empty states.
 */

const svc = vi.hoisted(() => ({ list: vi.fn(), loadCustomerOptions: vi.fn(), resolveCustomerNames: vi.fn() }));
const nav = vi.hoisted(() => ({ fn: vi.fn() }));
const perms = vi.hoisted(() => ({ allowed: new Set<string>() }));

vi.mock('../services/contractService', async (importActual) => ({
  ...(await importActual<any>()),
  contractService: { list: svc.list },
  loadCustomerOptions: svc.loadCustomerOptions,
  resolveCustomerNames: svc.resolveCustomerNames,
}));
vi.mock('../services/crmService', () => ({ crmApiClient: {}, customersApi: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('react-router-dom', async (importActual) => ({ ...(await importActual<any>()), useNavigate: () => nav.fn }));
vi.mock('@so360/shell-context', async (importActual) => ({
  ...(await importActual<any>()),
  useBusinessSettings: () => ({ settings: { base_currency: 'AED', document_language: 'en-US', timezone: 'UTC' } }),
  useShellBridge: () => ({
    effectiveFlagsLoaded: true, permissionsLoaded: true, isFeatureEnabled: () => true, isFeatureHidden: () => false,
    hasPermission: (c: string) => perms.allowed.has(c), hasAnyPermission: (...cs: string[]) => cs.some((c) => perms.allowed.has(c)),
  }),
}));
vi.mock('@so360/formatters', () => ({
  useFormatters: () => ({ formatCurrency: (v: number) => `AED ${v}`, formatDate: (d: string) => d }),
}));

import ContractsPage from './ContractsPage';

const c = (over: any = {}) => ({
  id: 'c1', contract_number: 'CON-0001', title: 'Gulf Ocean Annual', customer_id: 'cu1', customer_name: 'Acme Logistics',
  status: 'active', valid_from: '2026-01-01', valid_to: '2026-12-31', currency: 'AED',
  billing_mode: 'consolidated', billing_cycle: 'monthly', created_at: '2026-01-01', updated_at: '2026-01-01', ...over,
});
const renderPage = () => render(<MemoryRouter><ContractsPage /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  perms.allowed = new Set(['contracts.read', 'contracts.create', 'contracts.update']);
  svc.list.mockResolvedValue([c(), c({ id: 'c2', contract_number: 'CON-0002', title: 'Air Spot Draft', status: 'draft', customer_name: 'Beta Freight' })]);
  svc.loadCustomerOptions.mockResolvedValue([{ value: 'cu1', label: 'Acme Logistics' }, { value: 'cu2', label: 'Beta Freight' }]);
  svc.resolveCustomerNames.mockResolvedValue(new Map([['cu1', 'Acme Logistics'], ['cu2', 'Beta Freight']]));
});

describe('Given contracts exist', () => {
  it('When the list loads Then each contract number, title and status shows', async () => {
    renderPage();
    expect(await screen.findByText('CON-0001')).toBeInTheDocument();
    expect(screen.getByText('Gulf Ocean Annual')).toBeInTheDocument();
    expect(screen.getByText('CON-0002')).toBeInTheDocument();
    expect(screen.getAllByText(/active/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/draft/i).length).toBeGreaterThan(0);
  });

  it('When the page first loads Then the list is requested with no filters', async () => {
    renderPage();
    await screen.findByText('CON-0001');
    expect(svc.list).toHaveBeenCalledTimes(1);
    const arg = svc.list.mock.calls[0][0] ?? {};
    expect(arg.status).toBeUndefined();
    expect(arg.customer_id).toBeUndefined();
  });

  it('When a row is clicked Then it navigates to the contract record', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Gulf Ocean Annual'));
    expect(nav.fn).toHaveBeenCalledWith(expect.stringMatching(/contracts\/c1$/));
  });

  it('When the status filter is set to Draft Then the list is re-requested with status draft', async () => {
    renderPage();
    await screen.findByText('CON-0001');
    const status = screen.getAllByRole('combobox').find((el) => /status/i.test(el.getAttribute('aria-label') ?? el.getAttribute('name') ?? el.id ?? ''))
      ?? screen.getByLabelText(/status/i);
    fireEvent.change(status, { target: { value: 'draft' } });
    await waitFor(() => expect(svc.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'draft' })));
  });

  it('When the customer filter is set to Acme Then the list is re-requested with that customer id', async () => {
    renderPage();
    await screen.findByText('CON-0001');
    fireEvent.click(screen.getByTestId('filters-button'));
    const cust = screen.getByLabelText(/customer/i);
    fireEvent.change(cust, { target: { value: 'cu1' } });
    await waitFor(() => expect(svc.list).toHaveBeenLastCalledWith(expect.objectContaining({ customer_id: 'cu1' })));
  });
});

describe('Given the list is loading', () => {
  it('When the request is pending Then a loading state shows and no contract renders', () => {
    svc.list.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByText('CON-0001')).toBeNull();
  });
});

describe('Given no contracts exist', () => {
  beforeEach(() => svc.list.mockResolvedValue([]));

  it('When the user can create Then an empty state with a New contract action shows', async () => {
    renderPage();
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /new contract/i }).length).toBeGreaterThan(0);
  });

  it('When the user lacks contracts.create Then no New contract action shows', async () => {
    perms.allowed = new Set(['contracts.read']);
    renderPage();
    await screen.findByTestId('empty-state');
    expect(screen.queryByRole('button', { name: /new contract/i })).toBeNull();
  });
});

describe('Given the request fails', () => {
  it('When the server errors Then an error state with a Retry action shows and Retry re-requests', async () => {
    svc.list.mockRejectedValueOnce(new Error('boom'));
    renderPage();
    const retry = await screen.findByRole('button', { name: /retry/i });
    svc.list.mockResolvedValue([c()]);
    fireEvent.click(retry);
    expect(await screen.findByText('CON-0001')).toBeInTheDocument();
  });
});

describe('Given row actions', () => {
  it('When the contract is a draft and the user can update Then Edit is offered', async () => {
    renderPage();
    await screen.findByText('CON-0002');
    fireEvent.click(screen.getAllByRole('button', { name: /row actions/i })[1]);
    expect(screen.getByRole('menuitem', { name: /^edit$/i })).toBeInTheDocument();
  });

  it('When the contract is active Then Edit is not offered', async () => {
    renderPage();
    await screen.findByText('CON-0001');
    fireEvent.click(screen.getAllByRole('button', { name: /row actions/i })[0]);
    expect(screen.queryByRole('menuitem', { name: /^edit$/i })).toBeNull();
  });
});
