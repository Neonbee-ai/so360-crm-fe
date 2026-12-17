import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Feature: Contract create / edit form (Logistics W2.5, `submodule:crm:contracts`).
 * Validation messages mirror the BE: required fields, valid_to on or after valid_from,
 * volume and unit together, 3-letter currency.
 */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
const nav = vi.hoisted(() => ({ fn: vi.fn() }));
const route = vi.hoisted(() => ({ id: undefined as string | undefined }));

vi.mock('../services/crmService', () => ({
  crmApiClient: api,
  customersApi: { getAll: vi.fn().mockResolvedValue([{ id: 'cu1', company_name: 'Acme Logistics' }]) },
  crmService: { getUsers: vi.fn().mockResolvedValue([]) },
}));
vi.mock('react-router-dom', async (importActual) => ({
  ...(await importActual<any>()), useNavigate: () => nav.fn, useParams: () => ({ id: route.id }),
}));
vi.mock('@so360/shell-context', async (importActual) => ({
  ...(await importActual<any>()),
  useBusinessSettings: () => ({ settings: { base_currency: 'AED', document_language: 'en-US', timezone: 'UTC' } }),
  useShellBridge: () => ({
    effectiveFlagsLoaded: true, permissionsLoaded: true, isFeatureEnabled: () => true, isFeatureHidden: () => false,
    hasPermission: () => true, hasAnyPermission: () => true,
  }),
}));

import { toast } from '@so360/design-system';
import ContractFormPage from './ContractFormPage';

const renderPage = () => render(<MemoryRouter><ContractFormPage /></MemoryRouter>);
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: /^(save|create)/i }));

beforeEach(() => {
  vi.clearAllMocks();
  route.id = undefined;
  api.post.mockResolvedValue({ id: 'c9' });
  api.patch.mockResolvedValue({ id: 'c1' });
});

describe('Given the create form', () => {
  it('When it opens Then the currency defaults to the org base currency', async () => {
    renderPage();
    expect(await screen.findByDisplayValue('AED')).toBeInTheDocument();
  });

  it('When saved empty Then required messages show for title, customer, valid from and valid to and nothing is posted', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    save();
    expect(await screen.findByText(/title is required/i)).toBeInTheDocument();
    expect(screen.getByText(/customer is required/i)).toBeInTheDocument();
    expect(screen.getByText(/valid from is required/i)).toBeInTheDocument();
    expect(screen.getByText(/valid to is required/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('When valid to is before valid from Then the validity message shows and nothing is posted', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/title/i, 'Gulf Ocean Annual');
    type(/valid from/i, '2026-06-01');
    type(/valid to/i, '2026-05-31');
    save();
    expect(await screen.findByText(/valid to must be on or after valid from/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('When valid to equals valid from Then no validity message shows (boundary)', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/valid from/i, '2026-06-01');
    type(/valid to/i, '2026-06-01');
    save();
    await screen.findByText(/title is required/i);
    expect(screen.queryByText(/valid to must be on or after valid from/i)).toBeNull();
  });

  it('When a committed volume has no unit Then the together message shows', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/committed volume/i, '500');
    save();
    expect(await screen.findByText(/volume and its unit must be set together/i)).toBeInTheDocument();
  });

  it('When the committed volume is negative Then the negative message shows', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/committed volume/i, '-5');
    save();
    expect(await screen.findByText(/cannot be negative/i)).toBeInTheDocument();
  });

  it('When the currency is not a 3-letter ISO code Then the currency message shows', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/currency/i, 'DI'); // the field caps input at 3 letters
    save();
    expect(await screen.findByText(/3-letter ISO code/i)).toBeInTheDocument();
  });

  it('When all fields are valid Then POST /contracts carries them and the user lands on the record', async () => {
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/title/i, 'Gulf Ocean Annual');
    type(/valid from/i, '2026-01-01');
    type(/valid to/i, '2026-12-31');
    fireEvent.change(screen.getByLabelText(/customer/i), { target: { value: 'cu1' } });
    save();
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/contracts',
      expect.objectContaining({ title: 'Gulf Ocean Annual', customer_id: 'cu1', valid_from: '2026-01-01', valid_to: '2026-12-31', currency: 'AED' })));
    await waitFor(() => expect(nav.fn).toHaveBeenCalledWith(expect.stringMatching(/contracts\/c9$/)));
  });

  it('When the BE rejects the create Then the server message shows and the user stays on the form', async () => {
    const toastError = vi.spyOn(toast, 'error');
    api.post.mockRejectedValue(Object.assign(new Error('Overlapping contract exists'), { status: 409 }));
    renderPage();
    await screen.findByLabelText(/title/i);
    type(/title/i, 'Gulf Ocean Annual');
    type(/valid from/i, '2026-01-01');
    type(/valid to/i, '2026-12-31');
    fireEvent.change(screen.getByLabelText(/customer/i), { target: { value: 'cu1' } });
    save();
    // the server message is raised as a toast (the stub renders none, so assert the call)
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/Overlapping contract exists/)));
    expect(nav.fn).not.toHaveBeenCalledWith(expect.stringMatching(/contracts\/c\d+$/));
  });

  it('When Cancel is pressed Then it returns to the contracts list without posting', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^cancel$/i }));
    expect(nav.fn).toHaveBeenCalledWith(expect.stringMatching(/contracts$/));
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('Given the edit form of a draft contract', () => {
  beforeEach(() => {
    route.id = 'c1';
    api.get.mockResolvedValue({
      id: 'c1', contract_number: 'CON-0001', title: 'Gulf Ocean Annual', customer_id: 'cu1', status: 'draft',
      valid_from: '2026-01-01', valid_to: '2026-12-31', currency: 'AED', billing_mode: 'consolidated', billing_cycle: 'monthly',
      created_at: '2026-01-01', updated_at: '2026-01-01',
    });
  });

  it('When it loads Then the fields are pre-filled from the record', async () => {
    renderPage();
    expect(await screen.findByDisplayValue('Gulf Ocean Annual')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/contracts/c1');
  });

  it('When the title changes and it is saved Then PATCH /contracts/c1 is sent', async () => {
    renderPage();
    await screen.findByDisplayValue('Gulf Ocean Annual');
    type(/title/i, 'Gulf Ocean Renewal');
    save();
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/contracts/c1', expect.objectContaining({ title: 'Gulf Ocean Renewal' })));
  });

  it('When the record fails to load Then an error state shows instead of the form', async () => {
    api.get.mockRejectedValue(new Error('Not found'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByLabelText(/title/i)).toBeNull();
  });

  it('When the contract is not a draft Then the form does not allow editing it', async () => {
    api.get.mockResolvedValue({ ...(await api.get()), status: 'active' });
    renderPage();
    await screen.findByRole('alert');
    expect(api.patch).not.toHaveBeenCalled();
  });
});
