import React, { Suspense, lazy, useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { crmService } from '../services/crmService';
import { usePersistedState } from '../hooks/useListViewState';
import { Deal, FlowState } from '../types/crm';
import { Plus } from 'lucide-react';
import { dealCloseService, LoseDealBody, WinDealBody } from '../services/salesConfigService';
import { toast, ListPageTemplate, Button, SearchInput, Skeleton, Banner } from '@so360/design-system';
// Off the initial federated entry: mounts only after "New deal" is pressed.
const CreateDealModal = lazy(() => import('../pages/components/CreateDealModal'));
const StageTransitionModal = lazy(() => import('../components/kanban/StageTransitionModal').then((m) => ({ default: m.StageTransitionModal })));
const DealCloseModal = lazy(() => import('../components/kanban/DealCloseModal').then((m) => ({ default: m.DealCloseModal })));
const ExportMenu = lazy(() => import('../components/ExportMenu'));

import { useDealFilterConfig } from '../pages/components/DealFilters';
import { DealFilters as Filters } from '../types/crm';
import { useNotify, useActivity, useShellBridge } from '@so360/shell-context';
import { useFillViewportHeight } from '../hooks/useFillViewportHeight';
import { RE_FLAGS, useCrmFeatureFlag } from '../hooks/useCrmFeatureFlag';
import { parseDrilldownParams, parseDrilldownKpi, computeKpiBasis, describeKpiBasis, DRILLDOWN_LABEL } from '../utils/kpiDrilldown';
import { useCRMFormatters } from '../utils/formatters';
import { useCanExport } from '../hooks/useCanExport';
import { exportService } from '../services/exportService';
import { planStageMove, isAlreadyClosedError } from '../utils/dealStageSync';

const PipelinePage = () => {
    const navigate = useNavigate();
    const { ref: boardWrapperRef, height: boardHeight } = useFillViewportHeight<HTMLDivElement>();
    const { emitNotification } = useNotify();
    const { recordActivity } = useActivity();
    const shell = useShellBridge();
    const canCreateDeal = (shell?.permissionsLoaded === true) && (shell?.hasPermission?.('deals.create') ?? false) && ((shell?.effectiveFlagsLoaded ?? false) ? (shell?.isFeatureEnabled?.('action:crm:deals:create') ?? true) : true);
    // §48 server-side CSV / Excel / PDF export — RBAC-scoped on the server.
    const canExportDeals = useCanExport('deals.export', RE_FLAGS.DATA_EXPORT);
    const [isCreateDealOpen, setIsCreateDealOpen] = useState(false);
    const [deals, setDeals] = useState<Deal[]>([]);
    const [stages, setStages] = useState<FlowState[]>([]);
    const [isInitialLoading, setIsInitialLoading] = useState(true);
    const [isFiltering, setIsFiltering] = useState(false);
    // Filters survive a trip to a deal's detail page and back.
    const [savedFilters, setSavedFilters] = usePersistedState<Filters>('pipeline.filters', {});
    const [searchParams, setSearchParams] = useSearchParams();
    // A dashboard KPI drill-down (?kpi=) starts from a clean filter set (only the
    // drill-down filters), held in memory so the user's saved filters are never
    // overwritten and apply again on a normal visit (HubSpot / Salesforce report
    // drill-down behaviour).
    const drillKpi = parseDrilldownKpi(searchParams.toString());
    const [drillFilters, setDrillFilters] = useState<Filters>({});
    const filters = drillKpi ? drillFilters : savedFilters;
    const setFilters = drillKpi ? setDrillFilters : setSavedFilters;
    // A 360 deep-links here with ?lead=<id>. The API already supports
    // filters.lead_id, so scope the board instead of showing every deal — and
    // show it as a chip the user can clear. The query string comes from the
    // router (useSearchParams), never window.location during render.
    const scopedLeadId = searchParams.get('lead') || '';
    const clearScopedLead = () => {
        const next = new URLSearchParams(searchParams);
        next.delete('lead');
        setSearchParams(next, { replace: true });
        setFilters((f: Filters) => ({ ...f, lead_id: undefined }));
    };
    useEffect(() => {
        if (!scopedLeadId) return;
        setFilters((f: Filters) => (f.lead_id === scopedLeadId ? f : { ...f, lead_id: scopedLeadId }));
        // Only when the incoming scope changes — never on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scopedLeadId]);
    // A dashboard KPI card deep-links here with ?status=open|won|lost|closed
    // (+ closed_from / closed_to). Same pattern as ?lead=: URL -> filters, shown
    // as a chip the user can clear.
    const drilldown = parseDrilldownParams(searchParams.toString());
    const drillKey = `${drilldown.status ?? ''}|${drilldown.closed_from ?? ''}|${drilldown.closed_to ?? ''}`;
    useEffect(() => {
        if (!drilldown.status) return;
        setFilters((f: Filters) => (
            f.status === drilldown.status && f.closed_from === drilldown.closed_from && f.closed_to === drilldown.closed_to
                ? f
                : { ...(drillKpi ? {} : f), status: drilldown.status, closed_from: drilldown.closed_from, closed_to: drilldown.closed_to, ...(drillKpi && scopedLeadId ? { lead_id: scopedLeadId } : {}) }
        ));
        // Only when the incoming drill-down changes — never on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [drillKey]);
    const showBasis = useCrmFeatureFlag(RE_FLAGS.KPI_DRILLDOWN_BASIS);
    const { formatCurrency } = useCRMFormatters();
    const clearDrilldown = () => {
        const next = new URLSearchParams(searchParams);
        ['status', 'closed_from', 'closed_to', 'kpi'].forEach((k) => next.delete(k));
        setSearchParams(next, { replace: true });
        setFilters((f: Filters) => ({ ...f, status: undefined, closed_from: undefined, closed_to: undefined }));
    };
    const dealFilterConfig = useDealFilterConfig(filters, setFilters);
    // Company moves out of the drawer into the toolbar search box (same `company_name` filter).
    const filterConfig = {
        ...dealFilterConfig,
        fields: dealFilterConfig.fields.filter((f) => f.key !== 'company_name'),
    };
    const [pollTick, setPollTick] = useState(0);

    const [transitionModal, setTransitionModal] = useState<{
        isOpen: boolean;
        deal: Deal | null;
        newStage: string;
        newStageId: string | null;
    }>({
        isOpen: false,
        deal: null,
        newStage: '',
        newStageId: null
    });

    // Won / lost stages run the real win / lose flow instead of a bare stage move.
    const [closeModal, setCloseModal] = useState<{ deal: Deal; stage: FlowState; kind: 'won' | 'lost' } | null>(null);
    const [closing, setClosing] = useState(false);
    // One user action = one transition request: Enter + click or a double click
    // used to post /win twice and raise two identical error toasts.
    const transitionInFlight = useRef(false);

    // Debounce filter changes for text inputs; also re-runs on pollTick for auto-refresh
    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchData();
        }, 300);
        return () => {
            clearTimeout(timeoutId);
            // A newer filter/poll supersedes any request still in flight.
            inflightRef.current?.abort();
        };
    }, [filters, pollTick]);

    // Auto-refresh pipeline every 60 seconds, but skip the heavy refetch while
    // the tab is hidden — the data is re-fetched on the next visible tick.
    useEffect(() => {
        const pollInterval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
                return;
            }
            setPollTick(t => t + 1);
        }, 60 * 1000);
        return () => clearInterval(pollInterval);
    }, []);

    const inflightRef = useRef<AbortController | null>(null);

    const fetchData = async () => {
        inflightRef.current?.abort();
        const controller = new AbortController();
        inflightRef.current = controller;
        try {
            if (!isInitialLoading) {
                setIsFiltering(true);
            }

            const pipelineData = await crmService.getPipeline(filters, controller.signal);
            if (controller.signal.aborted) return;
            const fetchedStages = pipelineData.stages || [];

            if (fetchedStages.length === 0) {
                console.warn('No stages found for pipeline');
            }

            setStages(fetchedStages.map(s => ({
                id: s.id,
                name: s.name,
                color: s.color || 'rgb(var(--nb-fg-muted))',
                is_terminal: s.is_terminal ?? false,
                // Stage type drives Won/Lost routing (stageKind); name is only the fallback.
                type: ((s as any).stage_type ?? (s as any).type) || undefined,
                probability: (s as any).probability ?? null,
            })));

            setDeals(fetchedStages.flatMap(s => s.deals || []));
        } catch (error: any) {
            if (controller.signal.aborted) return;
            console.error('Failed to fetch pipeline data', error);
            toast.error(error.message || 'Failed to load pipeline. Please check your connection or Organization settings.');
        } finally {
            // An aborted request leaves loading state to the request that replaced it.
            if (!controller.signal.aborted) {
                if (inflightRef.current === controller) inflightRef.current = null;
                setIsInitialLoading(false);
                setIsFiltering(false);
            }
        }
    };

    const handleStageChange = (deal: Deal, newStageId: string) => {
        const stage = stages.find(s => s.id === newStageId);
        if (!stage) return;

        const plan = planStageMove(deal, stage);
        if (plan.action === 'reconcile') {
            // Already in that outcome (stale card): re-read, never re-post /win or /lose.
            toast.warning(plan.message);
            fetchData();
            return;
        }
        if (plan.action === 'blocked') {
            toast.error(plan.message);
            return;
        }
        if (plan.action === 'close') {
            setCloseModal({ deal, stage, kind: plan.kind });
            return;
        }

        setTransitionModal({
            isOpen: true,
            deal,
            newStage: stage.name,
            newStageId: newStageId
        });
    };

    const confirmStageChange = async (reason: string) => {
        const { deal, newStage, newStageId } = transitionModal;
        if (!deal || !newStageId || transitionInFlight.current) return;
        transitionInFlight.current = true;

        try {
            await crmService.updateDealStage(deal.id, newStageId, reason);
            const isWon = newStage?.toLowerCase().includes('won');
            const isLost = newStage?.toLowerCase().includes('lost');
            const event = isWon ? 'CRM_DEAL_WON' : isLost ? 'CRM_DEAL_LOST' : 'CRM_DEAL_STAGE_CHANGED';
            recordActivity({ eventType: isWon ? 'deal.won' : isLost ? 'deal.lost' : 'deal.stage_changed', eventCategory: 'crm', description: `Deal "${deal.name}" moved to ${newStage}`, resourceType: 'deal', resourceId: deal.id }).catch(() => {});
            if (isWon || isLost) {
                emitNotification({ event, userIds: deal.owner_id ? [deal.owner_id] : [], variables: { dealName: deal.name, stageName: newStage }, relatedResource: { type: 'deal', id: deal.id } }).catch(() => {});
            }
            setDeals(prev => prev.map(d => d.id === deal.id ? { ...d, current_flow_state: newStageId ?? undefined } : d));
        } catch (error: any) {
            toast.error(error?.message || 'Failed to update stage');
        } finally {
            transitionInFlight.current = false;
            // Reconcile with the saved deal either way (column, counts, totals).
            fetchData();
        }
    };

    const finishClose = async (call: () => Promise<unknown>) => {
        if (!closeModal || transitionInFlight.current) return;
        const { deal, stage, kind } = closeModal;
        transitionInFlight.current = true;
        setClosing(true);
        try {
            await call();
            recordActivity({ eventType: kind === 'won' ? 'deal.won' : 'deal.lost', eventCategory: 'crm', description: `Deal "${deal.name}" moved to ${stage.name}`, resourceType: 'deal', resourceId: deal.id }).catch(() => {});
            emitNotification({ event: kind === 'won' ? 'CRM_DEAL_WON' : 'CRM_DEAL_LOST', userIds: deal.owner_id ? [deal.owner_id] : [], variables: { dealName: deal.name, stageName: stage.name }, relatedResource: { type: 'deal', id: deal.id } }).catch(() => {});
            setDeals(prev => prev.map(d => d.id === deal.id ? { ...d, current_flow_state: stage.id } : d));
            setCloseModal(null);
            fetchData();
        } catch (error: any) {
            if (isAlreadyClosedError(error)) {
                // The saved deal is already closed: show the saved state, one notice.
                setCloseModal(null);
                toast.warning(error.message);
                fetchData();
            } else {
                toast.error(error?.message || `Could not mark the deal as ${kind}`);
            }
        } finally {
            transitionInFlight.current = false;
            setClosing(false);
        }
    };

    const confirmWin = (body: WinDealBody) => finishClose(() => dealCloseService.win(closeModal!.deal.id, body));
    const confirmLose = (body: LoseDealBody) => finishClose(() => dealCloseService.lose(closeModal!.deal.id, body));

    return (
        <ListPageTemplate
            trail={[]}
            title="Deals Pipeline"
            description="Visualize deal movement and sales progress"
            primaryAction={canCreateDeal ? (
                <Button onClick={() => setIsCreateDealOpen(true)}>
                    <Plus size={16} aria-hidden="true" />
                    New Deal
                </Button>
            ) : undefined}
            headerSecondaryActions={canExportDeals ? [
                <Suspense key="export" fallback={<Skeleton variant="rect" />}><ExportMenu label="Export deals" onExport={(format) => exportService.deals(filters, format)} /></Suspense>,
            ] : undefined}
            search={
                <div className="flex items-center gap-2">
                {scopedLeadId && (
                    <Button variant="ghost" size="sm" onClick={clearScopedLead} title="Clear the customer scope">
                        Scoped to this customer ×
                    </Button>
                )}
                {filters.status && (
                    <Button variant="ghost" size="sm" onClick={clearDrilldown} title="Clear the dashboard filter" data-testid="pipeline-drilldown-chip">
                        {DRILLDOWN_LABEL[filters.status] ?? filters.status}
                        {filters.closed_from || filters.closed_to
                            ? ` · ${(filters.closed_from ?? '').slice(0, 10)} – ${(filters.closed_to ?? '').slice(0, 10)}`
                            : ''} ×
                    </Button>
                )}
                <SearchInput
                    placeholder="Search deals by company..."
                    value={filters.company_name ?? ''}
                    onChange={(v: string) => setFilters({ ...filters, company_name: v || undefined })}
                />
                </div>
            }
            filterConfig={filterConfig}
            toolbarEnd={isFiltering ? (
                <div className="flex items-center gap-2 text-info h-nb-control-md px-3">
                    <span className="text-xs" role="status">Refining results...</span>
                </div>
            ) : undefined}
        >
            {showBasis && drillKpi && filters.status && !isInitialLoading && (() => {
                const { title, text } = describeKpiBasis(computeKpiBasis(drillKpi, deals as any, stages), formatCurrency);
                return (
                    <Banner name="kpi-basis" variant="info" title={`How ${title} is calculated`} data-testid="pipeline-kpi-basis">
                        {text}
                    </Banner>
                );
            })()}
            <div
                ref={boardWrapperRef}
                style={{ height: boardHeight }}
                className={`transition-opacity duration-300 ${isFiltering ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}
            >
                {isInitialLoading ? (
                    <div role="status" aria-busy="true" className="w-full" data-testid="pipeline-loading">
                        <span className="sr-only">Loading pipeline...</span>
                        <Skeleton.Cards count={4} announce={false} />
                    </div>
                ) : (
                <KanbanBoard
                    deals={deals}
                    stages={stages}
                    onDealClick={(deal) => navigate(`../deal/${deal.id}`)}
                    onStageChange={handleStageChange}
                    showProbability={showBasis}
                />
                )}
            </div>

            {transitionModal.isOpen && (
                <Suspense fallback={null}>
                    <StageTransitionModal
                        isOpen={transitionModal.isOpen}
                        onClose={() => setTransitionModal(prev => ({ ...prev, isOpen: false }))}
                        onConfirm={confirmStageChange}
                        deal={transitionModal.deal}
                        newStage={transitionModal.newStage}
                    />
                </Suspense>
            )}

            {closeModal && (
                <Suspense fallback={null}>
                    <DealCloseModal
                        isOpen={!!closeModal}
                        kind={closeModal.kind}
                        deal={closeModal.deal ?? null}
                        stageName={closeModal.stage.name ?? ''}
                        busy={closing}
                        onClose={() => setCloseModal(null)}
                        onWin={confirmWin}
                        onLose={confirmLose}
                    />
                </Suspense>
            )}

            {isCreateDealOpen && (
                <Suspense fallback={null}>
                    <CreateDealModal
                        onClose={() => setIsCreateDealOpen(false)}
                        onSuccess={() => { setIsCreateDealOpen(false); fetchData(); }}
                    />
                </Suspense>
            )}
        </ListPageTemplate>
    );
};

export default PipelinePage;
