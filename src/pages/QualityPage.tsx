import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  ShieldCheck,
  PackageCheck,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/exporters';
import { formatDate, todayISO } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { QualityDisposition, ReleaseStatus } from '@/types/domain';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui/Primitives';

export function QualityPage() {
  const {
    activeBranchId,
    activeRole,
    activeUserName,
    jobs,
    inspections,
    createInspection,
    updateReleaseStatus,
    archiveInspection,
  } = useAppStore();

  const canCreate = canAccess(activeRole, 'quality', 'create');
  const canReview = canAccess(activeRole, 'quality', 'review');
  const canExport = canAccess(activeRole, 'quality', 'export');

  const [search, setSearch] = useState('');
  const [dispFilter, setDispFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);

  // Create form
  const [jobId, setJobId] = useState('');
  const [pieceId, setPieceId] = useState('');
  const [totalInspected, setTotalInspected] = useState(2);
  const [acceptedQty, setAcceptedQty] = useState(2);
  const [rejectedQty, setRejectedQty] = useState(0);
  const [reworkQty, setReworkQty] = useState(0);
  const [disposition, setDisposition] = useState<QualityDisposition>('accepted');
  const [visualObservation, setVisualObservation] = useState('');
  const [packagingRecord, setPackagingRecord] = useState('A-Frame Crate (foam spacers)');
  const [crateCount, setCrateCount] = useState(1);
  const [releaseStatus, setReleaseStatus] = useState<ReleaseStatus>('released_for_packing');
  const [formError, setFormError] = useState('');

  const scoped = useMemo(() => filterByBranch(inspections, activeBranchId), [inspections, activeBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((i) => {
      if (i.archived) return false;
      if (dispFilter !== 'all' && i.disposition !== dispFilter) return false;
      if (q && !(`${i.inspectionNumber} ${i.jobNumber} ${i.orderNumber} ${i.pieceId} ${i.visualObservation}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [scoped, search, dispFilter]);

  const summary = useMemo(() => {
    const active = scoped.filter((q) => !q.archived);
    return {
      accepted: active.reduce((s, q) => s + q.acceptedQty, 0),
      rework: active.reduce((s, q) => s + q.reworkQty, 0),
      rejected: active.reduce((s, q) => s + q.rejectedQty, 0),
      packedCrates: active.filter((q) => ['packed', 'dispatched'].includes(q.releaseStatus)).reduce((s, q) => s + q.crateCount, 0),
    };
  }, [scoped]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const job = jobs.find((j) => j.id === jobId);
    if (!job) {
      setFormError('Select a linked production job.');
      return;
    }
    if (!pieceId.trim()) {
      setFormError('Piece ID label is required.');
      return;
    }
    const res = createInspection({
      branchId: job.branchId,
      jobId: job.id,
      jobNumber: job.jobNumber,
      orderId: job.orderId,
      orderNumber: job.orderNumber,
      pieceId: pieceId.trim(),
      totalInspected: Number(totalInspected),
      acceptedQty: Number(acceptedQty),
      rejectedQty: Number(rejectedQty),
      reworkQty: Number(reworkQty),
      disposition,
      visualObservation: visualObservation.trim() || 'Visual inspection logged manually.',
      reviewerName: activeUserName,
      packagingRecord: packagingRecord.trim(),
      crateCount: Number(crateCount),
      releaseStatus,
      inspectionDate: todayISO(),
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save inspection.');
      return;
    }
    toast.success('Inspection recorded', `${pieceId} — ${disposition}`);
    setCreateOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((q) => ({
      Inspection_Number: q.inspectionNumber,
      Job_Number: q.jobNumber,
      Order_Number: q.orderNumber,
      Piece_ID: q.pieceId,
      Total_Inspected: q.totalInspected,
      Accepted: q.acceptedQty,
      Rework: q.reworkQty,
      Rejected: q.rejectedQty,
      Disposition: q.disposition,
      Release_Status: q.releaseStatus,
      Packaging: q.packagingRecord,
      Reviewer: q.reviewerName,
      Date: q.inspectionDate,
    }));
    if (type === 'csv') exportRowsToCSV('leo-glassworks-quality.csv', rows);
    else exportRowsToExcel('leo-glassworks-quality.xlsx', 'Quality', rows);
    toast.success(`Exported ${rows.length} QA rows`);
  };

  const availableJobs = jobs.filter((j) => activeBranchId === 'all' || j.branchId === activeBranchId);

  return (
    <div className="space-y-4">
      <PageHeader
        title="05. Quality & Packing"
        description="Reconcile accepted/rework/rejected quantities and packaging release records. Manual visual observations only — no safety or product certifications."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="secondary" onClick={() => handleExport('csv')}><Download className="w-3.5 h-3.5" /> CSV</Button>
                <Button variant="secondary" onClick={() => handleExport('xlsx')}><Download className="w-3.5 h-3.5" /> Excel</Button>
              </>
            )}
            {canCreate && (
              <Button
                variant="primary"
                onClick={() => {
                  setJobId(availableJobs[0]?.id || '');
                  setPieceId('');
                  setVisualObservation('');
                  setFormError('');
                  setCreateOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Log Inspection
              </Button>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Accepted Pieces</div>
          <div className="text-lg font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">{summary.accepted}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Marked for Rework</div>
          <div className="text-lg font-semibold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">{summary.rework}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Rejected / Cullet</div>
          <div className="text-lg font-semibold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">{summary.rejected}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Packed Crates</div>
          <div className="text-lg font-semibold text-ice-700 dark:text-ice-300 tabular-nums mt-0.5">{summary.packedCrates}</div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search QA #, job #, piece ID..." className="pl-8 py-1 text-xs" />
        </div>
        <Select value={dispFilter} onChange={(e) => setDispFilter(e.target.value)} className="w-auto text-xs py-1">
          <option value="all">All Dispositions</option>
          <option value="accepted">Accepted</option>
          <option value="rework">Rework</option>
          <option value="hold">Hold</option>
          <option value="rejected">Rejected</option>
          <option value="pending">Pending</option>
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={ShieldCheck} title="No QA records found" description="Log a visual inspection record from a production job." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">QA # / Job #</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Piece ID</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Acc / Rew / Rej</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Visual Observation</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Packaging</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Disposition</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Release Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((q) => (
                  <tr key={q.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-semibold text-ice-700 dark:text-ice-300">{q.inspectionNumber}</div>
                      <div className="text-[11px] text-charcoal-500">{q.jobNumber} · {formatDate(q.inspectionDate)}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono">{q.pieceId}</td>
                    <td className="px-3 py-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold">{q.acceptedQty}</span>
                      {' / '}
                      <span className="text-amber-700 dark:text-amber-300">{q.reworkQty}</span>
                      {' / '}
                      <span className="text-rose-600 dark:text-rose-400">{q.rejectedQty}</span>
                    </td>
                    <td className="px-3 py-2.5 max-w-xs truncate" title={q.visualObservation}>{q.visualObservation}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div>{q.packagingRecord}</div>
                      <div className="text-[10px] text-charcoal-500">{q.crateCount} crate(s) · {q.reviewerName}</div>
                    </td>
                    <td className="px-3 py-2.5"><StatusBadge status={q.disposition} /></td>
                    <td className="px-3 py-2.5"><StatusBadge status={q.releaseStatus} /></td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canReview && q.disposition === 'accepted' && q.releaseStatus !== 'packed' && q.releaseStatus !== 'dispatched' && (
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              updateReleaseStatus(q.id, 'packed', q.packagingRecord || 'A-Frame Crate', Math.max(1, q.crateCount));
                              toast.success('Marked Packed', `${q.inspectionNumber} ready for dispatch`);
                            }}
                          >
                            <PackageCheck className="w-3 h-3" /> Pack
                          </Button>
                        )}
                        {canReview && (
                          <Button
                            variant="ghost"
                            size="xs"
                            title="Archive record"
                            onClick={() => {
                              archiveInspection(q.id, true);
                              toast.info('QA record archived', q.inspectionNumber);
                            }}
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Inspection Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Log Visual Inspection Record" subtitle="Enter manual inspection counts and packaging notes." maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label required>Production Job</Label>
              <Select value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">Select job...</option>
                {availableJobs.map((j) => <option key={j.id} value={j.id}>{j.jobNumber} — {j.orderNumber} ({j.customerName})</option>)}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label required>Piece ID / Batch Label</Label>
              <Input value={pieceId} onChange={(e) => setPieceId(e.target.value)} placeholder="e.g. KF-P01 (Pair 2)" />
            </div>
            <div><Label required>Total Inspected</Label><Input type="number" min="1" value={totalInspected} onChange={(e) => setTotalInspected(Number(e.target.value))} /></div>
            <div><Label>Accepted Qty</Label><Input type="number" min="0" value={acceptedQty} onChange={(e) => setAcceptedQty(Number(e.target.value))} /></div>
            <div><Label>Rework Qty</Label><Input type="number" min="0" value={reworkQty} onChange={(e) => setReworkQty(Number(e.target.value))} /></div>
            <div><Label>Rejected Qty</Label><Input type="number" min="0" value={rejectedQty} onChange={(e) => setRejectedQty(Number(e.target.value))} /></div>
            <div>
              <Label>Disposition</Label>
              <Select value={disposition} onChange={(e) => setDisposition(e.target.value as QualityDisposition)}>
                <option value="accepted">Accepted</option>
                <option value="rework">Rework</option>
                <option value="hold">Hold</option>
                <option value="rejected">Rejected</option>
                <option value="pending">Pending</option>
              </Select>
            </div>
            <div>
              <Label>Release Status</Label>
              <Select value={releaseStatus} onChange={(e) => setReleaseStatus(e.target.value as ReleaseStatus)}>
                <option value="pending_review">Pending Review</option>
                <option value="released_for_packing">Released for Packing</option>
                <option value="packed">Packed</option>
                <option value="held">Held</option>
                <option value="rejected">Rejected</option>
              </Select>
            </div>
            <div><Label>Packaging Record</Label><Input value={packagingRecord} onChange={(e) => setPackagingRecord(e.target.value)} /></div>
            <div><Label>Crate Count</Label><Input type="number" min="0" value={crateCount} onChange={(e) => setCrateCount(Number(e.target.value))} /></div>
          </div>
          <div>
            <Label>Visual Observation (manual record)</Label>
            <Textarea rows={2} value={visualObservation} onChange={(e) => setVisualObservation(e.target.value)} placeholder="Describe visual checks, dimensions, edge condition..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Inspection</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
