import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Badge, Button, Card, ConfirmDialog, DatePicker, DescriptionList, DetailPageTemplate, EmptyState, Modal, Stack, Text, Textarea, Timeline, toast,
} from '@so360/design-system';
import { useBusinessSettings, useShellBridge } from '@so360/shell-context';
import { useFormatters } from '@so360/formatters';
import { contractService, resolveCustomerNames, type CrmContractDetail } from '../services/contractService';
import { describeApiError } from '../utils/apiErrorMessage';
import { useCrmFeatureFlag } from '../hooks/useCrmFeatureFlag';
import {
    CONTRACT_STATUS_META, BILLING_CYCLE_LABELS, BILLING_MODE_LABELS, COMMITMENT_PERIOD_LABELS, VOLUME_UNIT_LABELS,
} from '../utils/contractModel';
import { PersonName } from './targets/targetUi';
import NeuraAiSummaryCard from './components/NeuraAiSummaryCard';
import { MarkSignedOfflineModal, SendForSignatureModal } from '../components/contracts/ContractSignatureModals';

const LIST = '/crm/contracts';
const TRAIL = [{ label: 'Contracts', to: LIST }];

const ContractDetailPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const shell = useShellBridge();
    const canUpdate = (shell?.hasPermission?.('contracts.update') ?? false);
    const activateFlag = useCrmFeatureFlag('action:crm:contracts:activate');
    const canActivate = canUpdate && activateFlag;
    const canTerminate = canActivate;
    const canUseNeuraAi = useCrmFeatureFlag('submodule:crm:neura_ai_copilot');
    const { settings } = useBusinessSettings();
    const formatters = useFormatters({
        currency: settings?.base_currency || 'XXX',
        locale: settings?.document_language,
        timezone: settings?.timezone || 'UTC',
    });

    const [contract, setContract] = useState<CrmContractDetail | null>(null);
    const [customer, setCustomer] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [confirmingCancel, setConfirmingCancel] = useState(false);
    const [terminating, setTerminating] = useState(false);
    const [reason, setReason] = useState('');
    const [effectiveDate, setEffectiveDate] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);
    const [sending, setSending] = useState(false);
    const [markingOffline, setMarkingOffline] = useState(false);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError(null);
        try {
            const c = await contractService.getById(id);
            setContract(c);
            if (c.customer_name) setCustomer(c.customer_name);
            else setCustomer((await resolveCustomerNames([c.customer_id]).catch(() => new Map<string, string>())).get(c.customer_id) ?? '');
        } catch (e) {
            setError(describeApiError(e, 'Could not load this contract'));
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { void load(); }, [load]);

    const reasonError = submitted && !reason.trim() ? 'Reason is required' : undefined;
    const dateError = submitted && !effectiveDate ? 'Effective date is required' : undefined;

    const onTerminate = async () => {
        setSubmitted(true);
        if (!contract || !reason.trim() || !effectiveDate) return;
        setSaving(true);
        try {
            await contractService.terminate(contract.id, { reason: reason.trim(), effective_date: effectiveDate });
            toast.success('Contract terminated');
            setTerminating(false);
            setReason('');
            setEffectiveDate('');
            setSubmitted(false);
            await load();
        } catch (e) {
            toast.error(describeApiError(e, 'Could not terminate this contract'));
        } finally {
            setSaving(false);
        }
    };

    const onCancelContract = async () => {
        if (!contract) return;
        setBusy(true);
        try {
            await contractService.cancel(contract.id);
            setConfirmingCancel(false);
            toast.success('Contract cancelled');
            await load();
        } catch (e) {
            toast.error(describeApiError(e, 'Could not cancel this contract'));
        } finally {
            setBusy(false);
        }
    };

    const openTerminate = () => {
        setEffectiveDate((d) => d || new Date().toISOString().slice(0, 10));
        setTerminating(true);
    };

    const onRefreshSignature = async () => {
        if (!contract) return;
        setBusy(true);
        try {
            const updated = await contractService.syncSignature(contract.id);
            toast.success(updated.status === 'signed' ? 'Contract signed' : updated.status === 'draft' ? 'Signature was not completed; contract is back to draft' : 'Still waiting for the signature');
            await load();
        } catch (e) {
            toast.error(describeApiError(e, 'Could not refresh the signature status'));
        } finally {
            setBusy(false);
        }
    };

    const onActivate = async () => {
        if (!contract) return;
        setBusy(true);
        try {
            await contractService.activate(contract.id);
            toast.success('Contract activated');
            await load();
        } catch (e) {
            toast.error(describeApiError(e, 'Could not activate this contract'));
        } finally {
            setBusy(false);
        }
    };

    if (loading) {
        return <DetailPageTemplate title="Contract" trail={TRAIL} loading />;
    }
    if (error || !contract) {
        return (
            <DetailPageTemplate title="Contract" trail={TRAIL}>
                <EmptyState
                    title="Contract unavailable"
                    description={error ?? 'This contract does not exist or you cannot see it.'}
                    action={{ label: error ? 'Retry' : 'Back to contracts', onClick: () => (error ? void load() : navigate(LIST)) }}
                />
            </DetailPageTemplate>
        );
    }

    const meta = CONTRACT_STATUS_META[contract.status];
    const formatNumber = (n: number) => formatters.formatNumber(n);
    const events = contract.events ?? [];

    const primaryAction = canUpdate && contract.status === 'draft'
        ? <Button onClick={() => setSending(true)}>Send for signature</Button>
        : canUpdate && contract.status === 'pending_signature'
            ? <Button onClick={() => void onRefreshSignature()} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh signature status'}</Button>
            : canActivate && contract.status === 'signed'
                ? <Button onClick={() => void onActivate()} disabled={busy}>{busy ? 'Activating…' : 'Activate contract'}</Button>
                : undefined;
    const overflowActions = [
        ...(canUpdate && contract.status === 'draft' ? [{ label: 'Edit contract', onSelect: () => navigate(`${LIST}/${contract.id}/edit`) }] : []),
        ...(canActivate && (contract.status === 'draft' || contract.status === 'pending_signature')
            ? [{ label: 'Mark signed offline', onSelect: () => setMarkingOffline(true) }] : []),
        ...(canUpdate && (contract.status === 'draft' || contract.status === 'pending_signature' || contract.status === 'signed')
            ? [{ label: 'Cancel contract', danger: true, onSelect: () => setConfirmingCancel(true) }] : []),
        ...(canTerminate && contract.status === 'active'
            ? [{ label: 'Terminate contract', danger: true, onSelect: openTerminate }] : []),
    ];

    return (
        <>
            <DetailPageTemplate
                trail={TRAIL}
                title={contract.title}
                status={<Badge size="sm" tone={meta.tone}>{meta.label}</Badge>}
                meta={<Text tone="muted" size="sm">{contract.contract_number}{customer ? ` · ${customer}` : ''}</Text>}
                primaryAction={primaryAction}
                overflowActions={overflowActions.length > 0 ? overflowActions : undefined}
                sidePanel={(
                    <>
                        <Card title="Owner">
                            {contract.owner_person_id
                                ? <PersonName id={contract.owner_person_id} />
                                : <Text tone="muted">Unassigned</Text>}
                        </Card>
                        <Card title="Validity">
                            <DescriptionList layout="inline" columns={1} items={[
    { label: 'Valid from', value: formatters.formatDate(contract.valid_from) },
    { label: 'Valid to', value: formatters.formatDate(contract.valid_to) },
    { label: 'Signed', value: contract.signed_at ? formatters.formatDate(contract.signed_at) : null, hidden: !contract.signed_at },
    { label: 'Activated', value: contract.activated_at ? formatters.formatDate(contract.activated_at) : null, hidden: !contract.activated_at },
    { label: 'Terminated', value: contract.terminated_at ? formatters.formatDate(contract.terminated_at) : null, hidden: !contract.terminated_at },
]} />
                        </Card>
                        <Card title="Value">
                            <DescriptionList layout="inline" columns={1} items={[
    { label: 'Currency', value: contract.currency },
    { label: 'Committed volume', value: contract.committed_volume != null && contract.committed_volume_unit
        ? `${formatNumber(Number(contract.committed_volume))} ${VOLUME_UNIT_LABELS[contract.committed_volume_unit]}`
        : '—' },
    { label: 'Commitment period', value: contract.commitment_period ? COMMITMENT_PERIOD_LABELS[contract.commitment_period] : '—' },
]} />
                        </Card>
                        {canUseNeuraAi && (
                            <NeuraAiSummaryCard
                                leadId={contract.id}
                                leadLabel={contract.title}
                                isInboxEnabled={false}
                                entity="contracts"
                            />
                        )}
                        <Card title="Activity" padding="none">
                            <Timeline
                                name="contract-activity"
                                items={events.map((ev) => ({
                                    id: ev.id,
                                    title: `${ev.from_status ? `${CONTRACT_STATUS_META[ev.from_status].label} → ` : ''}${CONTRACT_STATUS_META[ev.to_status].label}`,
                                    body: ev.reason || undefined,
                                    time: formatters.formatDateTime(ev.created_at),
                                    dateTime: ev.created_at,
                                }))}
                                emptyState={<EmptyState title="No activity yet" name="contract-activity-empty" />}
                            />
                        </Card>
                    </>
                )}
            >
                <Stack gap="default">
                    <Card title="Contract details">
                        <DescriptionList layout="inline" columns={1} items={[
    { label: 'Contract number', value: contract.contract_number },
    { label: 'Title', value: contract.title },
    { label: 'Customer', value: customer || '—' },
    { label: 'Status', value: meta.label },
    { label: 'Rate card', value: contract.rate_card_id ? 'Linked' : 'Not linked' },
    { label: 'Signature', value: contract.signed_offline ? 'Signed offline (evidence on file)' : contract.sign_request_id ? 'Sent to Sign' : '—' },
    { label: 'Signature note', value: contract.sign_status_note ?? null, hidden: !contract.sign_status_note },
    { label: 'Created', value: formatters.formatDate(contract.created_at) },
    { label: 'Last updated', value: formatters.formatDate(contract.updated_at) },
]} />
                    </Card>
                    <Card title="Billing">
                        <DescriptionList layout="inline" columns={1} items={[
    { label: 'Billing mode', value: BILLING_MODE_LABELS[contract.billing_mode] },
    { label: 'Billing cycle', value: BILLING_CYCLE_LABELS[contract.billing_cycle] },
    { label: 'Payment terms', value: contract.payment_terms || '—' },
]} />
                    </Card>
                    <Card title="Terms and notes">
                        <DescriptionList layout="inline" columns={1} items={[
    { label: 'Terms', value: contract.terms || '—' },
    { label: 'Notes', value: contract.notes || '—' },
]} />
                    </Card>
                    {contract.status === 'terminated' && (
                        <Card title="Termination">
                            <DescriptionList layout="inline" columns={1} items={[
    { label: 'Terminated on', value: contract.terminated_at ? formatters.formatDate(contract.terminated_at) : '—' },
    { label: 'Reason', value: contract.termination_reason || '—' },
]} />
                        </Card>
                    )}
                </Stack>
            </DetailPageTemplate>
            <SendForSignatureModal
                open={sending}
                contract={contract}
                customerName={customer}
                onClose={() => setSending(false)}
                onSent={() => { setSending(false); toast.success('Sent for signature'); void load(); }}
            />
            <MarkSignedOfflineModal
                open={markingOffline}
                contract={contract}
                onClose={() => setMarkingOffline(false)}
                onActivated={() => { setMarkingOffline(false); toast.success('Contract activated'); void load(); }}
            />
            <ConfirmDialog
                open={confirmingCancel}
                title="Cancel this contract?"
                message="The contract will be marked as cancelled and can no longer be signed or activated. This cannot be undone."
                confirmLabel="Yes, cancel contract"
                cancelLabel="Keep contract"
                intent="danger"
                onConfirm={() => void onCancelContract()}
                onCancel={() => setConfirmingCancel(false)}
            />
            <Modal
                open={terminating}
                onClose={() => setTerminating(false)}
                dismissible={!saving}
                title="Terminate this contract?"
                description="The rate card bound to it stops applying from the effective date. This cannot be undone."
                name="terminate-contract"
                footer={(
                    <>
                        <Button variant="secondary" onClick={() => setTerminating(false)} disabled={saving}>Cancel</Button>
                        <Button variant="danger" onClick={() => void onTerminate()} disabled={saving}>{saving ? 'Terminating…' : 'Terminate'}</Button>
                    </>
                )}
            >
                <Stack gap="default">
                    <Textarea
                        label="Reason" name="terminate-reason" rows={3} required value={reason}
                        error={reasonError}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setReason(e.target.value)}
                    />
                    <DatePicker
                        label="Effective date" name="terminate-effective-date" required value={effectiveDate}
                        error={dateError}
                        onChange={setEffectiveDate}
                    />
                </Stack>
            </Modal>
        </>
    );
};

export default ContractDetailPage;
