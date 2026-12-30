import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  Download,
  Scissors,
  Eye,
  Play,
} from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { calculateWastePercent, formatArea } from '@/lib/calculations';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/exporters';
import { formatDate, formatDateTime, todayISO } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { JobStage, ProductionJob, UnitSystem } from '@/types/domain';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
  PageHeader,
  Select,
  SlideOver,
  StatusBadge,
  Textarea,
} from '@/components/ui/Primitives';

const KANBAN_COLUMNS: { stage: JobStage; label: string }[] = [
  { stage: 'queued', label: 'Queued' },
  { stage: 'sheet_issued', label: 'Sheet Issued' },
  { stage: 'cutting_recorded', label: 'Cutting Recorded' },
  { stage: 'edge_label_recorded', label: 'Edge / Label' },
  { stage: 'output_logged', label: 'Output Logged' },
  { stage: 'completed', label: 'Completed' },
  { stage: 'on_hold', label: 'On Hold' },
];

export function ProductionPage() {
  const {
    activeBranchId,
    activeRole,
    activeUserName,
    branches,
    orders,
    sheets,
    jobs,
    settings,
    createJob,
    updateJobStage,
    logJobOutput,
  } = useAppStore();

  const canCreate = canAccess(activeRole, 'production', 'create');
  const canEdit = canAccess(activeRole, 'production', 'edit');
  const canExport = canAccess(activeRole, 'production', 'export');

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [detailJob, setDetailJob] = useState<ProductionJob | null>(null);
  const [logModalJob, setLogModalJob] = useState<ProductionJob | null>(null);

  // Create job state
  const [orderId, setOrderId] = useState('');
  const [sheetRecordId, setSheetRecordId] = useState('');
  const [machineLabel, setMachineLabel] = useState(settings.referenceDictionaries.machines[0] || 'Table-01 (Manual Ref)');
  const [scheduledDate, setScheduledDate] = useState(todayISO());
  const [formError, setFormError] = useState('');

  // Log output state
  const [completedPieces, setCompletedPieces] = useState(1);
  const [usedAreaSqft, setUsedAreaSqft] = useState(12);
  const [remnantAreaSqft, setRemnantAreaSqft] = useState(8);
  const [wasteAreaSqft, setWasteAreaSqft] = useState(1.2);
  const [remnantDimensions, setRemnantDimensions] = useState('1000 × 750 mm');
  const [createRemnantSheet, setCreateRemnantSheet] = useState(true);
  const [remnantW, setRemnantW] = useState(1000);
  const [remnantH, setRemnantH] = useState(750);
  const [remnantUnit, setRemnantUnit] = useState<UnitSystem>('mm');
  const [logNote, setLogNote] = useState('');
  const [logError, setLogError] = useState('');

  const scoped = useMemo(() => filterByBranch(jobs, activeBranchId), [jobs, activeBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((j) => {
      if (j.stage === 'archived') return false;
      if (stageFilter !== 'all' && j.stage !== stageFilter) return false;
      if (q && !(`${j.jobNumber} ${j.orderNumber} ${j.customerName} ${j.sheetCodes.join(' ')}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [scoped, search, stageFilter]);

  const eligibleOrders = orders.filter(
    (o) => (activeBranchId === 'all' || o.branchId === activeBranchId) && !['cancelled', 'archived', 'dispatched'].includes(o.status)
  );

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const order = orders.find((o) => o.id === orderId);
    if (!order) {
      setFormError('Select a linked order.');
      return;
    }
    const sheet = sheets.find((s) => s.id === sheetRecordId);
    const totalPieces = order.items.reduce((s, i) => s + i.qty, 0);
    const res = createJob({
      branchId: order.branchId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      sheetRecordIds: sheet ? [sheet.id] : order.reservedSheetIds,
      sheetCodes: sheet
        ? [sheet.sheetId]
        : order.reservedSheetIds.map((rid) => sheets.find((s) => s.id === rid)?.sheetId || rid),
      requiredPieceLabels: order.items.map((i) => `${i.pieceLabel} (${i.qty} pcs)`),
      targetPieces: totalPieces,
      recordedCompletedPieces: 0,
      targetAreaSqft: order.totalAreaSqft,
      usedAreaSqft: 0,
      remnantAreaSqft: 0,
      wasteAreaSqft: 0,
      remnantNotes: '',
      assignedRecorder: activeUserName,
      machineLabel,
      scheduledDate,
      stage: sheet ? 'sheet_issued' : 'queued',
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create job.');
      return;
    }
    toast.success('Production job created', `Linked to ${order.orderNumber}`);
    setCreateOpen(false);
  };

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logModalJob) return;
    setLogError('');
    const sheetIdToUse = logModalJob.sheetRecordIds[0];
    const sheetCode = logModalJob.sheetCodes[0] || 'MANUAL-SHEET';
    const res = logJobOutput(logModalJob.id, {
      sheetRecordId: sheetIdToUse,
      sheetCode,
      completedPieces: Number(completedPieces),
      usedAreaSqft: Number(usedAreaSqft),
      remnantAreaSqft: Number(remnantAreaSqft),
      wasteAreaSqft: Number(wasteAreaSqft),
      remnantDimensions,
      createRemnantSheet,
      remnantWidth: Number(remnantW),
      remnantHeight: Number(remnantH),
      remnantUnit,
      note: logNote.trim() || 'Production output logged.',
    });
    if (!res.ok) {
      setLogError(res.error || 'Failed to log output.');
      return;
    }
    toast.success(
      'Job output recorded',
      `${completedPieces} pc(s) logged${createRemnantSheet && remnantAreaSqft > 0 ? ' + offcut sheet created' : ''}`
    );
    setLogModalJob(null);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((j) => ({
      Job_Number: j.jobNumber,
      Order_Number: j.orderNumber,
      Customer: j.customerName,
      Sheets: j.sheetCodes.join(', '),
      Completed_Pieces: `${j.recordedCompletedPieces}/${j.targetPieces}`,
      Used_Area_sqft: j.usedAreaSqft,
      Remnant_Area_sqft: j.remnantAreaSqft,
      Waste_Area_sqft: j.wasteAreaSqft,
      Waste_Percent: calculateWastePercent(j.usedAreaSqft, j.wasteAreaSqft),
      Stage: j.stage,
      Scheduled_Date: j.scheduledDate,
    }));
    if (type === 'csv') exportRowsToCSV('leo-glassworks-production-jobs.csv', rows);
    else exportRowsToExcel('leo-glassworks-production-jobs.xlsx', 'ProductionJobs', rows);
    toast.success(`Exported ${rows.length} job rows`);
  };

  const currentDetail = detailJob ? jobs.find((j) => j.id === detailJob.id) || detailJob : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="04. Production Job Records"
        description="Track recorded job stages, completed pieces, remnants and waste. No cutting plans or machine operation instructions."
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
                  setOrderId(eligibleOrders[0]?.id || '');
                  setSheetRecordId('');
                  setFormError('');
                  setCreateOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Create Job Record
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <Card className="p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search job #, order #, sheet..." className="pl-8 py-1 text-xs" />
          </div>
          <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="w-auto text-xs py-1">
            <option value="all">All Stages</option>
            {KANBAN_COLUMNS.map((c) => <option key={c.stage} value={c.stage}>{c.label}</option>)}
          </Select>
        </div>
        <div className="flex items-center gap-1 bg-charcoal-100 dark:bg-charcoal-800 p-0.5 rounded-md self-start md:self-auto">
          <button
            onClick={() => setViewMode('kanban')}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${viewMode === 'kanban' ? 'bg-white dark:bg-charcoal-900 text-ice-700 dark:text-ice-300 shadow-xs' : 'text-charcoal-500'}`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Job Queue
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${viewMode === 'table' ? 'bg-white dark:bg-charcoal-900 text-ice-700 dark:text-ice-300 shadow-xs' : 'text-charcoal-500'}`}
          >
            <Table2 className="w-3.5 h-3.5" /> Table
          </button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={Scissors} title="No production jobs found" description="Create a job record linked to an approved or reserved order." /></Card>
      ) : viewMode === 'kanban' ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {KANBAN_COLUMNS.map((col) => {
            const colJobs = filtered.filter((j) => j.stage === col.stage);
            return (
              <div key={col.stage} className="w-64 shrink-0 bg-charcoal-100/70 dark:bg-charcoal-900/60 border border-charcoal-200/80 dark:border-charcoal-800 rounded-lg p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-charcoal-600 dark:text-charcoal-300">{col.label}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300 tabular-nums">{colJobs.length}</span>
                </div>
                <div className="space-y-2">
                  {colJobs.map((j) => {
                    const wastePct = calculateWastePercent(j.usedAreaSqft, j.wasteAreaSqft);
                    return (
                      <Card key={j.id} className="p-2.5 space-y-2 hover:border-ice-300 dark:hover:border-ice-700 transition-colors">
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            <div className="font-mono text-xs font-bold text-ice-700 dark:text-ice-300">{j.jobNumber}</div>
                            <div className="text-[11px] text-charcoal-500">{j.orderNumber} · {j.customerName}</div>
                          </div>
                        </div>
                        <div className="text-[11px] text-charcoal-600 dark:text-charcoal-300 flex justify-between">
                          <span>Pieces</span>
                          <span className="font-mono font-semibold tabular-nums">{j.recordedCompletedPieces}/{j.targetPieces}</span>
                        </div>
                        <div className="w-full h-1.5 bg-charcoal-200 dark:bg-charcoal-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-ice-500 rounded-full"
                            style={{ width: `${Math.min(100, j.targetPieces > 0 ? (j.recordedCompletedPieces / j.targetPieces) * 100 : 0)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-charcoal-500">
                          <span>Sheet: {j.sheetCodes[0] || '—'}</span>
                          {wastePct > 0 && (
                            <span className={wastePct > settings.wasteWarningPercent ? 'text-rose-600 font-semibold' : ''}>
                              Waste {wastePct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-charcoal-100 dark:border-charcoal-800">
                          <Button variant="ghost" size="xs" onClick={() => setDetailJob(j)}><Eye className="w-3 h-3" /> Detail</Button>
                          {canEdit && !['completed', 'cancelled'].includes(j.stage) && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setLogModalJob(j);
                                setCompletedPieces(Math.max(1, j.targetPieces - j.recordedCompletedPieces));
                                setUsedAreaSqft(Math.max(1, Number((j.targetAreaSqft - j.usedAreaSqft).toFixed(2))));
                                setRemnantAreaSqft(8);
                                setWasteAreaSqft(1.2);
                                setLogError('');
                              }}
                            >
                              <Play className="w-3 h-3" /> Log
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                  {colJobs.length === 0 && (
                    <div className="text-[11px] text-charcoal-400 text-center py-4 border border-dashed border-charcoal-200 dark:border-charcoal-700 rounded-md">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Job # / Order #</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Sheets</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Pieces</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Used Area</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Remnant</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Waste</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Stage</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((j) => (
                  <tr key={j.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-semibold text-ice-700 dark:text-ice-300">{j.jobNumber}</div>
                      <div className="text-[11px] text-charcoal-500">{j.orderNumber} · {j.customerName}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{j.sheetCodes.join(', ') || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{j.recordedCompletedPieces}/{j.targetPieces}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatArea(j.usedAreaSqft, settings.defaultAreaUnit)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">{formatArea(j.remnantAreaSqft, settings.defaultAreaUnit)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">{formatArea(j.wasteAreaSqft, settings.defaultAreaUnit)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={j.stage} /></td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="xs" onClick={() => setDetailJob(j)}><Eye className="w-3.5 h-3.5" /></Button>
                        {canEdit && !['completed', 'cancelled'].includes(j.stage) && (
                          <Button variant="outline" size="xs" onClick={() => { setLogModalJob(j); setCompletedPieces(Math.max(1, j.targetPieces - j.recordedCompletedPieces)); setUsedAreaSqft(Math.max(1, Number((j.targetAreaSqft - j.usedAreaSqft).toFixed(2)))); setLogError(''); }}>
                            Log Output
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

      {/* Create Job Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Production Job Record" subtitle="Links an order and optional source sheet to the production stage queue." maxWidth="max-w-lg">
        <form onSubmit={handleCreateJob} className="space-y-3">
          {formError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{formError}</div>}
          <div>
            <Label required>Linked Order</Label>
            <Select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
              <option value="">Select order...</option>
              {eligibleOrders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber} — {o.customerName} ({o.totalAreaSqft} sf)</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Source Sheet (optional)</Label>
            <Select value={sheetRecordId} onChange={(e) => setSheetRecordId(e.target.value)}>
              <option value="">Use order's reserved sheets</option>
              {sheets.filter((s) => s.status !== 'archived' && s.status !== 'consumed').map((s) => (
                <option key={s.id} value={s.id}>{s.sheetId} ({s.sku}, {s.availableAreaSqft} sf avail)</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Workstation Label (Ref)</Label>
              <Select value={machineLabel} onChange={(e) => setMachineLabel(e.target.value)}>
                {settings.referenceDictionaries.machines.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </div>
            <div>
              <Label>Scheduled Date</Label>
              <Input type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Job</Button>
          </div>
        </form>
      </Modal>

      {/* Log Output & Remnant Modal */}
      <Modal
        open={!!logModalJob}
        onClose={() => setLogModalJob(null)}
        title={`Log Output — ${logModalJob?.jobNumber || ''}`}
        subtitle={`Order ${logModalJob?.orderNumber} · Target ${logModalJob?.targetPieces} pcs`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleLogSubmit} className="space-y-3">
          {logError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{logError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label required>Completed Pieces</Label>
              <Input type="number" min="0" value={completedPieces} onChange={(e) => setCompletedPieces(Number(e.target.value))} />
            </div>
            <div>
              <Label required>Used Area (sq.ft)</Label>
              <Input type="number" step="0.01" min="0" value={usedAreaSqft} onChange={(e) => setUsedAreaSqft(Number(e.target.value))} />
            </div>
            <div>
              <Label>Remnant Area (sq.ft)</Label>
              <Input type="number" step="0.01" min="0" value={remnantAreaSqft} onChange={(e) => setRemnantAreaSqft(Number(e.target.value))} />
            </div>
            <div>
              <Label>Waste Area (sq.ft)</Label>
              <Input type="number" step="0.01" min="0" value={wasteAreaSqft} onChange={(e) => setWasteAreaSqft(Number(e.target.value))} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-charcoal-700 dark:text-charcoal-300 cursor-pointer pt-1">
            <input type="checkbox" checked={createRemnantSheet} onChange={(e) => setCreateRemnantSheet(e.target.checked)} className="rounded" />
            Also create a tracked Offcut / Remnant sheet in Sheet Inventory
          </label>

          {createRemnantSheet && (
            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-md bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
              <div><Label>Width</Label><Input type="number" min="1" value={remnantW} onChange={(e) => { setRemnantW(Number(e.target.value)); setRemnantDimensions(`${e.target.value} × ${remnantH} ${remnantUnit}`); }} /></div>
              <div><Label>Height</Label><Input type="number" min="1" value={remnantH} onChange={(e) => { setRemnantH(Number(e.target.value)); setRemnantDimensions(`${remnantW} × ${e.target.value} ${remnantUnit}`); }} /></div>
              <div>
                <Label>Unit</Label>
                <Select value={remnantUnit} onChange={(e) => setRemnantUnit(e.target.value as UnitSystem)}>
                  <option value="mm">mm</option>
                  <option value="in">in</option>
                  <option value="ft">ft</option>
                </Select>
              </div>
            </div>
          )}

          <div>
            <Label>Observation Note</Label>
            <Textarea rows={2} value={logNote} onChange={(e) => setLogNote(e.target.value)} placeholder="Shift notes, breakage reason if any..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLogModalJob(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Output</Button>
          </div>
        </form>
      </Modal>

      {/* Job Detail Drawer */}
      <SlideOver open={!!currentDetail} onClose={() => setDetailJob(null)} title={currentDetail?.jobNumber || ''} subtitle={`${currentDetail?.orderNumber} · ${currentDetail?.customerName}`}>
        {currentDetail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-charcoal-500">Stage</div><div className="mt-0.5"><StatusBadge status={currentDetail.stage} /></div></div>
              <div><div className="text-charcoal-500">Scheduled</div><div className="font-medium mt-0.5">{formatDate(currentDetail.scheduledDate)}</div></div>
              <div><div className="text-charcoal-500">Completed Pieces</div><div className="font-mono font-semibold mt-0.5">{currentDetail.recordedCompletedPieces} / {currentDetail.targetPieces}</div></div>
              <div><div className="text-charcoal-500">Used / Waste</div><div className="font-mono mt-0.5">{currentDetail.usedAreaSqft} sf / <span className="text-rose-600">{currentDetail.wasteAreaSqft} sf</span></div></div>
              <div><div className="text-charcoal-500">Remnants Logged</div><div className="font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">{currentDetail.remnantAreaSqft} sq.ft</div></div>
              <div><div className="text-charcoal-500">Workstation</div><div className="font-medium mt-0.5">{currentDetail.machineLabel}</div></div>
            </div>

            {canEdit && (
              <div>
                <Label>Move Stage</Label>
                <div className="flex flex-wrap gap-1.5">
                  {KANBAN_COLUMNS.map((c) => (
                    <Button
                      key={c.stage}
                      size="xs"
                      variant={currentDetail.stage === c.stage ? 'primary' : 'secondary'}
                      onClick={() => {
                        updateJobStage(currentDetail.id, c.stage);
                        toast.info('Stage updated', `${currentDetail.jobNumber} → ${c.label}`);
                      }}
                    >
                      {c.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold mb-2">Output Logs ({currentDetail.logs.length})</h3>
              <div className="space-y-2">
                {currentDetail.logs.map((l) => (
                  <div key={l.id} className="p-2.5 rounded-md border border-charcoal-200 dark:border-charcoal-700 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold">{l.completedPieces} pc(s) · {l.sheetId}</span>
                      <span className="text-[10px] text-charcoal-400">{formatDateTime(l.timestamp)}</span>
                    </div>
                    <div className="text-[11px] font-mono text-charcoal-600 dark:text-charcoal-300 mt-0.5">
                      Used {l.usedAreaSqft} sf · Remnant {l.remnantAreaSqft} sf · Waste {l.wasteAreaSqft} sf
                    </div>
                    <div className="text-[11px] text-charcoal-500 mt-0.5">{l.note} — {l.recordedBy}</div>
                  </div>
                ))}
                {currentDetail.logs.length === 0 && (
                  <div className="text-xs text-charcoal-500">No output entries recorded yet.</div>
                )}
              </div>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
