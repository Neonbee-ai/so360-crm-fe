import React, { useEffect, useState } from 'react';
import { Building2, BarChart3, Clock, PieChart, Trophy } from 'lucide-react';
import { Grid, GridItem } from '@so360/design-system';
import { useCRMFormatters } from '../../utils/formatters';
import { useCrmFeatureFlag, RE_FLAGS } from '../../hooks/useCrmFeatureFlag';
import { reWidgetsService, REWidgetsData, REWidgetsRange, isREWidgetsEmpty } from '../../services/reWidgetsService';

const CARD = 'bg-surface border border-line rounded-2xl p-5 shadow-sm min-w-0';
const TITLE = 'flex items-center gap-2 text-xs font-semibold text-fg-muted mb-3';
const EMPTY = 'text-xs text-fg-muted';
/** Rows shown per card; the dashboard is a glance, not a report. */
const MAX_ROWS = 5;

const Card: React.FC<{ title: string; icon: React.ReactNode; testId: string; className?: string; children: React.ReactNode }> = ({ title, icon, testId, className, children }) => (
    <div className={className ? `${CARD} ${className}` : CARD} data-testid={testId}>
        <p className={TITLE}>{icon}{title}</p>
        {children}
    </div>
);

interface REWidgetsProps {
    /** Dashboard period; the Top agents leaderboard follows it. Absent = all time. */
    range?: REWidgetsRange | null;
}

const REWidgetsInner: React.FC<REWidgetsProps> = ({ range }) => {
    const enabled = useCrmFeatureFlag(RE_FLAGS.RE_WIDGETS);
    const rangeStart = range?.start;
    const rangeEnd = range?.end;
    const { formatCurrency } = useCRMFormatters();
    const [data, setData] = useState<REWidgetsData | null>(null);

    useEffect(() => {
        if (!enabled) { setData(null); return; }
        let cancelled = false;
        const request = rangeStart || rangeEnd
            ? reWidgetsService.get({ start: rangeStart, end: rangeEnd })
            : reWidgetsService.get();
        request
            .then((d) => { if (!cancelled) setData(d); })
            .catch(() => { if (!cancelled) setData(null); });
        return () => { cancelled = true; };
    }, [enabled, rangeStart, rangeEnd]);

    if (!enabled || !data || isREWidgetsEmpty(data)) return null;

    return (
        <section aria-label="Real estate overview" data-testid="re-widgets"><Grid gap="md">
            <GridItem span={3}><Card title="Inventory by project" icon={<Building2 size={12} />} testId="re-widget-inventory">
                {data.inventory_by_project.length === 0 ? <p className={EMPTY}>No units yet</p> : (
                    <ul className="space-y-1.5">
                        {data.inventory_by_project.slice(0, MAX_ROWS).map((r) => (
                            <li key={r.project} className="flex items-center justify-between gap-2 text-sm">
                                <span className="text-fg truncate">{r.project}</span>
                                <span className="text-xs font-bold whitespace-nowrap">
                                    <span className="text-success" title="Available">{r.available}A</span>{' '}
                                    <span className="text-warning" title="Held">{r.held}H</span>{' '}
                                    <span className="text-fg-subtle" title="Sold">{r.sold}S</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card></GridItem>

            <GridItem span={3}><Card title="Pipeline by project" icon={<BarChart3 size={12} />} testId="re-widget-pipeline">
                {data.pipeline_by_project.length === 0 ? <p className={EMPTY}>No open deals</p> : (
                    <ul className="space-y-1.5">
                        {data.pipeline_by_project.slice(0, MAX_ROWS).map((r) => (
                            <li key={r.project} className="flex items-center justify-between gap-2 text-sm">
                                <span className="text-fg truncate">{r.project}</span>
                                <span className="text-fg font-bold whitespace-nowrap">{formatCurrency(r.value)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card></GridItem>

            <GridItem span={3}><Card title="Holds expiring in 24h" icon={<Clock size={12} />} testId="re-widget-holds">
                {data.holds_expiring.length === 0 ? <p className={EMPTY}>No holds expiring</p> : (
                    <ul className="space-y-1.5">
                        {data.holds_expiring.slice(0, MAX_ROWS).map((h) => (
                            <li key={h.item_id ?? h.unit_number} className="flex items-center justify-between gap-2 text-sm">
                                <span className="text-fg truncate" title={h.project ?? undefined}>{h.unit_number}</span>
                                <span className={`text-xs font-bold whitespace-nowrap ${h.hours_left <= 6 ? 'text-danger' : 'text-warning'}`}>
                                    {h.hours_left < 1 ? '<1h' : `${h.hours_left}h`}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card></GridItem>

            <GridItem span={3}><Card title="Source performance" icon={<PieChart size={12} />} testId="re-widget-sources">
                {data.source_performance.length === 0 ? <p className={EMPTY}>No leads yet</p> : (
                    <ul className="space-y-1.5">
                        {data.source_performance.slice(0, MAX_ROWS).map((s) => (
                            <li key={s.source} className="flex items-center justify-between gap-2 text-sm">
                                <span className="text-fg truncate">{s.source}</span>
                                <span className="text-xs font-bold text-primary whitespace-nowrap" title={`${s.won} won of ${s.leads} leads`}>
                                    {s.rate}%
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card></GridItem>

            <GridItem span="full"><Card title="Top agents" icon={<Trophy size={12} />} testId="re-widget-agents">
                {data.agent_leaderboard.length === 0 ? <p className={EMPTY}>No agent activity yet</p> : (
                    <ul className="space-y-1.5">
                        {data.agent_leaderboard.slice(0, MAX_ROWS).map((a, i) => (
                            <li key={a.person_id ?? a.user_id ?? `${a.name}-${i}`} className="flex items-center justify-between gap-2 text-sm">
                                <span className="flex items-center gap-2 min-w-0">
                                    <span className="text-xs font-semibold text-fg-muted w-4 shrink-0">{i + 1}</span>
                                    <span className="text-fg truncate">{a.name}</span>
                                </span>
                                <span className="flex items-center gap-3 text-xs font-bold whitespace-nowrap">
                                    <span className="text-fg-subtle" title="Leads">{a.leads} leads</span>
                                    <span className="text-success" title="Deals won">{a.deals_won} won</span>
                                    <span className="text-primary" title={a.win_rate == null ? 'Lead → won conversion' : 'Win rate: won ÷ (won + lost) deals'}>{a.win_rate ?? a.conversion_rate}%</span>
                                    <span className="text-fg text-sm">{formatCurrency(a.won_value)}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card></GridItem>
        </Grid></section>
    );
};

/**
 * The widgets are an add-on to the CRM dashboard, so nothing they do may take
 * the dashboard down: a render error (e.g. a shell without the bridge) is
 * swallowed and the widgets simply do not show.
 */
class REWidgetsBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    // Fail-silent for the user (the widgets are optional), but still report to the Shell's error registry.
    componentDidCatch(error: Error, info: React.ErrorInfo) {
        (window as unknown as { __NEONBEE_REPORT_ERROR__?: (e: Error, s?: string | null) => void })
            .__NEONBEE_REPORT_ERROR__?.(error, info?.componentStack ?? null);
    }
    render() { return this.state.failed ? null : this.props.children; }
}

/**
 * Real-estate dashboard widgets (A10), behind submodule:crm:re_widgets.
 * Flag off → renders nothing and makes no request. A failed or empty
 * response also renders nothing.
 */
export const REWidgets: React.FC<REWidgetsProps> = ({ range }) => (
    <REWidgetsBoundary>
        <REWidgetsInner range={range} />
    </REWidgetsBoundary>
);

export default REWidgets;
