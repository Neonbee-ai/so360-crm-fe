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
    // Which card was opened, so the board can explain how that number is built.
    params.set('kpi', kpi);
    return `../pipeline?${params.toString()}`;
}

const KPIS = new Set<KpiDrilldown>(['revenue', 'pipeline', 'winRate', 'avgDealSize']);

/** The KPI card a Pipeline URL came from; only when its outcome filter matches that card. */
export function parseDrilldownKpi(search: string): KpiDrilldown | undefined {
    const p = new URLSearchParams(search);
    const kpi = p.get('kpi') as KpiDrilldown | null;
    if (!kpi || !KPIS.has(kpi)) return undefined;
    return p.get('status') === STATUS_BY_KPI[kpi] ? kpi : undefined;
}

/** A board deal, as far as the calculation basis needs it. */
export interface BasisDeal {
    value?: unknown;
    status?: unknown;
    current_flow_state?: string;
}

/** A board column; `probability` is the stage's configured win probability (0-100) or null. */
export interface BasisStage {
    id: string;
    type?: string;
    probability?: number | null;
}

export interface KpiBasis {
    kpi: KpiDrilldown;
    /** Deals the number is built from (won for revenue / avg, won + lost for win rate, open for pipeline). */
    count: number;
    won: number;
    lost: number;
    /** Sum of the counted deals' values. */
    total: number;
    /** total / won deals; 0 when none won. */
    average: number;
    /** won / (won + lost) as a percentage, 1 decimal; 0 when nothing closed. */
    winRate: number;
    /** Open deals weighted by their stage probability; a stage without one counts at full value. */
    weighted: number;
    /** True when at least one counted open deal sits in a stage with a configured probability. */
    hasProbability: boolean;
}

const amount = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

/**
 * Outcome of a deal: its `status` (kept in sync with the stage outcome by
 * crm-be and the basis of every dashboard KPI), else its column's stage type.
 */
function outcomeOf(deal: BasisDeal, stageById: Map<string, BasisStage>): 'won' | 'lost' | 'open' {
    const status = String(deal.status ?? '').toLowerCase();
    if (status === 'won' || status === 'lost') return status;
    if (status) return 'open';
    const type = String(stageById.get(deal.current_flow_state ?? '')?.type ?? '').toUpperCase();
    return type === 'WON' ? 'won' : type === 'LOST' ? 'lost' : 'open';
}

/**
 * How a dashboard KPI is built from the deals on the drilled-down board. Same
 * definitions as crm-be analytics: Deal Revenue = sum of won, Avg Deal Size =
 * won total / won count, Win Rate = won / (won + lost), Pipeline Value = sum
 * of open deals.
 */
export function computeKpiBasis(kpi: KpiDrilldown, deals: BasisDeal[], stages: BasisStage[]): KpiBasis {
    const stageById = new Map(stages.map((s) => [s.id, s]));
    let won = 0, lost = 0, open = 0, wonTotal = 0, openTotal = 0, weighted = 0;
    let hasProbability = false;
    for (const deal of deals) {
        const outcome = outcomeOf(deal, stageById);
        const v = amount(deal.value);
        if (outcome === 'won') { won += 1; wonTotal += v; continue; }
        if (outcome === 'lost') { lost += 1; continue; }
        open += 1;
        openTotal += v;
        const p = stageById.get(deal.current_flow_state ?? '')?.probability;
        if (p === null || p === undefined || !Number.isFinite(Number(p))) {
            weighted += v;
        } else {
            hasProbability = true;
            weighted += v * (Number(p) / 100);
        }
    }
    const closed = won + lost;
    const isPipeline = kpi === 'pipeline';
    return {
        kpi,
        count: isPipeline ? open : kpi === 'winRate' ? closed : won,
        won,
        lost,
        total: isPipeline ? openTotal : wonTotal,
        average: won > 0 ? wonTotal / won : 0,
        winRate: closed > 0 ? Math.round((won / closed) * 1000) / 10 : 0,
        weighted,
        hasProbability,
    };
}

/** One-line explanation of the KPI for the board banner. `money` formats an amount. */
export function describeKpiBasis(b: KpiBasis, money: (n: number) => string): { title: string; text: string } {
    switch (b.kpi) {
        case 'revenue':
            return {
                title: 'Deal Revenue',
                text: b.count === 0
                    ? 'No won deals in this period.'
                    : `Sum of ${b.count} won deal${b.count === 1 ? '' : 's'} closed in this period = ${money(b.total)}.`,
            };
        case 'avgDealSize':
            return {
                title: 'Avg Deal Size',
                text: b.count === 0
                    ? 'No won deals in this period, so there is no average.'
                    : `${money(b.total)} won ÷ ${b.count} won deal${b.count === 1 ? '' : 's'} = ${money(b.average)} per deal.`,
            };
        case 'winRate':
            return {
                title: 'Win Rate',
                text: b.count === 0
                    ? 'No deals were won or lost in this period.'
                    : `${b.won} won ÷ ${b.count} closed (${b.won} won + ${b.lost} lost) = ${b.winRate.toFixed(1)}%.`,
            };
        case 'pipeline':
        default:
            return {
                title: 'Pipeline Value',
                text: b.count === 0
                    ? 'No open deals.'
                    : `Sum of ${b.count} open deal${b.count === 1 ? '' : 's'} (Won and Lost excluded) = ${money(b.total)}.`
                        + (b.hasProbability ? ` Weighted by stage probability: ${money(b.weighted)}.` : ''),
            };
    }
}

/**
 * May the user open a KPI drill-down? The board behind it needs deals.read.
 * Denied only once the shell reports permissions loaded and deals.read absent;
 * before that the card stays clickable and the server still enforces the scope.
 */
export function canOpenKpiDrilldown(shell: { permissionsLoaded?: boolean; hasPermission?: (p: string) => boolean } | null | undefined): boolean {
    if (shell?.permissionsLoaded !== true || typeof shell.hasPermission !== 'function') return true;
    return shell.hasPermission('deals.read') === true;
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
