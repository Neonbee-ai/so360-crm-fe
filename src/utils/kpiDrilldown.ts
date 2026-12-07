/**
 * Dashboard KPI card -> the existing Pipeline board, filtered to the deals
 * behind the number. No new pages: the board accepts status + closed_from /
 * closed_to (crm-be GET /deals/pipeline) and reads them from the URL.
 */
export type KpiDrilldown = 'revenue' | 'pipeline' | 'winRate' | 'avgDealSize';

export interface KpiRange {
    start?: string;
    end?: string;
}

const STATUS_BY_KPI: Record<KpiDrilldown, 'won' | 'open' | 'closed'> = {
    revenue: 'won',
    avgDealSize: 'won',
    winRate: 'closed',
    pipeline: 'open',
};

/** Relative path from the dashboard route. Pipeline Value is a live snapshot, so it carries no date window. */
export function kpiDrilldownPath(kpi: KpiDrilldown, range?: KpiRange | null): string {
    const status = STATUS_BY_KPI[kpi];
    const params = new URLSearchParams({ status });
    if (status !== 'open' && range?.start) params.set('closed_from', range.start);
    if (status !== 'open' && range?.end) params.set('closed_to', range.end);
    return `../pipeline?${params.toString()}`;
}

const VALID = new Set(['open', 'won', 'lost', 'closed']);

/** Outcome filter carried in a Pipeline URL; unknown values are dropped. */
export function parseDrilldownParams(search: string): { status?: 'open' | 'won' | 'lost' | 'closed'; closed_from?: string; closed_to?: string } {
    const p = new URLSearchParams(search);
    const status = p.get('status') ?? '';
    if (!VALID.has(status)) return {};
    const out: { status: 'open' | 'won' | 'lost' | 'closed'; closed_from?: string; closed_to?: string } = { status: status as 'open' };
    const from = p.get('closed_from');
    const to = p.get('closed_to');
    if (status !== 'open' && from && !Number.isNaN(Date.parse(from))) out.closed_from = from;
    if (status !== 'open' && to && !Number.isNaN(Date.parse(to))) out.closed_to = to;
    return out;
}

export const DRILLDOWN_LABEL: Record<string, string> = {
    open: 'Open deals',
    won: 'Won deals',
    lost: 'Lost deals',
    closed: 'Closed (won + lost) deals',
};
