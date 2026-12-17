import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const svc = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), attach: vi.fn(), createNew: vi.fn() }));
vi.mock('../services/enquiryExceptionsService', () => ({ enquiryExceptionsService: svc }));

import EnquiryReconcilePage from './EnquiryReconcilePage';

const ROW = { id: 'x1', submission_id: 's1', form_id: 'f1', form_name: 'Contact', source_type: 'storefront_contact_us', reason: 'ambiguous_email',
  email: 'a@b.co', message_preview: 'Need a quote', candidate_ids: ['c1', 'c2'], status: 'open', created_at: '2026-12-01T10:00:00Z' };
const DETAIL = { ...ROW, candidates: [
  { id: 'c1', company_name: 'Acme', first_name: null, last_name: null, email: 'a@b.co', phone: null, status: 'new', type: 'lead' },
  { id: 'c2', company_name: 'Acme Ltd', first_name: null, last_name: null, email: 'a@b.co', phone: null, status: 'won', type: 'customer' },
] };

beforeEach(() => {
  Object.values(svc).forEach((f) => f.mockReset());
  svc.list.mockResolvedValue([ROW]);
  svc.get.mockResolvedValue(DETAIL);
  svc.attach.mockResolvedValue({ status: 'resolved' });
  svc.createNew.mockResolvedValue({ status: 'resolved' });
});

describe('EnquiryReconcilePage', () => {
  it('Given queued enquiries / When it loads / Then they are listed with the match count', async () => {
    render(<EnquiryReconcilePage />);
    expect(await screen.findByText('a@b.co')).toBeTruthy();
    expect(screen.getByText('2 records')).toBeTruthy();
    expect(svc.list).toHaveBeenCalledWith('open');
  });

  it('Given nothing queued / When it loads / Then an empty state shows', async () => {
    svc.list.mockResolvedValue([]);
    render(<EnquiryReconcilePage />);
    expect(await screen.findByText('Nothing to reconcile')).toBeTruthy();
  });

  it('Given an open enquiry / When the user attaches to a candidate / Then the chosen record id is sent and the list reloads', async () => {
    render(<EnquiryReconcilePage />);
    await userEvent.click(await screen.findByText('a@b.co'));
    const attach = await screen.findAllByText('Attach here');
    await userEvent.click(attach[1]);
    await waitFor(() => expect(svc.attach).toHaveBeenCalledWith('x1', 'c2'));
    await waitFor(() => expect(svc.list).toHaveBeenCalledTimes(2));
  });

  it('Given an open enquiry / When the user chooses create new / Then createNew is called', async () => {
    render(<EnquiryReconcilePage />);
    await userEvent.click(await screen.findByText('a@b.co'));
    await userEvent.click(await screen.findByText('None of these - create a new lead'));
    await waitFor(() => expect(svc.createNew).toHaveBeenCalledWith('x1'));
    expect(svc.attach).not.toHaveBeenCalled();
  });
});
