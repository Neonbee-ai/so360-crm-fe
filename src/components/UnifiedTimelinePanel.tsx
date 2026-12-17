import React, { useState, useMemo, useCallback, Fragment } from 'react';
import {
    Clock, MessageCircle, CheckCircle2, File, ChevronDown,
    Edit2, Trash2, Download, Eye, Plus, UploadCloud,
    FileIcon, ExternalLink
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, EmptyState, ListFilters, type ListFilterConfig, type FilterValues, Button, IconButton, Skeleton, type BadgeTone } from '@so360/design-system';
import { Activity, Note, Task, Attachment } from '../types/crm';
import { useCRMFormatters } from '../utils/formatters';
import { useConfirm } from '@so360/design-system';
import { useCrmFeatureFlag } from '../hooks/useCrmFeatureFlag';
import { ENQUIRY_SOURCES, ENQUIRY_SOURCE_FLAG, activitySourceOf, enquirySourceLabel, formResponseHref, enquiryAnswerRows, safeHttpUrl } from '../constants/enquirySources';

export type TimelineItemType = 'activity' | 'note' | 'task' | 'document';

interface TimelineItem {
    id: string;
    type: TimelineItemType;
    title: string;
    description?: string;
    date: string;
    actor?: string;
    status?: string;
    data: Activity | Note | Task | Attachment;
}

interface UnifiedTimelinePanelProps {
    activities: Activity[];
    notes: Note[];
    tasks: Task[];
    documents: Attachment[];
    onNoteEdit?: (note: Note) => void;
    onNoteDelete?: (noteId: string) => void;
    onTaskEdit?: (task: Task) => void;
    onTaskToggle?: (task: Task) => void;
    onDocumentDelete?: (docId: string) => void;
    onDocumentView?: (doc: Attachment) => void;
    onDocumentDownload?: (doc: Attachment) => void;
    isLoading?: boolean;
    leadId?: string;
}

const UnifiedTimelinePanel: React.FC<UnifiedTimelinePanelProps> = ({
    activities = [],
    notes = [],
    tasks = [],
    documents = [],
    onNoteEdit,
    onNoteDelete,
    onTaskEdit,
    onTaskToggle,
    onDocumentDelete,
    onDocumentView,
    onDocumentDownload,
    isLoading = false,
    leadId,
}) => {
    const [confirm, confirmDialog] = useConfirm();
    const formatters = useCRMFormatters();
    const [filterType, setFilterType] = useState<'all' | TimelineItemType>('all');
    const [filterSource, setFilterSource] = useState<string>('all');
    const sourceFilterEnabled = useCrmFeatureFlag(ENQUIRY_SOURCE_FLAG);
    const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
    const [expandedActivityId, setExpandedActivityId] = useState<string | null>(null);
    const [showSortDropdown, setShowSortDropdown] = useState(false);

    // Build unified timeline items
    const allItems: TimelineItem[] = useMemo(() => {
        const items: TimelineItem[] = [];

        // Add activities
        activities.forEach((activity) => {
            items.push({
                id: `activity-${activity.id}`,
                type: 'activity',
                title: activity.type || 'Activity',
                description: activity.notes,
                date: activity.created_at,
                actor: activity.author?.full_name || 'Unknown',
                data: activity,
            });
        });

        // Add notes
        notes.forEach((note) => {
            const text = note.content?.replace(/<[^>]*>/g, '') || '';
            items.push({
                id: `note-${note.id}`,
                type: 'note',
                title: text.slice(0, 100) || 'Note',
                description: text,
                date: note.created_at,
                actor: note.author?.full_name || 'Unknown',
                data: note,
            });
        });

        // Add tasks
        tasks.forEach((task) => {
            items.push({
                id: `task-${task.id}`,
                type: 'task',
                title: task.title || 'Untitled Task',
                description: task.description,
                date: task.due_date || task.created_at,
                status: task.status,
                data: task,
            });
        });

        // Add documents
        documents.forEach((doc) => {
            items.push({
                id: `doc-${doc.id}`,
                type: 'document',
                title: doc.name,
                date: doc.uploaded_at,
                actor: doc.uploaded_by?.full_name || 'Unknown',
                data: doc,
            });
        });

        return items;
    }, [activities, notes, tasks, documents]);

    // Filter items
    const filteredItems = useMemo(() => {
        const byType = filterType === 'all'
            ? allItems
            : allItems.filter((item) => item.type === filterType);
        if (!sourceFilterEnabled || filterSource === 'all') return byType;
        return byType.filter((item) => item.type === 'activity'
            && activitySourceOf((item.data as Activity).metadata) === filterSource);
    }, [allItems, filterType, filterSource, sourceFilterEnabled]);

    // Sort items
    const sortedItems = useMemo(() => {
        const sorted = [...filteredItems];
        sorted.sort((a, b) => {
            const dateA = new Date(a.date).getTime();
            const dateB = new Date(b.date).getTime();
            return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
        });
        return sorted;
    }, [filteredItems, sortOrder]);

    const getItemIcon = (type: TimelineItemType) => {
        switch (type) {
            case 'activity':
                return <Clock size={14} className="text-fg-muted" />;
            case 'note':
                return <MessageCircle size={14} className="text-primary" />;
            case 'task':
                return <CheckCircle2 size={14} className="text-warning" />;
            case 'document':
                return <File size={14} className="text-fg-muted" />;
        }
    };

    const getItemColor = (type: TimelineItemType) => {
        switch (type) {
            case 'activity':
                return 'text-fg-subtle';
            case 'note':
                return 'text-primary';
            case 'task':
                return 'text-warning';
            case 'document':
                return 'text-fg-subtle';
        }
    };

    const getStatusBadgeTone = (status?: string): BadgeTone => {
        switch ((status ?? '').toUpperCase()) {
            case 'DONE':
            case 'COMPLETED':
                return 'success';
            case 'OPEN':
                return 'warning';
            case 'IN_PROGRESS':
                return 'primary';
            default:
                return 'neutral';
        }
    };

    const renderItemContent = (item: TimelineItem) => {
        switch (item.type) {
            case 'activity': {
                const activity = item.data as Activity;
                const isExpanded = expandedActivityId === item.id;
                const answerRows = enquiryAnswerRows(activity.metadata);
                const pageUrl = safeHttpUrl(activity.metadata?.page_url);
                return (
                    <div
                        className="cursor-pointer hover:bg-surface-high rounded-nb transition-colors p-2 -mx-2"
                        onClick={() => setExpandedActivityId(isExpanded ? null : item.id)}
                    >
                        <div className="flex items-start justify-between">
                            <div className="flex-1">
                                <p className="text-sm font-medium text-fg">
                                    {activity.type || 'Activity'}
                                </p>
                                {enquirySourceLabel(activitySourceOf(activity.metadata)) && (
                                    <Badge tone="primary" size="sm">{enquirySourceLabel(activitySourceOf(activity.metadata))}</Badge>
                                )}
                                {formResponseHref(activity.metadata) && (
                                    <a
                                        href={formResponseHref(activity.metadata)!}
                                        className="ml-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                        data-testid="form-response-link"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        View form response <ExternalLink size={12} />
                                    </a>
                                )}
                                {answerRows.length > 0 ? (
                                    <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1 text-xs sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]" data-testid="enquiry-answers">
                                        {answerRows.map(([label, value]) => (
                                            <Fragment key={label}>
                                                <dt className="font-medium text-fg-muted break-words [overflow-wrap:anywhere]">{label}</dt>
                                                <dd className="text-fg-subtle whitespace-pre-wrap break-words [overflow-wrap:anywhere] mb-1 sm:mb-0">{value}</dd>
                                            </Fragment>
                                        ))}
                                    </dl>
                                ) : activity.notes && (
                                    <p className="text-xs text-fg-subtle mt-2 whitespace-pre-wrap line-clamp-2">
                                        {activity.notes}
                                    </p>
                                )}
                                {pageUrl && (
                                    <a
                                        href={pageUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-2 inline-flex max-w-full items-center gap-1 text-xs text-primary hover:underline break-all"
                                        data-testid="enquiry-page-link"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <span className="break-all">{pageUrl}</span> <ExternalLink size={12} className="shrink-0" />
                                    </a>
                                )}
                            </div>
                            {activity.notes && (
                                <ChevronDown
                                    size={14}
                                    className={`text-fg-muted transition-transform shrink-0 ml-2 ${
 isExpanded ? 'rotate-180' : ''
 }`}
                                />
                            )}
                        </div>
                    </div>
                );
            }

            case 'note': {
                const note = item.data as Note;
                return (
                    <div className="group/note">
                        <p className="text-sm text-fg-subtle line-clamp-2">
                            {item.description}
                        </p>
                        <div className="flex gap-2 mt-2 opacity-0 group-hover/note:opacity-100 transition-opacity">
                            {onNoteEdit && (
                                <IconButton label="Edit note" title="Edit note" icon={<Edit2 size={12} />} onClick={() => onNoteEdit(note)} />
                            )}
                            {onNoteDelete && (
                                <IconButton label="Delete note" title="Delete note" icon={<Trash2 size={12} />} onClick={async () => {
                                        if (await confirm({ title: 'Delete?', message: 'Delete this note?', intent: 'danger', confirmLabel: 'Delete' })) {
                                            onNoteDelete(note.id);
                                        }
                                    }} />
                            )}
                        </div>
                    </div>
                );
            }

            case 'task': {
                const task = item.data as Task;
                return (
                    <Link
                        to={`/crm/tasks/${task.id}`}
                        className="block group/task hover:bg-surface-high rounded-nb transition-colors p-2 -mx-2"
                    >
                        <div className="flex items-center gap-3">
                            <IconButton
                                label="Toggle task"
                                icon={<CheckCircle2 size={14} className={task.status === 'DONE' ? 'text-success' : 'text-fg-muted'} />}
                                onClick={(e: React.MouseEvent) => {
                                    e.preventDefault();
                                    onTaskToggle?.(task);
                                }}
                            />
                            <div className="flex-1 min-w-0">
                                <p
                                    className={`text-sm font-medium group-hover/task:text-primary transition-colors ${
 task.status === 'DONE'
 ? 'line-through text-fg-muted'
 : 'text-fg'
 }`}
                                >
                                    {task.title}
                                </p>
                            </div>
                            <Badge size="sm" tone={getStatusBadgeTone(task.status)}>
                                {task.status}
                            </Badge>
                        </div>
                        {task.description && (
                            <p className="text-xs text-fg-subtle mt-1 ml-7 line-clamp-1">
                                {task.description}
                            </p>
                        )}
                    </Link>
                );
            }

            case 'document': {
                const doc = item.data as Attachment;
                return (
                    <div className="flex items-center gap-3 group/doc">
                        <div className="w-8 h-8 rounded bg-surface flex items-center justify-center text-primary border border-line group-hover/doc:scale-105 transition-transform">
                            <FileIcon size={14} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-fg truncate">
                                {doc.name}
                            </p>
                            <p className="text-xs text-fg-muted">
                                {(doc.size / (1024 * 1024)).toFixed(2)} MB
                            </p>
                        </div>
                        <div className="flex gap-1 opacity-0 group-hover/doc:opacity-100 transition-opacity">
                            {onDocumentView && (
                                <IconButton label="Open document" title="View document" icon={<Eye size={12} />} onClick={() => onDocumentView(doc)} />
                            )}
                            {onDocumentDownload && (
                                <IconButton label="Download" title="Download" icon={<Download size={12} />} onClick={() => onDocumentDownload(doc)} />
                            )}
                            {onDocumentDelete && (
                                <IconButton label="Delete" title="Delete" icon={<Trash2 size={12} />} onClick={async () => {
                                        if (await confirm({ title: 'Delete?', message: 'Delete this document?', intent: 'danger', confirmLabel: 'Delete' })) {
                                            onDocumentDelete(doc.id);
                                        }
                                    }} />
                            )}
                        </div>
                    </div>
                );
            }
        }
    };

    if (isLoading) {
        return (
            <div className="py-nb-4"><Skeleton.List count={4} /></div>
        );
    }

    const filterConfig: ListFilterConfig = {
        fields: [
            {
                key: 'type', label: 'Type', type: 'select', quick: true,
                options: (['activity', 'note', 'task', 'document'] as const).map((t) => ({
                    value: t, label: t.charAt(0).toUpperCase() + t.slice(1) + 's',
                })),
            },
            ...(sourceFilterEnabled ? [{ key: 'source', label: 'Enquiry source', type: 'select' as const, options: ENQUIRY_SOURCES }] : []),
        ],
        values: {
            ...(filterType === 'all' ? {} : { type: filterType }),
            ...(filterSource === 'all' ? {} : { source: filterSource }),
        } as FilterValues,
        onChange: (next: FilterValues) => {
            setFilterType(((next.type as string) || 'all') as 'all' | TimelineItemType);
            setFilterSource((next.source as string) || 'all');
        },
        onClear: () => { setFilterType('all'); setFilterSource('all'); },
    };

    const isEmpty = allItems.length === 0;

    return (
        <div className="space-y-6">
            {confirmDialog}
            {/* Controls */}
            <div className="flex items-center gap-4 flex-wrap">
                <ListFilters {...filterConfig} />

                {/* Sort Dropdown */}
                <div className="relative">
                    <Button variant="secondary" size="sm" onClick={() => setShowSortDropdown(!showSortDropdown)}>
                        <span>Sort:</span>
                        <span className="text-primary">
                            {sortOrder === 'newest'
                                ? 'Newest First'
                                : 'Oldest First'}
                        </span>
                        <ChevronDown size={10} />
                    </Button>
                    {showSortDropdown && (
                        <div className="absolute top-full left-0 mt-1 bg-surface border border-line rounded-nb z-menu min-w-max">
                            {(['newest', 'oldest'] as const).map((order) => (
                                <Button variant={sortOrder === order ? 'primary' : 'secondary'} size="sm" className="w-full !text-left !justify-start" key={order} onClick={() => {
                                        setSortOrder(order);
                                        setShowSortDropdown(false);
                                    }}>
                                    {order === 'newest'
                                        ? 'Newest First'
                                        : 'Oldest First'}
                                </Button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Item count */}
                <span className="text-xs text-fg-muted font-medium">
                    {sortedItems.length} of {allItems.length} items
                </span>
            </div>

            {/* Empty state */}
            {isEmpty ? (
                <EmptyState icon={Clock} title="No timeline items yet" description="Activities, notes, tasks, and documents will appear here." />
            ) : sortedItems.length === 0 ? (
                <EmptyState title="No items match your filter" />
            ) : (
                /* Timeline */
                <div className="space-y-3 relative">
                    {/* Vertical line */}
                    <div className="absolute left-6 top-0 bottom-0 w-px bg-surface-sunken" />

                    {sortedItems.map((item) => (
                        <div
                            key={item.id}
                            className="flex gap-4 relative"
                            data-testid={`timeline-item-${item.type}-${item.id}`}
                        >
                            {/* Dot */}
                            <div className="size-12 rounded-full bg-surface border-2 border-line flex items-center justify-center shrink-0 mt-1 relative">
                                {getItemIcon(item.type)}
                            </div>

                            {/* Content */}
                            <div className="flex-1 pt-2 pb-6">
                                <div className="bg-bg border border-line rounded-nb p-4">
                                    {/* Header */}
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`text-xs font-medium ${getItemColor(
 item.type
 )}`}
                                            >
                                                {item.type.charAt(0).toUpperCase() +
                                                    item.type.slice(1)}
                                            </span>
                                            {item.status && (
                                                <Badge size="sm" tone={getStatusBadgeTone(item.status)}>
                                                    {item.status}
                                                </Badge>
                                            )}
                                        </div>
                                        <span className="text-xs text-fg-subtle font-medium">
                                            {formatters.formatDate(item.date)}
                                        </span>
                                    </div>

                                    {/* Item content */}
                                    {renderItemContent(item)}

                                    {/* Footer with actor info */}
                                    {item.actor && (
                                        <div className="text-xs text-fg-muted mt-3 pt-3 border-t border-line">
                                            by {item.actor}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default UnifiedTimelinePanel;
