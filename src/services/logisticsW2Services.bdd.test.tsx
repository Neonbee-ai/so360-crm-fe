/**
 * BDD Spec - freightRatingService and the signature methods of contractService
 * (Pulse 2e160392 W2.4, Pulse a9d1aecf W2.5): the exact CRM-BE routes and bodies the
 * Rate from card, Send for signature, Refresh and Activate actions call.
 */
import { vi, describe, it, expect, beforeEach } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const documents = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('./crmService', () => ({ crmApiClient: api, customersApi: {}, documentsApi: documents }));

import { freightRatingService } from './freightRatingService';
import { contractService } from './contractService';

const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('freightRatingService.rateFromCard', () => {
  const lane = { origin_label: 'Dubai', destination_label: 'Mumbai', origin: { country_code: 'AE' }, destination: { country_code: 'IN' }, shipping_method: 'air_freight', weight_kg: 120 };

  it('Given lanes When rated Then it POSTs quotes/:id/lines/rate-from-card with { lines }', async () => {
    api.post.mockResolvedValue({ lanes: [{ index: 0, status: 'rated', warnings: [] }] });
    const res = await freightRatingService.rateFromCard('quote-1', [lane]);
    expect(api.post).toHaveBeenCalledWith('/quotes/quote-1/lines/rate-from-card', { lines: [lane] });
    expect(res.lanes[0].status).toBe('rated');
  });

  it('Given an unrated result When rated Then the reason and warnings are passed back untouched', async () => {
    api.post.mockResolvedValue({ lanes: [{ index: 0, status: 'unrated', reason: 'No rate', warnings: ['w1'] }] });
    const res = await freightRatingService.rateFromCard('quote-1', [lane]);
    expect(res.lanes[0]).toMatchObject({ status: 'unrated', reason: 'No rate', warnings: ['w1'] });
  });

  it('Given the API fails (403 flag off) When rated Then the error propagates with its status', async () => {
    api.post.mockRejectedValue(apiError('Freight quotes are not enabled', 403));
    await expect(freightRatingService.rateFromCard('quote-1', [lane])).rejects.toMatchObject({ status: 403 });
  });

  it('Given a network failure When rated Then the rejection propagates', async () => {
    api.post.mockRejectedValue(new Error('Failed to fetch'));
    await expect(freightRatingService.rateFromCard('quote-1', [lane])).rejects.toThrow('Failed to fetch');
  });
});

describe('contractService signature methods', () => {
  it('Given the Sign templates route When listed Then GET contracts/sign-templates returns a list', async () => {
    api.get.mockResolvedValue([{ id: 't1', name: 'Freight contract' }]);
    expect(await contractService.listSignTemplates()).toEqual([{ id: 't1', name: 'Freight contract' }]);
    expect(api.get).toHaveBeenCalledWith('/contracts/sign-templates');
  });

  it('Given a wrapped list response When templates are listed Then the rows are unwrapped', async () => {
    api.get.mockResolvedValue({ data: [{ id: 't1', name: 'A' }] });
    expect(await contractService.listSignTemplates()).toEqual([{ id: 't1', name: 'A' }]);
  });

  it('Given no templates When listed Then an empty list comes back', async () => {
    api.get.mockResolvedValue(null);
    expect(await contractService.listSignTemplates()).toEqual([]);
  });

  it('Given a draft contract When sent for signature Then it POSTs contracts/:id/send-for-signature with the body', async () => {
    api.post.mockResolvedValue({ data: { id: 'c1', status: 'pending_signature' } });
    const body = { template_id: 't1', signers: [{ name: 'Asha', email: 'a@x.test' }] };
    const res = await contractService.sendForSignature('c1', body);
    expect(api.post).toHaveBeenCalledWith('/contracts/c1/send-for-signature', body);
    expect(res).toMatchObject({ id: 'c1', status: 'pending_signature' });
  });

  it('Given Sign is down When sending Then the 502 propagates', async () => {
    api.post.mockRejectedValue(apiError('Sign could not create the signature request', 502));
    await expect(contractService.sendForSignature('c1', { template_id: 't', signers: [] })).rejects.toMatchObject({ status: 502 });
  });

  it('Given a pending contract When the signature status is refreshed Then it POSTs contracts/:id/sync-signature', async () => {
    api.post.mockResolvedValue({ id: 'c1', status: 'signed' });
    const res = await contractService.syncSignature('c1');
    expect(api.post).toHaveBeenCalledWith('/contracts/c1/sync-signature', {});
    expect(res.status).toBe('signed');
  });

  it('Given a contract When activated without a body Then it POSTs an empty body to contracts/:id/activate', async () => {
    api.post.mockResolvedValue({ id: 'c1', status: 'active' });
    await contractService.activate('c1');
    expect(api.post).toHaveBeenCalledWith('/contracts/c1/activate', {});
  });

  it('Given offline evidence When activated Then signed_offline, evidence id and reason are sent', async () => {
    api.post.mockResolvedValue({ id: 'c1', status: 'active' });
    await contractService.activate('c1', { signed_offline: true, evidence_document_id: 'doc-1', reason: 'Paper' });
    expect(api.post).toHaveBeenCalledWith('/contracts/c1/activate', { signed_offline: true, evidence_document_id: 'doc-1', reason: 'Paper' });
  });

  it('Given an unsigned contract When activated Then the 409 propagates', async () => {
    api.post.mockRejectedValue(apiError('A draft contract cannot move to active', 409));
    await expect(contractService.activate('c1')).rejects.toMatchObject({ status: 409 });
  });

  it('Given a signed copy and a contract with a deal When evidence is uploaded Then it is stored on the deal and the document id is returned', async () => {
    documents.upload.mockResolvedValue({ id: 'doc-9' });
    const file = new File(['x'], 'signed.pdf', { type: 'application/pdf' });
    expect(await contractService.uploadEvidence({ contractId: 'c1', dealId: 'deal-1' }, file)).toBe('doc-9');
    expect(documents.upload).toHaveBeenCalledWith(file, { deal_id: 'deal-1' });
  });

  it('Given the upload fails When evidence is uploaded Then the error propagates', async () => {
    documents.upload.mockRejectedValue(apiError('too large', 413));
    await expect(contractService.uploadEvidence('deal-1', new File(['x'], 'a.pdf'))).rejects.toMatchObject({ status: 413 });
  });
});
