/**
 * BDD spec: LeadProductsTab "Create new product" (Pulse b1512967).
 * crm-be already attaches the new item to the lead: the tab only refreshes
 * (never calls addLeadProduct), and the button is gated by the flag.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';

const mockGetLeadProducts = vi.fn();
const mockAddLeadProduct = vi.fn();
const mockCreateLeadItem = vi.fn();
const mockApiGet = vi.hoisted(() => vi.fn());
const flags = vi.hoisted(() => ({ on: true }));
vi.mock('../../hooks/useCrmFeatureFlag', () => ({
    RE_FLAGS: { UNIT_BOOKING: 'u', PROPERTY_MATCHING: 'p' },
    useCrmFeatureFlag: (k: string) => flags.on && k === 'submodule:projects:deal_line_tasks',
}));

vi.mock('../../services/crmService', () => ({
    crmApiClient: { get: (...a: any[]) => mockApiGet(...a) },
    crmService: {
        getLeadProducts: (...a: any[]) => mockGetLeadProducts(...a),
        addLeadProduct: (...a: any[]) => mockAddLeadProduct(...a),
        createLeadItem: (...a: any[]) => mockCreateLeadItem(...a),
        searchInventoryItems: vi.fn().mockResolvedValue({ items: [], total: 0, has_more: false }),
        getProductCategories: vi.fn().mockResolvedValue([]),
        updateLeadProduct: vi.fn().mockResolvedValue({}),
        removeLeadProduct: vi.fn().mockResolvedValue({}),
    },
}));
vi.mock('../../utils/formatters', () => ({
    useCRMFormatters: () => ({ formatCurrency: (v: number) => `$${v}`, formatDate: (d: string) => d }),
}));

import LeadProductsTab from './LeadProductsTab';

const created = { id: 'lp-9', item_id: 'item-9', item_name: 'Wardrobe', quantity: 1, unit_price: 100, item: { id: 'item-9', sku: 'W-1', task_mode: 'per_line' } };

beforeEach(() => {
    vi.clearAllMocks();
    flags.on = true;
    mockApiGet.mockResolvedValue({});
    mockGetLeadProducts.mockResolvedValue([]);
});

const openAndFill = async () => {
    render(<LeadProductsTab leadId="lead-1" />);
    fireEvent.click(await screen.findByRole('button', { name: /create new product/i }));
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: 'Wardrobe' } });
    fireEvent.change(screen.getByLabelText(/^Price/), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /^create product$/i }));
};

describe('Given a lead with no products', () => {
    it('When "Create new product" is pressed / Then the drawer opens', async () => {
        render(<LeadProductsTab leadId="lead-1" />);
        fireEvent.click(await screen.findByRole('button', { name: /create new product/i }));
        expect(await screen.findByTestId('create-product-drawer')).toBeInTheDocument();
    });

    it('When a product is created / Then the drawer closes, the list reloads and the item is NOT added again', async () => {
        mockCreateLeadItem.mockResolvedValue(created);
        await openAndFill();
        await waitFor(() => expect(mockCreateLeadItem).toHaveBeenCalledWith('lead-1', expect.objectContaining({ item_name: 'Wardrobe', unit_price: 100 })));
        expect(mockAddLeadProduct).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByTestId('create-product-drawer')).not.toBeInTheDocument());
        await waitFor(() => expect(mockGetLeadProducts.mock.calls.length).toBeGreaterThanOrEqual(2));
    });

    it('When creation fails / Then nothing is added to the lead', async () => {
        mockCreateLeadItem.mockRejectedValue(new Error('boom'));
        await openAndFill();
        expect(await screen.findByRole('alert')).toBeInTheDocument();
        expect(mockAddLeadProduct).not.toHaveBeenCalled();
    });
});

describe('Given the deal_line_tasks flag is off', () => {
    it('When the tab renders / Then there is no "Create new product" button', async () => {
        flags.on = false;
        render(<LeadProductsTab leadId="lead-1" />);
        await screen.findByRole('button', { name: /add product/i });
        expect(screen.queryByRole('button', { name: /create new product/i })).not.toBeInTheDocument();
    });
});
