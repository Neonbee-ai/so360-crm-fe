import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

const mockGetLeads = vi.fn();
const mockGetSettings = vi.fn();
const mockGetUsers = vi.fn();
const mockGetPartners = vi.fn();
const mockGetSourceTypes = vi.fn();
const mockUpdateLead = vi.fn();
const mockLogActivity = vi.fn();
const mockDeleteLead = vi.fn();
const mockBulkDeleteLeads = vi.fn();
const mockBulkUpdateLeads = vi.fn();
const mockBulkTagLeads = vi.fn();
const mockViewsList = vi.fn();
const mockViewsCreate = vi.fn();
const mockViewsRemove = vi.fn();
const mockViewsUpdate = vi.fn();
const mockViewsDuplicate = vi.fn();
const mockViewsSetDefault = vi.fn();
const mockGetLeadsPaged = vi.fn();
const mockGetLeadStats = vi.fn();
const mockGetLeadStatusCounts = vi.fn();

const mockExportLeads = vi.fn();
vi.mock('../services/exportService', async (importActual) => ({
  ...(await importActual<any>()),
  exportService: { leads: (...a: any[]) => mockExportLeads(...a) },
}));

vi.mock('../services/crmService', () => ({
  crmService: {
    getLeads: (...a: any[]) => mockGetLeads(...a),
    getLeadsPaged: (...a: any[]) => mockGetLeadsPaged(...a),
    getLeadStats: (...a: any[]) => mockGetLeadStats(...a),
    getLeadStatusCounts: (...a: any[]) => mockGetLeadStatusCounts(...a),
    getSettings: (...a: any[]) => mockGetSettings(...a),
    getUsers: (...a: any[]) => mockGetUsers(...a),
    getPartners: (...a: any[]) => mockGetPartners(...a),
    updateLead: (...a: any[]) => mockUpdateLead(...a),
    logActivity: (...a: any[]) => mockLogActivity(...a),
    deleteLead: (...a: any[]) => mockDeleteLead(...a),
    bulkDeleteLeads: (...a: any[]) => mockBulkDeleteLeads(...a),
    bulkUpdateLeads: (...a: any[]) => mockBulkUpdateLeads(...a),
    bulkTagLeads: (...a: any[]) => mockBulkTagLeads(...a),
    gridViews: {
      list: (...a: any[]) => mockViewsList(...a),
      create: (...a: any[]) => mockViewsCreate(...a),
      remove: (...a: any[]) => mockViewsRemove(...a),
      update: (...a: any[]) => mockViewsUpdate(...a),
      duplicate: (...a: any[]) => mockViewsDuplicate(...a),
      setDefault: (...a: any[]) => mockViewsSetDefault(...a),
    },
  },
  settingsApi: {
    sourceTypes: {
      getAll: (...a: any[]) => mockGetSourceTypes(...a),
    },
  },
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigationType: () => 'POP',
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: '/crm/leads', search: '' }),
}));

vi.mock('@so360/shell-context', async (importOriginal) => ({ ...(await importOriginal<any>()),
  useDatasetSchema: () => ({ fields: [], isLoading: false, error: null }),
  useBusinessSettings: () => ({ settings: { base_currency: 'USD', document_language: 'en-US', timezone: 'UTC' } }),
  useNotify: () => ({ emitNotification: vi.fn().mockResolvedValue(undefined) }),
  useActivity: () => ({ recordActivity: vi.fn().mockResolvedValue(undefined) }),
  useShellBridge: vi.fn(() => ({
    effectiveFlagsLoaded: true,
    permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true, isFeatureEnabled: () => true,
    isFeatureHidden: () => false,
    currentOrg: { id: 'org-1' },
  })),
  useQuota: vi.fn().mockReturnValue({
    quotas: [],
    isLoading: false,
    error: null,
    isExceeded: () => false,
    getQuota: () => null,
    getPercentage: () => 0,
    refresh: async () => {},
  }),
  useSandboxLimit: () => ({
    isSandboxMode: false,
    sandboxEntryLimit: 100,
    limitItems: (items: any[]) => items,
    isLimited: (_count: number) => false,
  }),
}));

// Grid stub: renders each lead as a testable row, exposes onDelete via data-attribute button
let capturedGridProps: any = null;
vi.mock('../components/leads/LeadsDataGrid', () => ({
  LeadsDataGrid: (props: any) => {
    capturedGridProps = props;
    if (props.isLoading) return <div data-testid="leads-grid">Loading...</div>;
    if (props.leads.length === 0) {
      return <div data-testid="leads-grid">No leads found</div>;
    }
    return (
      <div data-testid="leads-grid">
        {props.leads.map((lead: any) => (
          <div
            key={lead.id}
            data-testid={`lead-row-${lead.id}`}
            data-owner-name={lead.owner?.full_name}
            onClick={() => props.onRowClick(lead)}
          >
            {lead.company_name} — {lead.status} — {lead.owner?.id}
            <button
              data-testid={`delete-btn-${lead.id}`}
              onClick={(e) => { e.stopPropagation(); props.context.onDelete(lead); }}
            >
              Delete
            </button>
          </div>
        ))}
      </div>
    );
  },
}));

vi.mock('../components/leads/LeadDetailPanel', () => ({
  LeadDetailPanel: ({ lead, onClose }: any) =>
    lead ? (
      <div data-testid="detail-panel">
        {lead.company_name}
        <button onClick={onClose}>Close</button>
      </div>
    ) : null,
}));

vi.mock('../components/leads/CreateLeadModal', () => ({
  CreateLeadModal: ({ isOpen, onClose }: any) =>
    isOpen ? (
      <div data-testid="create-lead-modal">
        <button onClick={onClose}>Close Modal</button>
      </div>
    ) : null,
}));

import LeadsPage from './LeadsPage';
import { toast } from '@so360/design-system';

const settings = {
  deal_stages: [],
  lead_stages: [
    { id: 'new', name: 'New' },
    { id: 'qualified', name: 'Qualified' },
    { id: 'converted', name: 'Converted' },
  ],
  lead_custom_fields: [],
  deal_custom_fields: [],
  lead_sources: [
    { id: 's1', name: 'Website', archived: false },
    { id: 's2', name: 'Referral', archived: false },
    { id: 's3', name: 'Legacy', archived: true },
  ],
  lead_scoring: [],
  default_owner_id: 'u1',
};

const users = [
  { id: 'u1', full_name: 'Alice Rep', email: 'alice@test.com' },
  { id: 'u2', full_name: 'Bob Manager', email: 'bob@test.com' },
];

const leads = [
  {
    id: 'l1', company_name: 'Acme Corp', contact_name: 'John Doe', first_name: 'John', last_name: 'Doe',
    contact_email: 'john@acme.com', phone: '555-1234', status: 'New', source: 'Website',
    owner: users[0], creator: users[0], created_at: '2025-01-15T10:00:00Z', activities: [], notes: [],
  },
  {
    id: 'l2', company_name: 'Beta Inc', contact_name: 'Jane Smith', first_name: 'Jane', last_name: 'Smith',
    contact_email: 'jane@beta.com', status: 'Qualified', source: 'Referral',
    owner: users[1], creator: users[1], created_at: '2025-02-20T10:00:00Z', activities: [], notes: [],
  },
  {
    id: 'l3', company_name: 'Gamma LLC', contact_name: 'Bob Brown', first_name: 'Bob', last_name: 'Brown',
    contact_email: 'bob@gamma.com', status: 'New', source: 'Website',
    owner: users[0], creator: users[0], created_at: '2025-03-10T10:00:00Z', activities: [], notes: [],
  },
];

beforeEach(async () => {
  vi.clearAllMocks();
  capturedGridProps = null;
  const shell = await import('@so360/shell-context');
  vi.mocked(shell.useShellBridge).mockImplementation(() => ({
    effectiveFlagsLoaded: true,
    permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true, isFeatureEnabled: () => true,
    isFeatureHidden: () => false,
    currentOrg: { id: 'org-1' },
  }));
  vi.mocked(shell.useQuota).mockReturnValue({
    quotas: [],
    isLoading: false,
    error: null,
    isExceeded: () => false,
    getQuota: () => null,
    getPercentage: () => 0,
    refresh: async () => {},
  });
  mockGetLeads.mockResolvedValue(leads);
  mockExportLeads.mockResolvedValue(undefined);
  mockGetSettings.mockResolvedValue(settings);
  mockGetUsers.mockResolvedValue(users);
  mockGetPartners.mockResolvedValue([]);
  mockGetSourceTypes.mockResolvedValue([]);
  mockUpdateLead.mockResolvedValue({});
  mockLogActivity.mockResolvedValue({});
  mockDeleteLead.mockResolvedValue({});
  mockBulkDeleteLeads.mockResolvedValue({ requested: 1, deleted: ['l1'], failed: [] });
  mockBulkUpdateLeads.mockResolvedValue({ requested: 1, updated: ['l1'], failed: [] });
  mockBulkTagLeads.mockResolvedValue({ requested: 1, updated: ['l1'], failed: [] });
  // Emulates the server: mockGetLeads is the dataset; owner/unassigned/advanced filters and skip/take apply here.
  mockGetLeadStats.mockResolvedValue({ total: 3 });
  mockGetLeadStatusCounts.mockResolvedValue({});
  mockGetLeadsPaged.mockImplementation(async (p: any) => {
    const all = await mockGetLeads();
    let rows: any[] = all;
    if (p.filter && p.filter.includes('company_name')) rows = [leads[1]];
    else if (p.filter && p.filter.includes('is_null')) rows = all.filter((l: any) => !l.owner);
    if (p.owner_id) rows = rows.filter((l: any) => l.owner?.id === p.owner_id);
    // Search, status and creator are server-side params since leads paging moved to the API.
    if (p.q) { const q = String(p.q).toLowerCase(); rows = rows.filter((l: any) => `${l.contact_name} ${l.company_name}`.toLowerCase().includes(q)); }
    if (p.status) rows = rows.filter((l: any) => l.status === p.status);
    if (p.created_by) rows = rows.filter((l: any) => l.creator?.id === p.created_by);
    const skip = p.skip ?? 0;
    return { data: rows.slice(skip, skip + (p.take ?? rows.length)), total: rows.length };
  });
  mockViewsList.mockResolvedValue([]);
  mockViewsCreate.mockResolvedValue({ id: 'srv-1', name: 'Server View', config: { filters: {} } });
  mockViewsRemove.mockResolvedValue({ deleted: true });
  mockViewsUpdate.mockResolvedValue({ id: 'srv-1', name: 'Renamed', config: { filters: {} } });
  mockViewsDuplicate.mockResolvedValue({ id: 'srv-dup', name: 'Server View (copy)', config: { filters: {} } });
  mockViewsSetDefault.mockResolvedValue({ id: 'srv-1', is_default: true });
});

describe('LeadsPage', () => {
  describe('Given leads are loaded', () => {
    it('When the page renders / Then displays all leads in the grid', async () => {
      render(<LeadsPage />);
      await waitFor(() => {
        expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l3')).toBeInTheDocument();
      });
    });

    it('When the page renders / Then per-status counts are requested for the lead stages without a status filter', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(mockGetLeadStatusCounts).toHaveBeenCalled());
      const [stages, query] = mockGetLeadStatusCounts.mock.calls[0];
      expect(stages.length).toBeGreaterThan(0);
      expect(query).not.toHaveProperty('status');
    });

    it('When searching by contact name / Then filters leads matching the search term', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const searchInput = screen.getByPlaceholderText('Search leads…');
      await user.type(searchInput, 'Jane');
      await waitFor(() => {
        expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
      });
    });

    it('When searching by company name / Then filters leads matching the company', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const searchInput = screen.getByPlaceholderText('Search leads…');
      await user.type(searchInput, 'Gamma');
      await waitFor(() => {
        expect(screen.getByTestId('lead-row-l3')).toBeInTheDocument();
        expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
        expect(screen.queryByTestId('lead-row-l2')).not.toBeInTheDocument();
      });
    });

    it('When filtering by status / Then only leads with that status appear', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const statusSelect = screen.getByLabelText('Status');
      await user.selectOptions(statusSelect, 'Qualified');
      await waitFor(() => {
        expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
        expect(screen.queryByTestId('lead-row-l3')).not.toBeInTheDocument();
      });
    });

    it('When filtering by owner / Then only leads with that owner appear', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const ownerSelect = screen.getByLabelText('Owner');
      await user.selectOptions(ownerSelect, 'u2');
      await waitFor(() => {
        expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
      });
    });

    it('When filtering by creator / Then only leads by that creator appear', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      await user.click(screen.getByTestId('filters-button'));
      const creatorSelect = screen.getByLabelText('Created by');
      await user.selectOptions(creatorSelect, 'u2');
      await waitFor(() => {
        expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
      });
    });

    it('When filters are active / Then Clear filters link appears and resets all filters on click', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const statusSelect = screen.getByLabelText('Status');
      await user.selectOptions(statusSelect, 'Qualified');
      await waitFor(() => expect(screen.getByText('Clear all')).toBeInTheDocument());
      await user.click(screen.getByText('Clear all'));
      await waitFor(() => {
        expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument();
        expect(screen.getByTestId('lead-row-l3')).toBeInTheDocument();
      });
    });

    it('When clicking a lead row / Then opens the detail panel', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      await user.click(screen.getByTestId('lead-row-l1'));
      await waitFor(() => expect(screen.getByTestId('detail-panel')).toBeInTheDocument());
      expect(screen.getByTestId('detail-panel')).toHaveTextContent('Acme Corp');
    });

    it('When clicking New Lead / Then opens the create lead modal', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await user.click(screen.getByText('New Lead'));
      expect(await screen.findByTestId('create-lead-modal')).toBeInTheDocument();
    });
  });

  describe('Given a lead whose owner was mapped before the users list loaded', () => {
    it('When users arrive / Then the row shows the real owner, not the stale placeholder', async () => {
      mockGetLeads.mockResolvedValue([{ ...leads[0], owner: { id: 'u1', full_name: 'Unknown User', email: '', avatar_url: '' } }]);
      render(<LeadsPage />);
      await waitFor(() => {
        expect(screen.getByTestId('lead-row-l1')).toHaveAttribute('data-owner-name', 'Alice Rep');
      });
    });
  });

  describe('Given no leads exist', () => {
    it('When the page renders / Then shows the empty state message', async () => {
      mockGetLeads.mockResolvedValue([]);
      render(<LeadsPage />);
      await waitFor(() => {
        expect(screen.getByText('No leads yet')).toBeInTheDocument();
      });
    });
  });

  describe('Given lead deletion', () => {
    it('When delete is triggered / Then shows confirmation dialog', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      fireEvent.click(screen.getByTestId('delete-btn-l1'));
      await waitFor(() => expect(screen.getByText('Delete Lead')).toBeInTheDocument());
    });

    it('When delete confirmed / Then calls deleteLead API and removes row', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      fireEvent.click(screen.getByTestId('delete-btn-l1'));
      await waitFor(() => expect(screen.getByText('Delete Lead')).toBeInTheDocument());
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(mockDeleteLead).toHaveBeenCalledWith('l1'));
      await waitFor(() => expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument());
    });

    it('When delete cancelled / Then lead remains in grid', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      fireEvent.click(screen.getByTestId('delete-btn-l1'));
      await waitFor(() => expect(screen.getByText('Delete Lead')).toBeInTheDocument());
      fireEvent.click(screen.getByText('Cancel'));
      await waitFor(() => expect(screen.queryByText('Delete Lead')).not.toBeInTheDocument());
      expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument();
    });
  });

  describe('Given pagination', () => {
    it('When many leads exist / Then shows pagination controls', async () => {
      const manyLeads = Array.from({ length: 60 }, (_, i) => ({
        id: `l${i}`,
        company_name: `Company ${i}`,
        contact_name: `Contact ${i}`,
        contact_email: `c${i}@test.com`,
        status: 'New',
        source: 'Web',
        owner: users[0],
        creator: users[0],
        created_at: '2025-01-15T10:00:00Z',
        activities: [],
        notes: [],
      }));
      mockGetLeads.mockResolvedValue(manyLeads);
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByText(/Page 1 of/)).toBeInTheDocument());
      expect(screen.getByText('Next')).toBeInTheDocument();
    });
  });

  describe('Given fetch error', () => {
    it('When API fails / Then shows error message', async () => {
      mockGetLeads.mockRejectedValue(new Error('Network error'));
      mockGetSettings.mockRejectedValue(new Error('Network error'));
      mockGetUsers.mockRejectedValue(new Error('Network error'));
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByText('Network error')).toBeInTheDocument());
    });
  });

  describe('Given effectiveFlagsLoaded guard — flicker prevention', () => {
    it('When effectiveFlagsLoaded is false / Then New Lead button is absent', async () => {
      const { useShellBridge } = await import('@so360/shell-context');
      // Persistent (not Once): the toolbar-slot ref callback re-renders the page on mount.
      vi.mocked(useShellBridge).mockReturnValue({
        effectiveFlagsLoaded: false,
        permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true, isFeatureEnabled: () => false,
      } as any);
      render(<LeadsPage />);
      expect(screen.queryByText('New Lead')).not.toBeInTheDocument();
    });

    it('When effectiveFlagsLoaded is true / Then New Lead button is present', async () => {
      const { useShellBridge } = await import('@so360/shell-context');
      vi.mocked(useShellBridge).mockReturnValueOnce({
        effectiveFlagsLoaded: true,
        permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true, isFeatureEnabled: () => true,
        currentOrg: { id: 'org-1' },
      } as any);
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByText('Leads & Accounts')).toBeInTheDocument());
      expect(screen.getByText('New Lead')).toBeInTheDocument();
    });
  });

  describe('Given saved views', () => {
    it('When Views button is clicked / Then shows saved views dropdown', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await user.click(screen.getByText(/^Saved views/));
      expect(screen.getByText('Save current view')).toBeInTheDocument();
    });
  });

  describe('Given the Views popover', () => {
    it('When the saved views modal is open and Close is clicked / Then it closes', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      await user.click(screen.getByText(/^Saved views/));
      expect(screen.getByText('Save current view')).toBeInTheDocument();
      await user.click(screen.getByLabelText('Close'));
      await waitFor(() => expect(screen.queryByText('Save current view')).not.toBeInTheDocument());
    });
  });
});

describe('LeadsPage — bulk actions', () => {
  const getBulkAction = (label: string) =>
    capturedGridProps.bulkActions.find((a: { label: string }) => a.label === label);

  it('When the bulk Delete action fires / Then it calls the bulk delete endpoint once and removes confirmed rows', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());

    await act(async () => { getBulkAction('Delete').onClick(['l1']); });

    expect(mockBulkDeleteLeads).toHaveBeenCalledWith(['l1']);
    expect(mockBulkDeleteLeads).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument());
  });

  it('When the bulk Assign action fires / Then it sends owner_id via the bulk update endpoint', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());

    await act(async () => { getBulkAction('Assign').onSelect(['l1'], 'u1'); });

    expect(mockBulkUpdateLeads).toHaveBeenCalledWith(['l1'], { owner_id: 'u1' });
  });

  // A row that leaves the grid without leaving the database is the whole bug:
  // it looks deleted while still driving every count, dashboard and report.
  // Only server-confirmed ids may disappear.
  it('When the bulk delete endpoint fails / Then the row stays in the grid', async () => {
    mockBulkDeleteLeads.mockRejectedValueOnce(new Error('offline'));
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());

    await act(async () => { getBulkAction('Delete').onClick(['l1']); });

    expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument();
  });

  it('When the server confirms no deletions / Then no row is removed', async () => {
    // An empty `deleted` array means nothing was deleted — it must never be
    // read as "assume they all were".
    mockBulkDeleteLeads.mockResolvedValueOnce({
      requested: 1,
      deleted: [],
      failed: [{ id: 'l1', error: 'Lead l1 not found' }],
    });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());

    await act(async () => { getBulkAction('Delete').onClick(['l1']); });

    expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument();
  });

  it('When only some ids are confirmed / Then only those rows leave the grid', async () => {
    mockBulkDeleteLeads.mockResolvedValueOnce({
      requested: 2,
      deleted: ['l1'],
      failed: [{ id: 'l2', error: 'Lead l2 has DailyStore orders' }],
    });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());

    await act(async () => { getBulkAction('Delete').onClick(['l1', 'l2']); });

    await waitFor(() => expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument());
    expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
  });
});

describe('LeadsPage — saved views (backend)', () => {
  it('When exercised then hydrates saved views from the backend on mount', async () => {
    mockViewsList.mockResolvedValueOnce([
      { id: 'srv-9', name: 'Server View', config: { filters: {} }, is_default: false },
    ]);
    const user = userEvent.setup();
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    await user.click(screen.getByText(/^Saved views/));
    await waitFor(() => expect(screen.getByText('Server View')).toBeInTheDocument());
  });

  it('creates a view on the backend when saving', async () => {
    const user = userEvent.setup();
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    await user.click(screen.getByText(/^Saved views/));
    await user.click(screen.getByText('Save current view'));
    await user.type(screen.getByPlaceholderText('View name…'), 'My Hot Leads');
    await user.click(screen.getByText('Save'));
    await waitFor(() =>
      expect(mockViewsCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'My Hot Leads' })),
    );
  });

  it('When exercised then deletes a view on the backend', async () => {
    mockViewsList.mockResolvedValueOnce([
      { id: 'srv-9', name: 'Doomed View', config: { filters: {} } },
    ]);
    const user = userEvent.setup();
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    await user.click(screen.getByText(/^Saved views/));
    await waitFor(() => expect(screen.getByText('Doomed View')).toBeInTheDocument());
    // The delete (X) button sits next to the view name in the dropdown row.
    const row = screen.getByText('Doomed View').closest('div')!;
    const delBtn = row.querySelector('button:last-child')!;
    await user.click(delBtn);
    await waitFor(() => expect(mockViewsRemove).toHaveBeenCalledWith('srv-9'));
  });

  describe('Advanced (server-side) filtering', () => {
    it('When exercised then applies a nested filter tree via the paged endpoint and swaps the list', async () => {
      const user = userEvent.setup();
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());

      await user.click(screen.getByTestId('filters-button'));
      await user.click(screen.getByText(/add condition/i));
      const rule = document.querySelector('[data-slot="condition-rule"]')!;
      fireEvent.change(rule.querySelector('input[aria-label="Value"]')!, { target: { value: 'Beta' } });
      await user.click(screen.getAllByText(/^apply/i)[0]);

      await waitFor(() =>
        expect(mockGetLeadsPaged).toHaveBeenCalledWith(
          expect.objectContaining({ filter: expect.stringContaining('company_name') }),
        ),
      );
      // Server returned only Beta Inc (l2) — the grid reflects the filtered set.
      await waitFor(() => {
        expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
        expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
      });
    });

    it('requests the list without a filter param when no advanced filter is set', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      expect(mockGetLeadsPaged).toHaveBeenCalled();
      expect(mockGetLeadsPaged.mock.calls.every(([p]) => p.filter === undefined)).toBe(true);
    });
  });

  describe('Bulk actions wiring', () => {
    const bulkAction = (label: string) =>
      capturedGridProps.bulkActions.find((a: any) => a.label === label);

    const readyGrid = async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    };

    it('When exercised then exposes owner/status/source/export/delete bulk actions', async () => {
      await readyGrid();
      const labels = capturedGridProps.bulkActions.map((a: any) => a.label);
      expect(labels).toEqual(expect.arrayContaining(['Assign', 'Status', 'Source', 'Export', 'Delete']));
    });

    it('When exercised then offers only non-archived sources as options', async () => {
      await readyGrid();
      const values = bulkAction('Source').options.map((o: any) => o.value);
      expect(values).toEqual(['Website', 'Referral']);
    });

    it('When exercised then bulk status change calls the paged bulk-update with a status patch', async () => {
      await readyGrid();
      bulkAction('Status').onSelect(['l1', 'l3'], 'Qualified');
      await waitFor(() =>
        expect(mockBulkUpdateLeads).toHaveBeenCalledWith(['l1', 'l3'], { status: 'Qualified' }),
      );
    });

    it('When exercised then bulk source change calls bulk-update with a source patch', async () => {
      await readyGrid();
      bulkAction('Source').onSelect(['l1'], 'Website');
      await waitFor(() =>
        expect(mockBulkUpdateLeads).toHaveBeenCalledWith(['l1'], { source: 'Website' }),
      );
    });

    it('When exercised then bulk assign calls bulk-update with owner_id', async () => {
      await readyGrid();
      bulkAction('Assign').onSelect(['l1'], 'u2');
      await waitFor(() =>
        expect(mockBulkUpdateLeads).toHaveBeenCalledWith(['l1'], { owner_id: 'u2' }),
      );
    });

    it('When exercised then export downloads a CSV of the selected rows', async () => {
      await readyGrid();
      const createUrl = vi.fn(() => 'blob:mock');
      const revokeUrl = vi.fn();
      vi.stubGlobal('URL', { ...URL, createObjectURL: createUrl, revokeObjectURL: revokeUrl });
      bulkAction('Export').onClick(['l1']);
      expect(createUrl).toHaveBeenCalled();
      vi.unstubAllGlobals();
    });
  });

  describe('Saved view operations (rename/duplicate/set-default/share)', () => {
    const withView = (over: Record<string, any> = {}) => {
      mockViewsList.mockResolvedValue([
        { id: 'srv-1', name: 'Alpha', config: { filters: {} }, is_default: false, is_shared: false, ...over },
      ]);
    };
    const openViews = async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      fireEvent.click(screen.getByText(/^Saved views/));
      await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());
    };

    it('When exercised then renames a view via the backend update', async () => {
      withView();
      await openViews();
      fireEvent.click(screen.getByLabelText('Rename view')); // pencil
      const input = screen.getByLabelText('Rename view'); // now the input
      fireEvent.change(input, { target: { value: 'Beta' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() => expect(mockViewsUpdate).toHaveBeenCalledWith('srv-1', { name: 'Beta' }));
      expect(screen.getByText('Beta')).toBeInTheDocument();
    });

    it('When exercised then duplicates a view and appends the server copy', async () => {
      withView();
      await openViews();
      fireEvent.click(screen.getByLabelText('Duplicate view'));
      await waitFor(() => expect(mockViewsDuplicate).toHaveBeenCalledWith('srv-1'));
      await waitFor(() => expect(screen.getByText('Server View (copy)')).toBeInTheDocument());
    });

    it('When exercised then sets a view as the default', async () => {
      withView();
      await openViews();
      fireEvent.click(screen.getByLabelText('Set as default'));
      await waitFor(() => expect(mockViewsSetDefault).toHaveBeenCalledWith('srv-1'));
    });

    it('When exercised then shares a view with the team', async () => {
      withView();
      await openViews();
      fireEvent.click(screen.getByLabelText('Share view'));
      await waitFor(() => expect(mockViewsUpdate).toHaveBeenCalledWith('srv-1', { is_shared: true }));
    });

    it('When exercised then marks the default view once it is hydrated from the backend', async () => {
      withView({ is_default: true });
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      await waitFor(() => expect(screen.getByText('Saved views (Alpha)')).toBeInTheDocument()); // active view in menu
      fireEvent.click(screen.getByText('Saved views (Alpha)'));
      await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());
      await waitFor(() => expect(screen.getByLabelText('Default view')).toBeInTheDocument());
    });
  });

  describe('Inline cell editing wiring', () => {
    it('When exercised then persists an inline edit via updateLead and reflects it optimistically', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const lead = capturedGridProps.leads.find((l: any) => l.id === 'l1');
      capturedGridProps.context.onInlineEdit(lead, 'company_name', 'Acme Global');
      await waitFor(() =>
        expect(mockUpdateLead).toHaveBeenCalledWith('l1', { company_name: 'Acme Global' }),
      );
      await waitFor(() =>
        expect(screen.getByTestId('lead-row-l1').textContent).toContain('Acme Global'),
      );
    });

    it('reverts the optimistic change when the update fails', async () => {
      mockUpdateLead.mockRejectedValueOnce(new Error('boom'));
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      const lead = capturedGridProps.leads.find((l: any) => l.id === 'l1');
      capturedGridProps.context.onInlineEdit(lead, 'company_name', 'Broken');
      await waitFor(() => expect(mockUpdateLead).toHaveBeenCalled());
      await waitFor(() =>
        expect(screen.getByTestId('lead-row-l1').textContent).toContain('Acme Corp'),
      );
    });
  });
});

// ── Inline owner change (Pulse a21e3dd8) ──────────────────────────────────
describe('LeadsPage — inline owner change', () => {
  it('Given the owner PATCH fails / When the owner is changed inline / Then an error toast shows and the row keeps the old owner', async () => {
    const errorSpy = vi.spyOn(toast, 'error');
    mockUpdateLead.mockRejectedValueOnce(new Error('owner_id must be a valid user id'));
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    const lead = capturedGridProps.leads.find((l: any) => l.id === 'l1');
    await act(async () => { await capturedGridProps.context.onOwnerChange(lead, 'u2'); });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('owner_id must be a valid user id'));
    expect(screen.getByTestId('lead-row-l1').textContent).toContain('u1');
    expect(mockLogActivity).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('Given the owner is saved but the activity log fails / When the owner is changed inline / Then the row shows the new owner', async () => {
    mockLogActivity.mockRejectedValueOnce(new Error('log down'));
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    const lead = capturedGridProps.leads.find((l: any) => l.id === 'l1');
    await act(async () => { await capturedGridProps.context.onOwnerChange(lead, 'u2'); });
    expect(mockUpdateLead).toHaveBeenCalledWith('l1', { owner: expect.objectContaining({ id: 'u2' }) });
    await waitFor(() => expect(screen.getByTestId('lead-row-l1').textContent).toContain('u2'));
  });
});

// ── Role-permission gating (RBAC action-level) ─────────────────────────────
// The New Lead action was gated only on a plan feature flag with a fail-open
// default, so any member of an entitled org saw it regardless of role. It now
// also requires the leads.create permission, fail-closed — matching the backend,
// which already enforces @Permissions(leads.create).
describe('LeadsPage — New Lead permission gating', () => {
  const setShell = async (overrides: Record<string, unknown>) => {
    const { useShellBridge } = await import('@so360/shell-context');
    vi.mocked(useShellBridge).mockReturnValue({
      effectiveFlagsLoaded: true,
      isFeatureEnabled: () => true,
      isFeatureHidden: () => false,
      currentOrg: { id: 'org-1' },
      ...overrides,
    } as any);
  };

  it('Given the user lacks leads.create / When loaded / Then New Lead is hidden', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: (c: string) => c !== 'leads.create' });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByText('Leads & Accounts')).toBeInTheDocument());
    expect(screen.queryByText('New Lead')).not.toBeInTheDocument();
  });

  it('Given the user holds leads.create / When loaded / Then New Lead is shown', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: (c: string) => c === 'leads.create' });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByText('Leads & Accounts')).toBeInTheDocument());
    expect(screen.getByText('New Lead')).toBeInTheDocument();
  });

  it('Given an owner/admin wildcard / When loaded / Then New Lead is shown', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: () => true });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByText('Leads & Accounts')).toBeInTheDocument());
    expect(screen.getByText('New Lead')).toBeInTheDocument();
  });

  it('Given entitlements have not resolved / When loaded / Then New Lead fails closed (hidden)', async () => {
    await setShell({ permissionsLoaded: false, hasPermission: () => true });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByText('Leads & Accounts')).toBeInTheDocument());
    expect(screen.queryByText('New Lead')).not.toBeInTheDocument();
  });
});

// Regression coverage for the fix to task f0f0ef7e: the Leads grid's row context-menu
// Delete and the bulk-action-bar Delete were previously gated on leads.update (or not
// gated at all), so a user without leads.delete could see and trigger both controls
// even though the backend already rejects the call. Both must now independently
// fail-closed on leads.delete, exactly like LeadDetailPage.tsx's existing canDeleteLead.
describe('LeadsPage — Delete Lead permission gating (RBAC)', () => {
  const setShell = async (overrides: Record<string, unknown>) => {
    const { useShellBridge } = await import('@so360/shell-context');
    vi.mocked(useShellBridge).mockReturnValue({
      effectiveFlagsLoaded: true,
      isFeatureEnabled: () => true,
      isFeatureHidden: () => false,
      currentOrg: { id: 'org-1' },
      ...overrides,
    } as any);
  };

  it('Given the user lacks leads.delete / When the grid loads / Then context.canDelete is false and no Delete bulk action is offered', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: (c: string) => c !== 'leads.delete' });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(capturedGridProps.context.canDelete).toBe(false);
    const labels = capturedGridProps.bulkActions.map((a: any) => a.label);
    expect(labels).not.toContain('Delete');
  });

  it('Given the user has leads.update but not leads.delete / When the grid loads / Then context.canDelete is still false (delete is independent of update)', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: (c: string) => c === 'leads.update' });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(capturedGridProps.context.canUpdate).toBe(true);
    expect(capturedGridProps.context.canDelete).toBe(false);
    const labels = capturedGridProps.bulkActions.map((a: any) => a.label);
    expect(labels).not.toContain('Delete');
  });

  it('Given the user holds leads.delete / When the grid loads / Then context.canDelete is true and the Delete bulk action is offered', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: (c: string) => c === 'leads.delete' });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(capturedGridProps.context.canDelete).toBe(true);
    const labels = capturedGridProps.bulkActions.map((a: any) => a.label);
    expect(labels).toContain('Delete');
  });

  it('Given an owner/admin wildcard / When the grid loads / Then context.canDelete is true', async () => {
    await setShell({ permissionsLoaded: true, hasPermission: () => true });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(capturedGridProps.context.canDelete).toBe(true);
  });

  it('Given entitlements have not resolved / When the grid loads / Then canDelete fails closed (false) even if hasPermission would return true', async () => {
    await setShell({ permissionsLoaded: false, hasPermission: () => true });
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(capturedGridProps.context.canDelete).toBe(false);
    const labels = capturedGridProps.bulkActions.map((a: any) => a.label);
    expect(labels).not.toContain('Delete');
  });
});

describe('Given the RE §26 utm_attribution flag gates the attribution filter fields', () => {
  const UTM_KEY = 'action:crm:leads:utm_attribution';

  const setBridge = async (over: Record<string, unknown>) => {
    const shell = await import('@so360/shell-context');
    vi.mocked(shell.useShellBridge).mockImplementation(() => ({
      effectiveFlagsLoaded: true,
      permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true,
      isFeatureEnabled: () => true,
      isFeatureHidden: () => false,
      currentOrg: { id: 'org-1' },
      ...over,
    }) as any);
  };

  const fieldOptions = async () => {
    const user = userEvent.setup();
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    await user.click(screen.getByTestId('filters-button'));
    await user.click(screen.getByText(/add condition/i));
    const select = screen.getByTestId('filter-rule').querySelector('select[aria-label="Field"]')!;
    return Array.from(select.querySelectorAll('option')).map((o) => (o as HTMLOptionElement).value);
  };

  describe('When the flag is on and flags are loaded', () => {
    it('Then the advanced-filter Field picker offers the UTM / ad attribution fields', async () => {
      await setBridge({ isFeatureEnabled: () => true });
      const opts = await fieldOptions();
      expect(opts).toEqual(expect.arrayContaining(['utm_source', 'utm_campaign']));
    });
  });

  describe('When the flag is off', () => {
    it('Then the attribution fields are withheld from the Field picker', async () => {
      await setBridge({ isFeatureEnabled: (k: string) => k !== UTM_KEY });
      const opts = await fieldOptions();
      expect(opts).not.toContain('utm_source');
      expect(opts).toContain('company_name');
    });
  });

  describe('When effective flags have not loaded yet', () => {
    it('Then the attribution fields stay hidden (fail-closed)', async () => {
      await setBridge({ effectiveFlagsLoaded: false });
      const opts = await fieldOptions();
      expect(opts).not.toContain('utm_source');
    });
  });

  describe('When the shell exposes no isFeatureEnabled', () => {
    it('Then the attribution fields stay hidden (missing checker reads as off)', async () => {
      await setBridge({ isFeatureEnabled: undefined });
      const opts = await fieldOptions();
      expect(opts).not.toContain('utm_source');
    });
  });
});

describe('LeadsPage — export (RE §48)', () => {
  describe('Given the user may export leads and the flag is on', () => {
    it('When CSV is clicked / Then leads are exported for the current status filter', async () => {
      render(<LeadsPage />);
      await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Export leads as CSV' }));
      await waitFor(() => expect(mockExportLeads).toHaveBeenCalledWith({ status: 'All' }, 'csv'));
    });
  });
});

describe('LeadsPage - ListPageTemplate slots', () => {
  it('Given leads load / When rendered / Then header has one primary New Lead and a toolbar slot', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    const primary = document.querySelector('[data-slot="primary"]') as HTMLElement;
    expect(primary).toBeTruthy();
    expect(within(primary).getByRole('button', { name: /new lead/i })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="secondary"] button').length).toBeLessThanOrEqual(2);
    expect(document.querySelector('[data-slot="toolbar"]')).toBeTruthy();
  });

  it('Given no leads exist / When rendered / Then the empty slot shows a New Lead CTA', async () => {
    mockGetLeads.mockResolvedValue([]);
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByText('No leads yet')).toBeInTheDocument());
    expect(within(document.querySelector('[data-slot="empty"]') as HTMLElement).getByRole('button', { name: /new lead/i })).toBeInTheDocument();
  });
});

describe('LeadsPage — Comb list standard (views, counts, grid controls)', () => {
  it('Given leads load / When rendered / Then no KPI strip is drawn and the Status filter is present', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(document.querySelector('[data-slot="kpis"]')).toBeNull();
    expect(screen.getByLabelText('Status')).toBeInTheDocument();
  });

  const openFilters = () => fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
  const applyFilters = () => fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  it('Given the Filters drawer / When opened / Then the Show field offers All and Unassigned (no Team) and no My without a user', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    openFilters();
    expect(screen.getByRole('radio', { name: 'All' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'My' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Unassigned' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Team' })).not.toBeInTheDocument();
  });

  it('Given an unowned lead / When Unassigned is chosen / Then only leads without an owner remain', async () => {
    mockGetLeads.mockResolvedValue([...leads, { ...leads[0], id: 'l4', company_name: 'Orphan Ltd', owner: undefined }]);
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l4')).toBeInTheDocument());
    openFilters();
    fireEvent.click(screen.getByRole('radio', { name: 'Unassigned' }));
    applyFilters();
    await waitFor(() => {
      expect(screen.getByTestId('lead-row-l4')).toBeInTheDocument();
      expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
      expect(screen.queryByTestId('lead-row-l2')).not.toBeInTheDocument();
    });
  });

  it('Given a signed-in user / When My is chosen / Then only that user\'s leads remain', async () => {
    const shell = await import('@so360/shell-context');
    vi.mocked(shell.useShellBridge).mockImplementation(() => ({
      effectiveFlagsLoaded: true, permissionsLoaded: true, hasPermission: () => true, hasAnyPermission: () => true,
      isFeatureEnabled: () => true, isFeatureHidden: () => false, currentOrg: { id: 'org-1' }, user: { id: 'u2' },
    } as any));
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    openFilters();
    fireEvent.click(screen.getByRole('radio', { name: 'My' }));
    applyFilters();
    await waitFor(() => {
      expect(screen.getByTestId('lead-row-l2')).toBeInTheDocument();
      expect(screen.queryByTestId('lead-row-l1')).not.toBeInTheDocument();
    });
  });

  it('Given the title area / When rendered / Then grid controls render with the grid, not in the header', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(screen.getByTestId('lead-row-l1')).toBeInTheDocument());
    expect(document.querySelector('[data-slot="header"] [data-slot="grid-controls"]')).toBeNull();
  });
});
