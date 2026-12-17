import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { crmService } from '../services/crmService';
import {
    DollarSign, TrendingUp, Users, CheckCircle2,
    BarChart3, ArrowUpRight, ArrowDownRight, Briefcase,
    Calendar, Bell, ShoppingBag, Package, LayoutDashboard
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { kpiDrilldownPath, KpiDrilldown, canOpenKpiDrilldown } from '../utils/kpiDrilldown';
import { CrossLinkChip, DashboardPageTemplate, KpiCard, Card, SegmentedControl, Grid, GridItem, Button, EmptyState, Progress, Skeleton, Badge } from '@so360/design-system';
import { useBusinessSettings, useShell, useShellBridge } from '@so360/shell-context';
import { useCRMFormatters } from '../utils/formatters';
import { DASHBOARD_REMINDER_FILTERS, serializeTaskListFilters, taskReminderAt } from '../utils/taskListFilters';
import { onLeadsChanged } from '../utils/leadEvents';
import { parseStoredTimestamp, dueDateCalendarDay, hasTimeComponent } from '../utils/datetime';
import { RE_FLAGS, useCrmFeatureFlag } from '../hooks/useCrmFeatureFlag';
import { useDashboardLayout } from '../hooks/useDashboardLayout';
import {
    DASHBOARD_WIDGET_LABELS,
    DashboardWidgetKey,
    layoutRows,
    visibleWidgets,
} from '../utils/dashboardLayout';
// Off the initial federated entry: both render only behind a flag / the Customize toggle.
const REWidgets = lazy(() => import('../components/dashboard/REWidgets'));
const LeadLayoutSettingsPanel = lazy(() => import('./components/LeadLayoutSettingsPanel'));

/**
 * Derive a reminder's schedule state from its due instant.
 *
 * The card previously hardcoded "Upcoming", which was wrong for every overdue
 * reminder — the one case a user most needs flagged.
 */
export function reminderState(dueDate: string | null | undefined, now: Date = new Date()) {
    if (!dueDate) return { label: 'No date', dot: 'bg-fg-subtle' };
    const due = parseStoredTimestamp(dueDate);
    if (isNaN(due.getTime())) return { label: 'No date', dot: 'bg-fg-subtle' };
    // A task due "20 Aug" with no time is not overdue at one minute past
    // midnight — it has the whole day. Only a task with a chosen time expires
    // at that moment.
    const deadline = hasTimeComponent(dueDate)
        ? due
        : new Date(`${dueDateCalendarDay(dueDate)}T23:59:59`);
    const diffMs = deadline.getTime() - now.getTime();
    if (diffMs < 0) return { label: 'Overdue', dot: 'bg-danger' };
    if (diffMs <= 60 * 60 * 1000) return { label: 'Due soon', dot: 'bg-warning' };
    return { label: 'Upcoming', dot: 'bg-warning' };
}

const DashboardPage = () => {
    const formatters = useCRMFormatters();
    const navigate = useNavigate();
    const [stats, setStats] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [period, setPeriod] = useState<'yearly' | 'quarterly' | 'monthly' | 'weekly'>('yearly');
    const [year, setYear] = useState(new Date().getFullYear());
    const [quarter, setQuarter] = useState(() => {
        const month = new Date().getMonth() + 1;
        return Math.ceil(month / 3); // Current quarter
    });
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [week, setWeek] = useState(() => {
        const now = new Date();
        const jan4 = new Date(now.getFullYear(), 0, 4);
        const startOfWeek1 = new Date(jan4);
        startOfWeek1.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7));
        return Math.floor((now.getTime() - startOfWeek1.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
    });
    const { settings } = useBusinessSettings();
    const { isModuleEnabled, isFeatureHidden } = useShell();
    // KPI drill-down opens the Pipeline board (GET /deals/pipeline needs deals.read).
    // Once the shell has loaded permissions, a user without deals.read gets plain cards.
    const shellBridge = useShellBridge() as any;
    const canDrill = canOpenKpiDrilldown(shellBridge);
    const isDailyStoreEnabled = isModuleEnabled('dailystore');
    const showPipeline = !isFeatureHidden?.('submodule:crm:pipeline');
    const showTasks    = !isFeatureHidden?.('submodule:crm:tasks');
    const showLeads    = !isFeatureHidden?.('submodule:crm:leads');
    // RE §31 — per-user widget order / visibility (off unless flagged).
    const customizeEnabled = useCrmFeatureFlag(RE_FLAGS.DASHBOARD_CUSTOMIZE);
    const dashLayout = useDashboardLayout(customizeEnabled);
    const [showCustomize, setShowCustomize] = useState(false);

    const [commerceKPIs, setCommerceKPIs] = useState<{
        revenue: number; orderCount: number; aov: number;
        repeatPurchaseRate: number; refundRate: number;
        orderChartData: { labels: string[]; values: number[] };
    } | null>(null);
    const [isCommerceLoading, setIsCommerceLoading] = useState(false);

    const fetchStats = useCallback(async (opts?: { silent?: boolean }) => {
        if (!opts?.silent) setIsLoading(true);
        try {
            const data = await crmService.getDashboardStats({
                period,
                year,
                quarter: period === 'quarterly' ? quarter : undefined,
                month: period === 'monthly' ? month : undefined,
                week: period === 'weekly' ? week : undefined,
            }, opts?.silent
                // Silent refresh follows a write: bypass the backend row cache.
                ? { fresh: true }
                // First paint: show KPIs as soon as /analytics/dashboard answers;
                // team + reminders stream in as skeletons until the rest lands.
                : { onKpis: (partial) => { setStats(partial); setIsLoading(false); } });
            setStats(data);
        } catch (error) {
            console.error('Failed to fetch dashboard stats', error);
        } finally {
            if (!opts?.silent) setIsLoading(false);
        }
    }, [period, year, quarter, month, week]);

    useEffect(() => {
        fetchStats();
    }, [fetchStats]);

    // Deleting or restoring a lead changes counts, pipeline/stage totals and
    // conversion metrics. The backend already excludes soft-deleted leads from
    // every query — this re-read is what makes the dashboard show it without a
    // manual refresh. Silent: the numbers update in place, no loading flash.
    useEffect(() => onLeadsChanged(() => { void fetchStats({ silent: true }); }), [fetchStats]);

    useEffect(() => {
        if (!isDailyStoreEnabled) return;
        const fetchCommerce = async () => {
            setIsCommerceLoading(true);
            try {
                const data = await crmService.getCommerceKPIs({
                    period,
                    year,
                    quarter: period === 'quarterly' ? quarter : undefined,
                    month: period === 'monthly' ? month : undefined,
                    week: period === 'weekly' ? week : undefined,
                });
                setCommerceKPIs(data);
            } catch (err) {
                console.error('Failed to fetch commerce KPIs', err);
            } finally {
                setIsCommerceLoading(false);
            }
        };
        fetchCommerce();
    }, [isDailyStoreEnabled, period, year, quarter, month, week]);

    if (isLoading) {
        return (
            <DashboardPageTemplate module="crm" entity="dashboard" title="Executive Overview" loading />
        );
    }

    // A failed or empty stats read used to crash the whole page on the destructure below.
    if (!stats) {
        return (
            <div className="w-full p-nb-4">
                <EmptyState title="Dashboard insights could not be loaded." action={{ label: 'Retry', onClick: () => { void fetchStats(); } }} />
            </div>
        );
    }

    const { financials, counts, teamStats, monthlyRevenue, chartLabels, reminders, range } = stats;
    // KPI cards open the Pipeline board filtered to the deals behind the number, keeping the selected period.
    const drill = (kpi: KpiDrilldown) => (canDrill ? () => navigate(kpiDrilldownPath(kpi, range)) : undefined);
    const pendingRest = !!stats?.pending;
    const revenueLabels = chartLabels || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const formatCurrency = (amount: number) => {
        const locale = settings?.document_language || 'en-US';
        const currency = settings?.base_currency?.toUpperCase();

        if (currency) {
            try {
                return new Intl.NumberFormat(locale, {
                    style: 'currency',
                    currency,
                    maximumFractionDigits: 0,
                }).format(amount);
            } catch {
                return `${currency} ${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(amount)}`;
            }
        }

        return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(amount);
    };

    const maxRevenue = Math.max(...monthlyRevenue, 1);
    const maxOrders = Math.max(...(commerceKPIs?.orderChartData?.values ?? [0]), 1);
    const maxActivity = Math.max(...teamStats.map((s: any) => s.activityCount), 1);

    // RE §31 — every dashboard widget by key, rendered below in the user's
    // saved order. With the customize flag off the layout is the default,
    // which is the original page order, so nothing changes for those tenants.
    const widgetNodes: Record<DashboardWidgetKey, React.ReactNode> = {
        kpis: (
            <>
            {/* KPI Row */}
            <Grid gap="md">
                {/* Deal Revenue — gated: deals are a B2B/Both concept */}
                {showPipeline && (
                    <GridItem span={{ md: 4, lg: 3 }}>
                        <KpiCard
                            label="Deal Revenue"
                            onClick={drill('revenue')}
                            icon={DollarSign}
                            value={<>{formatCurrency(financials.totalRevenue)}
                                {financials.accountingRevenue != null ? (
                                    <span className="block mt-1 text-xs font-normal"><span className="text-fg-muted">Booked: </span><span className="text-success">{formatCurrency(financials.accountingRevenue)}</span></span>
                                ) : (
                                    <span className="block mt-1 text-xs font-normal text-fg-muted">From won deals</span>
                                )}</>}
                        />
                    </GridItem>
                )}

                {showPipeline && (
                    <GridItem span={{ md: 4, lg: 3 }}>
                        <KpiCard
                            label="Pipeline Value"
                            onClick={drill('pipeline')}
                            icon={TrendingUp}
                            value={<>{formatCurrency(financials.pipelineValue)}
                                <span className="block mt-1 text-xs font-normal text-fg-muted">{counts.deals} Active Deals · Projected revenue</span></>}
                        />
                    </GridItem>
                )}

                {showPipeline && (
                    <GridItem span={{ md: 4, lg: 3 }}>
                        <KpiCard
                            label="Win Rate"
                            onClick={drill('winRate')}
                            icon={BarChart3}
                            value={<>{financials.winRate.toFixed(1)}%
                                <span className="block mt-1 text-xs font-normal text-fg-muted">AVG Deal Closure</span></>}
                        />
                    </GridItem>
                )}

                {showPipeline && (
                    <GridItem span={{ md: 4, lg: 3 }}>
                        <KpiCard
                            label="Avg Deal Size"
                            onClick={drill('avgDealSize')}
                            icon={Briefcase}
                            value={<>{formatCurrency(financials.avgDealSize)}
                                <span className="block mt-1 text-xs font-normal text-fg-muted">Per closed-won deal</span></>}
                        />
                    </GridItem>
                )}
            </Grid>
            </>
        ),
        commerce: (
            <>
            {/* Commerce Performance — DailyStore gated */}
            {isDailyStoreEnabled && (
                <Card className="min-w-0">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="p-2 bg-primary/10 rounded-lg">
                            <ShoppingBag size={16} className="text-primary" />
                        </div>
                        <h2 className="text-xs font-semibold text-fg-subtle">
                            Commerce Performance
                        </h2>
                        <Badge tone="primary" size="sm">DailyStore</Badge>
                    </div>

                    <Grid gap="md">
                        <GridItem span={{ md: 4, lg: 3 }}>
                            <KpiCard
                                label="Revenue"
                                icon={DollarSign}
                                value={formatCurrency(commerceKPIs?.revenue ?? 0)}
                                hint="Recognized (paid)"
                                loading={isCommerceLoading && !commerceKPIs}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 3 }}>
                            <KpiCard
                                label="Orders"
                                icon={Package}
                                value={(commerceKPIs?.orderCount ?? 0).toLocaleString()}
                                hint="Total orders placed"
                                loading={isCommerceLoading && !commerceKPIs}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 3 }}>
                            <KpiCard
                                label="AOV"
                                icon={BarChart3}
                                value={formatCurrency(commerceKPIs?.aov ?? 0)}
                                hint="Avg order value"
                                loading={isCommerceLoading && !commerceKPIs}
                            />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 3 }}>
                            <KpiCard
                                label="Repeat"
                                icon={Users}
                                value={`${(commerceKPIs?.repeatPurchaseRate ?? 0).toFixed(1)}%`}
                                hint={`Repeat purchase rate · Refund ${(commerceKPIs?.refundRate ?? 0).toFixed(1)}%`}
                                loading={isCommerceLoading && !commerceKPIs}
                            />
                        </GridItem>
                    </Grid>

                    {/* Orders Distribution chart */}
                    {commerceKPIs?.orderChartData && commerceKPIs.orderChartData.values.length > 0 && (
                        <div className="mt-6 border-t border-line pt-6">
                            <div className="flex flex-wrap justify-between items-center gap-nb-2 mb-6">
                                <div>
                                    <h3 className="text-base font-semibold text-fg">Orders Distribution</h3>
                                    <p className="text-xs text-fg-muted font-bold mt-1">Order volume by period</p>
                                </div>
                                <div className="px-3 py-1 bg-fg-muted/15 rounded-lg flex items-center gap-2 text-xs font-bold text-fg-subtle">
                                    <div className="w-2 h-2 rounded-full bg-info" /> DailyStore Orders
                                </div>
                            </div>

                            <div className="h-48 flex items-end justify-between gap-1 sm:gap-2 px-1 sm:px-4 relative min-w-0 overflow-x-clip">
                                {/* Grid lines */}
                                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-40">
                                    <div className="w-full h-px bg-fg-muted/40 border-t border-dashed border-line" />
                                    <div className="w-full h-px bg-fg-muted/40 border-t border-dashed border-line" />
                                    <div className="w-full h-px bg-fg-muted/40 border-t border-dashed border-line" />
                                    <div className="w-full h-px bg-fg-muted/40 border-t border-dashed border-line" />
                                </div>

                                {commerceKPIs.orderChartData.values.map((val: number, idx: number) => {
                                    const heightPct = Math.max((val / maxOrders) * 100, 4);
                                    return (
                                        <div key={idx} className="flex-1 min-w-0 flex flex-col justify-end group relative h-full">
                                            <div
                                                className="w-full bg-info/20 border-t-2 border-info rounded-t-sm hover:bg-info/40 transition-all relative group-hover:"
                                                style={{ height: `${heightPct}%` }}
                                            >
                                                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-fg/90 text-primary-fg text-xs font-bold px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-menu pointer-events-none">
                                                    {val} orders
                                                </div>
                                            </div>
                                            <span className="text-xs font-bold text-fg-muted text-center truncate mt-3 group-hover:text-info transition-colors">
                                                {commerceKPIs.orderChartData.labels[idx]}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </Card>
            )}
            </>
        ),
        re_widgets: (
            <>
            {/* Real-estate widgets — renders nothing unless submodule:crm:re_widgets is on */}
            <Suspense fallback={null}><REWidgets range={range} /></Suspense>
            </>
        ),
        reminders: (
            <>
            {/* Active Reminders Row */}
            {showTasks && (
            <Card title="Active Reminders" className="min-w-0 max-w-full overflow-hidden">
                <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-semibold text-fg-subtle" data-testid="reminders-total">{counts.reminders} active</span>
                    {/* Same filter state as the strip below, so the Tasks page lists exactly these. */}
                    <Link to={`../tasks?${serializeTaskListFilters(DASHBOARD_REMINDER_FILTERS).toString()}`} className="text-xs font-semibold text-primary hover:text-primary transition-colors">View All Tasks</Link>
                </div>
                <div className="flex gap-4 overflow-x-auto min-w-0 max-w-full pb-4 scrollbar-hide">
                    {pendingRest ? (
                                <Skeleton.List count={2} />
                            ) : reminders.length > 0 ? reminders.map((task: any) => (
                        <div key={task.id} className="flex-shrink-0 w-72 max-w-full flex flex-col gap-2">
                        <Link
                            to={`../tasks/${task.id}`}
                            className="bg-surface-sunken p-4 rounded-nb hover:bg-surface-raised transition-all group"
                        >
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                    <div className={`w-2 h-2 rounded-full ${reminderState(task.due_date).dot} animate-pulse`} />
                                    <span className="text-xs font-semibold text-fg-subtle">{reminderState(task.due_date).label}</span>
                                </div>
                            </div>
                            <h4 className="text-sm font-bold text-fg group-hover:text-primary transition-colors truncate mb-1">{task.title}</h4>
                            {/* Date, and the time ONLY when the user actually chose one.
                                Rendering the clock unconditionally turned every date-only
                                task into a reminder for "5:30 AM" — the org-timezone
                                reading of the UTC midnight such a task is stored at. */}
                            <div className="flex items-center gap-1.5 text-xs font-bold text-fg-subtle mb-2">
                                <Calendar size={11} className="text-fg-subtle" />
                                <span>{formatters.formatDate(dueDateCalendarDay(task.due_date), { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                {hasTimeComponent(task.due_date) && (
                                    <>
                                        <span className="text-fg-muted">·</span>
                                        <span className="text-fg-subtle">{formatters.formatDate(task.due_date, { hour: 'numeric', minute: '2-digit' })}</span>
                                    </>
                                )}
                            </div>
                            {taskReminderAt(task) && (
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-warning mb-2" data-testid="reminder-time">
                                    <Bell size={11} />
                                    <span>Reminds {formatters.formatDate(taskReminderAt(task)!, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                                </div>
                            )}
                            <p className="text-xs text-fg-subtle line-clamp-1 mb-3">{task.description || "No description provided"}</p>
                            <div className="flex items-center gap-2 mt-auto pt-3 border-t border-line">
                                <div className="w-5 h-5 rounded-full bg-fg-muted/30 flex items-center justify-center text-xs font-semibold border border-line">
                                    {task.assigned_to?.avatar_url ? (
                                        <img loading="lazy" width={32} height={32} src={task.assigned_to.avatar_url} className="w-full h-full rounded-full" />
                                    ) : task.assigned_to?.full_name?.charAt(0)}
                                </div>
                                <span className="text-xs font-bold text-fg-subtle truncate">{task.assigned_to?.full_name}</span>
                            </div>
                        </Link>
                        {task.deal_id && (
                            <CrossLinkChip type="crm.deal" id={task.deal_id} label={task.deal_name || task.deal?.name} compact />
                        )}
                        </div>
                    )) : (
                        <div className="w-full py-8 text-center bg-surface-sunken border border-line rounded-nb">
                            <p className="text-xs text-fg-muted font-bold">No active reminders</p>
                        </div>
                    )}
                </div>
            </Card>
            )}
            </>
        ),
        revenue: (
            <>
            <Grid gap="md">
                {/* Revenue Chart */}
                <GridItem span={showLeads ? { lg: 8 } : 'full'}>
                <Card title="Revenue Performance" className="min-w-0">
                    <div className="flex flex-wrap justify-between items-center gap-nb-2 mb-8">
                        <div>
                            <p className="text-xs text-fg-muted font-bold mt-1">Monthly Revenue Distribution</p>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold text-fg-subtle">
                            <div className="px-3 py-1 bg-fg-muted/15 rounded-lg flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-primary" /> Current Year
                            </div>
                        </div>
                    </div>

                    <div className="h-64 flex items-end justify-between gap-1 sm:gap-2 px-1 sm:px-4 relative min-w-0 overflow-x-clip">
                        {/* Grid lines */}
                        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-20">
                            <div className="w-full h-px bg-line border-t border-dashed" />
                            <div className="w-full h-px bg-line border-t border-dashed" />
                            <div className="w-full h-px bg-line border-t border-dashed" />
                            <div className="w-full h-px bg-line border-t border-dashed" />
                        </div>

                        {monthlyRevenue.map((val: number, idx: number) => {
                            const heightPercentage = Math.max((val / maxRevenue) * 100, 4);

                            return (
                                <div key={idx} className="flex-1 min-w-0 flex flex-col justify-end group relative h-full">
                                    <div
                                        className="w-full bg-primary/20 border-t-2 border-primary rounded-t-sm hover:bg-primary/40 transition-all relative group-hover:"
                                        style={{ height: `${heightPercentage}%` }}
                                    >
                                        <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-fg/90 text-primary-fg text-xs font-bold px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-menu pointer-events-none">
                                            {formatCurrency(val)}
                                        </div>
                                    </div>
                                    <span className="text-xs font-bold text-fg-muted text-center truncate mt-3 group-hover:text-primary transition-colors">{revenueLabels[idx]}</span>
                                </div>
                            );
                        })}
                    </div>
                </Card>
                </GridItem>

                {/* Team Leaderboard */}
                {showLeads && <GridItem span={{ lg: 4 }}><Card title="Top Performers" className="min-w-0 overflow-hidden flex flex-col">
                    <p className="text-xs text-fg-muted font-bold mb-4">Revenue leaders</p>

                    <div className="divide-y divide-line overflow-y-auto pr-2 custom-scrollbar flex-1">
                        {pendingRest && <Skeleton.List count={3} />}
                        {!pendingRest && teamStats.length === 0 && (
                            <div className="flex flex-col items-center">
                                <EmptyState
                                    className="!py-4"
                                    title="No revenue attributed yet"
                                    description="Close a deal with an owner assigned and reps will rank here."
                                />
                                <Link to="../pipeline" className="text-xs font-semibold text-primary transition-colors">Open pipeline</Link>
                            </div>
                        )}
                        {teamStats.map((stat: any, index: number) => (
                            <div key={stat.user.id} className="flex items-center gap-4 py-3 group">
                                <div className={`w-8 h-8 flex items-center justify-center rounded-lg font-semibold text-xs ${index === 0 ? 'bg-warning text-primary-fg' :
                                    index === 1 ? 'bg-fg-muted/40 text-fg-subtle' :
                                        index === 2 ? 'bg-fg-muted/25 text-fg-subtle' :
                                            'bg-transparent text-fg-subtle'
                                    }`}>
                                    {index + 1}
                                </div>

                                <div className="w-10 h-10 shrink-0 rounded-full bg-fg-muted/30 flex items-center justify-center overflow-hidden border border-line">
                                    {stat.user.avatar_url ? (
                                        <img loading="lazy" width={32} height={32} src={stat.user.avatar_url} alt={stat.user.full_name} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-xs font-bold text-fg-subtle">{stat.user.full_name?.charAt(0)}</span>
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <h4 className="text-sm font-bold text-fg truncate group-hover:text-primary transition-colors">{stat.user.full_name}</h4>
                                    <div className="flex items-center gap-3 text-xs font-medium text-fg-muted mt-0.5">
                                        <span>{stat.dealCount} Deals</span>
                                        <span className="w-1 h-1 bg-fg-muted/50 rounded-full" />
                                        <span>{stat.activeLeads} Leads</span>
                                    </div>
                                </div>

                                <div className="text-right shrink-0">
                                    <span className="block text-sm font-semibold text-success">{formatCurrency(stat.revenue)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card></GridItem>}
            </Grid>
            </>
        ),
        performance: (
            <>
            {/* Employee Performance Visualization — a per-rep breakdown has nothing
                to say without reps, so it stays hidden rather than reserving a
                full-width band of empty cards. */}
            {showPipeline && teamStats.length > 0 && <Card title="Performance Analytics" className="relative overflow-hidden">
                <div className="relative">
                    <div className="flex flex-wrap justify-between items-center gap-nb-2 mb-6">
                        <div>
                            <p className="text-xs text-fg-muted font-bold mt-1">Activity vs. Conversion Efficiency</p>
                        </div>
                    </div>

                    <Grid gap="md">
                        {teamStats.slice(0, 4).map((stat: any) => (
                          <GridItem key={stat.user.id} span={{ md: 4, lg: 3 }}>
                            <div className="border-t border-line pt-4 hover:border-line transition-all shadow-sm">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="w-8 h-8 shrink-0 rounded-full bg-fg-muted/30 flex items-center justify-center overflow-hidden">
                                        {stat.user.avatar_url ? <img loading="lazy" width={32} height={32} src={stat.user.avatar_url} /> : stat.user.full_name.charAt(0)}
                                    </div>
                                    <div className="flex flex-col min-w-0 break-words">
                                        <span className="text-xs font-bold text-fg">{stat.user.full_name}</span>
                                        <span className="text-xs font-semibold text-fg-muted">{stat.user.role || 'Sales Rep'}</span>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <div className="flex justify-between text-xs font-semibold mb-1.5">
                                            <span className="text-fg-muted">Activity Level</span>
                                            <span className="text-primary">{stat.activityCount} pts</span>
                                        </div>
                                        <Progress size="sm" tone="brand" value={maxActivity ? (stat.activityCount / maxActivity) * 100 : 0} aria-label="Activity level" />
                                    </div>

                                    <div>
                                        <div className="flex justify-between text-xs font-semibold mb-1.5">
                                            <span className="text-fg-muted">Conversion Rate</span>
                                            <span className="text-success">{stat.conversionRate.toFixed(1)}%</span>
                                        </div>
                                        <Progress size="sm" tone="success" value={Math.min(stat.conversionRate * 2, 100)} aria-label="Conversion rate" />
                                    </div>
                                </div>

                                <Grid gap="sm" className="mt-6">
                                    <GridItem span={{ md: 4, lg: 6 }}><div className="bg-fg-muted/10 p-2 rounded-lg text-center">
                                        <div className="text-xs font-semibold text-fg-muted mb-0.5">Won</div>
                                        <div className="text-sm font-semibold text-fg">{stat.dealCount}</div>
                                    </div></GridItem>
                                    <GridItem span={{ md: 4, lg: 6 }}><div className="bg-fg-muted/10 p-2 rounded-lg text-center">
                                        <div className="text-xs font-semibold text-fg-muted mb-0.5">Leads</div>
                                        <div className="text-sm font-semibold text-fg">{stat.activeLeads}</div>
                                    </div></GridItem>
                                </Grid>
                            </div>
                          </GridItem>
                        ))}
                    </Grid>
                </div>
            </Card>}
            </>
        ),
    };

    // KPIs are a dedicated row under the header (Comb KPI region), never a
    // cell in the widget grid; the customize panel still toggles/moves them.
    const kpisVisible = visibleWidgets(dashLayout.layout).includes('kpis');
    const bodyWidgets = visibleWidgets(dashLayout.layout).filter((k) => k !== 'kpis');

    return (
        <DashboardPageTemplate
            title="Executive Overview"
            description={`Sales performance and financial insights for ${
                            period === 'yearly'
                                ? `${year}`
                                : period === 'quarterly'
                                    ? `Q${quarter} ${year}`
                                    : period === 'weekly'
                                        ? (() => {
                                            const jan4 = new Date(year, 0, 4);
                                            const startOfWeek1 = new Date(jan4);
                                            startOfWeek1.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7));
                                            const wStart = new Date(startOfWeek1);
                                            wStart.setDate(startOfWeek1.getDate() + (week - 1) * 7);
                                            const wEnd = new Date(wStart);
                                            wEnd.setDate(wStart.getDate() + 6);
                                            const fmt = (d: Date) => d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
                                            return `Week ${week} · ${fmt(wStart)} – ${fmt(wEnd)}`;
                                        })()
                                        : `${new Date(year, month - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`}`}
            secondaryActions={customizeEnabled ? (
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setShowCustomize(true)}
                    aria-label="Customize dashboard"
                    leadingIcon={<LayoutDashboard size={14} />}
                    className="whitespace-nowrap max-sm:px-nb-2"
                >
                    <span className="max-sm:sr-only">Customize</span>
                </Button>
            ) : undefined}
            kpis={kpisVisible && showPipeline ? widgetNodes.kpis : undefined}
            filters={
                <div className="max-w-full min-w-0 overflow-x-auto">
                <SegmentedControl
                    aria-label="Dashboard period"
                    size="sm"
                    value={period}
                    onChange={(v) => setPeriod(v as typeof period)}
                    options={[
                        { value: 'yearly', label: 'Yearly' },
                        { value: 'quarterly', label: 'Quarterly' },
                        { value: 'monthly', label: 'Monthly' },
                        { value: 'weekly', label: 'Weekly' },
                    ]}
                />
                </div>
            }
            primary={
                <>
            <Grid gap="md">
            {bodyWidgets.map((key) => (
                <GridItem key={key} span="full"><div className="min-w-0 flex flex-col gap-nb-3">{widgetNodes[key]}</div></GridItem>
            ))}
            </Grid>

                </>
            }
        >
            {customizeEnabled && showCustomize && (
                <Suspense fallback={null}>
                <LeadLayoutSettingsPanel
                    title="Customize Dashboard"
                    labels={DASHBOARD_WIDGET_LABELS}
                    sections={layoutRows(dashLayout.layout)}
                    onToggleVisible={dashLayout.toggle}
                    onMove={dashLayout.move}
                    onUndo={dashLayout.undo}
                    canUndo={dashLayout.canUndo}
                    onReset={() => { void dashLayout.reset(); }}
                    onClose={() => setShowCustomize(false)}
                />
                </Suspense>
            )}
        </DashboardPageTemplate>
    );
};

export default DashboardPage;
