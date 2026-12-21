/**
 * BDD — Customer360Panels, orders card, optional cards and failure states (Pulse b941e76a)
 *
 * Complements Customer360Panels.bdd.test.tsx. Behaviour follows the HubSpot /
 * Salesforce contact record: a card appears only when its data exists, the
 * viewer may see it, and a failed load never breaks the profile page.
 */
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

const getCustomer360 = vi.fn();
const navigate = vi.fn();
const hasPermission = vi.fn((_p: string) => true);

vi.mock('../../services/crmService', () => ({
  crmService: { getCustomer360: (...a: any[]) => getCustomer360(...a) },
}));
vi.mock('@so360/shell-context', () => ({
  useShellBridge: () => ({ hasPermission: (p: string) => hasPermission(p) }),
}));
vi.mock('react-router-dom', async () => {
  const actual: any = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { Customer360Panels } from './Customer360Panels';

const ORDER_PERMS = ['orders.read', 'dailystore.orders.read'];

const ordersSlice = (recent: any[], count = recent.length, extra: Record<string, any> = {}) => ({
  available: true,
  count,
  recent,
  deep_link: '/dailystore/orders?customer=lead-1',
  permissions: ORDER_PERMS,
  ...extra,
});

const order = (n: number, channel: string, extra: Record<string, any> = {}) => ({
  id: `o${n}`,
  order_number: `ORD-${n}`,
  total: 1000 * n,
  status: 'confirmed',
  channel,
  ...extra,
});

const renderPanels = () =>
  render(
    <MemoryRouter>
      <Customer360Panels customerId="lead-1" />
    </MemoryRouter>,
  );

const loaded = () => waitFor(() => expect(screen.getByText('Commerce activity')).toBeInTheDocument());
const heading = (name: string) => screen.queryByRole('heading', { name });
const metric = (label: string) =>
  screen.getAllByText(label).find((el) => el.tagName === 'P')?.nextElementSibling?.textContent;

beforeEach(() => {
  getCustomer360.mockReset();
  navigate.mockReset();
  hasPermission.mockReset();
  hasPermission.mockImplementation(() => true);
});

describe('Feature: Orders card lists orders from every channel', () => {
  it('Given POS, web and Facebook orders, When the panels load, Then each order is listed with its status and formatted total', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: {
        storefront: {
          available: true,
          customer: null,
          orders: ordersSlice([order(1, 'pos', { total: 23007 }), order(2, 'web'), order(3, 'facebook', { status: 'delivered' })]),
        },
      },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());
    expect(screen.getByText('ORD-2')).toBeInTheDocument();
    expect(screen.getByText('ORD-3')).toBeInTheDocument();
    expect(screen.getByText('confirmed · 23,007')).toBeInTheDocument();
    expect(screen.getByText('delivered · 3,000')).toBeInTheDocument();
  });

  it('Given orders in the order the API returned them (newest first), When the panels load, Then they render in that order', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, orders: ordersSlice([order(3, 'pos'), order(2, 'web'), order(1, 'pos')]) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-3')).toBeInTheDocument());
    const text = document.body.textContent ?? '';
    expect(text.indexOf('ORD-3')).toBeLessThan(text.indexOf('ORD-2'));
    expect(text.indexOf('ORD-2')).toBeLessThan(text.indexOf('ORD-1'));
  });

  it('Given an order without an order number, When the panels load, Then it is labelled "Order"', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, orders: ordersSlice([order(1, 'pos', { order_number: null })]) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('Order')).toBeInTheDocument());
  });

  it('Given 12 orders but 5 recent rows, When the panels load, Then the Commerce activity metric shows the total of 12', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: {
        storefront: { available: true, orders: ordersSlice([1, 2, 3, 4, 5].map((n) => order(n, 'web')), 12) },
      },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());
    expect(metric('Orders')).toBe('12');
    expect(screen.getAllByText(/^ORD-\d$/)).toHaveLength(5);
  });
});

describe('Feature: All orders link filters by the lead id', () => {
  it('Given the Orders card, When the user clicks All orders, Then it navigates to the Daily Store orders filtered by the CRM lead', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, orders: ordersSlice([order(1, 'pos')]) } },
    });
    renderPanels();
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());

    // When
    fireEvent.click(screen.getByRole('button', { name: 'All orders' }));

    // Then
    expect(navigate).toHaveBeenCalledWith('/dailystore/orders?customer=lead-1');
  });

  it('Given an account with zero orders, When the panels load, Then the empty state shows and All orders is still offered', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, customer: { id: 'sf-1' }, orders: ordersSlice([], 0) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('No orders yet')).toBeInTheDocument());
    expect(metric('Orders')).toBe('0');
    expect(screen.getByRole('button', { name: 'All orders' })).toBeInTheDocument();
  });
});

describe('Feature: Orders card respects permissions', () => {
  it('Given the viewer lacks both orders permissions, When the panels load, Then the Orders card is hidden', async () => {
    // Given
    hasPermission.mockImplementation(() => false);
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, orders: ordersSlice([order(1, 'pos')]) } },
    });

    // When
    renderPanels();

    // Then
    await loaded();
    expect(heading('Orders')).toBeNull();
    expect(screen.queryByText('ORD-1')).toBeNull();
  });

  it('Given the viewer holds only dailystore.orders.read, When the panels load, Then the Orders card is shown', async () => {
    // Given
    hasPermission.mockImplementation((p: string) => p === 'dailystore.orders.read');
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, orders: ordersSlice([order(1, 'pos')]) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());
  });

  it('Given the API declares no permissions for the orders slice, When the panels load, Then the card is shown', async () => {
    // Given
    hasPermission.mockImplementation(() => false);
    getCustomer360.mockResolvedValue({
      panels: { storefront: { available: true, orders: ordersSlice([order(1, 'pos')], 1, { permissions: [] }) } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());
  });
});

describe('Feature: Wishlist, Cart and Sessions cards only show when that data exists', () => {
  const full = {
    available: true,
    customer: { id: 'sf-1' },
    orders: ordersSlice([order(1, 'web')]),
    wishlist: { count: 1, deep_link: '/dailystore/wishlists?customer=sf-1', permissions: ['dailystore.marketing.read'] },
    carts: { open: 2, abandoned: 1, abandoned_value: 1500, deep_link: '/dailystore/carts?customer=sf-1', permissions: ['orders.read'] },
    sessions: {
      sessions: [{ session_id: 's1', landing_path: '/shoes', pageviews: 4 }, { session_id: 's2', landing_path: '', pageviews: 1 }],
      count: 2,
      deep_link: '/dailystore/analytics?customer=sf-1',
      permissions: ['orders.read'],
    },
  };

  it.each([
    ['wishlist', 'Wishlist'],
    ['carts', 'Cart'],
    ['sessions', 'Where they travelled'],
  ])('Given the %s slice is absent, When the panels load, Then the "%s" card is not rendered', async (key, title) => {
    // Given
    const sf: any = { ...full };
    delete sf[key];
    getCustomer360.mockResolvedValue({ panels: { storefront: sf } });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());
    expect(heading(title)).toBeNull();
  });

  it('Given a full account, When the panels load, Then wishlist, cart and session details render', async () => {
    // Given
    getCustomer360.mockResolvedValue({ panels: { storefront: full } });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('1 product saved')).toBeInTheDocument());
    expect(screen.getByText('2 active · 1 abandoned')).toBeInTheDocument();
    expect(screen.getByText('Abandoned value 1,500')).toBeInTheDocument();
    expect(screen.getByText('/shoes')).toBeInTheDocument();
    expect(screen.getByText('4 views')).toBeInTheDocument();
    expect(metric('Abandoned cart')).toBe('1,500');
    expect(metric('Wishlist')).toBe('1');
  });

  it('Given a wishlist with several items, When the panels load, Then the count is pluralised', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { ...full, wishlist: { ...full.wishlist, count: 3 } } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('3 products saved')).toBeInTheDocument());
  });

  it('Given the wishlist slice is unavailable, When the panels load, Then the card says so', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { ...full, wishlist: { available: false, permissions: [] } } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('Wishlist unavailable')).toBeInTheDocument());
  });

  it('Given a session without a landing path, When the panels load, Then it falls back to "/"', async () => {
    // Given
    getCustomer360.mockResolvedValue({ panels: { storefront: full } });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('/')).toBeInTheDocument());
  });

  it('Given no tracked sessions, When the panels load, Then the sessions card shows its empty state', async () => {
    // Given
    getCustomer360.mockResolvedValue({
      panels: { storefront: { ...full, sessions: { ...full.sessions, sessions: [], count: 0 } } },
    });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('No tracked sessions')).toBeInTheDocument());
  });

  it.each([
    ['Open wishlist', '/dailystore/wishlists?customer=sf-1'],
    ['Open carts', '/dailystore/carts?customer=sf-1'],
    ['Open analytics', '/dailystore/analytics?customer=sf-1'],
  ])('Given a full account, When the user clicks "%s", Then it navigates to its deep link', async (label, link) => {
    // Given
    getCustomer360.mockResolvedValue({ panels: { storefront: full } });
    renderPanels();
    await waitFor(() => expect(screen.getByRole('button', { name: label })).toBeInTheDocument());

    // When
    fireEvent.click(screen.getByRole('button', { name: label }));

    // Then
    expect(navigate).toHaveBeenCalledWith(link);
  });

  it('Given the viewer lacks the permission for carts, When the panels load, Then the Cart card is hidden but the metric stays', async () => {
    // Given
    hasPermission.mockImplementation((p: string) => p !== 'orders.read');
    const sf = { ...full, orders: ordersSlice([order(1, 'web')], 1, { permissions: ['dailystore.orders.read'] }) };
    getCustomer360.mockResolvedValue({ panels: { storefront: sf } });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('ORD-1')).toBeInTheDocument());
    expect(heading('Cart')).toBeNull();
    expect(heading('Where they travelled')).toBeNull();
    expect(metric('Abandoned cart')).toBe('1,500');
  });
});

describe('Feature: empty and error states', () => {
  it('Given the customer 360 request fails, When the panels load, Then nothing is rendered and the page does not crash', async () => {
    // Given
    getCustomer360.mockRejectedValue(new Error('500'));

    // When
    const { container } = renderPanels();

    // Then
    await waitFor(() => expect(getCustomer360).toHaveBeenCalledWith('lead-1'));
    expect(container).toBeEmptyDOMElement();
  });

  it('Given the 360 response has no storefront panel, When the panels load, Then Commerce activity shows dashes and no commerce cards or error', async () => {
    // Given
    getCustomer360.mockResolvedValue({ panels: {} });

    // When
    renderPanels();

    // Then
    await loaded();
    expect(metric('Orders')).toBe('—');
    expect(metric('Wishlist')).toBe('—');
    expect(metric('Abandoned cart')).toBe('—');
    expect(heading('Orders')).toBeNull();
    expect(screen.queryByText('No storefront account')).toBeNull();
  });

  it('Given the storefront panel is unavailable without a reason, When the panels load, Then a default message shows', async () => {
    // Given
    getCustomer360.mockResolvedValue({ panels: { storefront: { available: false } } });

    // When
    renderPanels();

    // Then
    await waitFor(() => expect(screen.getByText('This customer has no storefront link.')).toBeInTheDocument());
    expect(heading('Orders')).toBeNull();
  });

  it('Given no customer id, When the component mounts, Then no request is made and nothing renders', () => {
    // Given / When
    const { container } = render(
      <MemoryRouter>
        <Customer360Panels customerId="" />
      </MemoryRouter>,
    );

    // Then
    expect(getCustomer360).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
