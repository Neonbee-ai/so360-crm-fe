import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Button, Card, Combobox, DatePicker, FormField, FormPageTemplate, FormSection, Grid, GridItem, NumberInput,
    PeopleSelector, Select, TextField, Textarea, toast, type ComboboxOption,
} from '@so360/design-system';
import { useBusinessSettings } from '@so360/shell-context';
import { contractService, loadCustomerOptions, resolveCustomerNames } from '../services/contractService';
import { describeApiError } from '../utils/apiErrorMessage';
import {
    BILLING_CYCLE_LABELS, BILLING_MODE_LABELS, COMMITMENT_PERIOD_LABELS, VOLUME_UNIT_LABELS,
    contractToForm, emptyContractForm, formToInput, optionsFrom, validateContract,
    type ContractFormValues,
} from '../utils/contractModel';
import { loadDirectoryPeople, personIdOf } from './targets/targetUi';

const LIST = '/crm/contracts';
const TRAIL = [{ label: 'Contracts', to: LIST }];

const ContractFormPage: React.FC = () => {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const isEdit = !!id;
    const { settings } = useBusinessSettings();

    const [values, setValues] = useState<ContractFormValues>(() => emptyContractForm((settings?.base_currency || '').toUpperCase()));
    const [customer, setCustomer] = useState<ComboboxOption | null>(null);
    const [loading, setLoading] = useState(isEdit);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [locked, setLocked] = useState(false);
    const [saving, setSaving] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    useEffect(() => {
        if (!isEdit && settings?.base_currency) {
            setValues((p) => (p.currency ? p : { ...p, currency: settings.base_currency.toUpperCase() }));
        }
    }, [isEdit, settings?.base_currency]);

    useEffect(() => {
        if (!id) return;
        let alive = true;
        contractService.getById(id)
            .then(async (c) => {
                if (!alive) return;
                setValues(contractToForm(c));
                setLocked(c.status !== 'draft');
                const label = c.customer_name || (await resolveCustomerNames([c.customer_id]).catch(() => new Map<string, string>())).get(c.customer_id) || c.customer_id;
                if (alive) setCustomer({ value: c.customer_id, label });
            })
            .catch((e) => alive && setLoadError(describeApiError(e, 'Could not load this contract')))
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, [id]);

    const errors = useMemo(() => (submitted ? validateContract(values) : {}), [submitted, values]);
    const set = <K extends keyof ContractFormValues>(k: K, v: ContractFormValues[K]) => setValues((p) => ({ ...p, [k]: v }));

    const onSave = async () => {
        setSubmitted(true);
        if (Object.keys(validateContract(values)).length > 0) return;
        setSaving(true);
        try {
            const input = formToInput(values);
            const saved = isEdit ? await contractService.update(id!, input) : await contractService.create(input);
            toast.success(isEdit ? 'Contract updated' : 'Contract created');
            navigate(`${LIST}/${saved.id}`);
        } catch (e) {
            toast.error(describeApiError(e, 'Could not save this contract'));
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <FormPageTemplate title="Contract" trail={TRAIL} loading />;
    }
    if (loadError || locked) {
        return (
            <FormPageTemplate title="Contract" trail={TRAIL}>
                <Card>
                    <p role="alert" className="text-sm text-fg-muted">
                        {loadError ?? 'Only draft contracts can be edited.'}
                    </p>
                </Card>
            </FormPageTemplate>
        );
    }

    return (
        <FormPageTemplate
            trail={TRAIL}
            title={isEdit ? 'Edit contract' : 'New contract'}
            secondaryAction={<Button type="button" variant="secondary" onClick={() => navigate(isEdit ? `${LIST}/${id}` : LIST)}>Cancel</Button>}
            primaryAction={<Button type="button" disabled={saving} onClick={() => void onSave()}>{saving ? 'Saving…' : 'Save'}</Button>}
        >
            <form
                className="flex flex-col gap-nb-3"
                onSubmit={(e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); void onSave(); }}
                noValidate
            >
                <FormSection title="Contract">
                    <TextField
                        label="Title" name="contract-title" required error={errors.title} value={values.title}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('title', e.target.value)}
                    />
                    <Combobox
                        label="Customer" name="contract-customer" required error={errors.customer_id}
                        options={customer ? [customer] : []}
                        value={values.customer_id || null}
                        loadOptions={loadCustomerOptions}
                        clearable
                        onChange={(v, o) => { set('customer_id', v ?? ''); setCustomer(o); }}
                    />
                    <FormField label="Owner" name="contract-owner">
                        <PeopleSelector
                            clearable loadOptions={loadDirectoryPeople}
                            value={values.owner_person_id || undefined}
                            onChange={(pid) => set('owner_person_id', personIdOf(pid))}
                        />
                    </FormField>
                </FormSection>

                <FormSection title="Validity and value">
                    <Grid gap="md">
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <DatePicker
                                label="Valid from" name="contract-valid-from" required error={errors.valid_from}
                                value={values.valid_from} onChange={(v) => set('valid_from', v)}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <DatePicker
                                label="Valid to" name="contract-valid-to" required error={errors.valid_to}
                                value={values.valid_to} onChange={(v) => set('valid_to', v)}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField
                                label="Currency" name="contract-currency" required error={errors.currency} value={values.currency}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('currency', e.target.value.toUpperCase().slice(0, 3))}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <NumberInput
                                label="Committed volume" name="contract-volume" min={0} error={errors.committed_volume}
                                value={values.committed_volume} onChange={(n) => set('committed_volume', n)}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <Select
                                label="Volume unit" name="contract-volume-unit" placeholder="Select unit" error={errors.committed_volume_unit}
                                options={optionsFrom(VOLUME_UNIT_LABELS)} value={values.committed_volume_unit}
                                onValueChange={(v) => set('committed_volume_unit', v as ContractFormValues['committed_volume_unit'])}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <Select
                                label="Commitment period" name="contract-commitment-period" placeholder="Select period"
                                options={optionsFrom(COMMITMENT_PERIOD_LABELS)} value={values.commitment_period}
                                onValueChange={(v) => set('commitment_period', v as ContractFormValues['commitment_period'])}
                            />
                        </GridItem>
                    </Grid>
                </FormSection>

                <FormSection title="Billing">
                    <Grid gap="md">
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <Select
                                label="Billing mode" name="contract-billing-mode" required
                                options={optionsFrom(BILLING_MODE_LABELS)} value={values.billing_mode}
                                onValueChange={(v) => set('billing_mode', v as ContractFormValues['billing_mode'])}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <Select
                                label="Billing cycle" name="contract-billing-cycle" required
                                options={optionsFrom(BILLING_CYCLE_LABELS)} value={values.billing_cycle}
                                onValueChange={(v) => set('billing_cycle', v as ContractFormValues['billing_cycle'])}
                            />
                        </GridItem>
                    </Grid>
                    <TextField
                        label="Payment terms" name="contract-payment-terms" value={values.payment_terms}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('payment_terms', e.target.value)}
                    />
                </FormSection>

                <FormSection title="Terms and notes">
                    <Textarea
                        label="Terms" name="contract-terms" rows={4} value={values.terms}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => set('terms', e.target.value)}
                    />
                    <Textarea
                        label="Notes" name="contract-notes" rows={3} value={values.notes}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => set('notes', e.target.value)}
                    />
                </FormSection>
            </form>
        </FormPageTemplate>
    );
};

export default ContractFormPage;
