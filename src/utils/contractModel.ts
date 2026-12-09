import type {
    CrmContractInput, ContractStatus, ContractVolumeUnit, ContractCommitmentPeriod,
    ContractBillingMode, ContractBillingCycle,
} from '../types/crm';
import type { BadgeTone } from '@so360/design-system';

export const CONTRACT_STATUSES: ContractStatus[] = ['draft', 'pending_signature', 'signed', 'active', 'expired', 'terminated', 'cancelled'];

export const CONTRACT_STATUS_META: Record<ContractStatus, { label: string; tone: BadgeTone }> = {
    draft: { label: 'Draft', tone: 'neutral' },
    pending_signature: { label: 'Pending signature', tone: 'warning' },
    signed: { label: 'Signed', tone: 'info' },
    active: { label: 'Active', tone: 'success' },
    expired: { label: 'Expired', tone: 'neutral' },
    terminated: { label: 'Terminated', tone: 'danger' },
    cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const VOLUME_UNIT_LABELS: Record<ContractVolumeUnit, string> = {
    shipments: 'Shipments', kg: 'Kilograms', tonnes: 'Tonnes', cbm: 'Cubic metres', pallets: 'Pallets', teu: 'TEU',
};
export const COMMITMENT_PERIOD_LABELS: Record<ContractCommitmentPeriod, string> = {
    monthly: 'Monthly', quarterly: 'Quarterly', annual: 'Annual', term: 'Whole term',
};
export const BILLING_MODE_LABELS: Record<ContractBillingMode, string> = {
    per_shipment: 'Per shipment', consolidated: 'Consolidated',
};
export const BILLING_CYCLE_LABELS: Record<ContractBillingCycle, string> = {
    weekly: 'Weekly', fortnightly: 'Every two weeks', monthly: 'Monthly',
};

export const FREIGHT_SHIPPING_METHOD_LABELS: Record<string, string> = {
    express_courier: 'Express courier', air_freight: 'Air freight', sea_freight_fcl: 'Sea freight (FCL)',
    sea_freight_lcl: 'Sea freight (LCL)', road_freight: 'Road freight', rail_freight: 'Rail freight',
    same_day: 'Same day', last_mile: 'Last mile', intermodal: 'Intermodal', cargo_charter: 'Cargo charter',
};

export const optionsFrom = (labels: Record<string, string>) =>
    Object.entries(labels).map(([value, label]) => ({ value, label }));

/** Form state: every field is text or null so inputs stay controlled. */
export interface ContractFormValues {
    title: string;
    customer_id: string;
    valid_from: string;
    valid_to: string;
    currency: string;
    committed_volume: number | null;
    committed_volume_unit: ContractVolumeUnit | '';
    commitment_period: ContractCommitmentPeriod | '';
    billing_mode: ContractBillingMode;
    billing_cycle: ContractBillingCycle;
    payment_terms: string;
    owner_person_id: string;
    terms: string;
    notes: string;
}

export type ContractFormErrors = Partial<Record<keyof ContractFormValues, string>>;

export const emptyContractForm = (currency: string): ContractFormValues => ({
    title: '', customer_id: '', valid_from: '', valid_to: '', currency,
    committed_volume: null, committed_volume_unit: '', commitment_period: '',
    billing_mode: 'consolidated', billing_cycle: 'monthly',
    payment_terms: '', owner_person_id: '', terms: '', notes: '',
});

/** Mirrors the crm-be CHECK constraints and DTO rules so the same message shows before the request is sent. */
export function validateContract(v: ContractFormValues): ContractFormErrors {
    const e: ContractFormErrors = {};
    if (!v.title.trim()) e.title = 'Title is required';
    if (!v.customer_id) e.customer_id = 'Customer is required';
    if (!v.valid_from) e.valid_from = 'Valid from is required';
    if (!v.valid_to) e.valid_to = 'Valid to is required';
    if (v.valid_from && v.valid_to && v.valid_to < v.valid_from) e.valid_to = 'Valid to must be on or after valid from';
    if (!/^[A-Z]{3}$/.test(v.currency)) e.currency = 'Currency must be a 3-letter ISO code, for example AED';
    if (v.committed_volume != null && v.committed_volume < 0) e.committed_volume = 'Committed volume cannot be negative';
    if ((v.committed_volume != null) !== (v.committed_volume_unit !== '')) {
        const msg = 'Committed volume and its unit must be set together';
        if (v.committed_volume == null) e.committed_volume = msg; else e.committed_volume_unit = msg;
    }
    return e;
}

export function contractToForm(c: {
    title: string; customer_id: string; valid_from: string; valid_to: string; currency: string;
    committed_volume?: number | null; committed_volume_unit?: ContractVolumeUnit | null;
    commitment_period?: ContractCommitmentPeriod | null; billing_mode: ContractBillingMode; billing_cycle: ContractBillingCycle;
    payment_terms?: string | null; owner_person_id?: string | null; terms?: string | null; notes?: string | null;
}): ContractFormValues {
    return {
        title: c.title, customer_id: c.customer_id,
        valid_from: c.valid_from.slice(0, 10), valid_to: c.valid_to.slice(0, 10), currency: c.currency,
        committed_volume: c.committed_volume != null ? Number(c.committed_volume) : null,
        committed_volume_unit: c.committed_volume_unit ?? '',
        commitment_period: c.commitment_period ?? '',
        billing_mode: c.billing_mode, billing_cycle: c.billing_cycle,
        payment_terms: c.payment_terms ?? '', owner_person_id: c.owner_person_id ?? '',
        terms: c.terms ?? '', notes: c.notes ?? '',
    };
}

export function formToInput(v: ContractFormValues): CrmContractInput {
    return {
        title: v.title.trim(), customer_id: v.customer_id, valid_from: v.valid_from, valid_to: v.valid_to,
        currency: v.currency,
        ...(v.committed_volume != null && v.committed_volume_unit ? { committed_volume: v.committed_volume, committed_volume_unit: v.committed_volume_unit } : {}),
        ...(v.commitment_period ? { commitment_period: v.commitment_period } : {}),
        billing_mode: v.billing_mode, billing_cycle: v.billing_cycle,
        ...(v.payment_terms.trim() ? { payment_terms: v.payment_terms.trim() } : {}),
        ...(v.owner_person_id ? { owner_person_id: v.owner_person_id } : {}),
        ...(v.terms.trim() ? { terms: v.terms.trim() } : {}),
        ...(v.notes.trim() ? { notes: v.notes.trim() } : {}),
    };
}
