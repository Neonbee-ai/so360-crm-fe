/**
 * BDD Spec - SendForSignatureModal and MarkSignedOfflineModal (Pulse a9d1aecf, W2.5)
 *
 * Send for signature: template + signer validation, send, errors.
 * Mark signed offline: signed copy (Comb FileUpload) + reason are required; the copy is
 * uploaded to the contract's deal, then the contract is activated with the evidence id.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

const svc = vi.hoisted(() => ({
  listSignTemplates: vi.fn(),
  sendForSignature: vi.fn(),
  uploadEvidence: vi.fn(),
  activate: vi.fn(),
}));
vi.mock('../../services/contractService', () => ({ contractService: svc }));

import { SendForSignatureModal, MarkSignedOfflineModal } from './ContractSignatureModals';

const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });
const contract = (over: Record<string, unknown> = {}) =>
  ({ id: 'contract-1', title: 'Annual lane contract', status: 'draft', customer_id: 'cust-1', deal_id: 'deal-1', ...over }) as any;

const TEMPLATES = [
  { id: 'tpl-1', name: 'Freight contract' },
  { id: 'tpl-2', name: 'Courier contract' },
];

beforeEach(() => {
  vi.clearAllMocks();
  svc.listSignTemplates.mockResolvedValue(TEMPLATES);
});

describe('SendForSignatureModal', () => {
  const renderSend = (over: Record<string, unknown> = {}) => {
    const props = { open: true, contract: contract(), customerName: 'Customer LLC', onClose: vi.fn(), onSent: vi.fn(), ...over };
    render(<SendForSignatureModal {...(props as any)} />);
    return props as { onClose: ReturnType<typeof vi.fn>; onSent: ReturnType<typeof vi.fn> };
  };
  const fillValid = async () => {
    await screen.findByRole('option', { name: 'Freight contract' });
    fireEvent.change(screen.getByLabelText('Contract template'), { target: { value: 'tpl-1' } });
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: '  Asha Rao ' } });
    fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: ' asha@customer.test ' } });
  };
  const send = () => fireEvent.click(screen.getByRole('button', { name: /^send/i }));

  describe('Given the modal is closed', () => {
    it('When rendered Then no dialog is shown and templates are not fetched', () => {
      renderSend({ open: false });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(svc.listSignTemplates).not.toHaveBeenCalled();
    });
  });

  describe('Given the modal opens', () => {
    it('When rendered Then the Send for signature dialog lists the Sign templates', async () => {
      renderSend();
      expect(screen.getByRole('dialog', { name: 'Send for signature' })).toBeTruthy();
      expect(await screen.findByRole('option', { name: 'Freight contract' })).toBeTruthy();
      expect(screen.getByRole('option', { name: 'Courier contract' })).toBeTruthy();
      expect(svc.listSignTemplates).toHaveBeenCalledTimes(1);
    });

    it('When the templates cannot be loaded Then a Templates unavailable alert is shown', async () => {
      svc.listSignTemplates.mockRejectedValue(apiError('Sign could not list templates', 403));
      renderSend();
      expect(await screen.findByText('Templates unavailable')).toBeTruthy();
      expect(screen.getByText(/Sign could not list templates/)).toBeTruthy();
    });

    it('When the Sign service is down (network) Then the alert uses the generic message', async () => {
      svc.listSignTemplates.mockRejectedValue(new Error('Failed to fetch'));
      renderSend();
      expect(await screen.findByText('Could not load signature templates')).toBeTruthy();
    });
  });

  describe('Given incomplete input', () => {
    it('When Send is pressed with nothing filled Then nothing is sent', async () => {
      const { onSent } = renderSend();
      await screen.findByRole('option', { name: 'Freight contract' });
      send();
      expect(svc.sendForSignature).not.toHaveBeenCalled();
      expect(onSent).not.toHaveBeenCalled();
    });

    it('When the email is not valid Then nothing is sent', async () => {
      renderSend();
      await fillValid();
      fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: 'not-an-email' } });
      send();
      expect(svc.sendForSignature).not.toHaveBeenCalled();
    });

    it('When no template is chosen Then nothing is sent', async () => {
      renderSend();
      await fillValid();
      fireEvent.change(screen.getByLabelText('Contract template'), { target: { value: '' } });
      send();
      expect(svc.sendForSignature).not.toHaveBeenCalled();
    });

    it('When the signer name is blank Then nothing is sent', async () => {
      renderSend();
      await fillValid();
      fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: '   ' } });
      send();
      expect(svc.sendForSignature).not.toHaveBeenCalled();
    });
  });

  describe('Given valid input', () => {
    it('When Send is pressed Then the contract is sent with the template and the trimmed signer and onSent fires', async () => {
      svc.sendForSignature.mockResolvedValue({ id: 'contract-1', status: 'pending_signature' });
      const { onSent } = renderSend();
      await fillValid();
      send();
      await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
      expect(svc.sendForSignature).toHaveBeenCalledWith('contract-1', {
        template_id: 'tpl-1',
        signers: [{ name: 'Asha Rao', email: 'asha@customer.test' }],
      });
    });
  });

  describe('Given Sign or the API fails', () => {
    it('When the API explains a 409 Then it is shown under Not sent and onSent is not called', async () => {
      svc.sendForSignature.mockRejectedValue(apiError('A signed contract cannot move to pending_signature', 409));
      const { onSent } = renderSend();
      await fillValid();
      send();
      expect(await screen.findByText('Not sent')).toBeTruthy();
      expect(screen.getByText(/cannot move to pending_signature/)).toBeTruthy();
      expect(onSent).not.toHaveBeenCalled();
    });

    it('When Sign is unreachable (502) Then the generic message is shown, not the raw gateway text', async () => {
      svc.sendForSignature.mockRejectedValue(apiError('Sign could not create the signature request: sign_unavailable: fetch failed', 502));
      const { onSent } = renderSend();
      await fillValid();
      send();
      expect(await screen.findByText('Could not send this contract for signature')).toBeTruthy();
      expect(screen.queryByText(/sign_unavailable/)).toBeNull();
      expect(onSent).not.toHaveBeenCalled();
    });
  });

  describe('Given the user changes their mind', () => {
    it('When Cancel is pressed Then the dialog closes and nothing is sent', async () => {
      const { onClose } = renderSend();
      await screen.findByRole('option', { name: 'Freight contract' });
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(svc.sendForSignature).not.toHaveBeenCalled();
    });
  });
});

describe('MarkSignedOfflineModal', () => {
  const renderOffline = (over: Record<string, unknown> = {}) => {
    const props = { open: true, contract: contract({ status: 'pending_signature' }), onClose: vi.fn(), onActivated: vi.fn(), ...over };
    render(<MarkSignedOfflineModal {...(props as any)} />);
    return props as { onClose: ReturnType<typeof vi.fn>; onActivated: ReturnType<typeof vi.fn> };
  };
  const fileInput = () => document.querySelector('input[type="file"]') as HTMLInputElement;
  const attach = (name = 'signed.pdf') => {
    const file = new File(['pdf'], name, { type: 'application/pdf' });
    fireEvent.change(fileInput(), { target: { files: [file] } });
    return file;
  };
  const reason = (value: string) => fireEvent.change(screen.getByLabelText('Reason'), { target: { value } });
  const activate = () => fireEvent.click(screen.getByRole('button', { name: /^activate/i }));

  describe('Given the modal is closed', () => {
    it('When rendered Then no dialog is shown', () => {
      renderOffline({ open: false });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('Given the modal is open on a contract with a deal', () => {
    it('When rendered Then the signed copy upload (Comb FileUpload) and the reason field are shown', () => {
      renderOffline();
      expect(screen.getByRole('dialog', { name: /Mark signed offline/ })).toBeTruthy();
      expect(fileInput()).toBeTruthy();
      expect(fileInput().getAttribute('name')).toBe('offline-evidence');
      expect(screen.getByText('Upload the signed contract')).toBeTruthy();
      expect(screen.getByLabelText('Reason')).toBeTruthy();
      expect(screen.queryByText('Link a deal first')).toBeNull();
    });

    it('When rendered Then only document and image types are accepted for the signed copy', () => {
      renderOffline();
      const accept = fileInput().getAttribute('accept') ?? '';
      expect(accept).toContain('.pdf');
      expect(accept).not.toContain('.exe');
    });
  });

  describe('Given the contract has no deal', () => {
    it('When rendered Then no deal warning is shown and Activate is enabled', () => {
      renderOffline({ contract: contract({ deal_id: null }) });
      expect(screen.queryByText('Link a deal first')).toBeNull();
      expect((screen.getByRole('button', { name: /^activate/i }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('When the signed copy and reason are given Then the copy is attached to the contract and the contract activated', async () => {
      svc.uploadEvidence.mockResolvedValue('doc-2');
      svc.activate.mockResolvedValue({ id: 'contract-1', status: 'active' });
      const { onActivated } = renderOffline({ contract: contract({ deal_id: null }) });
      const file = attach();
      reason('Signed on paper');
      activate();
      await waitFor(() => expect(onActivated).toHaveBeenCalledTimes(1));
      expect(svc.uploadEvidence).toHaveBeenCalledWith({ contractId: 'contract-1', dealId: null }, file);
      expect(svc.activate).toHaveBeenCalledWith('contract-1', expect.objectContaining({ evidence_document_id: 'doc-2' }));
    });
  });

  describe('Given the evidence or the reason is missing', () => {
    it('When nothing is provided Then nothing is uploaded or activated', () => {
      const { onActivated } = renderOffline();
      activate();
      expect(svc.uploadEvidence).not.toHaveBeenCalled();
      expect(svc.activate).not.toHaveBeenCalled();
      expect(onActivated).not.toHaveBeenCalled();
    });

    it('When the signed copy is attached but the reason is blank Then nothing is uploaded or activated', () => {
      renderOffline();
      attach();
      reason('   ');
      activate();
      expect(svc.uploadEvidence).not.toHaveBeenCalled();
      expect(svc.activate).not.toHaveBeenCalled();
    });

    it('When the reason is given but no signed copy is attached Then nothing is uploaded or activated', () => {
      renderOffline();
      reason('Signed on paper at the branch');
      activate();
      expect(svc.uploadEvidence).not.toHaveBeenCalled();
      expect(svc.activate).not.toHaveBeenCalled();
    });
  });

  describe('Given the signed copy and a reason', () => {
    it('When Activate is pressed Then the copy is uploaded to the deal and the contract activated with the evidence id and trimmed reason', async () => {
      svc.uploadEvidence.mockResolvedValue('doc-1');
      svc.activate.mockResolvedValue({ id: 'contract-1', status: 'active' });
      const { onActivated } = renderOffline();
      const file = attach();
      reason('  Signed on paper at the branch ');
      activate();
      await waitFor(() => expect(onActivated).toHaveBeenCalledTimes(1));
      expect(svc.uploadEvidence).toHaveBeenCalledWith({ contractId: 'contract-1', dealId: 'deal-1' }, file);
      expect(svc.activate).toHaveBeenCalledWith('contract-1', {
        signed_offline: true,
        evidence_document_id: 'doc-1',
        reason: 'Signed on paper at the branch',
      });
      expect(svc.uploadEvidence.mock.invocationCallOrder[0]).toBeLessThan(svc.activate.mock.invocationCallOrder[0]);
    });
  });

  describe('Given the upload or the activation fails', () => {
    it('When the upload fails Then Not activated is shown and the contract is not activated', async () => {
      svc.uploadEvidence.mockRejectedValue(apiError('File type not allowed', 400));
      const { onActivated } = renderOffline();
      attach();
      reason('Paper');
      activate();
      expect(await screen.findByText('Not activated')).toBeTruthy();
      expect(screen.getByText(/File type not allowed/)).toBeTruthy();
      expect(svc.activate).not.toHaveBeenCalled();
      expect(onActivated).not.toHaveBeenCalled();
    });

    it('When the API refuses activation with a 409 Then its message is shown and onActivated is not called', async () => {
      svc.uploadEvidence.mockResolvedValue('doc-1');
      svc.activate.mockRejectedValue(apiError('Another active contract overlaps these dates', 409));
      const { onActivated } = renderOffline();
      attach();
      reason('Paper');
      activate();
      expect(await screen.findByText('Not activated')).toBeTruthy();
      expect(screen.getByText(/Another active contract overlaps these dates/)).toBeTruthy();
      expect(onActivated).not.toHaveBeenCalled();
    });

    it('When the rate card bind fails (502) Then the generic message is shown and onActivated is not called', async () => {
      svc.uploadEvidence.mockResolvedValue('doc-1');
      svc.activate.mockRejectedValue(apiError('Fulfillment could not activate the rate card: fulfillment_unavailable', 502));
      const { onActivated } = renderOffline();
      attach();
      reason('Paper');
      activate();
      expect(await screen.findByText('Could not activate this contract')).toBeTruthy();
      expect(onActivated).not.toHaveBeenCalled();
    });

    it('When the network fails Then the generic message is shown and the user can retry', async () => {
      svc.uploadEvidence.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce('doc-2');
      svc.activate.mockResolvedValue({ id: 'contract-1', status: 'active' });
      const { onActivated } = renderOffline();
      attach();
      reason('Paper');
      activate();
      expect(await screen.findByText('Could not activate this contract')).toBeTruthy();
      activate();
      await waitFor(() => expect(onActivated).toHaveBeenCalledTimes(1));
      expect(svc.activate).toHaveBeenCalledWith('contract-1', expect.objectContaining({ evidence_document_id: 'doc-2' }));
    });
  });

  describe('Given the user changes their mind', () => {
    it('When Cancel is pressed Then the dialog closes and nothing is uploaded', () => {
      const { onClose } = renderOffline();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(svc.uploadEvidence).not.toHaveBeenCalled();
    });
  });
});
