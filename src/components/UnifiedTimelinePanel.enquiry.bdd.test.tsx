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
