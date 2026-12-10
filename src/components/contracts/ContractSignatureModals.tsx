import React, { useEffect, useState } from 'react';
import { Alert, Button, FileUpload, Modal, Select, Stack, TextField, Textarea } from '@so360/design-system';
import { contractService, type CrmContractDetail, type SignTemplateOption } from '../../services/contractService';
import { describeApiError } from '../../utils/apiErrorMessage';

interface SendProps {
    open: boolean;
    contract: CrmContractDetail;
    /** Customer name, offered as the first signer's company. */
    customerName: string;
    onClose: () => void;
    onSent: () => void;
}

/** Send for signature: pick the Sign template and the signer, then Sign emails the invitation. */
export const SendForSignatureModal: React.FC<SendProps> = ({ open, contract, customerName, onClose, onSent }) => {
    const [templates, setTemplates] = useState<SignTemplateOption[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [templateId, setTemplateId] = useState('');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setLoadError(null);
        contractService.listSignTemplates().then(setTemplates).catch((e) => setLoadError(describeApiError(e, 'Could not load signature templates')));
    }, [open]);

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

    const onSend = async () => {
        setSubmitted(true);
        if (!templateId || !name.trim() || !emailValid) return;
        setSaving(true);
        setFailure(null);
        try {
            await contractService.sendForSignature(contract.id, {
                template_id: templateId,
                signers: [{ name: name.trim(), email: email.trim() }],
            });
            setSubmitted(false);
            onSent();
        } catch (e) {
            setFailure(describeApiError(e, 'Could not send this contract for signature'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            dismissible={!saving}
            title="Send for signature"
            description={`${contract.contract_number}${customerName ? ` · ${customerName}` : ''}`}
            name="send-contract-for-signature"
            footer={(
                <>
                    <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button onClick={() => void onSend()} disabled={saving || !!loadError}>{saving ? 'Sending…' : 'Send'}</Button>
                </>
            )}
        >
            <Stack gap="default">
                {loadError && <Alert variant="error" title="Templates unavailable">{loadError}</Alert>}
                {failure && <Alert variant="error" title="Not sent">{failure}</Alert>}
                <Select
                    label="Contract template" name="sign-template" required placeholder="Select template" value={templateId}
                    options={templates.map((t) => ({ value: t.id, label: t.name }))}
                    error={submitted && !templateId ? 'Choose a template' : undefined}
                    onValueChange={setTemplateId}
                />
                <TextField
                    label="Signer name" name="signer-name" required value={name}
                    error={submitted && !name.trim() ? 'Signer name is required' : undefined}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                />
                <TextField
                    label="Signer email" name="signer-email" type="email" required value={email}
                    error={submitted && !emailValid ? 'Enter a valid email address' : undefined}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                />
            </Stack>
        </Modal>
    );
};

interface OfflineProps {
    open: boolean;
    contract: CrmContractDetail;
    onClose: () => void;
    onActivated: () => void;
}

/** Mark signed offline: activates a paper-signed contract; needs the signed copy and a reason. */
export const MarkSignedOfflineModal: React.FC<OfflineProps> = ({ open, contract, onClose, onActivated }) => {
    const [reason, setReason] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    const dealId = contract.deal_id ?? null;

    const onConfirm = async () => {
        setSubmitted(true);
        if (!dealId || !reason.trim() || files.length === 0) return;
        setSaving(true);
        setFailure(null);
        try {
            const evidence = await contractService.uploadEvidence(dealId, files[0]);
            await contractService.activate(contract.id, { signed_offline: true, evidence_document_id: evidence, reason: reason.trim() });
            setSubmitted(false);
            setReason('');
            setFiles([]);
            onActivated();
        } catch (e) {
            setFailure(describeApiError(e, 'Could not activate this contract'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            dismissible={!saving}
            title="Mark signed offline and activate"
            description="Use this for a contract signed on paper. The signed copy is kept as evidence and the rate card is bound."
            name="mark-contract-signed-offline"
            footer={(
                <>
                    <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button onClick={() => void onConfirm()} disabled={saving || !dealId}>{saving ? 'Activating…' : 'Activate'}</Button>
                </>
            )}
        >
            <Stack gap="default">
                {!dealId && (
                    <Alert variant="warning" title="Link a deal first">
                        The signed copy is stored on the contract's deal. Edit the contract to link a deal, then try again.
                    </Alert>
                )}
                {failure && <Alert variant="error" title="Not activated">{failure}</Alert>}
                <FileUpload
                    name="offline-evidence" label="Signed copy" required prompt="Upload the signed contract" accept=".pdf,.png,.jpg,.jpeg"
                    value={files} onChange={setFiles} disabled={saving || !dealId}
                    error={submitted && files.length === 0 ? 'Attach the signed copy' : undefined}
                />
                <Textarea
                    label="Reason" name="offline-reason" rows={3} required value={reason}
                    error={submitted && !reason.trim() ? 'Reason is required' : undefined}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setReason(e.target.value)}
                />
            </Stack>
        </Modal>
    );
};
