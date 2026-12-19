/**
 * BDD — Customer360Panels, Commerce activity (Pulse b941e76a)
 *
 * Feature: a customer's Daily Store orders (any channel, incl. POS) show in
 * Commerce activity and the Orders card, even without a storefront account,
 * the way HubSpot / Salesforce / Odoo show a contact's orders on its record.
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

const getCustomer360 = vi.fn();
vi.mock('../../services/crmService', () => ({
  crmService: { getCustomer360: (...a: any[]) => getCustomer360(...a) },
}));
vi.mock('@so360/shell-context', () => ({
  useShellBridge: () => ({ hasPermission: () => true }),
}));

import { Customer360Panels } from './Customer360Panels';

const POS_ORDER = {
  id: 'o1',
  order_number: 'ORD-MXO8RI5E-IADH',
  total: 23007,
  status: 'confirmed',
  channel: 'pos',
};

const ordersSlice = (recent: any[], count = recent.length) => ({
  available: true,
  count,
  recent,
  deep_link: '/dailystore/orders?customer=lead-1',
  permissions: ['orders.read', 'dailystore.orders.read'],
});

function renderPanels() {
  return render(
    <MemoryRouter>
      <Customer360Panels customerId="lead-1" />
    </MemoryRouter>,
  );
}

/** Value under a Commerce activity metric label (the label is a <p>, card titles are <h3>). */
const metric = (label: string) =>
  screen.getAllByText(label).find((el) => el.tagName === 'P')?.nextElementSibling?.textContent;

beforeEach(() => getCustomer360.mockReset());

describe('Feature: Commerce activity shows Daily Store orders', () => {
  it('Given a POS order and no storefront account, When the panels load, Then Orders shows 1 and the order is listed', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, customer: null, orders: ordersSlice([POS_ORDER]) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-MXO8RI5E-IADH')).toBeInTheDocument());
    expect(metric('Orders')).toBe('1');
    expect(screen.getByRole('heading', { name: 'Orders' })).toBeInTheDocument();
  });

  it('Given orders but no storefront account, When the panels load, Then Wishlist/Cart/Sessions cards are not shown and their metrics read —', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, customer: null, orders: ordersSlice([POS_ORDER]) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-MXO8RI5E-IADH')).toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'Wishlist' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cart' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Where they travelled' })).toBeNull();
    expect(metric('Wishlist')).toBe('—');
    expect(metric('Abandoned cart')).toBe('—');
  });

  it('Given a storefront account with wishlist, carts and sessions, When the panels load, Then every card renders', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: {
        storefront: {
          available: true,
          customer: { id: 'sf-1' },
          orders: ordersSlice([], 0),
          wishlist: { count: 1, deep_link: '/w', permissions: ['dailystore.marketing.read'] },
          carts: { open: 1, abandoned: 0, abandoned_value: 0, deep_link: '/c', permissions: ['orders.read'] },
          sessions: { sessions: [], count: 0, deep_link: '/s', permissions: ['orders.read'] },
        },
      },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Wishlist' })).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Cart' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Where they travelled' })).toBeInTheDocument();
    expect(screen.getByText('No orders yet')).toBeInTheDocument();
    expect(metric('Orders')).toBe('0');
  });

  it('Given the orders slice is unavailable, When the panels load, Then no Orders card is shown and Orders reads —', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, customer: { id: 'sf-1' }, orders: { available: false, reason: 'boom' } } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('Commerce activity')).toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'Orders' })).toBeNull();
    expect(metric('Orders')).toBe('—');
  });

  it('Given no storefront account and no orders, When the panels load, Then the no-account empty state shows', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: false, reason: 'No storefront account or orders linked to this customer' } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('No storefront account')).toBeInTheDocument());
    expect(screen.getByText('No storefront account or orders linked to this customer')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Orders' })).toBeNull();
  });
});
