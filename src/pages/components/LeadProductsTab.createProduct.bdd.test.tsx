/**
 * BDD spec: LeadProductsTab "Create new product" (Pulse b1512967).
 * Created product is added to the lead as a selected line.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';

const mockGetLeadProducts = vi.fn();
const mockAddLeadProduct = vi.fn();
const mockCreateLeadItem = vi.fn();
const mockApiGet = vi.hoisted(() => vi.fn());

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

const created = { id: 'item-9', name: 'Wardrobe', sku: 'W-1', price: 100 };

beforeEach(() => {
    vi.clearAllMocks();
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

    it('When a product is created / Then it is added to the lead at its price, the drawer closes and the list reloads', async () => {
        mockCreateLeadItem.mockResolvedValue(created);
        mockAddLeadProduct.mockResolvedValue({});
        await openAndFill();
        await waitFor(() => expect(mockAddLeadProduct).toHaveBeenCalledWith('lead-1', expect.objectContaining({ item_id: 'item-9', item_name: 'Wardrobe', quantity: 1, unit_price: 100 })));
        await waitFor(() => expect(screen.queryByTestId('create-product-drawer')).not.toBeInTheDocument());
        await waitFor(() => expect(mockGetLeadProducts.mock.calls.length).toBeGreaterThanOrEqual(2));
    });

    it('When creation fails / Then nothing is added to the lead', async () => {
        mockCreateLeadItem.mockRejectedValue(new Error('boom'));
        await openAndFill();
        expect(await screen.findByRole('alert')).toBeInTheDocument();
        expect(mockAddLeadProduct).not.toHaveBeenCalled();
    });

    it('When the item is created but adding it to the lead fails / Then the error is shown on the tab', async () => {
        mockCreateLeadItem.mockResolvedValue(created);
        mockAddLeadProduct.mockRejectedValue(new Error('nope'));
        await openAndFill();
        expect(await screen.findByText('Could not add the product.')).toBeInTheDocument();
    });
});
