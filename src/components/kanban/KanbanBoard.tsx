import React from 'react';
import { Deal } from '../../types/crm';
import { Calendar, TrendingUp, Lock } from 'lucide-react';
import { Badge } from '@so360/design-system';
import { useCRMFormatters } from '../../utils/formatters';

interface KanbanStage {
    id: string;         // flow state code
    name: string;
    color?: string;
    is_terminal?: boolean;
    /** Configured win probability, 0-100; null / absent = not set. */
    probability?: number | null;
}

interface KanbanBoardProps {
    deals: Deal[];
    stages: KanbanStage[];
    onDealClick: (deal: Deal) => void;
    onStageChange: (deal: Deal, targetState: string) => void;
    /** Show each open stage's configured win probability in its header. */
    showProbability?: boolean;
}

/** Distance in px from the scroll container's edge that triggers auto-scroll while dragging. */
export const AUTO_SCROLL_EDGE_PX = 80;
/** Max px scrolled per animation frame, reached right at the edge. */
export const AUTO_SCROLL_MAX_SPEED = 18;

export const KanbanBoard = ({ deals, stages, onDealClick, onStageChange, showProbability = false }: KanbanBoardProps) => {
    const formatters = useCRMFormatters();
    const [draggedDealId, setDraggedDealId] = React.useState<string | null>(null);
    const [dragOverStage, setDragOverStage] = React.useState<string | null>(null);
    const scrollRef = React.useRef<HTMLDivElement>(null);
    const scrollDirection = React.useRef(0); // -1 left, 0 idle, 1 right
    const scrollSpeed = React.useRef(0);
    const rafId = React.useRef<number | null>(null);

    const stopAutoScroll = () => {
        scrollDirection.current = 0;
        scrollSpeed.current = 0;
        if (rafId.current !== null) {
            cancelAnimationFrame(rafId.current);
            rafId.current = null;
        }
    };

    const runAutoScrollLoop = () => {
        const el = scrollRef.current;
        if (!el || scrollDirection.current === 0) {
            rafId.current = null;
            return;
        }
        el.scrollLeft += scrollDirection.current * scrollSpeed.current;
        rafId.current = requestAnimationFrame(runAutoScrollLoop);
    };

    // Auto-scrolls the board horizontally when a card is dragged near the
    // left/right edge, so a stage that's currently off-screen can be reached
    // without releasing the drag — native HTML5 DnD doesn't do this on its own.
    const handleBoardDragOver = (e: React.DragEvent) => {
        const el = scrollRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const distFromLeft = e.clientX - rect.left;
        const distFromRight = rect.right - e.clientX;

        let direction = 0;
        let proximity = 0;
        if (distFromLeft < AUTO_SCROLL_EDGE_PX) {
            direction = -1;
            proximity = AUTO_SCROLL_EDGE_PX - distFromLeft;
        } else if (distFromRight < AUTO_SCROLL_EDGE_PX) {
            direction = 1;
            proximity = AUTO_SCROLL_EDGE_PX - distFromRight;
        }

        if (direction === 0) {
            stopAutoScroll();
            return;
        }

        scrollDirection.current = direction;
        scrollSpeed.current = Math.max(4, Math.min(AUTO_SCROLL_MAX_SPEED, (proximity / AUTO_SCROLL_EDGE_PX) * AUTO_SCROLL_MAX_SPEED));
        if (rafId.current === null) {
            rafId.current = requestAnimationFrame(runAutoScrollLoop);
        }
    };

    const handleDragStart = (e: React.DragEvent, deal: Deal) => {
        setDraggedDealId(deal.id);
        e.dataTransfer.setData('dealId', deal.id);
        e.dataTransfer.effectAllowed = 'move';

        // Add a small delay to make the card semi-transparent while dragging
        setTimeout(() => {
            const target = e.target as HTMLElement;
            target.style.opacity = '0.4';
        }, 0);
    };

    const handleDragEnd = (e: React.DragEvent) => {
        setDraggedDealId(null);
        setDragOverStage(null);
        stopAutoScroll();
        const target = e.target as HTMLElement;
        target.style.opacity = '1';
    };

    const handleDragOver = (e: React.DragEvent, stageId: string) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setDragOverStage(stageId);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        // Only clear the over-state when the cursor truly leaves the column container
        // (not just moves onto a child element within it).
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDragOverStage(null);
        }
    };

    const handleDrop = (e: React.DragEvent, targetStageId: string) => {
        e.preventDefault();
        setDragOverStage(null);
        stopAutoScroll();
        const dealId = e.dataTransfer.getData('dealId');
        const deal = deals.find(d => d.id === dealId);

        if (deal && deal.current_flow_state !== targetStageId) {
            onStageChange(deal, targetStageId);
        }
    };

    React.useEffect(() => stopAutoScroll, []);

    return (
        <div
            ref={scrollRef}
            onDragOver={handleBoardDragOver}
            className="flex gap-6 overflow-x-auto overflow-y-hidden pb-6 h-full pipeline-scrollbar"
        >
            {stages.map((stage) => {
                // Use current_flow_state as the authoritative source; fall back to stage name only
                // when current_flow_state is absent. The OR fallback caused deals to appear in
                // terminal (Won/Lost) columns because the legacy `stage` field matched stage.name.
                const stageDeals = deals.filter(d =>
                    d.current_flow_state
                        ? d.current_flow_state === stage.id
                        : d.stage === stage.name
                );
                const isOver = dragOverStage === stage.id;
                const accentColor = stage.color || 'rgb(var(--nb-fg-muted))';

                return (
                    <div
                        key={stage.id}
                        className="w-80 flex-shrink-0 h-full flex flex-col gap-4"
                    >
                        {/* Stage Header — a non-scrolling flex item, so it stays put while
                            the drop zone below it scrolls independently. */}
                        <div className="flex-shrink-0 flex items-center justify-between px-2">
                            {/* Stage colour lives on the drop zone's top border; the
                                header text stays text-fg so it meets 4.5:1 contrast. */}
                            <h3 className="font-semibold text-fg flex items-center gap-2 text-sm">
                                {stage.name}
                                <Badge size="sm" tone="neutral" shape="pill">
                                    {stageDeals.length}
                                </Badge>
                                {showProbability && !stage.is_terminal && stage.probability != null && (
                                    <Badge size="sm" tone="info" shape="pill" data-testid={`stage-probability-${stage.id}`} aria-label={`Win probability ${stage.probability}%`}>
                                        {stage.probability}%
                                    </Badge>
                                )}
                                {stage.is_terminal && (
                                    <Lock size={11} className="text-fg-muted" />
                                )}
                            </h3>
                            <span className="text-xs text-fg-muted font-semibold">
                                {formatters.formatCurrency(stageDeals.reduce((sum, d) => sum + d.value, 0))}
                            </span>
                        </div>

                        {/* Drop Zone — scrolls independently within the column's bounded
                            height so the stage header above never scrolls out of view.
                            min-h-0 overrides flex's default min-height:auto, which would
                            otherwise stop this from shrinking to fit and force the
                            overflow to leak out into the board instead of scrolling here. */}
                        <div
                            onDragOver={(e) => handleDragOver(e, stage.id)}
                            onDragLeave={handleDragLeave}
                            onDrop={(e) => handleDrop(e, stage.id)}
                            className={`flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 rounded-2xl p-3 pipeline-scrollbar transition-all duration-200 ${isOver
                                ? 'bg-primary/10 ring-2 ring-primary/50 ring-dashed border-transparent'
                                : 'bg-surface-sunken border border-line shadow-sm'
                                }`}
                            style={!isOver ? { borderTopColor: accentColor, borderTopWidth: '3px', borderTopStyle: 'solid' } : undefined}
                        >
                            {stageDeals.map((deal) => (
                                <div
                                    key={deal.id}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, deal)}
                                    onDragEnd={handleDragEnd}
                                    onClick={() => onDealClick(deal)}
                                    className={`bg-surface border p-4 rounded-nb transition-all cursor-grab active:cursor-grabbing group ${draggedDealId === deal.id
                                        ? 'border-primary/50 scale-95'
                                        : 'border-line hover:border-primary/50'
                                        }`}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <h4 className="font-bold text-sm text-fg group-hover:text-primary transition-colors truncate">
                                            {deal.name}
                                        </h4>
                                    </div>

                                    <p className="text-xs text-fg-muted mb-4 line-clamp-1 flex items-center gap-1">
                                        <TrendingUp size={10} className="text-fg-muted" />
                                        {deal.company_name}
                                    </p>

                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className="w-5 h-5 rounded-full bg-fg-muted/30 flex items-center justify-center text-xs font-semibold overflow-hidden border border-line">
                                                {deal.owner.avatar_url ? (
                                                    <img loading="lazy" width={32} height={32} src={deal.owner.avatar_url} alt={deal.owner.full_name} />
                                                ) : (
                                                    deal.owner.full_name.charAt(0)
                                                )}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-xs font-semibold text-fg">{formatters.formatCurrency(deal.value)}</span>
                                            </div>
                                        </div>
                                        <Badge size="sm" tone="neutral">
                                            <Calendar size={10} className="text-fg-muted" /> {deal.expected_close_date}
                                        </Badge>
                                    </div>
                                </div>
                            ))}

                            {/* Empty state hint */}
                            {stageDeals.length === 0 && !isOver && (
                                <div className="flex-1 flex items-center justify-center border-2 border-dashed border-line rounded-xl">
                                    <span className="text-xs font-semibold text-fg-subtle">Drop here</span>
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};
