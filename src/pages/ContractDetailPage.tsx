import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Badge, Button, Card, DatePicker, DetailPageTemplate, EmptyState, Modal, Textarea, toast,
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

const LIST = '/crm/contracts';
const TRAIL = [{ label: 'Contracts', to: LIST }];

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="flex items-start justify-between gap-nb-2">
        <dt className="text-xs text-fg-muted">{label}</dt>
        <dd className="text-sm text-fg text-right min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
);

const ContractDetailPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const shell = useShellBridge() as any;
    const canUpdate = shell?.hasPermission?.('contracts.update') ?? false;
    const terminateFlag = useCrmFeatureFlag('action:crm:contracts:activate');
    const canTerminate = canUpdate && terminateFlag;
    const canUseNeuraAi = useCrmFeatureFlag('submodule:crm:neura_ai_copilot');
    const { settings } = useBusinessSettings();
    const formatters = useFormatters({
        currency: settings?.base_currency || 'XXX',
        locale: settings?.document_language || 'en-US',
        timezone: settings?.timezone || 'UTC',
    });

    const [contract, setContract] = useState<CrmContractDetail | null>(null);
    const [customer, setCustomer] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [terminating, setTerminating] = useState(false);
    const [reason, setReason] = useState('');
    const [effectiveDate, setEffectiveDate] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);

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
    const formatNumber = (n: number) => new Intl.NumberFormat(settings?.document_language || 'en-US').format(n);
    const events = contract.events ?? [];

    return (
        <>
            <DetailPageTemplate
                trail={TRAIL}
                title={contract.title}
                status={<Badge size="sm" tone={meta.tone}>{meta.label}</Badge>}
                meta={<span className="text-sm text-fg-muted">{contract.contract_number}{customer ? ` · ${customer}` : ''}</span>}
                primaryAction={canUpdate && contract.status === 'draft'
                    ? <Button onClick={() => navigate(`${LIST}/${contract.id}/edit`)}>Edit contract</Button>
                    : undefined}
                overflowActions={canTerminate && contract.status === 'active'
                    ? [{ label: 'Terminate contract', danger: true, onSelect: () => setTerminating(true) }]
                    : undefined}
                sidePanel={(
                    <>
                        <Card title="Owner">
                            {contract.owner_person_id
                                ? <p className="text-sm text-fg"><PersonName id={contract.owner_person_id} /></p>
                                : <p className="text-sm text-fg-muted">Unassigned</p>}
                        </Card>
                        <Card title="Validity">
                            <dl className="flex flex-col gap-nb-2">
                                <Row label="Valid from">{formatters.formatDate(contract.valid_from)}</Row>
                                <Row label="Valid to">{formatters.formatDate(contract.valid_to)}</Row>
                                {contract.signed_at && <Row label="Signed">{formatters.formatDate(contract.signed_at)}</Row>}
                                {contract.activated_at && <Row label="Activated">{formatters.formatDate(contract.activated_at)}</Row>}
                                {contract.terminated_at && <Row label="Terminated">{formatters.formatDate(contract.terminated_at)}</Row>}
                            </dl>
                        </Card>
                        <Card title="Value">
                            <dl className="flex flex-col gap-nb-2">
                                <Row label="Currency">{contract.currency}</Row>
                                <Row label="Committed volume">
                                    {contract.committed_volume != null && contract.committed_volume_unit
                                        ? `${formatNumber(Number(contract.committed_volume))} ${VOLUME_UNIT_LABELS[contract.committed_volume_unit]}`
                                        : '—'}
                                </Row>
                                <Row label="Commitment period">
                                    {contract.commitment_period ? COMMITMENT_PERIOD_LABELS[contract.commitment_period] : '—'}
                                </Row>
                            </dl>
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
                            {events.length === 0 ? (
                                <p className="p-nb-3 text-sm text-fg-muted">No activity yet</p>
                            ) : (
                                <div className="divide-y divide-line">
                                    {events.map((ev) => (
                                        <div key={ev.id} className="p-nb-3">
                                            <p className="text-sm text-fg font-medium">
                                                {ev.from_status ? `${CONTRACT_STATUS_META[ev.from_status].label} → ` : ''}{CONTRACT_STATUS_META[ev.to_status].label}
                                            </p>
                                            {ev.reason && <p className="text-xs text-fg-muted mt-1 [overflow-wrap:anywhere]">{ev.reason}</p>}
                                            <p className="text-xs text-fg-muted mt-1">{formatters.formatDateTime(ev.created_at)}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    </>
                )}
            >
                <div className="flex flex-col gap-nb-3">
                    <Card title="Contract details">
                        <dl className="flex flex-col gap-nb-2">
                            <Row label="Contract number">{contract.contract_number}</Row>
                            <Row label="Title">{contract.title}</Row>
                            <Row label="Customer">{customer || '—'}</Row>
                            <Row label="Status">{meta.label}</Row>
                            <Row label="Rate card">{contract.rate_card_id ? 'Linked' : 'Not linked'}</Row>
                            <Row label="Created">{formatters.formatDate(contract.created_at)}</Row>
                            <Row label="Last updated">{formatters.formatDate(contract.updated_at)}</Row>
                        </dl>
                    </Card>
                    <Card title="Billing">
                        <dl className="flex flex-col gap-nb-2">
                            <Row label="Billing mode">{BILLING_MODE_LABELS[contract.billing_mode]}</Row>
                            <Row label="Billing cycle">{BILLING_CYCLE_LABELS[contract.billing_cycle]}</Row>
                            <Row label="Payment terms">{contract.payment_terms || '—'}</Row>
                        </dl>
                    </Card>
                    <Card title="Terms and notes">
                        <dl className="flex flex-col gap-nb-2">
                            <Row label="Terms">{contract.terms || '—'}</Row>
                            <Row label="Notes">{contract.notes || '—'}</Row>
                        </dl>
                    </Card>
                    {contract.status === 'terminated' && (
                        <Card title="Termination">
                            <dl className="flex flex-col gap-nb-2">
                                <Row label="Terminated on">{contract.terminated_at ? formatters.formatDate(contract.terminated_at) : '—'}</Row>
                                <Row label="Reason">{contract.termination_reason || '—'}</Row>
                            </dl>
                        </Card>
                    )}
                </div>
            </DetailPageTemplate>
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
                <div className="flex flex-col gap-nb-3">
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
                </div>
            </Modal>
        </>
    );
};

export default ContractDetailPage;
