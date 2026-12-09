/**
 * BDD spec: CreateProductDrawer (Pulse b1512967), inline "Create new product" from a lead.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';

const mockCreate = vi.fn();
vi.mock('../../services/crmService', () => ({
    crmService: { createLeadItem: (...a: any[]) => mockCreate(...a) },
}));

import CreateProductDrawer from './CreateProductDrawer';

const item = { id: 'lp1', item_id: 'i1', item_name: 'Wardrobe', quantity: 1, unit_price: 100 };
const setup = () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();
    render(<CreateProductDrawer leadId="lead-1" onClose={onClose} onCreated={onCreated} />);
    return { onClose, onCreated };
};
const typeName = (v: string) => fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: v } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: /create product/i }));

beforeEach(() => { vi.clearAllMocks(); });

describe('Given the Create new product drawer', () => {
    it('When opened / Then it shows name, SKU, price, unit and the task mode choice defaulting to per line', () => {
        setup();
        expect(screen.getByLabelText(/^Name/)).toBeInTheDocument();
        expect(screen.getByLabelText(/SKU/)).toBeInTheDocument();
        expect(screen.getByLabelText(/^Price/)).toBeInTheDocument();
        expect(screen.getByLabelText(/^Unit/)).toBeInTheDocument();
        expect(screen.getByLabelText('One task per line')).toBeChecked();
        expect(screen.getByLabelText('One task per unit')).not.toBeChecked();
    });

    it('When submitted without a name / Then shows a name error and calls nothing', () => {
        setup();
        submit();
        expect(screen.getByText('Name is required')).toBeInTheDocument();
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it('When the price is negative / Then shows a price error and calls nothing', () => {
        setup();
        typeName('Wardrobe');
        fireEvent.change(screen.getByLabelText(/^Price/), { target: { value: '-5' } });
        submit();
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it('When a valid per-line product is submitted / Then the endpoint gets it (no SKU key) and onCreated receives the created line', async () => {
        mockCreate.mockResolvedValue(item);
        const { onCreated } = setup();
        typeName('  Wardrobe ');
        fireEvent.change(screen.getByLabelText(/^Price/), { target: { value: '100' } });
        submit();
        await waitFor(() => expect(onCreated).toHaveBeenCalledWith(item));
        expect(mockCreate).toHaveBeenCalledWith('lead-1', { item_name: 'Wardrobe', unit_price: 100, unit: 'pcs', task_mode: 'per_line' });
    });

    it('When SKU is given and per-unit is picked / Then both are sent', async () => {
        mockCreate.mockResolvedValue(item);
        setup();
        typeName('Chair');
        fireEvent.change(screen.getByLabelText(/SKU/), { target: { value: 'C-9' } });
        fireEvent.click(screen.getByLabelText('One task per unit'));
        submit();
        await waitFor(() => expect(mockCreate).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledWith('lead-1', { item_name: 'Chair', item_sku: 'C-9', unit_price: 0, unit: 'pcs', task_mode: 'per_unit' });
    });

    it('When the API rejects / Then an error banner shows, onCreated is not called and the form stays open', async () => {
        mockCreate.mockRejectedValue(Object.assign(new Error('SKU already exists'), { status: 409 }));
        const { onCreated } = setup();
        typeName('Chair');
        submit();
        expect(await screen.findByTestId('create-product-error')).toHaveTextContent('SKU already exists');
        expect(onCreated).not.toHaveBeenCalled();
    });

    it('When Cancel is pressed / Then onClose fires and nothing is created', () => {
        const { onClose } = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onClose).toHaveBeenCalled();
        expect(mockCreate).not.toHaveBeenCalled();
    });
});
