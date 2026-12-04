import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import UnifiedTimelinePanel from './UnifiedTimelinePanel';
import type { Activity } from '../types/crm';

vi.mock('../utils/formatters', () => ({
  useCRMFormatters: () => ({ formatDate: (d: string) => d, formatCurrency: (v: number) => String(v), formatDateTime: (d: string) => d }),
}));

const F = '11111111-1111-4111-8111-111111111111';
const S = '22222222-2222-4222-8222-222222222222';
const act = (over: Partial<Activity>): Activity => ({
  id: 'a1', type: 'ENQUIRY', notes: 'Product Help enquiry via X', date: '2026-12-01T10:00:00Z', created_at: '2026-12-01T10:00:00Z',
  author: { id: 'u', full_name: 'U' }, ...over,
} as Activity);
const renderPanel = (activities: Activity[]) =>
  render(<BrowserRouter><UnifiedTimelinePanel activities={activities} notes={[]} tasks={[]} documents={[]} /></BrowserRouter>);

describe('UnifiedTimelinePanel - StoreFront enquiries', () => {
  it('Given an enquiry activity with form ids / When rendered / Then it shows the source and links to the form response', () => {
    renderPanel([act({ metadata: { source_type: 'storefront_product_help', form_id: F, submission_id: S } })]);
    expect(screen.getByText('StoreFront - Product Help')).toBeTruthy();
    expect(screen.getByTestId('form-response-link').getAttribute('href')).toBe(`/forms/responses/${F}?submission=${S}`);
  });
  it('Given an activity without enquiry metadata / When rendered / Then no source badge or link', () => {
    renderPanel([act({ type: 'CALL' as any, metadata: null })]);
    expect(screen.queryByTestId('form-response-link')).toBeNull();
    expect(screen.queryByText(/StoreFront -/)).toBeNull();
  });
  it('Given malformed ids in metadata / When rendered / Then no link is built', () => {
    renderPanel([act({ metadata: { source_type: 'storefront_contact_us', form_id: 'x', submission_id: S } })]);
    expect(screen.queryByTestId('form-response-link')).toBeNull();
  });
});

describe('UnifiedTimelinePanel - enquiry answers (Pulse 02894917)', () => {
  const meta = (over: Record<string, any> = {}) => ({ source_type: 'storefront_quote', ...over });

  it('Given answers and an order / When rendered / Then labelled rows appear in answers_order', () => {
    renderPanel([act({ metadata: meta({ answers: { Name: 'Asha', Size: 'L', Note: 'Hi' }, answers_order: ['Size', 'Name', 'Note'] }) })]);
    const dts = screen.getByTestId('enquiry-answers').querySelectorAll('dt');
    expect(Array.from(dts).map((d) => d.textContent)).toEqual(['Size', 'Name', 'Note']);
    expect(screen.getByText('Asha').tagName).toBe('DD');
  });

  it('Given answers / When rendered / Then the clamped notes text is not shown (the list replaces it)', () => {
    renderPanel([act({ notes: 'NOTES FALLBACK', metadata: meta({ answers: { A: '1' } }) })]);
    expect(screen.queryByText('NOTES FALLBACK')).toBeNull();
  });

  it('Given no answers / When rendered / Then it falls back to the notes text', () => {
    renderPanel([act({ notes: 'NOTES FALLBACK', metadata: meta() })]);
    expect(screen.getByText('NOTES FALLBACK')).toBeTruthy();
    expect(screen.queryByTestId('enquiry-answers')).toBeNull();
  });

  it('Given empty answers / When rendered / Then it falls back to the notes text', () => {
    renderPanel([act({ notes: 'NOTES FALLBACK', metadata: meta({ answers: {}, answers_order: [] }) })]);
    expect(screen.getByText('NOTES FALLBACK')).toBeTruthy();
  });

  it('Given an XSS payload in a label and value / When rendered / Then it is plain text and no element is injected', () => {
    const { container } = renderPanel([act({ metadata: meta({ answers: { '<img src=x onerror=alert(1)>': '<script>alert(1)</script><b>bold</b>' } }) })]);
    expect(screen.getByText('<script>alert(1)</script><b>bold</b>')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('dd b')).toBeNull();
  });

  it('Given an https page_url / When rendered / Then it is a new-tab link with noopener noreferrer', () => {
    renderPanel([act({ metadata: meta({ page_url: 'https://shop.example/p/oak?x=1' }) })]);
    const a = screen.getByTestId('enquiry-page-link');
    expect(a.getAttribute('href')).toBe('https://shop.example/p/oak?x=1');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('Given a javascript: page_url / When rendered / Then no link is created', () => {
    renderPanel([act({ metadata: meta({ page_url: 'javascript:alert(1)' }) })]);
    expect(screen.queryByTestId('enquiry-page-link')).toBeNull();
  });

  it('Given a data: page_url / When rendered / Then no link is created', () => {
    renderPanel([act({ metadata: meta({ page_url: 'data:text/html,x' }) })]);
    expect(screen.queryByTestId('enquiry-page-link')).toBeNull();
  });

  it('Given a very long unbroken value / When rendered / Then the cell wraps (no horizontal overflow classes missing)', () => {
    renderPanel([act({ metadata: meta({ answers: { Long: 'x'.repeat(3000) } }) })]);
    const dd = screen.getByTestId('enquiry-answers').querySelector('dd')!;
    expect(dd.className).toContain('break-words');
    expect(dd.className).toContain('[overflow-wrap:anywhere]');
  });

  it('Given the source badge and form link / When answers exist / Then they still render', () => {
    renderPanel([act({ metadata: meta({ form_id: F, submission_id: S, answers: { A: '1' } }) })]);
    expect(screen.getByText('StoreFront - Quote request')).toBeTruthy();
    expect(screen.getByTestId('form-response-link')).toBeTruthy();
  });
});
