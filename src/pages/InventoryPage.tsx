import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Lock,
  Unlock,
  PauseCircle,
  PlayCircle,
  Eye,
  Boxes,
  Archive,
  RotateCcw,
  LayoutGrid,
  Table2,
} from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { calculateAreaSqft, formatArea, formatDimensions } from '@/lib/calculations';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/exporters';
import { formatDate, formatDateTime, todayISO } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { SheetCondition, SheetStock, UnitSystem } from '@/types/domain';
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
import { SheetPreview } from '@/components/ui/SheetPreview';

const CONDITIONS: SheetCondition[] = ['Good', 'Offcut / Remnant', 'Minor Edge Chip', 'Damaged', 'Quarantined'];

export function InventoryPage() {
  const {
    activeBranchId,
    activeRole,
    branches,
    catalogue,
    sheets,
    settings,
    receiveSheet,
    reserveSheetArea,
    releaseSheetArea,
    holdSheet,
    archiveSheet,
  } = useAppStore();

  const canCreate = canAccess(activeRole, 'inventory', 'create');
  const canEdit = canAccess(activeRole, 'inventory', 'edit');
  const canExport = canAccess(activeRole, 'inventory', 'export');

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [conditionFilter, setConditionFilter] = useState('all');

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [detailSheet, setDetailSheet] = useState<SheetStock | null>(null);
  const [actionSheet, setActionSheet] = useState<{ mode: 'reserve' | 'release'; sheet: SheetStock } | null>(null);

  // Receive form
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [branchId, setBranchId] = useState(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn');
  const [catalogueItemId, setCatalogueItemId] = useState(catalogue[0]?.id || '');
  const [sourceLot, setSourceLot] = useState(`LOT-${todayISO().slice(2, 7).replace('-', '')}-X`);
  const [width, setWidth] = useState(2440);
  const [height, setHeight] = useState(1830);
  const [unit, setUnit] = useState<UnitSystem>(settings.defaultUnit);
  const [location, setLocation] = useState(settings.referenceDictionaries.locations[0] || 'Rack A-01');
  const [condition, setCondition] = useState<SheetCondition>('Good');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Reserve/release form
  const [areaDelta, setAreaDelta] = useState(10);
  const [refCode, setRefCode] = useState('');
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  const scoped = useMemo(() => filterByBranch(sheets, activeBranchId), [sheets, activeBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((sh) => {
      if (statusFilter === 'active' && sh.status === 'archived') return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && sh.status !== statusFilter) return false;
      if (conditionFilter !== 'all' && sh.condition !== conditionFilter) return false;
      if (q && !(`${sh.sheetId} ${sh.sku} ${sh.sourceLot} ${sh.location}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [scoped, search, statusFilter, conditionFilter]);

  const totals = useMemo(() => {
    const active = scoped.filter((s) => s.status !== 'archived');
    return {
      available: active.reduce((sum, s) => sum + s.availableAreaSqft, 0),
      reserved: active.reduce((sum, s) => sum + s.reservedAreaSqft, 0),
      offcuts: active.filter((s) => s.condition === 'Offcut / Remnant' && s.status !== 'consumed').length,
      held: active.filter((s) => s.status === 'held').length,
    };
  }, [scoped]);

  const handleSkuChange = (id: string) => {
    setCatalogueItemId(id);
    const cat = catalogue.find((c) => c.id === id);
    if (cat) {
      setWidth(cat.width);
      setHeight(cat.height);
      setUnit(cat.unit);
    }
  };

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = receiveSheet({
      sheetId: sheetIdInput.trim() || undefined,
      branchId,
      catalogueItemId,
      sourceLot,
      width: Number(width),
      height: Number(height),
      unit,
      location,
      condition,
      receivedDate: todayISO(),
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not receive sheet.');
      return;
    }
    toast.success('Sheet received', `Lot ${sourceLot} added to ${location}`);
    setReceiveOpen(false);
    setSheetIdInput('');
    setNotes('');
  };

  const handleActionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionSheet) return;
    setActionError('');
    if (!refCode.trim()) {
      setActionError('Reference code (e.g. ORD-2601) is required.');
      return;
    }
    const res =
      actionSheet.mode === 'reserve'
        ? reserveSheetArea(actionSheet.sheet.id, Number(areaDelta), refCode.trim(), reason.trim())
        : releaseSheetArea(actionSheet.sheet.id, Number(areaDelta), refCode.trim(), reason.trim());
    if (!res.ok) {
      setActionError(res.error || 'Action failed.');
      return;
    }
    toast.success(
      actionSheet.mode === 'reserve' ? 'Area reserved' : 'Area released',
      `${areaDelta} sq.ft on ${actionSheet.sheet.sheetId}`
    );
    setActionSheet(null);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((sh) => ({
      Sheet_ID: sh.sheetId,
      SKU: sh.sku,
      Source_Lot: sh.sourceLot,
      Dimensions: formatDimensions(sh.width, sh.height, sh.unit),
      Initial_sqft: sh.initialAreaSqft,
      Available_sqft: sh.availableAreaSqft,
      Reserved_sqft: sh.reservedAreaSqft,
      Location: sh.location,
      Condition: sh.condition,
      Status: sh.status,
      Received_Date: sh.receivedDate,
    }));
    if (type === 'csv') exportRowsToCSV('leo-glassworks-inventory.csv', rows);
    else exportRowsToExcel('leo-glassworks-inventory.xlsx', 'SheetInventory', rows);
    toast.success(`Exported ${rows.length} inventory rows`);
  };

  const currentDetail = detailSheet ? sheets.find((s) => s.id === detailSheet.id) || detailSheet : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="02. Sheet Inventory"
        description="Track unique sheets and usable offcuts. Over-allocation and negative inventory are strictly blocked."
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
                  setBranchId(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn');
                  if (catalogue[0] && !catalogueItemId) handleSkuChange(catalogue[0].id);
                  setFormError('');
                  setReceiveOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Receive Sheet
              </Button>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Available Stock</div>
          <div className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">{formatArea(totals.available, settings.defaultAreaUnit)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Reserved Area</div>
          <div className="text-lg font-semibold tabular-nums text-indigo-700 dark:text-indigo-300 mt-0.5">{formatArea(totals.reserved, settings.defaultAreaUnit)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Usable Offcuts</div>
          <div className="text-lg font-semibold tabular-nums text-ice-700 dark:text-ice-300 mt-0.5">{totals.offcuts} sheet(s)</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Held / Quarantined</div>
          <div className="text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">{totals.held} sheet(s)</div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sheet ID, SKU, lot, rack..." className="pl-8 py-1 text-xs" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto text-xs py-1">
            <option value="active">Active (non-archived)</option>
            <option value="available">Available</option>
            <option value="partially_reserved">Partially Reserved</option>
            <option value="reserved">Reserved</option>
            <option value="held">Held</option>
            <option value="consumed">Consumed</option>
            <option value="archived">Archived</option>
            <option value="all">All Status</option>
          </Select>
          <Select value={conditionFilter} onChange={(e) => setConditionFilter(e.target.value)} className="w-auto text-xs py-1">
            <option value="all">All Conditions</option>
            {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>

        <div className="flex items-center gap-1 bg-charcoal-100 dark:bg-charcoal-800 p-0.5 rounded-md self-start md:self-auto">
          <button
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${viewMode === 'table' ? 'bg-white dark:bg-charcoal-900 text-ice-700 dark:text-ice-300 shadow-xs' : 'text-charcoal-500'}`}
          >
            <Table2 className="w-3.5 h-3.5" /> Ledger
          </button>
          <button
            onClick={() => setViewMode('cards')}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${viewMode === 'cards' ? 'bg-white dark:bg-charcoal-900 text-ice-700 dark:text-ice-300 shadow-xs' : 'text-charcoal-500'}`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Rack View
          </button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={Boxes} title="No sheets match your filter" description="Receive a new tagged sheet or adjust search criteria." />
        </Card>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((sh) => {
            const cat = catalogue.find((c) => c.id === sh.catalogueItemId);
            const resRatio = sh.initialAreaSqft > 0 ? sh.reservedAreaSqft / sh.initialAreaSqft : 0;
            return (
              <Card key={sh.id} className="p-3.5 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-ice-700 dark:text-ice-300">{sh.sheetId}</div>
                    <div className="text-[11px] text-charcoal-500">{sh.sku} · {sh.location}</div>
                  </div>
                  <StatusBadge status={sh.status} />
                </div>
                <SheetPreview
                  width={sh.width}
                  height={sh.height}
                  unit={sh.unit}
                  swatchHex={cat?.swatchHex || '#BAE6FD'}
                  label={sh.condition === 'Offcut / Remnant' ? 'OFFCUT' : `${sh.availableAreaSqft.toFixed(0)} sf`}
                  reservedRatio={resRatio}
                />
                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  <span className="text-charcoal-500">Available</span>
                  <span className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">{sh.availableAreaSqft.toFixed(2)} sq.ft</span>
                  <span className="text-charcoal-500">Reserved</span>
                  <span className="text-right font-mono font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">{sh.reservedAreaSqft.toFixed(2)} sq.ft</span>
                </div>
                <div className="flex items-center justify-end gap-1 pt-2 border-t border-charcoal-100 dark:border-charcoal-800">
                  <Button variant="ghost" size="xs" onClick={() => setDetailSheet(sh)}><Eye className="w-3.5 h-3.5" /></Button>
                  {canEdit && sh.availableAreaSqft > 0 && sh.status !== 'held' && sh.status !== 'archived' && (
                    <Button variant="outline" size="xs" onClick={() => { setActionSheet({ mode: 'reserve', sheet: sh }); setAreaDelta(Math.min(10, sh.availableAreaSqft)); setRefCode(''); setReason(''); setActionError(''); }}>
                      <Lock className="w-3 h-3" /> Reserve
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Sheet ID / Lot</th>
                  <th className="px-3 py-2.5 text-left font-semibold">SKU</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Dimensions</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Available</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Reserved</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Location</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Condition</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((sh) => (
                  <tr key={sh.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-semibold text-ice-700 dark:text-ice-300">{sh.sheetId}</div>
                      <div className="text-[11px] text-charcoal-500">{sh.sourceLot}{sh.parentSheetId ? ` · from ${sh.parentSheetId}` : ''}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono">{sh.sku}</td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{formatDimensions(sh.width, sh.height, sh.unit)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">{formatArea(sh.availableAreaSqft, settings.defaultAreaUnit)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums whitespace-nowrap">{formatArea(sh.reservedAreaSqft, settings.defaultAreaUnit)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{sh.location}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{sh.condition}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={sh.status} /></td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="xs" title="View movements" onClick={() => setDetailSheet(sh)}><Eye className="w-3.5 h-3.5" /></Button>
                        {canEdit && sh.availableAreaSqft > 0 && sh.status !== 'held' && sh.status !== 'archived' && sh.status !== 'consumed' && (
                          <Button variant="ghost" size="xs" title="Reserve area" onClick={() => { setActionSheet({ mode: 'reserve', sheet: sh }); setAreaDelta(Math.min(10, sh.availableAreaSqft)); setRefCode(''); setReason(''); setActionError(''); }}>
                            <Lock className="w-3.5 h-3.5 text-indigo-600" />
                          </Button>
                        )}
                        {canEdit && sh.reservedAreaSqft > 0 && (
                          <Button variant="ghost" size="xs" title="Release area" onClick={() => { setActionSheet({ mode: 'release', sheet: sh }); setAreaDelta(sh.reservedAreaSqft); setRefCode(''); setReason(''); setActionError(''); }}>
                            <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                          </Button>
                        )}
                        {canEdit && sh.status !== 'archived' && sh.status !== 'consumed' && (
                          <Button
                            variant="ghost"
                            size="xs"
                            title={sh.status === 'held' ? 'Clear hold' : 'Place hold'}
                            onClick={() => {
                              holdSheet(sh.id, sh.status !== 'held', sh.status === 'held' ? 'Manual review cleared' : 'Placed on manual hold');
                              toast.info(sh.status === 'held' ? 'Hold cleared' : 'Sheet held', sh.sheetId);
                            }}
                          >
                            {sh.status === 'held' ? <PlayCircle className="w-3.5 h-3.5 text-emerald-600" /> : <PauseCircle className="w-3.5 h-3.5 text-amber-600" />}
                          </Button>
                        )}
                        {canEdit && sh.status !== 'consumed' && (
                          <Button
                            variant="ghost"
                            size="xs"
                            title={sh.status === 'archived' ? 'Restore' : 'Archive'}
                            onClick={() => {
                              const res = archiveSheet(sh.id, sh.status !== 'archived');
                              if (!res.ok) toast.error('Blocked', res.error);
                              else toast.success(sh.status === 'archived' ? 'Sheet restored' : 'Sheet archived');
                            }}
                          >
                            {sh.status === 'archived' ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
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

      {/* Receive Sheet Modal */}
      <Modal open={receiveOpen} onClose={() => setReceiveOpen(false)} title="Receive Tagged Glass Sheet" subtitle="Creates a traceable stock record with an initial receive movement entry.">
        <form onSubmit={handleReceive} className="space-y-3.5">
          {formError && <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-xs text-rose-700">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Sheet ID (optional, auto-generated)</Label>
              <Input value={sheetIdInput} onChange={(e) => setSheetIdInput(e.target.value)} placeholder="e.g. SHT-CHN-020" />
            </div>
            <div>
              <Label required>Branch / Yard</Label>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label required>Glass SKU</Label>
              <Select value={catalogueItemId} onChange={(e) => handleSkuChange(e.target.value)}>
                {catalogue.filter((c) => c.status === 'active').map((c) => (
                  <option key={c.id} value={c.id}>{c.sku} — {c.name} ({c.thicknessMm}mm)</option>
                ))}
              </Select>
            </div>
            <div>
              <Label required>Source Lot</Label>
              <Input value={sourceLot} onChange={(e) => setSourceLot(e.target.value)} />
            </div>
            <div>
              <Label>Rack / Location</Label>
              <Select value={location} onChange={(e) => setLocation(e.target.value)}>
                {settings.referenceDictionaries.locations.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
              </Select>
            </div>
            <div>
              <Label required>Width</Label>
              <Input type="number" min="1" step="0.1" value={width} onChange={(e) => setWidth(Number(e.target.value))} />
            </div>
            <div>
              <Label required>Height</Label>
              <Input type="number" min="1" step="0.1" value={height} onChange={(e) => setHeight(Number(e.target.value))} />
            </div>
            <div>
              <Label>Unit</Label>
              <Select value={unit} onChange={(e) => setUnit(e.target.value as UnitSystem)}>
                <option value="mm">mm</option>
                <option value="in">in</option>
                <option value="ft">ft</option>
              </Select>
            </div>
            <div>
              <Label>Condition</Label>
              <Select value={condition} onChange={(e) => setCondition(e.target.value as SheetCondition)}>
                {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
          </div>
          <div className="p-2.5 rounded-md bg-ice-50 dark:bg-charcoal-800 border border-ice-200 dark:border-charcoal-700 text-xs flex justify-between">
            <span>Calculated Sheet Area</span>
            <span className="font-mono font-bold text-ice-700 dark:text-ice-300 tabular-nums">{calculateAreaSqft(width, height, unit).toFixed(2)} sq.ft</span>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional intake observations..." />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setReceiveOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Receive Sheet</Button>
          </div>
        </form>
      </Modal>

      {/* Reserve / Release Modal */}
      <Modal
        open={!!actionSheet}
        onClose={() => setActionSheet(null)}
        title={actionSheet?.mode === 'reserve' ? `Reserve Area — ${actionSheet.sheet.sheetId}` : `Release Reserved Area — ${actionSheet?.sheet.sheetId}`}
        subtitle={`Available: ${actionSheet?.sheet.availableAreaSqft.toFixed(2)} sq.ft · Reserved: ${actionSheet?.sheet.reservedAreaSqft.toFixed(2)} sq.ft`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleActionSubmit} className="space-y-3">
          {actionError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{actionError}</div>}
          <div>
            <Label required>Area (sq.ft)</Label>
            <Input type="number" step="0.01" min="0.01" value={areaDelta} onChange={(e) => setAreaDelta(Number(e.target.value))} />
          </div>
          <div>
            <Label required>Reference Code (Order / Job)</Label>
            <Input value={refCode} onChange={(e) => setRefCode(e.target.value)} placeholder="e.g. ORD-2605" />
          </div>
          <div>
            <Label>Reason</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Brief allocation reason" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setActionSheet(null)}>Cancel</Button>
            <Button type="submit" variant="primary">{actionSheet?.mode === 'reserve' ? 'Confirm Reserve' : 'Confirm Release'}</Button>
          </div>
        </form>
      </Modal>

      {/* Detail Movement Drawer */}
      <SlideOver
        open={!!currentDetail}
        onClose={() => setDetailSheet(null)}
        title={currentDetail?.sheetId || ''}
        subtitle={`${currentDetail?.sku} · Lot ${currentDetail?.sourceLot}`}
      >
        {currentDetail && (
          <div className="space-y-4">
            <SheetPreview
              width={currentDetail.width}
              height={currentDetail.height}
              unit={currentDetail.unit}
              reservedRatio={currentDetail.initialAreaSqft > 0 ? currentDetail.reservedAreaSqft / currentDetail.initialAreaSqft : 0}
              label={currentDetail.location}
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-charcoal-500">Initial Area</div><div className="font-mono font-semibold mt-0.5">{currentDetail.initialAreaSqft.toFixed(2)} sq.ft</div></div>
              <div><div className="text-charcoal-500">Status</div><div className="mt-0.5"><StatusBadge status={currentDetail.status} /></div></div>
              <div><div className="text-charcoal-500">Available</div><div className="font-mono font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">{currentDetail.availableAreaSqft.toFixed(2)} sq.ft</div></div>
              <div><div className="text-charcoal-500">Reserved</div><div className="font-mono font-semibold text-indigo-700 dark:text-indigo-300 mt-0.5">{currentDetail.reservedAreaSqft.toFixed(2)} sq.ft</div></div>
              <div><div className="text-charcoal-500">Condition</div><div className="font-medium mt-0.5">{currentDetail.condition}</div></div>
              <div><div className="text-charcoal-500">Received Date</div><div className="font-medium mt-0.5">{formatDate(currentDetail.receivedDate)}</div></div>
            </div>

            <div>
              <h3 className="text-xs font-semibold mb-2">Stock Movement Ledger ({currentDetail.movements.length})</h3>
              <div className="space-y-2">
                {[...currentDetail.movements].reverse().map((mv) => (
                  <div key={mv.id} className="p-2.5 rounded-md border border-charcoal-200 dark:border-charcoal-700 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase text-[10px] tracking-wider text-ice-700 dark:text-ice-300">{mv.type.replace('_', ' ')}</span>
                      <span className="text-[10px] text-charcoal-400">{formatDateTime(mv.timestamp)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="font-mono text-[11px]">{mv.referenceCode}</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        Avail: {mv.areaSqftDelta >= 0 ? '+' : ''}{mv.areaSqftDelta} | Res: {mv.reservedSqftDelta >= 0 ? '+' : ''}{mv.reservedSqftDelta}
                      </span>
                    </div>
                    <div className="text-[11px] text-charcoal-500 mt-0.5">{mv.reason} — {mv.actorName}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
