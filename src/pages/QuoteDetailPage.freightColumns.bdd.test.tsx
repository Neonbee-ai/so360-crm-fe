import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';

/**
 * Feature: freight columns on quote lines (Logistics W2.4, `submodule:crm:freight_quotes`).
 * Lane, mode, pieces, weight, volume, chargeable weight and charge type show only with the flag.
 */

const mockGetQuoteById = vi.fn();
const flags = vi.hoisted(() => ({ on: new Set<string>() }));

vi.mock('../services/crmService', () => ({
  crmApiClient: { get: vi.fn().mockResolvedValue({}), post: vi.fn().mockResolvedValue({}), put: vi.fn().mockResolvedValue({}) },
  crmService: {
    getQuoteById: (...a: any[]) => mockGetQuoteById(...a),
    updateQuote: vi.fn(), getStockAvailability: vi.fn().mockResolvedValue({ items: [] }),
    getLeadById: vi.fn(), getQuoteApprovalHistory: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('react-router-dom', () => ({ useParams: () => ({ id: 'q-1' }), useNavigate: () => vi.fn() }));
vi.mock('@so360/shell-context', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useBusinessSettings: () => ({ settings: { base_currency: 'USD', document_language: 'en-US', timezone: 'UTC' } }),
  useActivity: () => ({ recordActivity: async () => {} }),
  useShellBridge: () => ({
    effectiveFlagsLoaded: true, permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true,
    isFeatureEnabled: (k: string) => flags.on.has(k), isFeatureHidden: () => false,
  }),
  useQuota: () => ({ quotas: [], isLoading: false, error: null, isExceeded: () => false, getQuota: () => null, getPercentage: () => 0, refresh: async () => {} }),
  useOrganization: () => ({ currentOrg: { id: 'org-1', name: 'Test Org' } }),
}));
vi.mock('@so360/formatters', () => ({
  useFormatters: () => ({ formatCurrency: (v: number) => `$${v}`, formatDate: (d: string) => d }),
}));

import QuoteDetailPage from './QuoteDetailPage';

const freightLine = {
  id: 'ql1', description: 'Ocean freight DXB-HAM', quantity: 1, unit_price: 1200, line_total: 1200,
  discount_percent: 0, tax_rate: 0, line_kind: 'freight', charge_type_code: 'OCEAN_FREIGHT',
  origin_label: 'Jebel Ali', destination_label: 'Hamburg', shipping_method: 'sea',
  pieces: 14, weight_kg: 3250, volume_cbm: 18.5, chargeable_weight_kg: 3400,
};
const quote = (lines: any[]) => ({
  id: 'q-1', title: 'Freight Quote', status: 'draft', total: 1200, subtotal: 1200, tax_amount: 0, discount_amount: 0,
  valid_until: '2026-12-31', created_at: '2026-12-01', lines, deal: { id: 'd1', name: 'Deal 1' }, customer: { id: 'c1', company_name: 'Acme' },
});

const HEADERS = [/lane/i, /mode/i, /pieces/i, /chargeable/i, /charge type/i];

beforeEach(() => {
  vi.clearAllMocks();
  flags.on = new Set();
  mockGetQuoteById.mockResolvedValue(quote([freightLine]));
});

describe('Given a quote with a freight line', () => {
  describe('When submodule:crm:freight_quotes is on', () => {
    it('Then the lane, mode, pieces, chargeable weight and charge type column headers show', async () => {
      flags.on.add('submodule:crm:freight_quotes');
      render(<QuoteDetailPage />);
      await screen.findByText('Freight Quote');
      for (const h of HEADERS) {
        expect(screen.getAllByRole('columnheader', { name: h }).length).toBeGreaterThan(0);
      }
    });

    it('Then the freight values of the line render in the table', async () => {
      flags.on.add('submodule:crm:freight_quotes');
      render(<QuoteDetailPage />);
      await screen.findByText('Freight Quote');
      expect(await screen.findByText(/Jebel Ali/)).toBeInTheDocument();
      expect(screen.getByText(/Hamburg/)).toBeInTheDocument();
      // the line description and the charge type code both match
      expect(screen.getAllByText(/OCEAN_FREIGHT|ocean freight/i, { selector: 'td *, td' }).length).toBeGreaterThan(0);
      expect(screen.getByText('3400')).toBeInTheDocument();
    });
  });

  describe('When submodule:crm:freight_quotes is off', () => {
    it('Then no freight column header renders', async () => {
      render(<QuoteDetailPage />);
      await screen.findByText('Freight Quote');
      for (const h of HEADERS) {
        expect(screen.queryByRole('columnheader', { name: h })).toBeNull();
      }
    });

    it('Then the standard description and quantity columns still render', async () => {
      render(<QuoteDetailPage />);
      await screen.findByText('Freight Quote');
      expect(await screen.findByText('Ocean freight DXB-HAM')).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: /description|item/i })).toBeInTheDocument();
    });

    it('Then the lane labels are not rendered in the lines table', async () => {
      render(<QuoteDetailPage />);
      await screen.findByText('Freight Quote');
      expect(screen.queryByText(/Jebel Ali/)).toBeNull();
    });
  });
});

describe('Given a quote with only non-freight lines', () => {
  it('When the flag is on Then no freight value renders for a plain line', async () => {
    flags.on.add('submodule:crm:freight_quotes');
    mockGetQuoteById.mockResolvedValue(quote([{ id: 'ql2', description: 'Widget A', quantity: 2, unit_price: 600, line_total: 1200, discount_percent: 0, tax_rate: 0 }]));
    render(<QuoteDetailPage />);
    expect(await screen.findByText('Widget A')).toBeInTheDocument();
    expect(screen.queryByText(/Jebel Ali/)).toBeNull();
  });
});

describe('Given the quote fetch fails', () => {
  it('When the flag is on Then an error message shows and no freight header renders', async () => {
    flags.on.add('submodule:crm:freight_quotes');
    mockGetQuoteById.mockRejectedValue(new Error('Network down'));
    render(<QuoteDetailPage />);
    await waitFor(() => expect(screen.getByText(/not found|error|failed/i)).toBeInTheDocument());
    expect(screen.queryByRole('columnheader', { name: /lane/i })).toBeNull();
  });
});
