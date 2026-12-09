import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSignature } from 'lucide-react';
import {
    Badge, Button, Combobox, DataTable, EmptyState, ListPageTemplate, SearchInput,
    type DataTableColumn, type FilterValues, type ListFilterConfig,
} from '@so360/design-system';
import { useBusinessSettings, useShellBridge } from '@so360/shell-context';
import { useFormatters } from '@so360/formatters';
import type { CrmContract, ContractStatus } from '../types/crm';
import { contractService, loadCustomerOptions, resolveCustomerNames } from '../services/contractService';
import { describeApiError } from '../utils/apiErrorMessage';
import {
    CONTRACT_STATUSES, CONTRACT_STATUS_META, BILLING_MODE_LABELS, VOLUME_UNIT_LABELS,
} from '../utils/contractModel';

const BASE = '/crm/contracts';

const ContractsPage: React.FC = () => {
    const navigate = useNavigate();
    const shell = useShellBridge() as any;
    const canCreate = shell?.hasPermission?.('contracts.create') ?? false;
    const canUpdate = shell?.hasPermission?.('contracts.update') ?? false;
    const { settings } = useBusinessSettings();
    const formatters = useFormatters({
        currency: settings?.base_currency || 'XXX',
        locale: settings?.document_language || 'en-US',
        timezone: settings?.timezone || 'UTC',
    });

    const [rows, setRows] = useState<CrmContract[]>([]);
    const [names, setNames] = useState<Map<string, string>>(new Map());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState<ContractStatus | ''>('');
    const [customerId, setCustomerId] = useState('');
    const [customerLabel, setCustomerLabel] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await contractService.list({
                q: search,
                ...(status ? { status } : {}),
                ...(customerId ? { customer_id: customerId } : {}),
            });
            setRows(list);
            const missing = list.filter((c) => !c.customer_name).map((c) => c.customer_id);
            setNames(await resolveCustomerNames(missing).catch(() => new Map<string, string>()));
        } catch (e) {
            setError(describeApiError(e, 'Could not load contracts'));
        } finally {
            setLoading(false);
        }
    }, [search, status, customerId]);

    useEffect(() => {
        const t = setTimeout(() => { void load(); }, 300);
        return () => clearTimeout(t);
    }, [load]);

    const customerName = useMemo(
        () => (c: CrmContract) => c.customer_name || names.get(c.customer_id) || '—',
        [names],
    );

    const columns: DataTableColumn<CrmContract>[] = [
        {
            key: 'contract',
            header: 'Contract',
            render: (c) => (
                <>
                    <span className="font-medium min-w-0 [overflow-wrap:anywhere]">{c.title}</span>
                    <span className="block text-xs text-fg-muted">{c.contract_number}</span>
                </>
            ),
        },
        { key: 'customer', header: 'Customer', render: (c) => <span>{customerName(c)}</span> },
        {
            key: 'status',
            header: 'Status',
            render: (c) => <Badge size="sm" tone={CONTRACT_STATUS_META[c.status].tone}>{CONTRACT_STATUS_META[c.status].label}</Badge>,
        },
        {
            key: 'validity',
            header: 'Validity',
            render: (c) => <span>{formatters.formatDate(c.valid_from)} – {formatters.formatDate(c.valid_to)}</span>,
        },
        {
            key: 'volume',
            header: 'Committed volume',
            align: 'right',
            render: (c) => (c.committed_volume != null && c.committed_volume_unit
                ? <span className="tabular-nums">{c.committed_volume} {VOLUME_UNIT_LABELS[c.committed_volume_unit]}</span>
                : <span className="text-fg-muted">—</span>),
        },
        { key: 'billing', header: 'Billing', render: (c) => <span>{BILLING_MODE_LABELS[c.billing_mode]}</span> },
    ];

    const filterConfig: ListFilterConfig = {
        fields: [
            {
                key: 'status', label: 'Status', type: 'select', quick: true,
                options: CONTRACT_STATUSES.map((s) => ({ value: s, label: CONTRACT_STATUS_META[s].label })),
            },
            {
                key: 'customer', label: 'Customer', type: 'custom',
                render: (_value, setValue) => (
                    <Combobox
                        name="contract-filter-customer"
                        label="Customer"
                        options={customerId ? [{ value: customerId, label: customerLabel }] : []}
                        value={customerId || null}
                        loadOptions={loadCustomerOptions}
                        clearable
                        onChange={(v, o) => { setValue(v); setCustomerLabel(o?.label ?? ''); }}
                    />
                ),
                formatValue: () => customerLabel || 'Selected customer',
            },
        ],
        values: {
            ...(status ? { status } : {}),
            ...(customerId ? { customer: customerId } : {}),
        } as FilterValues,
        onChange: (next: FilterValues) => {
            setStatus(((next.status as ContractStatus) || ''));
            setCustomerId((next.customer as string) || '');
        },
        onClear: () => { setSearch(''); setStatus(''); setCustomerId(''); setCustomerLabel(''); },
    };

    const newBtn = <Button onClick={() => navigate(`${BASE}/new`)}>New contract</Button>;
    const filtered = !!(search || status || customerId);

    const body = error ? (
        <EmptyState title="Could not load contracts" description={error} action={{ label: 'Retry', onClick: () => void load() }} />
    ) : (
        <DataTable<CrmContract>
            name="contracts"
            rows={rows}
            rowKey={(c) => c.id}
            columns={columns}
            onRowClick={(c) => navigate(`${BASE}/${c.id}`)}
            rowActions={(c) => [
                { label: 'Open', onSelect: () => navigate(`${BASE}/${c.id}`) },
                ...(canUpdate && c.status === 'draft' ? [{ label: 'Edit', onSelect: () => navigate(`${BASE}/${c.id}/edit`) }] : []),
            ]}
        />
    );

    return (
        <ListPageTemplate
            loading={loading && rows.length === 0}
            loadingColumns={6}
            title="Contracts"
            description="Customer freight contracts: validity, committed volume and billing terms"
            count={!loading && !error ? rows.length : undefined}
            primaryAction={canCreate ? newBtn : undefined}
            search={<SearchInput placeholder="Search contracts by title or number" value={search} onChange={setSearch} />}
            filterConfig={filterConfig}
            isEmpty={!loading && !error && rows.length === 0}
            empty={filtered ? (
                <EmptyState
                    icon={FileSignature}
                    title="No contracts match these filters"
                    action={{ label: 'Clear filters', onClick: filterConfig.onClear }}
                />
            ) : (
                <EmptyState
                    icon={FileSignature}
                    title="No contracts yet"
                    description="A contract sets how long a customer's agreed rates apply and the volume they commit to."
                    action={canCreate ? { label: 'New contract', onClick: () => navigate(`${BASE}/new`) } : undefined}
                />
            )}
        >
            {body}
        </ListPageTemplate>
    );
};

export default ContractsPage;
