import { crmApiClient } from './crmService';

/**
 * Real-estate dashboard widgets (A10). crm-be has no /v1 prefix.
 *
 *  GET /dashboard/re-widgets → {
 *    inventory_by_project, pipeline_by_project, holds_expiring, source_performance,
 *    agent_leaderboard
 *  }
 *
 * The payload is normalised defensively: a missing or malformed section reads
 * as an empty list, numbers default to 0, and rows with no label are dropped.
 */

export interface InventoryByProject {
    project: string;
    available: number;
    held: number;
    sold: number;
}

export interface PipelineByProject {
    project: string;
    value: number;
    count: number;
}

export interface ExpiringHold {
    item_id: string | null;
    unit_number: string;
    project: string | null;
    /** Whole hours until the hold lapses (never negative). */
    hours_left: number;
}

export interface SourcePerformance {
    source: string;
    leads: number;
    won: number;
    /** Lead → won conversion, 0–100. */
    rate: number;
}

/** One agent on the leaderboard; already narrowed to the caller's record scope by crm-be. */
export interface AgentLeaderboardEntry {
    person_id: string | null;
    user_id: string | null;
    name: string;
    leads: number;
    deals_won: number;
    won_value: number;
    /** Owned leads that ended in a won deal, 0–100 (one decimal). */
    conversion_rate: number;
    /** Won ÷ (won + lost) deals, 0–100 (one decimal). Absent on an older crm-be. */
    win_rate?: number;
}

/** Label for an agent row that arrives without a name. */
export const UNKNOWN_AGENT = 'Unknown agent';

export interface REWidgetsData {
    inventory_by_project: InventoryByProject[];
    pipeline_by_project: PipelineByProject[];
    holds_expiring: ExpiringHold[];
    source_performance: SourcePerformance[];
    agent_leaderboard: AgentLeaderboardEntry[];
}

const num = (v: unknown): number => {
    const n = typeof v === 'string' ? Number(v) : (v as number);
    return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : []);

/** Hours left, from `hours_left` or else `expires_at` measured against `now`. */
export function hoursLeft(row: { hours_left?: unknown; expires_at?: unknown }, now: Date = new Date()): number {
    if (row.hours_left != null && Number.isFinite(Number(row.hours_left))) {
        return Math.max(0, Math.round(Number(row.hours_left)));
    }
    const at = row.expires_at ? new Date(str(row.expires_at)).getTime() : NaN;
    if (Number.isNaN(at)) return 0;
    return Math.max(0, Math.round((at - now.getTime()) / 3_600_000));
}

/** Conversion %, from `rate` when sent, else won / leads. */
export function conversionRate(row: { rate?: unknown; leads?: unknown; won?: unknown }): number {
    if (row.rate != null && Number.isFinite(Number(row.rate))) return Math.round(Number(row.rate));
    const leads = num(row.leads);
    return leads > 0 ? Math.round((num(row.won) / leads) * 100) : 0;
}

export function normalizeREWidgets(raw: any, now: Date = new Date()): REWidgetsData {
    const d = raw && typeof raw === 'object' ? raw : {};
    return {
        inventory_by_project: list(d.inventory_by_project)
            .map((r) => ({ project: str(r.project), available: num(r.available), held: num(r.held), sold: num(r.sold) }))
            .filter((r) => r.project),
        pipeline_by_project: list(d.pipeline_by_project)
            .map((r) => ({ project: str(r.project), value: num(r.value), count: num(r.count) }))
            .filter((r) => r.project),
        holds_expiring: list(d.holds_expiring)
            .map((r) => ({
                item_id: r.item_id ? str(r.item_id) : null,
                unit_number: str(r.unit_number) || str(r.item_id),
                project: r.project ? str(r.project) : null,
                hours_left: hoursLeft(r, now),
            }))
            .filter((r) => r.unit_number)
            .sort((a, b) => a.hours_left - b.hours_left),
        source_performance: list(d.source_performance)
            .map((r) => ({ source: str(r.source), leads: num(r.leads), won: num(r.won), rate: conversionRate(r) }))
            .filter((r) => r.source)
            .sort((a, b) => b.rate - a.rate),
        // Kept in the server's ranking; a row with no name and no id is noise.
        agent_leaderboard: list(d.agent_leaderboard)
            .filter((r) => str(r.name) || str(r.person_id) || str(r.user_id))
            .map((r) => ({
                person_id: str(r.person_id) || null,
                user_id: str(r.user_id) || null,
                name: str(r.name) || UNKNOWN_AGENT,
                leads: num(r.leads),
                deals_won: num(r.deals_won),
                won_value: num(r.won_value),
                conversion_rate: num(r.conversion_rate),
                win_rate: r.win_rate == null ? undefined : num(r.win_rate),
            })),
    };
}

export const isREWidgetsEmpty = (d: REWidgetsData): boolean =>
    !d.inventory_by_project.length && !d.pipeline_by_project.length
    && !d.holds_expiring.length && !d.source_performance.length
    && !d.agent_leaderboard.length;

/** Dashboard period ({ start, end } ISO timestamps from GET /analytics/dashboard `range`). */
export interface REWidgetsRange {
    start?: string;
    end?: string;
}

/** YYYY-MM-DD of an ISO timestamp, else undefined. */
const day = (v?: string): string | undefined => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

/**
 * Query for the dashboard period: the Top agents leaderboard counts leads,
 * won and lost deals inside it, like the KPI cards (Pulse 04f835e6).
 */
export function reWidgetsQuery(range?: REWidgetsRange | null): Record<string, string> | undefined {
    const from = day(range?.start);
    const to = day(range?.end);
    if (!from && !to) return undefined;
    return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

export const reWidgetsService = {
    get: async (range?: REWidgetsRange | null): Promise<REWidgetsData> => {
        const query = reWidgetsQuery(range);
        return normalizeREWidgets(
            query
                ? await crmApiClient.get<any>('/dashboard/re-widgets', query)
                : await crmApiClient.get<any>('/dashboard/re-widgets'),
        );
    },
};
