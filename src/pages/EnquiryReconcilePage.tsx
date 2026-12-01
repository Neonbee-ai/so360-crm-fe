import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Badge, Button, Cluster, DataTable, Drawer, EmptyState, IconButton, ListPageTemplate, Stack, toast,
  type DataTableColumn,
} from '@so360/design-system';
import {
  enquiryExceptionsService, type EnquiryCandidate, type EnquiryException,
} from '../services/enquiryExceptionsService';
import { enquirySourceLabel } from '../constants/enquirySources';

type Detail = EnquiryException & { candidates: EnquiryCandidate[] };
const nameOf = (c: EnquiryCandidate) =>
  c.company_name || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || c.id;

/**
 * StoreFront enquiries whose email matches more than one CRM record. A user picks the right
 * record (or creates a new lead); the enquiry is then attached as an activity (Pulse 02894917).
 */
export default function EnquiryReconcilePage() {
  const [rows, setRows] = useState<EnquiryException[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await enquiryExceptionsService.list('open')) ?? []);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to load enquiries');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const open = async (row: EnquiryException) => {
    try {
      setSelected(await enquiryExceptionsService.get(row.id));
    } catch (e: any) {
      toast.error(e?.message || 'Failed to load enquiry');
    }
  };

  const resolve = async (run: () => Promise<unknown>, done: string) => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await run();
      toast.success(done);
      setSelected(null);
      await load();
    } catch (e: any) {
      toast.error(e?.message || 'Could not resolve enquiry');
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<EnquiryException>[] = [
    { key: 'email', header: 'Email', render: (r) => r.email || '—' },
    { key: 'source', header: 'Source', render: (r) => enquirySourceLabel(r.source_type) || r.form_name || '—' },
    { key: 'msg', header: 'Enquiry', render: (r) => <span className="line-clamp-1">{r.message_preview || '—'}</span> },
    { key: 'cands', header: 'Matches', render: (r) => <Badge tone="warning" size="sm">{r.candidate_ids.length} records</Badge> },
    { key: 'at', header: 'Received', render: (r) => new Date(r.created_at).toLocaleString() },
  ];

  const candidateColumns: DataTableColumn<EnquiryCandidate>[] = [
    { key: 'name', header: 'Record', render: (c) => nameOf(c) },
    { key: 'type', header: 'Type', render: (c) => c.type || 'lead' },
    { key: 'status', header: 'Status', render: (c) => c.status || '—' },
    {
      key: 'act', header: '', align: 'right',
      render: (c) => (
        <Button
          size="sm"
          loading={busy}
          onClick={() => resolve(() => enquiryExceptionsService.attach(selected!.id, c.id), 'Enquiry attached')}
        >
          Attach here
        </Button>
      ),
    },
  ];

  return (
    <>
      <ListPageTemplate
        trail={[]}
        title="Enquiry reconciliation"
        description="StoreFront enquiries whose email matches more than one CRM record"
        count={rows.length}
        headerSecondaryActions={[
          <IconButton key="refresh" label="Refresh enquiries" icon={<RefreshCw size={16} />} loading={loading} onClick={load} />,
        ]}
        loading={loading}
        loadingColumns={5}
        isEmpty={rows.length === 0}
        empty={<EmptyState title="Nothing to reconcile" description="Every enquiry matched exactly one record." />}
      >
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={open} />
      </ListPageTemplate>

      <Drawer
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        title="Resolve enquiry"
        subtitle={selected?.email ?? undefined}
        size="md"
        name="enquiry-reconcile"
      >
        {selected && (
          <Stack gap="default">
            <Stack gap="tight" className="rounded-nb-md border border-line bg-surface p-4">
              <Cluster gap="tight">
                <Badge tone="primary" size="sm">{enquirySourceLabel(selected.source_type) || selected.form_name || 'Enquiry'}</Badge>
              </Cluster>
              <span className="whitespace-pre-wrap text-nb-sm text-fg">{selected.message_preview || '—'}</span>
            </Stack>
            <span className="text-nb-sm font-medium text-fg-subtle">Pick the record this person is</span>
            <DataTable columns={candidateColumns} rows={selected.candidates} rowKey={(c) => c.id} />
            <Button
              variant="secondary"
              loading={busy}
              onClick={() => resolve(() => enquiryExceptionsService.createNew(selected.id), 'New lead created')}
            >
              None of these - create a new lead
            </Button>
          </Stack>
        )}
      </Drawer>
    </>
  );
}
