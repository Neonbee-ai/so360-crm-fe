import { describe, it, expect } from 'vitest';
import { activitySourceOf, enquirySourceLabel, formResponseHref } from './enquirySources';
import { buildLeadsQuery, DEFAULT_FILTERS } from '../pages/leadsListQuery';

const F = '11111111-1111-4111-8111-111111111111';
const S = '22222222-2222-4222-8222-222222222222';

describe('enquiry source helpers', () => {
  it('Given enquiry metadata / When resolving the source / Then source_type wins', () => {
    expect(activitySourceOf({ source_type: 'storefront_product_help' })).toBe('storefront_product_help');
  });
  it('Given a checkout note / When resolving the source / Then it is storefront_checkout', () => {
    expect(activitySourceOf({ source: 'storefront_checkout' })).toBe('storefront_checkout');
  });
  it('Given no or foreign metadata / When resolving / Then null', () => {
    expect(activitySourceOf(null)).toBeNull();
    expect(activitySourceOf({ source: 'other' })).toBeNull();
  });
  it('Given known and unknown sources / When labelling / Then known ones read as StoreFront - X', () => {
    expect(enquirySourceLabel('storefront_contact_us')).toBe('StoreFront - Contact Us');
    expect(enquirySourceLabel('x')).toBeNull();
  });
  it('Given form and submission ids / When linking / Then the Forms response deep link is built', () => {
    expect(formResponseHref({ form_id: F, submission_id: S })).toBe(`/forms/responses/${F}?submission=${S}`);
  });
  it('Given missing or malformed ids / When linking / Then no link (no injection)', () => {
    expect(formResponseHref({ form_id: F })).toBeNull();
    expect(formResponseHref({ form_id: '../x', submission_id: S })).toBeNull();
    expect(formResponseHref(undefined)).toBeNull();
  });
});

describe('leads list source filter', () => {
  it('Given a source type / When built / Then source_type is sent', () => {
    expect(buildLeadsQuery({ ...DEFAULT_FILTERS, sourceType: 'storefront_product_help' }, null)).toEqual({ source_type: 'storefront_product_help' });
  });
  it('Given All / When built / Then nothing is sent', () => {
    expect(buildLeadsQuery({ ...DEFAULT_FILTERS, sourceType: 'All' }, null)).toEqual({});
  });
});
