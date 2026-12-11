/**
 * BDD Spec - RateFromCardModal (Pulse 2e160392, W2.4)
 *
 * Rate from card on a quote: validates the lane, calls the rating service, shows the
 * rated result with warnings, or the reason when the card has no price (quote untouched).
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

const rateFromCard = vi.hoisted(() => vi.fn());
vi.mock('../../services/freightRatingService', () => ({ freightRatingService: { rateFromCard } }));

import { RateFromCardModal } from './RateFromCardModal';

const QUOTE = 'quote-1';
const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });

const renderModal = (over: Record<string, unknown> = {}) => {
  const props = {
    open: true,
    quoteId: QUOTE,
    freightLines: [{ id: 'line-1', label: 'Dubai to Mumbai air' }],
    onClose: vi.fn(),
    onRated: vi.fn(),
    ...over,
  };
  render(<RateFromCardModal {...(props as any)} />);
  return props as { onClose: ReturnType<typeof vi.fn>; onRated: ReturnType<typeof vi.fn> };
};

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillValid = () => {
  type('Origin', 'Dubai');
  type('Destination', 'Mumbai');
  type('Origin country', 'AE');
  type('Destination country', 'IN');
  fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'air_freight' } });
  fireEvent.change(screen.getByLabelText(/weight/i), { target: { value: '120' } });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: /^rate lane/i }));

const rated = (over: Record<string, unknown> = {}) => ({
  index: 0,
  line_id: null,
  status: 'rated',
  currency: 'AED',
  chargeable_weight_kg: 150,
  subtotal: 690,
  warnings: [],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RateFromCardModal', () => {
  describe('Given the modal is closed', () => {
    it('When rendered Then no dialog is shown', () => {
      renderModal({ open: false });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('Given the modal is open', () => {
    it('When rendered Then the Rate from card dialog shows the lane fields and a Rate lane action', () => {
      renderModal();
      expect(screen.getByRole('dialog', { name: 'Rate from card' })).toBeTruthy();
      for (const label of ['Origin', 'Destination', 'Origin country', 'Destination country', 'Mode']) {
        expect(screen.getByLabelText(label)).toBeTruthy();
      }
      expect(screen.getByRole('button', { name: /^rate lane/i })).toBeTruthy();
    });

    it('When the quote has freight lines Then they can be chosen to replace', () => {
      renderModal();
      expect(screen.getByRole('option', { name: /Replace: Dubai to Mumbai air/ })).toBeTruthy();
      expect(screen.getByRole('option', { name: /Add as new lines/ })).toBeTruthy();
    });

    it('When the quote has no freight lines Then there is no replace choice', () => {
      renderModal({ freightLines: [] });
      expect(screen.queryByRole('option', { name: /Replace:/ })).toBeNull();
    });
  });

  describe('Given required fields are missing', () => {
    it('When Rate lane is pressed on an empty form Then nothing is sent and a weight-or-volume message is shown', () => {
      renderModal();
      submit();
      expect(rateFromCard).not.toHaveBeenCalled();
      // the message sits on both the weight and the volume field
      expect(screen.getAllByText('Enter a weight or a volume').length).toBeGreaterThan(0);
    });

    it('When only weight is missing Then nothing is sent', () => {
      renderModal();
      fillValid();
      fireEvent.change(screen.getByLabelText(/weight/i), { target: { value: '' } });
      submit();
      expect(rateFromCard).not.toHaveBeenCalled();
    });

    it('When the mode is not chosen Then nothing is sent', () => {
      renderModal();
      fillValid();
      fireEvent.change(screen.getByLabelText('Mode'), { target: { value: '' } });
      submit();
      expect(rateFromCard).not.toHaveBeenCalled();
    });

    it('When the destination country is blank Then nothing is sent', () => {
      renderModal();
      fillValid();
      type('Destination country', '   ');
      submit();
      expect(rateFromCard).not.toHaveBeenCalled();
    });
  });

  describe('Given a complete lane', () => {
    it('When Rate lane is pressed Then the quote id and the trimmed lane are sent', async () => {
      rateFromCard.mockResolvedValue({ lanes: [rated()] });
      renderModal();
      fillValid();
      type('Origin', '  Dubai  ');
      type('Origin city', 'Jebel Ali');
      submit();
      await waitFor(() => expect(rateFromCard).toHaveBeenCalledTimes(1));
      const [quoteId, lines] = rateFromCard.mock.calls[0];
      expect(quoteId).toBe(QUOTE);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({
        origin_label: 'Dubai',
        destination_label: 'Mumbai',
        origin: { country_code: 'AE', city: 'Jebel Ali' },
        destination: { country_code: 'IN' },
        shipping_method: 'air_freight',
        weight_kg: 120,
      });
      expect(lines[0]).not.toHaveProperty('line_id');
    });

    it('When volume is given instead of weight Then it is sent as volume_cbm', async () => {
      rateFromCard.mockResolvedValue({ lanes: [rated()] });
      renderModal();
      fillValid();
      fireEvent.change(screen.getByLabelText(/weight/i), { target: { value: '' } });
      fireEvent.change(screen.getByLabelText(/volume/i), { target: { value: '2.5' } });
      submit();
      await waitFor(() => expect(rateFromCard).toHaveBeenCalled());
      expect(rateFromCard.mock.calls[0][1][0]).toMatchObject({ volume_cbm: 2.5 });
      expect(rateFromCard.mock.calls[0][1][0]).not.toHaveProperty('weight_kg');
    });

    it('When an existing line is chosen to replace Then its id is sent as line_id', async () => {
      rateFromCard.mockResolvedValue({ lanes: [rated({ line_id: 'line-1' })] });
      renderModal();
      fillValid();
      fireEvent.change(screen.getByLabelText('Apply to'), { target: { value: 'line-1' } });
      submit();
      await waitFor(() => expect(rateFromCard).toHaveBeenCalled());
      expect(rateFromCard.mock.calls[0][1][0].line_id).toBe('line-1');
    });
  });

  describe('Given the card prices the lane', () => {
    it('When rated Then a Lane rated confirmation with the chargeable weight is shown and Done replaces Cancel', async () => {
      rateFromCard.mockResolvedValue({ lanes: [rated()] });
      renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('Lane rated')).toBeTruthy();
      expect(screen.getByText(/150 kg/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    });

    it('When Done is pressed Then the dialog closes and the quote is told to refresh', async () => {
      rateFromCard.mockResolvedValue({ lanes: [rated()] });
      const { onClose, onRated } = renderModal();
      fillValid();
      submit();
      fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onRated).toHaveBeenCalledTimes(1);
    });

    it('When the rating carries warnings Then each warning is shown to the user', async () => {
      rateFromCard.mockResolvedValue({ lanes: [rated({ warnings: ['Dimensional weight applied', 'Card expires in 5 days'] })] });
      renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('Dimensional weight applied')).toBeTruthy();
      expect(screen.getByText('Card expires in 5 days')).toBeTruthy();
    });
  });

  describe('Given the card has no price for the lane', () => {
    const unrated = { index: 0, line_id: null, status: 'unrated', reason: 'No rate for AE to IN by air', currency: null, chargeable_weight_kg: null, subtotal: null, warnings: [] };

    it('When rated Then the reason is shown and the quote is said to be unchanged', async () => {
      rateFromCard.mockResolvedValue({ lanes: [unrated] });
      renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('No price from the card')).toBeTruthy();
      expect(screen.getByText(/No rate for AE to IN by air/)).toBeTruthy();
      expect(screen.getByText(/The quote was not changed/)).toBeTruthy();
      expect(screen.queryByText('Lane rated')).toBeNull();
    });

    it('When the user then cancels Then the quote is not refreshed', async () => {
      rateFromCard.mockResolvedValue({ lanes: [unrated] });
      const { onClose, onRated } = renderModal();
      fillValid();
      submit();
      await screen.findByText('No price from the card');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onRated).not.toHaveBeenCalled();
    });

    it('When the unrated lane carries warnings Then they are shown too', async () => {
      rateFromCard.mockResolvedValue({ lanes: [{ ...unrated, warnings: ['Card is still a draft'] }] });
      renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('Card is still a draft')).toBeTruthy();
    });
  });

  describe('Given the rating call fails', () => {
    it('When the API explains a 4xx Then its message is shown under Not rated and nothing is reported rated', async () => {
      rateFromCard.mockRejectedValue(apiError('Only a draft quote can be rated (this one is sent)', 409));
      const { onRated } = renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('Not rated')).toBeTruthy();
      expect(screen.getByText(/Only a draft quote can be rated/)).toBeTruthy();
      expect(onRated).not.toHaveBeenCalled();
    });

    it('When the rating service is unavailable (502) Then a generic message is shown, not the raw error', async () => {
      rateFromCard.mockRejectedValue(apiError('Rating is unavailable right now: fulfillment_unavailable: fetch failed', 502));
      renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('Could not rate this lane')).toBeTruthy();
      expect(screen.queryByText(/fulfillment_unavailable/)).toBeNull();
    });

    it('When the network fails Then the generic message is shown and the form stays editable for a retry', async () => {
      rateFromCard.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce({ lanes: [rated()] });
      renderModal();
      fillValid();
      submit();
      expect(await screen.findByText('Could not rate this lane')).toBeTruthy();
      submit();
      expect(await screen.findByText('Lane rated')).toBeTruthy();
      expect(rateFromCard).toHaveBeenCalledTimes(2);
    });
  });

  describe('Given the user cancels before rating', () => {
    it('When Cancel is pressed Then the dialog closes without refreshing the quote', () => {
      const { onClose, onRated } = renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onRated).not.toHaveBeenCalled();
      expect(rateFromCard).not.toHaveBeenCalled();
    });
  });
});
