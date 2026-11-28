import React, { useState, useEffect } from 'react';
import { crmService } from '../../services/crmService';
import { User, DealFilters as Filters } from '../../types/crm';
import { crmDatePresets, keyForRange, rangeForKey, type CrmRangeKey } from '../../utils/crmDateRangePresets';
import type { ListFilterConfig, FilterValues } from '@so360/design-system';

const RANGE_KEYS: CrmRangeKey[] = ['today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year'];

/** Comb `filterConfig` for deal lists: one date range (with presets), owner and company. */
export function useDealFilterConfig(filters: Filters, onChange: (filters: Filters) => void): ListFilterConfig {
    const [users, setUsers] = useState<User[]>([]);
    useEffect(() => {
        let alive = true;
        crmService.getUsers().then((d) => { if (alive) setUsers(d ?? []); }).catch(() => undefined);
        return () => { alive = false; };
    }, []);
    const hasRange = !!(filters.start_date || filters.end_date);
    const values: FilterValues = {};
    if (filters.owner_id) values.owner_id = filters.owner_id;
    if (filters.company_name) values.company_name = filters.company_name;
    if (hasRange) values.range = { start: filters.start_date ?? '', end: filters.end_date ?? '' };
    else if (filters.date_range && filters.date_range !== 'custom') values.range = rangeForKey(filters.date_range as CrmRangeKey);
    return {
        fields: [
            { key: 'range', label: 'Date range', type: 'daterange', quick: true, presets: crmDatePresets(RANGE_KEYS) },
            { key: 'owner_id', label: 'Owner', type: 'select', quick: true, options: users.map((u) => ({ value: u.id, label: u.full_name })) },
            { key: 'company_name', label: 'Company', type: 'text', quick: true },
        ],
        values,
        onChange: (next: FilterValues) => {
            const out: Filters = {};
            if (next.owner_id) out.owner_id = next.owner_id as string;
            if (next.company_name) out.company_name = next.company_name as string;
            const r = next.range as { start?: string; end?: string } | undefined;
            if (r && (r.start || r.end)) {
                const key = keyForRange(r, RANGE_KEYS);
                if (key) {
                    out.date_range = key;
                } else {
                    out.date_range = 'custom' as Filters['date_range'];
                    if (r.start) out.start_date = r.start;
                    if (r.end) out.end_date = r.end;
                }
            }
            onChange(out);
        },
        onClear: () => onChange({}),
    };
}
