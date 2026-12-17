import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Feature: Contract record (Logistics W2.5, `submodule:crm:contracts`).
 * Shows every field; offers only actions whose BE exists: edit (draft), cancel, activate, terminate.
 * Activate needs `action:crm:contracts:activate`.
 */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
const nav = vi.hoisted(() => ({ fn: vi.fn() }));
const gate = vi.hoisted(() => ({ flags: new Set<string>(), perms: new Set<string>() }));

vi.mock('../services/crmService', () => ({
  crmApiClient: api,
  customersApi: { getAll: vi.fn().mockResolvedValue([{ id: 'cu1', company_name: 'Acme Logistics' }]) },
  crmService: { getUsers: vi.fn().mockResolvedValue([]) },
}));
vi.mock('react-router-dom', async (importActual) => ({
  ...(await importActual<any>()), useNavigate: () => nav.fn, useParams: () => ({ id: 'c1' }),
}));
vi.mock('@so360/shell-context', async (importActual) => ({
  ...(await importActual<any>()),
  useBusinessSettings: () => ({ settings: { base_currency: 'AED', document_language: 'en-US', timezone: 'UTC' } }),
  useActivity: () => ({ recordActivity: async () => {} }),
  useShellBridge: () => ({
    effectiveFlagsLoaded: true, permissionsLoaded: true, isFeatureHidden: () => false,
    isFeatureEnabled: (k: string) => gate.flags.has(k),
    hasPermission: (c: string) => gate.perms.has(c), hasAnyPermission: (...cs: string[]) => cs.some((c) => gate.perms.has(c)),
  }),
}));
vi.mock('@so360/formatters', () => ({
  useFormatters: () => ({ formatCurrency: (v: number) => `AED ${v}`, formatDate: (d: string) => d, formatNumber: (n: number) => String(n) }),
}));

// the owner is resolved from the People directory by id
vi.mock('./targets/targetUi', () => ({ PersonName: ({ id }: { id?: string }) => <span>{id === 'p1' ? 'Asha Menon' : id}</span> }));

import { toast } from '@so360/design-system';
import ContractDetailPage from './ContractDetailPage';

const contract = (over: any = {}) => ({
  id: 'c1', contract_number: 'CON-0001', title: 'Gulf Ocean Annual', customer_id: 'cu1', customer_name: 'Acme Logistics',
  owner_person_id: 'p1', owner_name: 'Asha Menon', status: 'active', valid_from: '2026-01-01', valid_to: '2026-12-31',
  currency: 'AED', committed_volume: 500, committed_volume_unit: 'teu', commitment_period: 'annual',
  billing_mode: 'consolidated', billing_cycle: 'monthly', payment_terms: 'Net 45', terms: 'Standard freight terms',
  notes: 'Priority lanes', created_at: '2026-01-01', updated_at: '2026-01-02', events: [], ...over,
});
const renderPage = () => render(<MemoryRouter><ContractDetailPage /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  gate.flags = new Set(['submodule:crm:contracts', 'action:crm:contracts:activate']);
  gate.perms = new Set(['contracts.read', 'contracts.update', 'contracts.create']);
  api.get.mockResolvedValue(contract());
  api.post.mockResolvedValue(contract());
  api.patch.mockResolvedValue(contract());
});

describe('Given a contract record', () => {
  it('When it loads Then the record is fetched by id', async () => {
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(api.get).toHaveBeenCalledWith('/contracts/c1');
  });

  it('When it loads Then number, title, customer, owner, validity, currency and status all show', async () => {
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.getAllByText(/CON-0001/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Acme Logistics/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Asha Menon/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/2026-01-01/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/2026-12-31/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/AED/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/active/i).length).toBeGreaterThan(0);
  });

  it('When it loads Then committed volume, billing terms, payment terms, terms and notes all show', async () => {
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.getAllByText(/500/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/consolidated/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/monthly/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Net 45/)).toBeInTheDocument();
    expect(screen.getByText(/Standard freight terms/)).toBeInTheDocument();
    expect(screen.getByText(/Priority lanes/)).toBeInTheDocument();
  });

  it('When it is terminated Then the termination reason shows', async () => {
    api.get.mockResolvedValue(contract({ status: 'terminated', terminated_at: '2026-06-30', termination_reason: 'Customer insolvency' }));
    renderPage();
    expect(await screen.findByText(/Customer insolvency/)).toBeInTheDocument();
  });
});

describe('Given the record is loading, missing or failing', () => {
  it('When the request is pending Then a loading state shows', () => {
    api.get.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('When the server returns 404 Then an error state with a way back shows', async () => {
    api.get.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    renderPage();
    expect(await screen.findByRole('button', { name: /retry|back to contracts/i })).toBeInTheDocument();
  });
});

describe('Given a draft contract', () => {
  beforeEach(() => api.get.mockResolvedValue(contract({ status: 'draft' })));

  it('When the user can update Then Edit contract navigates to the edit form', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /edit contract/i }));
    expect(nav.fn).toHaveBeenCalledWith(expect.stringMatching(/contracts\/c1\/edit$/));
  });

  it('When the user lacks contracts.update Then Edit is not offered', async () => {
    gate.perms = new Set(['contracts.read']);
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.queryByRole('button', { name: /edit contract/i })).toBeNull();
  });

  it('When the user activates it Then POST /contracts/c1/activate is sent', async () => {
    // activation follows signature: Activate contract is offered on a signed contract
    api.get.mockResolvedValue(contract({ status: 'signed' }));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^activate/i }));
    const confirm = screen.queryByRole('button', { name: /^(confirm|activate)$/i });
    if (confirm && confirm !== document.activeElement) fireEvent.click(confirm);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/contracts/c1/activate', expect.anything()));
  });

  it('When action:crm:contracts:activate is off Then Activate is not offered', async () => {
    gate.flags.delete('action:crm:contracts:activate');
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.queryByRole('button', { name: /^activate/i })).toBeNull();
  });

  it('When the user chooses Cancel contract Then nothing is sent until they confirm', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^cancel contract/i }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalledWith('/contracts/c1/cancel', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: /^yes, cancel contract/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/contracts/c1/cancel', expect.anything()));
  });

  it('When the user keeps the contract in the confirmation Then POST /contracts/c1/cancel is never sent', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^cancel contract/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^keep contract/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.post).not.toHaveBeenCalledWith('/contracts/c1/cancel', expect.anything());
  });

  it('When the contract is a draft Then Terminate is not offered', async () => {
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.queryByRole('button', { name: /^terminate/i })).toBeNull();
  });
});

describe('Given an active contract', () => {
  it('When the user terminates with a reason Then POST /contracts/c1/terminate carries reason and effective_date', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^terminate/i }));
    fireEvent.change(await screen.findByLabelText(/reason/i), { target: { value: 'Customer insolvency' } });
    fireEvent.click(screen.getAllByRole('button', { name: /terminate/i }).slice(-1)[0]);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/contracts/c1/terminate', expect.objectContaining({ reason: 'Customer insolvency', effective_date: expect.any(String) })));
  });

  it('When terminate is confirmed without a reason Then a validation message shows and nothing is posted', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^terminate/i }));
    await screen.findByLabelText(/reason/i);
    fireEvent.click(screen.getAllByRole('button', { name: /terminate/i }).slice(-1)[0]);
    expect(await screen.findByText(/reason.*(required|enter)/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalledWith('/contracts/c1/terminate', expect.anything());
  });

  it('When the BE rejects the terminate Then the server error message shows', async () => {
    const toastError = vi.spyOn(toast, 'error');
    api.post.mockRejectedValue(Object.assign(new Error('Contract is not active'), { status: 409 }));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^terminate/i }));
    fireEvent.change(await screen.findByLabelText(/reason/i), { target: { value: 'x' } });
    fireEvent.click(screen.getAllByRole('button', { name: /terminate/i }).slice(-1)[0]);
    // raised as a toast (the stub renders none, so assert the call)
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/Contract is not active/)));
  });

  it('When the user lacks contracts.update Then Terminate is not offered', async () => {
    gate.perms = new Set(['contracts.read']);
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.queryByRole('button', { name: /^terminate/i })).toBeNull();
  });
});

describe('Given a closed contract', () => {
  it.each(['terminated', 'cancelled', 'expired'])('When status is %s Then no edit, activate, cancel or terminate action shows', async (status) => {
    api.get.mockResolvedValue(contract({ status }));
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    for (const n of [/edit contract/i, /^activate/i, /^cancel contract/i, /^terminate/i]) {
      expect(screen.queryByRole('button', { name: n })).toBeNull();
    }
  });

  it('When the contract has no signature flow Then no Send for signature placeholder shows', async () => {
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
    expect(screen.queryByRole('button', { name: /send for signature/i })).toBeNull();
  });
});

describe('Given the signature actions per status', () => {
  const has = (n: RegExp) => screen.queryByRole('button', { name: n }) !== null;
  const withStatus = async (status: string) => {
    api.get.mockResolvedValue(contract({ status }));
    renderPage();
    await screen.findAllByText('Gulf Ocean Annual'); // heading and the Title row
  };

  it('When the contract is a draft Then Send for signature is offered, Refresh and Activate contract are not', async () => {
    await withStatus('draft');
    expect(has(/send for signature/i)).toBe(true);
    expect(has(/refresh signature status/i)).toBe(false);
    expect(has(/activate contract/i)).toBe(false);
  });

  it('When the contract awaits signature Then Refresh signature status is the primary action and Send for signature is not offered', async () => {
    await withStatus('pending_signature');
    expect(has(/refresh signature status/i)).toBe(true);
    expect(has(/send for signature/i)).toBe(false);
  });

  it('When the contract is signed Then Activate contract is offered and Send for signature is not', async () => {
    await withStatus('signed');
    expect(has(/activate contract/i)).toBe(true);
    expect(has(/send for signature/i)).toBe(false);
    expect(has(/refresh signature status/i)).toBe(false);
  });

  it('When the contract is active Then no signature action is offered', async () => {
    await withStatus('active');
    for (const n of [/send for signature/i, /refresh signature status/i, /activate contract/i]) expect(has(n)).toBe(false);
  });

  it('When the user lacks contracts.update Then no signature action is offered on a draft', async () => {
    gate.perms = new Set(['contracts.read']);
    await withStatus('draft');
    expect(has(/send for signature/i)).toBe(false);
  });

  it('When action:crm:contracts:activate is off Then Activate contract is not offered on a signed contract', async () => {
    gate.flags.delete('action:crm:contracts:activate');
    await withStatus('signed');
    expect(has(/activate contract/i)).toBe(false);
  });

  it('When Send for signature is pressed Then the send dialog opens', async () => {
    await withStatus('draft');
    fireEvent.click(screen.getByRole('button', { name: /send for signature/i }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('When Refresh signature status is pressed Then POST /contracts/c1/sync-signature is sent', async () => {
    await withStatus('pending_signature');
    fireEvent.click(screen.getByRole('button', { name: /refresh signature status/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/contracts/c1/sync-signature', {}));
  });
});
