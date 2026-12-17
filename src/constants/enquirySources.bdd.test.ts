import { describe, it, expect } from 'vitest';
import { activitySourceOf, enquirySourceLabel, formResponseHref, safeHttpUrl, enquiryAnswerRows, ENQUIRY_SOURCES } from './enquirySources';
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

describe('new StoreFront sources (Pulse 02894917)', () => {
  it.each([
    ['storefront_newsletter', 'StoreFront - Newsletter'],
    ['storefront_back_in_stock', 'StoreFront - Back in Stock'],
    ['storefront_review', 'StoreFront - Review'],
    ['storefront_quote', 'StoreFront - Quote request'],
    ['storefront_prescription', 'StoreFront - Prescription'],
  ])('Given %s / When labelling and resolving / Then it reads %s and is a filter option', (v, label) => {
    expect(enquirySourceLabel(v)).toBe(label);
    expect(activitySourceOf({ source_type: v })).toBe(v);
    expect(ENQUIRY_SOURCES.some((s) => s.value === v)).toBe(true);
  });
});

describe('safeHttpUrl', () => {
  it('Given http and https urls / Then they are returned', () => {
    expect(safeHttpUrl('https://shop.example/p?a=1')).toBe('https://shop.example/p?a=1');
    expect(safeHttpUrl('http://shop.example/')).toBe('http://shop.example/');
  });
  it('Given javascript:, data: or garbage / Then null', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<b>x</b>')).toBeNull();
    expect(safeHttpUrl('not a url')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
    expect(safeHttpUrl(42)).toBeNull();
  });
});

describe('enquiryAnswerRows', () => {
  it('Given answers and an order / Then rows follow the order, unlisted labels trail', () => {
    expect(enquiryAnswerRows({ answers: { A: '1', B: '2', C: '3' }, answers_order: ['C', 'A'] })).toEqual([['C', '3'], ['A', '1'], ['B', '2']]);
  });
  it('Given an order naming a missing label / Then it is ignored', () => {
    expect(enquiryAnswerRows({ answers: { A: '1' }, answers_order: ['Z', 'A'] })).toEqual([['A', '1']]);
  });
  it('Given no answers, an empty object, an array or null metadata / Then no rows', () => {
    expect(enquiryAnswerRows({})).toEqual([]);
    expect(enquiryAnswerRows({ answers: {} })).toEqual([]);
    expect(enquiryAnswerRows({ answers: ['x'] })).toEqual([]);
    expect(enquiryAnswerRows(null)).toEqual([]);
  });
  it('Given blank and non-string values / Then blanks are dropped and objects stringified', () => {
    expect(enquiryAnswerRows({ answers: { A: '  ', B: null, C: { x: 1 } } })).toEqual([['C', '{"x":1}']]);
  });
});
