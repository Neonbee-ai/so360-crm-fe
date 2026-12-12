import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TimelineEventCard from './TimelineEventCard';
import type { EntityTimelineEvent } from '../../../services/crmService';

vi.mock('../../../utils/formatters', () => ({
    useCRMFormatters: () => ({ formatDateTime: (d: string) => d }),
}));

const baseEvent = (overrides: Partial<EntityTimelineEvent> = {}): EntityTimelineEvent => ({
    id: 'evt-1',
    icon: 'activity',
    title: 'Event title',
    description: 'Event description',
    actor_id: null,
    actor_name: null,
    created_at: '2026-09-28T10:00:00Z',
    module: 'crm',
    related_type: null,
    related_id: null,
    status_badge: null,
    group_key: 'activity',
    ...overrides,
});

function renderCard(event: EntityTimelineEvent) {
    return render(
        <MemoryRouter>
            <TimelineEventCard event={event} />
        </MemoryRouter>,
    );
}

describe('TimelineEventCard — G8 Client 360 icons', () => {
    describe('Given events of the new Client 360 interaction types', () => {
        it.each([
            ['meeting', 'Users'],
            ['email', 'AtSign'],
            ['whatsapp', 'MessageCircle'],
            ['message', 'MessageSquare'],
            ['booking', 'Home'],
        ])('When the event icon is "%s" / Then the %s icon is rendered', (icon, lucideName) => {
            renderCard(baseEvent({ icon, type: icon, module: icon === 'booking' ? 'crm' : 'inbox' }));
            expect(screen.getByTestId(`icon-${lucideName}`)).toBeInTheDocument();
            expect(screen.queryByTestId('icon-Info')).not.toBeInTheDocument();
        });
    });

    describe('Given an Inbox-sourced WhatsApp conversation', () => {
        it('When rendered / Then the title, description and inbox module badge are shown', () => {
            renderCard(baseEvent({ icon: 'whatsapp', type: 'whatsapp', module: 'inbox', title: 'WhatsApp conversation', description: 'Is the unit still available?' }));
            expect(screen.getByText('WhatsApp conversation')).toBeInTheDocument();
            expect(screen.getByText('Is the unit still available?')).toBeInTheDocument();
            expect(screen.getByText('inbox')).toBeInTheDocument();
        });
    });

    describe('Given an unrecognised icon', () => {
        it('When rendered / Then it falls back to the Info icon', () => {
            renderCard(baseEvent({ icon: 'something-new' }));
            expect(screen.getByTestId('icon-Info')).toBeInTheDocument();
        });
    });
});

describe('TimelineEventCard — Inbox threads by reference', () => {
    it('Given an inbox conversation event Then it links into Inbox by id', () => {
        renderCard(baseEvent({ module: 'inbox', related_type: 'conversation', related_id: 'c1' }));
        expect(screen.getByTestId('timeline-inbox-link')).toHaveAttribute('href', '/inbox/conversations/c1');
    });
    it('Given a CRM event Then there is no inbox link', () => {
        renderCard(baseEvent());
        expect(screen.queryByTestId('timeline-inbox-link')).toBeNull();
    });
});

describe('TimelineEventCard — StoreFront checkout note (Pulse 9b4da605)', () => {
    it('Given a checkout-note event with an order number, When rendered, Then the order reference badge and note text show', () => {
        renderCard(baseEvent({
            icon: 'note',
            title: 'Checkout note · Order ORD-9',
            description: 'Leave at the gate',
            related_type: 'activity',
            metadata: { source: 'storefront_checkout', order_id: 'o-1', order_number: 'ORD-9' },
        }));
        expect(screen.getByTestId('timeline-order-ref').textContent).toBe('Storefront order ORD-9');
        expect(screen.getByText('Leave at the gate')).toBeTruthy();
    });

    it('Given a checkout note with only an order id, When rendered, Then the id is the reference', () => {
        renderCard(baseEvent({ metadata: { source: 'storefront_checkout', order_id: 'o-1' } }));
        expect(screen.getByTestId('timeline-order-ref').textContent).toBe('Storefront order o-1');
    });

    it.each([
        [undefined],
        [{ source: 'storefront_product', order_number: 'X' }],
        [{ source: 'storefront_checkout' }],
    ])('Given metadata %p, When rendered, Then no order badge', (metadata) => {
        renderCard(baseEvent({ metadata: metadata as any }));
        expect(screen.queryByTestId('timeline-order-ref')).toBeNull();
    });
});

describe('TimelineEventCard — ENQUIRY', () => {
    const enquiry = (metadata?: Record<string, string>) =>
        baseEvent({ icon: 'enquiry', type: 'enquiry', title: 'Enquiry', group_key: 'activity:ENQUIRY', related_type: 'activity', related_id: 'a1', metadata });

    it('Given an enquiry with full metadata, Then it shows the ShoppingBag icon, the product linked to page_url, and variant + SKU', () => {
        renderCard(enquiry({ product_name: 'Oak Desk', variant_name: 'Walnut', sku: 'D-1', page_url: 'https://shop.example.com/p/oak' }));
        expect(screen.getByTestId('icon-ShoppingBag')).toBeInTheDocument();
        expect(screen.getByText('Enquiry')).toBeInTheDocument();
        const link = screen.getByTestId('enquiry-product-link');
        expect(link).toHaveTextContent('Oak Desk');
        expect(link).toHaveAttribute('href', 'https://shop.example.com/p/oak');
        expect(screen.getByTestId('enquiry-product')).toHaveTextContent('Walnut · SKU D-1');
    });

    it('Given a non-http(s) page_url, Then the product name is plain text, not a link', () => {
        renderCard(enquiry({ product_name: 'Oak Desk', page_url: 'javascript:alert(1)' }));
        expect(screen.getByTestId('enquiry-product')).toHaveTextContent('Oak Desk');
        expect(screen.queryByTestId('enquiry-product-link')).toBeNull();
    });

    it('Given an enquiry without metadata, Then it renders title and description with no product line', () => {
        renderCard(enquiry(undefined));
        expect(screen.getByText('Enquiry')).toBeInTheDocument();
        expect(screen.getByText('Event description')).toBeInTheDocument();
        expect(screen.queryByTestId('enquiry-product')).toBeNull();
    });

    it('Given metadata without a product name, Then no product line is shown', () => {
        renderCard(enquiry({ sku: 'D-1', source: 'storefront_product' }));
        expect(screen.queryByTestId('enquiry-product')).toBeNull();
    });
});

describe('TimelineEventCard — StoreFront checkout note (Pulse 9b4da605)', () => {
    it('Given a checkout-note event with an order number, When rendered, Then the order reference badge and note text show', () => {
        renderCard(baseEvent({
            icon: 'note',
            title: 'Checkout note · Order ORD-9',
            description: 'Leave at the gate',
            related_type: 'activity',
            metadata: { source: 'storefront_checkout', order_id: 'o-1', order_number: 'ORD-9' },
        }));
        expect(screen.getByTestId('timeline-order-ref').textContent).toBe('Storefront order ORD-9');
        expect(screen.getByText('Leave at the gate')).toBeTruthy();
    });

    it('Given a checkout note with only an order id, When rendered, Then the id is the reference', () => {
        renderCard(baseEvent({ metadata: { source: 'storefront_checkout', order_id: 'o-1' } }));
        expect(screen.getByTestId('timeline-order-ref').textContent).toBe('Storefront order o-1');
    });

    it.each([
        [undefined],
        [{ source: 'storefront_product', order_number: 'X' }],
        [{ source: 'storefront_checkout' }],
    ])('Given metadata %p, When rendered, Then no order badge', (metadata) => {
        renderCard(baseEvent({ metadata: metadata as any }));
        expect(screen.queryByTestId('timeline-order-ref')).toBeNull();
    });
});
