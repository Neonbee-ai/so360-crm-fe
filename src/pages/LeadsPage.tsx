import React, { Suspense, lazy, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { shouldClearLeadSearch } from './leadSearchReset';
import {
  Filter,
  Plus,
  UserCheck,
  Trash2,
  Archive,
  Download,
  Flag,
  X,
  BookmarkPlus,
  Bookmark,
  Pencil,
  Copy,
  Star,
  Share2,
  UploadCloud,
} from 'lucide-react';
import { crmService } from '../services/crmService';
import { ratingService, type RatingCategory } from '../services/salesConfigService';
import { Lead, User } from '../types/crm';
import { useCrmFeatureFlag, RE_FLAGS } from '../hooks/useCrmFeatureFlag';
import { ENQUIRY_SOURCES, ENQUIRY_SOURCE_FLAG } from '../constants/enquirySources';
import { LeadsDataGrid, GridContext } from '../components/leads/LeadsDataGrid';
import { withResolvedOwner } from '../utils/resolveLeadOwner';
import { countActiveRules, type FilterGroup } from '../components/leads/leadFilterModel';
import { buildLeadsQuery, DEFAULT_FILTERS, UNASSIGNED_OWNER, type FilterState } from './leadsListQuery';
import { leadsToCsv, downloadCsv } from '../components/leads/leadsCsv';
import { useNotify, useActivity, useShellBridge, useQuota, useSandboxLimit } from '@so360/shell-context';
import { canReadQuota } from '../utils/quotaAccess';
import { useCRMFormatters } from '../utils/formatters';
import { describeApiError } from '../utils/apiErrorMessage';
import { publishLeadsChanged } from '../utils/leadEvents';
import { useCanExport } from '../hooks/useCanExport';
import { exportService } from '../services/exportService';
import { usePersistedState, useListScrollRestore } from '../hooks/useListViewState';
import { QuotaGate, Skeleton, toast, ListPageTemplate, Button, SearchInput, EmptyState, Pagination, ConfirmDialog, TextField, SegmentedControl, Modal, IconButton, Banner } from '@so360/design-system';
import type { FilterValues, ListFilterConfig } from '@so360/design-system';

// Heavy, on-demand UI: each chunk is fetched only when the user opens it.
const CreateLeadModal = lazy(() => import('../components/leads/CreateLeadModal').then((m) => ({ default: m.CreateLeadModal })));
const ImportHub = lazy(() => import('../components/import/ImportHub').then((m) => ({ default: m.ImportHub })));
const LeadDetailPanel = lazy(() => import('../components/leads/LeadDetailPanel').then((m) => ({ default: m.LeadDetailPanel })));
const LeadFilterBuilder = lazy(() => import('../components/leads/LeadFilterBuilder'));
const ExportMenu = lazy(() => import('../components/ExportMenu'));

// ─── Saved views (lightweight local version) ──────────────────────────────────




const SAVED_VIEWS_KEY = 'crm_leads_saved_views_v1';

interface SavedFilterView {
  id: string;
  name: string;
  filters: FilterState;
  is_default?: boolean;
  is_shared?: boolean;
}

function loadSavedViews(): SavedFilterView[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_VIEWS_KEY) ?? '[]') as SavedFilterView[];
  } catch {
    return [];
  }
}

function persistSavedViews(views: SavedFilterView[]) {
  try {
    localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(views));
  } catch {
    /* ignore */
  }
}

// Map a backend grid view (opaque config JSON) to the page's SavedFilterView.
function mapBeView(v: {
  id: string;
  name: string;
  config?: { filters?: FilterState };
  is_default?: boolean;
  is_shared?: boolean;
}): SavedFilterView {
  return {
    id: v.id,
    name: v.name,
    filters: (v?.config?.filters ?? {}) as FilterState,
    is_default: v.is_default,
    is_shared: v.is_shared,
  };
}

// ─── Component ────────────────────────────────────────────────────────────────

const LeadsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const formatters = useCRMFormatters();
  const { emitNotification } = useNotify();
  const { recordActivity } = useActivity();
  const shell = useShellBridge();
  const canCreateLead = (shell?.permissionsLoaded === true) && (shell?.hasPermission?.('leads.create') ?? false) && (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('action:crm:leads:create') ?? true);
  // RE §26 — UTM / ad attribution filters; off unless the flag is explicitly on.
  const canFilterAttribution = (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('action:crm:leads:utm_attribution') ?? false);
  const canUpdateLead = (shell?.permissionsLoaded === true) && (shell?.hasPermission?.('leads.update') ?? false) && (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('action:crm:leads:update') ?? true);
  // Destructive action — gate on the delete permission, fail closed, independent
  // of canUpdateLead. Mirrors LeadDetailPage.tsx's canDeleteLead; the backend
  // already enforces leads.delete on both the single and bulk delete routes —
  // this only controls visibility of a control the user couldn't otherwise use.
  const canDeleteLead = (shell?.permissionsLoaded === true) && (shell?.hasPermission?.('leads.delete') ?? false);
  // Bulk import (A7) — flag-gated, and only for users holding leads.import
  // (admin-only by default; the backend enforces the same permission).
  // RE §20 — Hot/Warm/Cold badge. Off unless the flag resolves true.
  const showTemperature = useCrmFeatureFlag(RE_FLAGS.LEAD_TEMPERATURE);
  const bulkImportEnabled = useCrmFeatureFlag(RE_FLAGS.BULK_IMPORT);
  const canImportPermission = useCanExport('leads.import');
  const canImportLeads = canImportPermission && bulkImportEnabled;
  // §48 server-side CSV / Excel / PDF export — RBAC-scoped on the server.
  const canExportLeads = useCanExport('leads.export', RE_FLAGS.DATA_EXPORT);
  const { isSandboxMode, sandboxEntryLimit, isLimited } = useSandboxLimit();
  const quotaChecks = useMemo(() => [{ module_code: 'crm', quota_key: 'max_contacts' }], []);
  const { getQuota } = useQuota({ checks: quotaChecks, orgId: shell?.currentOrg?.id || '', enabled: canReadQuota(shell) });
  const quotaData = getQuota('max_contacts');

  // Data
  const [leads, setLeads] = useState<Lead[]>([]);
  // Server-side paging: `leads` is ONLY the current page; `total` is the filtered row count
  // (X-Total-Count) and `contactsTotal` the unfiltered org count used for the quota gate.
  const [total, setTotal] = useState<number>(0);
  const [contactsTotal, setContactsTotal] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reloadLeads = useCallback(() => setReloadKey((k) => k + 1), []);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leadStages, setLeadStages] = useState<{ id: string; name: string }[]>([]);
  const [leadSources, setLeadSources] = useState<string[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const ratingEnabled = useCrmFeatureFlag('submodule:crm:lead_rating');
  const sourceFilterEnabled = useCrmFeatureFlag(ENQUIRY_SOURCE_FLAG);
  const [ratings, setRatings] = useState<RatingCategory[]>([]);
  useEffect(() => {
    if (!ratingEnabled) { setRatings([]); return; }
    ratingService.list().then((rows) => setRatings(rows.filter((r) => r.is_active !== false))).catch(() => setRatings([]));
  }, [ratingEnabled]);
  const [customFields, setCustomFields] = useState<{ id: string; label: string }[]>([]);
  const [gridControlsSlot, setGridControlsSlot] = useState<HTMLElement | null>(null);

  // UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  // Only one filter/views popover may be open at a time.
  const [openDropdown, setOpenDropdown] = useState<'views' | null>(null);
  // Advanced (server-side) filter tree. null = feature inactive, the normal
  // fetchInitialData list governs. Non-null triggers a server-side refetch via
  // getLeadsPaged so nested AND/OR filters run against the whole dataset, not
  // just the currently-loaded page.
  const [advancedFilter, setAdvancedFilter] = useState<FilterGroup | null>(null);

  // Filters — persisted so opening a lead and coming back keeps the list the
  // user built rather than resetting to every-lead, page 1.
  const [filters, setFilters] = usePersistedState<FilterState>('leads.filters', DEFAULT_FILTERS);
  // The search box, unlike the other filters, clears on a fresh visit (sidebar /
  // link = PUSH). Back from a lead (POP) or a reload keeps it; ?q= wins.
  const navigationType = useNavigationType();
  const clearSearchOnEntry = useRef(shouldClearLeadSearch(navigationType, location.search)).current;
  useEffect(() => {
    if (clearSearchOnEntry) setFilters((prev) => (prev.search ? { ...prev, search: '' } : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Saved views
  const [savedViews, setSavedViews] = useState<SavedFilterView[]>(loadSavedViews);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [saveViewName, setSaveViewName] = useState('');
  const [showSaveViewInput, setShowSaveViewInput] = useState(false);
  const [renamingViewId, setRenamingViewId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = usePersistedState('leads.page', 1);
  const [pageSize, setPageSize] = usePersistedState('leads.pageSize', 50);

  const listAnchorRef = useRef<HTMLDivElement>(null);
  useListScrollRestore('leads', listAnchorRef, !isLoading);

  const setFilter = useCallback(<K extends keyof FilterState>(key: K, val: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: val }));
    setCurrentPage(1);
    setActiveViewId(null);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setCurrentPage(1);
    setActiveViewId(null);
  }, []);

  const hasActiveFilters = Object.entries(filters).some(([k, v]) => {
    if (k === 'search') return v !== '';
    if (['customDateStart', 'customDateEnd'].includes(k)) return false;
    return v !== 'All';
  });

  // Fetch
  const fetchInitialData = useCallback(async () => {
    try {
      const params = new URLSearchParams(location.search);
      const q = params.get('q') ?? undefined;

      // Only the leads list holds the page spinner. Settings (9 reads) and users load
      // alongside and fill stage/source/owner columns when they land, so the grid
      // shows as soon as the leads answer instead of after the slowest of ~12 calls.
      crmService.getSettings()
        .then((settingsData: any) => {
          setLeadStages(settingsData?.lead_stages ?? []);
          setLeadSources(
            (settingsData?.lead_sources ?? [])
              .filter((s: any) => s && !s.archived)
              .map((s: any) => s.name)
              .filter(Boolean),
          );
          setCustomFields(
            (settingsData?.lead_custom_fields ?? []).map((cf: any) => ({
              id: cf.id,
              label: cf.label,
            })),
          );
        })
        .catch((err: any) => console.warn('Lead settings unavailable', err));
      crmService.getUsers()
        .then((usersData: any) => setUsers(usersData))
        .catch((err: any) => console.warn('Lead owners unavailable', err));

      crmService.getLeadStats()
        .then((st: any) => setContactsTotal(typeof st?.total === 'number' ? st.total : null))
        .catch(() => setContactsTotal(null));

      // The page of leads itself is fetched server-side by the paging effect below.
      if (q) setFilter('search', q);
    } catch (err: any) {
      console.error('Failed to fetch initial data', err);
      setError(err.message ?? 'Failed to initialize page');
    }
  }, [location.search, setFilter]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Server-side paging: filters, search, owner/creator/rating, date range and the advanced tree
  // are all resolved by GET /leads?meta=true; only the visible page crosses the wire.
  const [debouncedSearch, setDebouncedSearch] = useState(clearSearchOnEntry ? '' : filters.search);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(t);
  }, [filters.search]);

  const leadsQuery = useMemo(
    () => buildLeadsQuery({ ...filters, search: debouncedSearch }, advancedFilter),
    [filters.status, filters.owner, filters.creator, filters.rating, filters.sourceType, filters.dateRange,
      filters.customDateStart, filters.customDateEnd, debouncedSearch, advancedFilter],
  );
  // Sandbox shows at most `sandboxEntryLimit` rows overall: cap the window, not the page size.
  const skip = (currentPage - 1) * pageSize;
  const take = isSandboxMode ? Math.max(0, Math.min(pageSize, sandboxEntryLimit - skip)) : pageSize;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setError(null);
      try {
        if (take === 0) { if (!cancelled) setLeads([]); return; }
        const res = await crmService.getLeadsPaged({ ...leadsQuery, skip, take });
        if (cancelled) return;
        setLeads(res.data);
        setTotal(res.total ?? res.data.length);
      } catch (err: any) {
        if (!cancelled) setError(err?.message ?? 'Failed to load leads');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [leadsQuery, skip, take, reloadKey]);

  // Per-status facet counts: same filters as the list minus status, so each number is what
  // picking that status would show. Failures just hide the counts.
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const stageNamesKey = leadStages.map((st) => st.name).join('|');
  useEffect(() => {
    if (!stageNamesKey) return;
    let cancelled = false;
    const { status: _status, ...facetQuery } = leadsQuery as Record<string, any>;
    crmService
      .getLeadStatusCounts(stageNamesKey.split('|'), facetQuery)
      .then((c) => { if (!cancelled) setStatusCounts(c); })
      .catch(() => { if (!cancelled) setStatusCounts({}); });
    return () => { cancelled = true; };
  }, [leadsQuery, stageNamesKey, reloadKey]);

  const handleApplyAdvancedFilter = useCallback((tree: FilterGroup | null) => {
    setCurrentPage(1);
    if (tree) {
      setAdvancedFilter(tree);
    } else if (advancedFilter) {
      // Cleared an active advanced filter — fall back to the standard list.
      setAdvancedFilter(null);
    }
  }, [advancedFilter]);

  // Filtering/paging happen on the server; `leads` already is the filtered page.
  const sandboxTotal = isSandboxMode ? Math.min(total, sandboxEntryLimit) : total;
  const totalPages = Math.ceil(sandboxTotal / pageSize);
  // Owner identity comes from the users list so a lead mapped before users loaded never shows a stale placeholder.
  const paginatedLeads = useMemo(() => leads.map((l) => withResolvedOwner(l, users)), [leads, users]);

  useEffect(() => { setCurrentPage(1); }, [filters]);

  // Handlers
  const handleOwnerChange = useCallback(async (lead: Lead, newOwnerId: string) => {
    const newOwner = users.find((u) => u.id === newOwnerId);
    if (!newOwner) return;
    try {
      await crmService.updateLead(lead.id, { owner: newOwner });
    } catch (err: any) {
      // The row keeps the previous owner; say why instead of silently reverting (a21e3dd8).
      toast.error(err?.message ? `Could not change owner: ${err.message}` : 'Could not change owner');
      return;
    }
    // Saved: show it even if the activity log below fails.
    setLeads((prev) => prev.map((l) => l.id === lead.id ? { ...l, owner: newOwner } : l));
    crmService.logActivity({ lead_id: lead.id, type: 'OWNER_CHANGE', notes: `Assigned owner changed to ${newOwner.full_name}`, date: new Date().toISOString() }).catch(() => {});
    emitNotification({ event: 'CRM_LEAD_ASSIGNED', userIds: [newOwnerId], variables: { leadName: lead.company_name, actorName: 'You' }, relatedResource: { type: 'lead', id: lead.id } }).catch(() => {});
    recordActivity({ eventType: 'lead.assigned', eventCategory: 'crm', description: `Assigned lead "${lead.company_name}" to ${newOwner.full_name}`, resourceType: 'lead', resourceId: lead.id }).catch(() => {});
  }, [users, emitNotification, recordActivity]);

  const handleStatusChange = useCallback(async (lead: Lead, newStageId: string) => {
    const stage = leadStages.find((s) => s.id === newStageId);
    const displayName = stage?.name ?? newStageId;
    try {
      await crmService.updateLead(lead.id, { status: displayName as any });
      await crmService.logActivity({ lead_id: lead.id, type: 'STATUS_CHANGE', notes: `Lead status changed to ${displayName}`, date: new Date().toISOString() });
      const isConverted = newStageId === 'converted' || newStageId === 'won';
      recordActivity({ eventType: isConverted ? 'lead.converted' : 'lead.status_changed', eventCategory: 'crm', description: `Lead "${lead.company_name}" status changed to ${displayName}`, resourceType: 'lead', resourceId: lead.id }).catch(() => {});
      setLeads((prev) => prev.map((l) => l.id === lead.id ? { ...l, status: displayName as any, backend_status: newStageId } as any : l));
    } catch {
      /* ignore */
    }
  }, [leadStages, recordActivity]);

  const handleDeleteLead = useCallback(async (leadId: string) => {
    setIsDeleting(true);
    try {
      await crmService.deleteLead(leadId);
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
      setShowDeleteConfirm(null);
      setDetailLead((prev) => (prev?.id === leadId ? null : prev));
      // Tell every other lead-derived surface (dashboard KPIs, pipeline
      // widgets) to re-read, so the counts drop without a manual refresh.
      publishLeadsChanged('deleted', [leadId]);
      // Soft delete means Undo is a genuine restore, history and all.
      toast.success('Lead deleted', {
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            crmService.restoreLead(leadId)
              .then((restored) => {
                setLeads((prev) => (prev.some((l) => l.id === leadId) ? prev : [restored, ...prev]));
                publishLeadsChanged('restored', [leadId]);
                toast.success('Lead restored');
              })
              .catch((e: any) => toast.error(describeApiError(e, 'We couldn’t restore this lead.')));
          },
        },
      });
    } catch (err: any) {
      setError(describeApiError(err, 'We couldn’t delete this lead. Please try again.'));
    } finally {
      setIsDeleting(false);
    }
  }, []);

  const handleBulkDelete = useCallback(async (ids: string[]) => {
    // Single bulk request (server processes per-id and reports partial success).
    //
    // ONLY the ids the server confirms leave the grid. Removing a row the
    // server refused is what made a lead look deleted while it kept feeding
    // every dashboard, count and report — the row was gone from the screen and
    // nowhere else. An empty `deleted` array now means "nothing was deleted",
    // not "assume they all were", and a hard failure removes nothing at all.
    try {
      const res = await crmService.bulkDeleteLeads(ids);
      const removed = Array.isArray(res?.deleted) ? res.deleted : [];
      if (removed.length) {
        setLeads((prev) => prev.filter((l) => !removed.includes(l.id)));
        publishLeadsChanged('deleted', removed);
      }
      const failed = res?.failed || [];
      if (failed.length) {
        setError(
          failed.length === ids.length
            ? `We couldn’t delete ${failed.length === 1 ? 'this lead' : 'these leads'}: ${failed[0].error}`
            : `Deleted ${removed.length} of ${ids.length}. ${failed.length} could not be deleted: ${failed[0].error}`,
        );
      }
    } catch (err: any) {
      setError(describeApiError(err, 'We couldn’t delete the selected leads. Please try again.'));
    }
  }, []);

  const handleBulkOwnerChange = useCallback(async (ids: string[], ownerId: string) => {
    const owner = users.find((u) => u.id === ownerId);
    if (!owner) return;
    // Send owner_id (the column the backend actually persists) via one bulk call.
    try {
      const res = await crmService.bulkUpdateLeads(ids, { owner_id: ownerId });
      const changed = res?.updated?.length ? res.updated : ids;
      setLeads((prev) => prev.map((l) => changed.includes(l.id) ? { ...l, owner } : l));
    } catch {
      setLeads((prev) => prev.map((l) => ids.includes(l.id) ? { ...l, owner } : l));
    }
  }, [users]);

  const handleBulkStatusChange = useCallback(async (ids: string[], statusName: string) => {
    try {
      const res = await crmService.bulkUpdateLeads(ids, { status: statusName });
      const changed = res?.updated?.length ? res.updated : ids;
      setLeads((prev) => prev.map((l) => changed.includes(l.id) ? { ...l, status: statusName as any } : l));
    } catch {
      setLeads((prev) => prev.map((l) => ids.includes(l.id) ? { ...l, status: statusName as any } : l));
    }
  }, []);

  const handleBulkSourceChange = useCallback(async (ids: string[], source: string) => {
    try {
      const res = await crmService.bulkUpdateLeads(ids, { source });
      const changed = res?.updated?.length ? res.updated : ids;
      setLeads((prev) => prev.map((l) => changed.includes(l.id) ? { ...l, source } : l));
    } catch {
      setLeads((prev) => prev.map((l) => ids.includes(l.id) ? { ...l, source } : l));
    }
  }, []);

  const handleBulkExport = useCallback((ids: string[]) => {
    const chosen = leads.filter((l) => ids.includes(l.id));
    const rows = chosen.length ? chosen : leads;
    const csv = leadsToCsv(rows);
    downloadCsv(`leads-export-${rows.length}.csv`, csv);
  }, [leads]);

  // Saved views — persisted to the backend (cross-device) with an optimistic
  // localStorage fallback so it still works offline / on an older backend.
  const handleSaveView = useCallback(async () => {
    const name = saveViewName.trim();
    if (!name) return;
    const localView: SavedFilterView = { id: `v_${Date.now()}`, name, filters };
    const withLocal = [...savedViews, localView];
    setSavedViews(withLocal);
    persistSavedViews(withLocal);
    setActiveViewId(localView.id);
    setSaveViewName('');
    setShowSaveViewInput(false);
    try {
      const created = await crmService.gridViews?.create?.({ name, config: { filters } });
      if (created?.id) {
        setSavedViews((prev) => {
          const reconciled = prev.map((v) => (v.id === localView.id ? mapBeView(created) : v));
          persistSavedViews(reconciled);
          return reconciled;
        });
        setActiveViewId(created.id);
      }
    } catch {
      /* offline — the optimistic local view stands */
    }
  }, [saveViewName, filters, savedViews]);

  const handleDeleteView = useCallback((id: string) => {
    const updated = savedViews.filter((v) => v.id !== id);
    setSavedViews(updated);
    persistSavedViews(updated);
    if (activeViewId === id) setActiveViewId(null);
    crmService.gridViews?.remove?.(id)?.catch?.(() => { /* offline / local-only view */ });
  }, [savedViews, activeViewId]);

  const handleApplyView = useCallback((view: SavedFilterView) => {
    setFilters(view.filters);
    setActiveViewId(view.id);
    setOpenDropdown(null);
  }, []);

  // Rename — optimistic local update, persisted to the backend (no-op offline).
  const handleRenameView = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSavedViews((prev) => {
      const updated = prev.map((v) => (v.id === id ? { ...v, name: trimmed } : v));
      persistSavedViews(updated);
      return updated;
    });
    crmService.gridViews?.update?.(id, { name: trimmed })?.catch?.(() => { /* offline */ });
  }, []);

  // Duplicate — the backend clones the view (config + name "(copy)"); reconcile
  // the returned server view into the list. Falls back to a local clone offline.
  const handleDuplicateView = useCallback(async (id: string) => {
    const source = savedViews.find((v) => v.id === id);
    if (!source) return;
    try {
      const created = await crmService.gridViews?.duplicate?.(id);
      if (created?.id) {
        setSavedViews((prev) => {
          const next = [...prev, mapBeView(created)];
          persistSavedViews(next);
          return next;
        });
        return;
      }
    } catch {
      /* offline — fall through to a local clone */
    }
    setSavedViews((prev) => {
      const next = [...prev, { ...source, id: `v_${Date.now()}`, name: `${source.name} (copy)`, is_default: false }];
      persistSavedViews(next);
      return next;
    });
  }, [savedViews]);

  // Set default — exactly one default; clear the flag on the others locally.
  const handleSetDefaultView = useCallback((id: string) => {
    setSavedViews((prev) => {
      const updated = prev.map((v) => ({ ...v, is_default: v.id === id }));
      persistSavedViews(updated);
      return updated;
    });
    crmService.gridViews?.setDefault?.(id)?.catch?.(() => { /* offline */ });
  }, []);

  // Share — flip visibility for the whole org (team-shared view).
  const handleToggleShareView = useCallback((id: string) => {
    const current = savedViews.find((v) => v.id === id);
    if (!current) return;
    const nextShared = !current.is_shared;
    setSavedViews((prev) => {
      const updated = prev.map((v) => (v.id === id ? { ...v, is_shared: nextShared } : v));
      persistSavedViews(updated);
      return updated;
    });
    crmService.gridViews?.update?.(id, { is_shared: nextShared })?.catch?.(() => { /* offline */ });
  }, [savedViews]);

  // Hydrate saved views from the backend on mount (cross-device). Only overwrite
  // the localStorage-backed list when the backend actually has views, so a user
  // with local-only views (before the feature shipped) never loses them.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(crmService.gridViews?.list?.('lead'))
      .then((views) => {
        if (cancelled || !Array.isArray(views) || views.length === 0) return;
        const mapped = views.map(mapBeView);
        setSavedViews(mapped);
        persistSavedViews(mapped);
        const def = (views as Array<{ id: string; is_default?: boolean }>).find((v) => v.is_default);
        if (def) setActiveViewId(def.id);
      })
      .catch(() => { /* offline — keep localStorage views */ });
    return () => { cancelled = true; };
  }, []);

  // Grid context
  // Inline cell edit — optimistic local update, persisted via updateLead, reverted
  // on failure. `field` is a Lead property key (updateLead maps it to the column).
  const handleInlineEdit = useCallback(async (lead: Lead, field: string, value: string) => {
    const previous = (lead as any)[field];
    if (previous === value) return;
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? ({ ...l, [field]: value } as Lead) : l)));
    try {
      await crmService.updateLead(lead.id, { [field]: value } as any);
      recordActivity({
        eventType: 'lead.updated',
        eventCategory: 'crm',
        description: `Updated ${field.replace(/_/g, ' ')} on "${lead.company_name}"`,
        resourceType: 'lead',
        resourceId: lead.id,
      }).catch(() => {});
    } catch {
      setLeads((ls) => ls.map((l) => (l.id === lead.id ? ({ ...l, [field]: previous } as Lead) : l)));
    }
  }, [recordActivity]);

  const gridContext = useMemo<GridContext>(() => ({
    users,
    leadStages,
    canUpdate: canUpdateLead,
    canDelete: canDeleteLead,
    onOwnerChange: handleOwnerChange,
    onStatusChange: handleStatusChange,
    onDelete: (lead) => setShowDeleteConfirm(lead.id),
    onOpen: (lead) => navigate(`${lead.id}`),
    formatDate: formatters.formatDate,
    onInlineEdit: handleInlineEdit,
    ratings: ratingEnabled ? ratings : undefined,
    showTemperature,
  }), [showTemperature, users, leadStages, canUpdateLead, canDeleteLead, handleOwnerChange, handleStatusChange, navigate, formatters, handleInlineEdit, ratingEnabled, ratings]);

  const bulkActions = useMemo(() => [
    {
      label: 'Assign',
      icon: <UserCheck size={14} />,
      options: users.map((u) => ({ label: u.full_name || u.email, value: u.id })),
      onSelect: (ids: string[], ownerId: string) => handleBulkOwnerChange(ids, ownerId),
    },
    {
      label: 'Status',
      icon: <Flag size={14} />,
      options: leadStages.map((s) => ({ label: s.name, value: s.name })),
      onSelect: (ids: string[], statusName: string) => handleBulkStatusChange(ids, statusName),
    },
    {
      label: 'Source',
      icon: <Filter size={14} />,
      options: leadSources.map((s) => ({ label: s, value: s })),
      onSelect: (ids: string[], source: string) => handleBulkSourceChange(ids, source),
    },
    // Client-side CSV export of the selected rows — same leads.export gate as
    // the header ExportMenu, so a user without it can't pull data out here.
    ...(canExportLeads ? [{
      label: 'Export',
      icon: <Download size={14} />,
      onClick: (ids: string[]) => handleBulkExport(ids),
    }] : []),
    // Destructive bulk action — gate on leads.delete, fail closed. Previously
    // shown to every user regardless of permission (backend rejects it, but the
    // control shouldn't be offered in the first place). See canDeleteLead above.
    ...(canDeleteLead ? [{
      label: 'Delete',
      icon: <Trash2 size={14} />,
      variant: 'danger' as const,
      onClick: (ids: string[]) => handleBulkDelete(ids),
    }] : []),
  ].filter((a: any) => !a.options || a.options.length > 0),
  [users, leadStages, leadSources, canDeleteLead, canExportLeads, handleBulkOwnerChange, handleBulkStatusChange, handleBulkSourceChange, handleBulkExport, handleBulkDelete]);

  const ownerScope: 'all' | 'mine' | 'unassigned' =
    filters.owner === UNASSIGNED_OWNER ? 'unassigned' : shell?.user?.id && filters.owner === shell.user.id ? 'mine' : 'all';
  const handleOwnerScope = useCallback((scope: string) => {
    setFilters((prev) => ({
      ...prev,
      owner: scope === 'unassigned' ? UNASSIGNED_OWNER : scope === 'mine' && shell?.user?.id ? shell.user.id : 'All',
    }));
    setCurrentPage(1);
    setActiveViewId(null);
  }, [shell?.user?.id]);

  const leadFilterConfig: ListFilterConfig = {
    fields: [
      { key: 'status', label: 'Status', type: 'select', quick: true, options: leadStages.map((st) => ({ value: st.name, label: st.name, ...(st.name in statusCounts ? { count: statusCounts[st.name] } : {}) })) },
      { key: 'owner', label: 'Owner', type: 'select', quick: true, options: [{ value: UNASSIGNED_OWNER, label: 'Unassigned' }, ...users.map((u) => ({ value: u.id, label: u.full_name }))] },
      {
        key: 'dateRange', label: 'Date range', type: 'select', quick: true,
        options: ['Today', 'Yesterday', 'This Week', 'Last Week', 'This Month', 'Last Month', 'Custom'].map((v) => ({ value: v, label: v === 'Custom' ? 'Custom Range' : v })),
      },
      { key: 'customDates', label: 'Custom dates', type: 'daterange' },
      { key: 'creator', label: 'Created by', type: 'select', options: users.map((u) => ({ value: u.id, label: u.full_name })) },
      ...(ratingEnabled && ratings.length > 0 ? [{ key: 'rating', label: 'Rating', type: 'select' as const, options: ratings.map((r) => ({ value: r.id, label: r.label })) }] : []),
      ...(sourceFilterEnabled ? [{ key: 'sourceType', label: 'Enquiry source', type: 'select' as const, options: ENQUIRY_SOURCES }] : []),
      {
        key: 'advanced', label: 'Advanced', type: 'custom',
        formatValue: () => `Advanced (${advancedFilter ? countActiveRules(advancedFilter) : 0})`,
        render: () => (
          <Suspense fallback={<Skeleton variant="rect" />}>
            <LeadFilterBuilder value={advancedFilter} onApply={handleApplyAdvancedFilter} onClose={() => undefined} includeAttribution={canFilterAttribution} />
          </Suspense>
        ),
      },
    ],
    values: {
      ...(filters.status !== 'All' ? { status: filters.status } : {}),
      ...(filters.owner !== 'All' ? { owner: filters.owner } : {}),
      ...(filters.dateRange !== 'All' ? { dateRange: filters.dateRange } : {}),
      ...(filters.customDateStart || filters.customDateEnd ? { customDates: { start: filters.customDateStart, end: filters.customDateEnd } } : {}),
      ...(filters.creator !== 'All' ? { creator: filters.creator } : {}),
      ...(filters.rating !== 'All' ? { rating: filters.rating } : {}),
      ...(filters.sourceType && filters.sourceType !== 'All' ? { sourceType: filters.sourceType } : {}),
      ...(advancedFilter ? { advanced: 'on' } : {}),
    } as FilterValues,
    onChange: (next: FilterValues) => {
      if (advancedFilter && !next.advanced) setAdvancedFilter(null);
      const cd = next.customDates as { start?: string; end?: string } | null | undefined;
      setFilters((prev) => ({
        ...prev,
        status: (next.status as string) || 'All',
        owner: (next.owner as string) || 'All',
        creator: (next.creator as string) || 'All',
        rating: (next.rating as string) || 'All',
        sourceType: (next.sourceType as string) || 'All',
        customDateStart: cd?.start ?? '',
        customDateEnd: cd?.end ?? '',
        dateRange: cd && (cd.start || cd.end) ? 'Custom' : ((next.dateRange as string) || 'All'),
      }));
      setCurrentPage(1);
      setActiveViewId(null);
    },
    onClear: clearFilters,
  };

  const hasLeads = leads.length > 0;
  const anyFilter = hasActiveFilters || !!advancedFilter;
  const isFilteredEmpty = !isLoading && !error && !hasLeads && anyFilter;
  const isTrulyEmpty = !isLoading && !error && !hasLeads && !anyFilter;

  return (
    <div ref={listAnchorRef}>
      <ListPageTemplate
        trail={[]}
        title="Leads & Accounts"
        count={total}
        primaryAction={
          canCreateLead ? (
            <QuotaGate
              quotaKey="max_contacts"
              moduleCode="crm"
              used={contactsTotal ?? total}
              limit={quotaData?.limit ?? 0}
              isUnlimited={quotaData?.is_unlimited}
              disableOnExceeded
            >
              <Button onClick={() => setIsModalOpen(true)}>
                <Plus size={16} aria-hidden="true" />
                New Lead
              </Button>
            </QuotaGate>
          ) : undefined
        }
        headerSecondaryActions={[
          ...(canExportLeads ? [<Suspense key="export" fallback={<Skeleton variant="rect" />}><ExportMenu label="Export leads" onExport={(format) => exportService.leads({ status: filters.status }, format)} /></Suspense>] : []),
        ]}
        overflowActions={[
          { label: activeViewId ? `Saved views (${savedViews.find((v) => v.id === activeViewId)?.name ?? 'Views'})` : 'Saved views', icon: <Bookmark size={16} aria-hidden="true" />, onSelect: () => setOpenDropdown('views') },
          ...(canImportLeads ? [{ label: 'Import', icon: <UploadCloud size={16} aria-hidden="true" />, onSelect: () => setIsImportOpen(true) }] : []),
        ]}
        views={
          <SegmentedControl
            aria-label="Lead scope"
            data-testid="leads-scope-views"
            value={ownerScope}
            onChange={handleOwnerScope}
            options={[
              { value: 'all', label: 'All' },
              { value: 'mine', label: 'My', disabled: !shell?.user?.id },
              { value: 'unassigned', label: 'Unassigned' },
            ]}
          />
        }
        search={
          <SearchInput
            placeholder="Search leads…"
            value={filters.search}
            onChange={(v: string) => setFilter('search', v)}
          />
        }
        filterConfig={leadFilterConfig}
        toolbarEnd={
          <div ref={setGridControlsSlot} className="flex shrink-0 items-center" data-slot="grid-controls" />
        }
        loading={false}
        notice={[
          error && !isLoading && <Banner key="error" variant="danger">{error}</Banner>,
          isSandboxMode && isLimited(total) && (
            <Banner key="sandbox" variant="warning">
              <span className="font-semibold">Sandbox:</span>{' '}
              <span>Showing {sandboxEntryLimit} of {total} leads. Switch to Production to view all records.</span>
            </Banner>
          ),
        ]}
        isEmpty={isTrulyEmpty}
        empty={
          canCreateLead ? (
            <EmptyState
              title="No leads yet"
              description="Create your first lead or import a list to get started."
              action={{ label: 'New Lead', onClick: () => setIsModalOpen(true) }}
            />
          ) : (
            <EmptyState title="No leads yet" />
          )
        }
        isFilteredEmpty={isFilteredEmpty}
        onClearFilters={clearFilters}
        pagination={
          sandboxTotal > 0 ? (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages || 1}
              totalItems={sandboxTotal}
              pageSize={pageSize}
              pageSizeOptions={[25, 50, 100, 250]}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); }}
            />
          ) : undefined
        }
      >
        {/* Data grid */}
        <LeadsDataGrid
          leads={paginatedLeads}
          isLoading={isLoading}
          context={gridContext}
          onRowClick={(lead) => setDetailLead((prev) => (prev?.id === lead.id ? null : lead))}
          bulkActions={bulkActions}
          customFields={customFields}
          controlsSlot={gridControlsSlot}
        />
      </ListPageTemplate>

      <Modal
        open={openDropdown === 'views'}
        onClose={() => setOpenDropdown(null)}
        title="Saved views"
        size="md"
        data-testid="saved-views-modal"
      >
        <div className="flex flex-col gap-nb-2">
          {savedViews.length === 0 && <p className="text-nb-body text-fg-muted">No saved views yet</p>}
          {savedViews.map((view) => (
            <div key={view.id} className="flex items-center gap-nb-2" data-testid={`saved-view-${view.id}`}>
              {renamingViewId === view.id ? (
                <>
                  <TextField
                    autoFocus
                    name="rename-view"
                    aria-label="Rename view"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { handleRenameView(view.id, renameValue); setRenamingViewId(null); }
                      if (e.key === 'Escape') setRenamingViewId(null);
                    }}
                    className="flex-1"
                  />
                  <Button variant="secondary" onClick={() => { handleRenameView(view.id, renameValue); setRenamingViewId(null); }}>Save</Button>
                </>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    selected={activeViewId === view.id}
                    className="min-w-0 flex-1 !justify-start"
                    onClick={() => { handleApplyView(view); setOpenDropdown(null); }}
                  >
                    {view.is_default && <Star size={12} className="shrink-0 fill-warning text-warning" aria-hidden="true" />}
                    <span className="truncate">{view.name}</span>
                    {view.is_shared && <Share2 size={12} className="shrink-0 text-fg-muted" aria-label="Shared with your team" />}
                  </Button>
                  <IconButton label="Rename view" icon={<Pencil size={14} />} onClick={() => { setRenamingViewId(view.id); setRenameValue(view.name); }} />
                  <IconButton label="Duplicate view" icon={<Copy size={14} />} onClick={() => handleDuplicateView(view.id)} />
                  <IconButton label={view.is_default ? 'Default view' : 'Set as default'} icon={<Star size={14} className={view.is_default ? 'fill-warning text-warning' : ''} />} onClick={() => handleSetDefaultView(view.id)} />
                  <IconButton label={view.is_shared ? 'Unshare view' : 'Share view'} icon={<Share2 size={14} className={view.is_shared ? 'text-primary' : ''} />} onClick={() => handleToggleShareView(view.id)} />
                  <IconButton label="Delete view" variant="danger" icon={<X size={14} />} onClick={() => handleDeleteView(view.id)} />
                </>
              )}
            </div>
          ))}
          {showSaveViewInput ? (
            <div className="flex items-center gap-nb-2">
              <TextField
                autoFocus
                name="save-view-name"
                placeholder="View name…"
                value={saveViewName}
                onChange={(e) => setSaveViewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSaveView(); if (e.key === 'Escape') setShowSaveViewInput(false); }}
                className="flex-1"
              />
              <Button variant="secondary" onClick={handleSaveView}>Save</Button>
            </div>
          ) : (
            <Button variant="secondary" className="!justify-start" onClick={() => setShowSaveViewInput(true)}>
              <BookmarkPlus size={14} aria-hidden="true" />
              Save current view
            </Button>
          )}
        </div>
      </Modal>

      {isModalOpen && (
        <Suspense fallback={null}>
          <CreateLeadModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            onSuccess={reloadLeads}
            existingLeads={leads.map((l) => l.company_name)}
          />
        </Suspense>
      )}
      {canImportLeads && isImportOpen && (
        <Suspense fallback={null}>
          <ImportHub
            isOpen={isImportOpen}
            onClose={() => setIsImportOpen(false)}
            onImported={reloadLeads}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={!!showDeleteConfirm}
        title="Delete Lead"
        message="Are you sure you want to delete this lead? This will also remove all associated notes, activities, and documents. This action cannot be undone."
        confirmLabel="Delete"
        intent="danger"
        onConfirm={() => (showDeleteConfirm ? handleDeleteLead(showDeleteConfirm) : undefined)}
        onCancel={() => setShowDeleteConfirm(null)}
      />

      {detailLead && (
        <Suspense fallback={null}>
          <LeadDetailPanel
            lead={detailLead}
            onClose={() => setDetailLead(null)}
            onNavigate={(lead) => navigate(`${lead.id}`)}
            onNavigateDeal={(deal) => navigate(`../deal/${deal.id}`)}
            onNavigateTask={(task) => navigate(`../tasks/${task.id}`)}
            onDelete={(lead) => setShowDeleteConfirm(lead.id)}
          />
        </Suspense>
      )}
    </div>
  );
};

export default LeadsPage;
