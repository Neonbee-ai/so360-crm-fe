/**
 * BDD (Pulse 2e160392, W2.4): the "Rate from card" action on a quote needs the freight quotes flag
 * (submodule:crm:freight_quotes), the quotes.update permission and a draft quote.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';

const FLAG = 'submodule:crm:freight_quotes';
const mockGetQuoteById = vi.fn();
const gate = vi.hoisted(() => ({ flags: new Set<string>(), perms: new Set<string>() }));

vi.mock('../services/crmService', () => ({
  crmApiClient: { get: vi.fn().mockResolvedValue({}), post: vi.fn().mockResolvedValue({}), put: vi.fn().mockResolvedValue({}) },
  crmService: {
    getQuoteById: (...a: any[]) => mockGetQuoteById(...a),
    getStockAvailability: vi.fn().mockResolvedValue({ items: [] }),
  },
}));
vi.mock('../components/ProductPickerModal', () => ({ ProductPickerModal: () => null }));
vi.mock('react-router-dom', () => ({ useParams: () => ({ id: 'q-1' }), useNavigate: () => vi.fn() }));
vi.mock('@so360/shell-context', () => ({
  useBusinessSettings: () => ({ settings: { base_currency: 'AED', document_language: 'en-US', timezone: 'UTC' } }),
  useActivity: () => ({ recordActivity: async () => {} }),
  useShellBridge: () => ({
    effectiveFlagsLoaded: true, permissionsLoaded: true, isFeatureHidden: () => false,
    hasPermission: (c: string) => gate.perms.has(c), hasAnyPermission: (...cs: string[]) => cs.some((c) => gate.perms.has(c)),
    isFeatureEnabled: (k: string) => gate.flags.has(k),
  }),
  useQuota: () => ({ quotas: [], isLoading: false, error: null, isExceeded: () => false, getQuota: () => null, getPercentage: () => 0, refresh: async () => {} }),
  useOrganization: () => ({ currentOrg: { id: 'org-1', name: 'Test Org' } }),
}));
vi.mock('@so360/formatters', () => ({ useFormatters: () => ({ formatCurrency: (v: number) => `AED ${v}`, formatDate: (d: string) => d }) }));

import QuoteDetailPage from './QuoteDetailPage';

const quote = (status: string) => ({
  id: 'q-1', title: 'Freight Quote', status, quote_number: 'Q-0001', total: 1200, subtotal: 1200, tax_amount: 0, discount_amount: 0,
  created_at: '2026-12-01', lines: [], customer: { id: 'c1', company_name: 'Acme' },
});

const openMenu = () => {
  const trigger = screen.queryAllByRole('button', { name: /more|actions|overflow/i })[0];
  if (trigger) fireEvent.click(trigger);
};
const rateAction = () => screen.queryAllByText('Rate from card');

const load = async () => {
  render(<QuoteDetailPage />);
  await waitFor(() => screen.getByText('Freight Quote'));
  openMenu();
};

beforeEach(() => {
  vi.clearAllMocks();
  gate.flags = new Set([FLAG]);
  gate.perms = new Set(['quotes.update']);
  mockGetQuoteById.mockResolvedValue(quote('draft'));
});

describe('Given a draft quote, the freight flag on and quotes.update granted', () => {
  it('When the page loads Then Rate from card is offered', async () => {
    await load();
    expect(rateAction().length).toBeGreaterThan(0);
  });

  it('When Rate from card is chosen Then the rate dialog opens', async () => {
    await load();
    fireEvent.click(rateAction()[0]);
    expect(await screen.findByRole('dialog', { name: 'Rate from card' })).toBeTruthy();
  });
});

describe('Given the freight quotes flag is off', () => {
  it('When the page loads Then Rate from card is not offered', async () => {
    gate.flags = new Set();
    await load();
    expect(rateAction()).toHaveLength(0);
  });
});

describe('Given the user lacks quotes.update', () => {
  it('When the page loads Then Rate from card is not offered', async () => {
    gate.perms = new Set(['quotes.read']);
    await load();
    expect(rateAction()).toHaveLength(0);
  });
});

describe('Given a quote that is no longer a draft', () => {
  it.each(['pending_approval', 'approved', 'rejected', 'converted', 'expired'])('When the quote is %s Then Rate from card is not offered', async (status) => {
    mockGetQuoteById.mockResolvedValue(quote(status));
    await load();
    expect(rateAction()).toHaveLength(0);
  });
});
