import { crmApiClient, customersApi, documentsApi } from './crmService';
import type { CrmContract, CrmContractInput, ContractStatus } from '../types/crm';

export interface ContractListFilters {
    customer_id?: string;
    status?: ContractStatus;
    q?: string;
}

export interface ContractEvent {
    id: string;
    from_status?: ContractStatus | null;
    to_status: ContractStatus;
    reason?: string | null;
    created_at: string;
}

export interface SignTemplateOption { id: string; name: string }

export interface SendForSignatureInput {
    template_id: string;
    signers: Array<{ name: string; email: string }>;
    email_subject?: string;
    email_message?: string;
}

export interface ActivateContractInput {
    signed_offline?: boolean;
    evidence_document_id?: string;
    reason?: string;
}

export interface CrmContractDetail extends CrmContract {
    events?: ContractEvent[];
}

const unwrapList = <T,>(r: unknown): T[] => {
    if (Array.isArray(r)) return r as T[];
    const rows = (r as { data?: unknown; items?: unknown } | null)?.data ?? (r as { items?: unknown } | null)?.items;
    return Array.isArray(rows) ? (rows as T[]) : [];
};

const unwrapOne = <T,>(r: unknown): T => {
    const inner = (r as { data?: unknown } | null)?.data;
    return (inner && typeof inner === 'object' && !Array.isArray(inner) ? inner : r) as T;
};

/** crm-be `contracts` routes (logistics W2.5). Customer is a Core partner id, owner a People Connect person id. */
export const contractService = {
    list: async (filters: ContractListFilters = {}): Promise<CrmContract[]> => {
        const params: Record<string, string> = {};
        if (filters.customer_id) params.customer_id = filters.customer_id;
        if (filters.status) params.status = filters.status;
        if (filters.q?.trim()) params.q = filters.q.trim();
        return unwrapList<CrmContract>(await crmApiClient.get<unknown>('/contracts', params));
    },
    getById: async (id: string): Promise<CrmContractDetail> =>
        unwrapOne<CrmContractDetail>(await crmApiClient.get<unknown>(`/contracts/${id}`)),
    create: async (input: CrmContractInput): Promise<CrmContract> =>
        unwrapOne<CrmContract>(await crmApiClient.post<unknown>('/contracts', input)),
    update: async (id: string, input: Partial<CrmContractInput>): Promise<CrmContract> =>
        unwrapOne<CrmContract>(await crmApiClient.patch<unknown>(`/contracts/${id}`, input)),
    cancel: async (id: string, body: { reason?: string } = {}): Promise<CrmContract> =>
        unwrapOne<CrmContract>(await crmApiClient.post<unknown>(`/contracts/${id}/cancel`, body)),
    terminate: async (id: string, body: { reason: string; effective_date: string }): Promise<CrmContract> =>
        unwrapOne<CrmContract>(await crmApiClient.post<unknown>(`/contracts/${id}/terminate`, body)),
    listSignTemplates: async (): Promise<SignTemplateOption[]> =>
        unwrapList<SignTemplateOption>(await crmApiClient.get<unknown>('/contracts/sign-templates')),
    sendForSignature: async (id: string, body: SendForSignatureInput): Promise<CrmContractDetail> =>
        unwrapOne<CrmContractDetail>(await crmApiClient.post<unknown>(`/contracts/${id}/send-for-signature`, body)),
    syncSignature: async (id: string): Promise<CrmContractDetail> =>
        unwrapOne<CrmContractDetail>(await crmApiClient.post<unknown>(`/contracts/${id}/sync-signature`, {})),
    activate: async (id: string, body: ActivateContractInput = {}): Promise<CrmContractDetail> =>
        unwrapOne<CrmContractDetail>(await crmApiClient.post<unknown>(`/contracts/${id}/activate`, body)),
    /** Uploads the paper-signed contract (to its deal when it has one, else to the contract) and returns the evidence document id. */
    uploadEvidence: async (target: { contractId: string; dealId?: string | null }, file: File): Promise<string> =>
        (await documentsApi.upload(file, target.dealId ? { deal_id: target.dealId } : { contract_id: target.contractId })).id,
};

export interface CustomerOption { value: string; label: string; description?: string }

const toOption = (c: { id: string; company_name?: string; contact_name?: string; email?: string }): CustomerOption => ({
    value: c.id,
    label: c.company_name || c.contact_name || c.email || c.id,
    ...(c.company_name && c.contact_name ? { description: c.contact_name } : {}),
});

/** Core-partner customer search for the selector (same source as the deal and quote customer pickers). */
export const loadCustomerOptions = async (q: string): Promise<CustomerOption[]> => {
    const rows = await customersApi.getAll({ q: q.trim() || undefined, take: 20 });
    return rows.map(toOption);
};

export const resolveCustomerNames = async (ids: string[]): Promise<Map<string, string>> => {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return new Map();
    const rows = await customersApi.getAll({ customer_ids: unique, take: unique.length });
    return new Map(rows.map((c) => { const o = toOption(c); return [o.value, o.label] as [string, string]; }));
};
