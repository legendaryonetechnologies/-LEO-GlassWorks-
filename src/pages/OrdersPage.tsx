import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Eye,
  Trash2,
  ClipboardList,
  Lock,
  Printer,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { calculateOrderLine, calculateQuoteTotals, formatArea } from '@/lib/calculations';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/exporters';
import { formatDate, formatINR, generateId, todayISO } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { OrderLineItem, OrderQuote, OrderStatus, UnitSystem } from '@/types/domain';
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
import { BrandLogo } from '@/components/ui/BrandLogo';

interface DraftLine {
  id: string;
  pieceLabel: string;
  catalogueItemId: string;
  width: number;
  height: number;
  unit: UnitSystem;
  qty: number;
  finishLabel: string;
  ratePerSqft: number;
  labourCharge: number;
}

export function OrdersPage() {
  const {
    activeBranchId,
    activeRole,
    branches,
    customers,
    catalogue,
    sheets,
    orders,
    settings,
    createOrder,
    transitionOrderStatus,
    reserveStockForOrder,
  } = useAppStore();

  const canCreate = canAccess(activeRole, 'orders', 'create');
  const canEdit = canAccess(activeRole, 'orders', 'edit');
  const canApprove = canAccess(activeRole, 'orders', 'approve');
  const canExport = canAccess(activeRole, 'orders', 'export');
  const today = todayISO();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState<OrderQuote | null>(null);
  const [reserveModal, setReserveModal] = useState<OrderQuote | null>(null);
  const [selectedSheetId, setSelectedSheetId] = useState('');
  const [reserveArea, setReserveArea] = useState(0);

  // Order builder state
  const [branchId, setBranchId] = useState(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn');
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [orderDate, setOrderDate] = useState(today);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [discountPercent, setDiscountPercent] = useState(0);
  const [taxPercent, setTaxPercent] = useState(settings.defaultTaxPercent);
  const [extraCharges, setExtraCharges] = useState(0);
  const [depositAmount, setDepositAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    {
      id: generateId('dl'),
      pieceLabel: 'P-01',
      catalogueItemId: catalogue[0]?.id || '',
      width: 1200,
      height: 900,
      unit: settings.defaultUnit,
      qty: 2,
      finishLabel: 'Flat Polished',
      ratePerSqft: catalogue[0]?.pricePerSqft || 100,
      labourCharge: 500,
    },
  ]);

  const scoped = useMemo(() => filterByBranch(orders, activeBranchId), [orders, activeBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((o) => {
      if (statusFilter === 'overdue') {
        return o.dueDate < today && !['dispatched', 'cancelled', 'archived'].includes(o.status);
      }
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q && !(`${o.orderNumber} ${o.customerName} ${o.notes}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [scoped, search, statusFilter, today]);

  const computedItems: OrderLineItem[] = useMemo(() => {
    return lines.map((l) => {
      const cat = catalogue.find((c) => c.id === l.catalogueItemId);
      const calc = calculateOrderLine({
        width: Number(l.width),
        height: Number(l.height),
        unit: l.unit,
        qty: Number(l.qty),
        ratePerSqft: Number(l.ratePerSqft),
        labourCharge: Number(l.labourCharge),
      });
      return {
        id: l.id,
        pieceLabel: l.pieceLabel || 'Piece',
        catalogueItemId: l.catalogueItemId,
        sku: cat?.sku || 'CUSTOM',
        description: cat?.name || 'Custom Glass',
        width: Number(l.width),
        height: Number(l.height),
        unit: l.unit,
        qty: Number(l.qty),
        unitAreaSqft: calc.unitAreaSqft,
        totalAreaSqft: calc.totalAreaSqft,
        finishLabel: l.finishLabel,
        ratePerSqft: Number(l.ratePerSqft),
        labourCharge: Number(l.labourCharge),
        lineTotal: calc.lineTotal,
      };
    });
  }, [lines, catalogue]);

  const quoteTotals = useMemo(
    () =>
      calculateQuoteTotals({
        items: computedItems,
        discountPercent: Number(discountPercent),
        taxPercent: Number(taxPercent),
        extraCharges: Number(extraCharges),
      }),
    [computedItems, discountPercent, taxPercent, extraCharges]
  );

  const updateLine = (id: string, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...patch };
        if (patch.catalogueItemId) {
          const cat = catalogue.find((c) => c.id === patch.catalogueItemId);
          if (cat) {
            next.ratePerSqft = cat.pricePerSqft;
            next.finishLabel = cat.finish;
          }
        }
        return next;
      })
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) {
      setFormError('Select a valid customer.');
      return;
    }
    if (dueDate < orderDate) {
      setFormError('Due date cannot be earlier than order date.');
      return;
    }
    const res = createOrder({
      branchId,
      customerId: customer.id,
      customerName: customer.name,
      items: computedItems,
      totalAreaSqft: quoteTotals.totalAreaSqft,
      subtotal: quoteTotals.subtotal,
      discountPercent: Number(discountPercent),
      discountAmount: quoteTotals.discountAmount,
      taxPercent: Number(taxPercent),
      taxLabel: settings.defaultTaxLabel,
      taxAmount: quoteTotals.taxAmount,
      extraCharges: Number(extraCharges),
      grandTotal: quoteTotals.grandTotal,
      depositAmount: Number(depositAmount),
      dueDate,
      orderDate,
      status: 'quoted',
      reservedSheetIds: [],
      snapshotLocked: false,
      notes: notes.trim(),
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create quote.');
      return;
    }
    toast.success('Quote created', `${customer.name} · ${formatINR(quoteTotals.grandTotal)}`);
    setCreateOpen(false);
    setNotes('');
  };

  const handleReserveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveModal || !selectedSheetId) return;
    const res = reserveStockForOrder(reserveModal.id, selectedSheetId, Number(reserveArea));
    if (!res.ok) {
      toast.error('Reservation blocked', res.error);
      return;
    }
    toast.success('Stock reserved', `${reserveArea} sq.ft reserved for ${reserveModal.orderNumber}`);
    setReserveModal(null);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((o) => ({
      Order_Number: o.orderNumber,
      Customer: o.customerName,
      Order_Date: o.orderDate,
      Due_Date: o.dueDate,
      Total_Area_sqft: o.totalAreaSqft,
      Subtotal_INR: o.subtotal,
      Tax_INR: o.taxAmount,
      Grand_Total_INR: o.grandTotal,
      Deposit_INR: o.depositAmount,
      Status: o.status,
    }));
    if (type === 'csv') exportRowsToCSV('leo-glassworks-orders.csv', rows);
    else exportRowsToExcel('leo-glassworks-orders.xlsx', 'Orders', rows);
    toast.success(`Exported ${rows.length} order rows`);
  };

  const currentDetail = detailOrder ? orders.find((o) => o.id === detailOrder.id) || detailOrder : null;
  const availableSheetsForReserve = reserveModal
    ? sheets.filter((s) => s.branchId === reserveModal.branchId && s.availableAreaSqft > 0 && s.status !== 'held' && s.status !== 'archived')
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="03. Orders & Quote Builder"
        description="Commercial area arithmetic, multi-line quotes, tax snapshot preview and sheet stock reservation. No cutting plan or engineering guidance."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="secondary" onClick={() => handleExport('csv')}><Download className="w-3.5 h-3.5" /> CSV</Button>
                <Button variant="secondary" onClick={() => handleExport('xlsx')}><Download className="w-3.5 h-3.5" /> Excel</Button>
              </>
            )}
            {canCreate && (
              <Button variant="primary" onClick={() => { setBranchId(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn'); setCreateOpen(true); }}>
                <Plus className="w-3.5 h-3.5" /> New Quote / Order
              </Button>
            )}
          </>
        }
      />

      {/* Filters */}
      <Card className="p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order #, customer..." className="pl-8 py-1 text-xs" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto text-xs py-1">
          <option value="all">All Status</option>
          <option value="overdue">Overdue Only</option>
          <option value="draft">Draft</option>
          <option value="quoted">Quoted</option>
          <option value="approved">Approved</option>
          <option value="reserved">Reserved</option>
          <option value="in_production">In Production</option>
          <option value="qa_pending">QA Pending</option>
          <option value="ready_dispatch">Ready Dispatch</option>
          <option value="partially_dispatched">Partially Dispatched</option>
          <option value="dispatched">Dispatched</option>
          <option value="cancelled">Cancelled</option>
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={ClipboardList} title="No orders found" description="Create a new quote or adjust filters." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Order # / Customer</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Pieces</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Total Area</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Grand Total</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Due Date</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((o) => {
                  const isOverdue = o.dueDate < today && !['dispatched', 'cancelled', 'archived'].includes(o.status);
                  return (
                    <tr key={o.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">{o.orderNumber}</span>
                          {isOverdue && <StatusBadge status="overdue" />}
                        </div>
                        <div className="text-[11px] text-charcoal-500">{o.customerName}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium">{o.items.reduce((s, i) => s + i.qty, 0)} pc(s)</div>
                        <div className="text-[11px] text-charcoal-500 truncate max-w-[160px]">{o.items[0]?.sku}{o.items.length > 1 ? ` +${o.items.length - 1}` : ''}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">{formatArea(o.totalAreaSqft, settings.defaultAreaUnit)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">{formatINR(o.grandTotal)}</td>
                      <td className={`px-3 py-2.5 whitespace-nowrap ${isOverdue ? 'text-rose-600 font-semibold' : ''}`}>{formatDate(o.dueDate)}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={o.status} /></td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="xs" title="View / Print Quote" onClick={() => setDetailOrder(o)}><Eye className="w-3.5 h-3.5" /></Button>
                          {canApprove && ['draft', 'quoted'].includes(o.status) && (
                            <Button
                              variant="ghost"
                              size="xs"
                              title="Approve Quote"
                              onClick={() => {
                                transitionOrderStatus(o.id, 'approved', 'Quote approved');
                                toast.success('Order approved', o.orderNumber);
                              }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            </Button>
                          )}
                          {canEdit && ['approved', 'quoted', 'reserved'].includes(o.status) && (
                            <Button
                              variant="ghost"
                              size="xs"
                              title="Reserve Sheet Stock"
                              onClick={() => {
                                setReserveModal(o);
                                const first = sheets.find((s) => s.branchId === o.branchId && s.availableAreaSqft > 0 && s.status !== 'held' && s.status !== 'archived');
                                setSelectedSheetId(first?.id || '');
                                setReserveArea(first ? Math.min(first.availableAreaSqft, o.totalAreaSqft) : o.totalAreaSqft);
                              }}
                            >
                              <Lock className="w-3.5 h-3.5 text-indigo-600" />
                            </Button>
                          )}
                          {canApprove && ['draft', 'quoted'].includes(o.status) && (
                            <Button
                              variant="ghost"
                              size="xs"
                              title="Cancel Order"
                              onClick={() => {
                                transitionOrderStatus(o.id, 'cancelled', 'Cancelled by user');
                                toast.warning('Order cancelled', o.orderNumber);
                              }}
                            >
                              <XCircle className="w-3.5 h-3.5 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Quote Builder Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Commercial Quote / Order"
        subtitle="Enter piece dimensions to calculate commercial area and demo tax breakdown."
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {formError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="lg:col-span-2">
              <Label required>Customer</Label>
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {customers.filter((c) => c.status === 'active').map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.city})</option>
                ))}
              </Select>
            </div>
            <div>
              <Label required>Branch</Label>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.city}</option>)}
              </Select>
            </div>
            <div>
              <Label required>Due Date</Label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>

          {/* Line items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="mb-0">Piece Specifications (Width × Height × Qty)</Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      id: generateId('dl'),
                      pieceLabel: `P-0${prev.length + 1}`,
                      catalogueItemId: catalogue[0]?.id || '',
                      width: 900,
                      height: 600,
                      unit: settings.defaultUnit,
                      qty: 1,
                      finishLabel: 'Raw Edge',
                      ratePerSqft: catalogue[0]?.pricePerSqft || 100,
                      labourCharge: 250,
                    },
                  ])
                }
              >
                <Plus className="w-3 h-3" /> Add Piece Line
              </Button>
            </div>
            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={l.id} className="p-3 rounded-lg border border-charcoal-200 dark:border-charcoal-700 bg-charcoal-50/50 dark:bg-charcoal-800/40 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 items-end">
                  <div>
                    <Label>Label</Label>
                    <Input value={l.pieceLabel} onChange={(e) => updateLine(l.id, { pieceLabel: e.target.value })} className="text-xs py-1" />
                  </div>
                  <div className="col-span-2">
                    <Label>Glass SKU</Label>
                    <Select value={l.catalogueItemId} onChange={(e) => updateLine(l.id, { catalogueItemId: e.target.value })} className="text-xs py-1">
                      {catalogue.filter((c) => c.status === 'active').map((c) => (
                        <option key={c.id} value={c.id}>{c.sku} ({c.thicknessMm}mm)</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Width</Label>
                    <Input type="number" min="1" value={l.width} onChange={(e) => updateLine(l.id, { width: Number(e.target.value) })} className="text-xs py-1" />
                  </div>
                  <div>
                    <Label>Height</Label>
                    <Input type="number" min="1" value={l.height} onChange={(e) => updateLine(l.id, { height: Number(e.target.value) })} className="text-xs py-1" />
                  </div>
                  <div>
                    <Label>Unit / Qty</Label>
                    <div className="flex gap-1">
                      <Select value={l.unit} onChange={(e) => updateLine(l.id, { unit: e.target.value as UnitSystem })} className="text-xs py-1 px-1 w-14">
                        <option value="mm">mm</option>
                        <option value="in">in</option>
                        <option value="ft">ft</option>
                      </Select>
                      <Input type="number" min="1" value={l.qty} onChange={(e) => updateLine(l.id, { qty: Number(e.target.value) })} className="text-xs py-1 w-14" />
                    </div>
                  </div>
                  <div>
                    <Label>Rate / Labour</Label>
                    <div className="flex gap-1">
                      <Input type="number" min="0" value={l.ratePerSqft} onChange={(e) => updateLine(l.id, { ratePerSqft: Number(e.target.value) })} className="text-xs py-1" title="Rate per sq.ft" />
                      <Input type="number" min="0" value={l.labourCharge} onChange={(e) => updateLine(l.id, { labourCharge: Number(e.target.value) })} className="text-xs py-1" title="Labour charge INR" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <div className="text-right">
                      <div className="text-[10px] text-charcoal-500">{computedItems[idx]?.totalAreaSqft.toFixed(2)} sf</div>
                      <div className="text-xs font-mono font-semibold text-ice-700 dark:text-ice-300">{formatINR(computedItems[idx]?.lineTotal || 0)}</div>
                    </div>
                    {lines.length > 1 && (
                      <button type="button" onClick={() => setLines((p) => p.filter((x) => x.id !== l.id))} className="text-rose-500 hover:bg-rose-50 p-1 rounded cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totals & Tax */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-charcoal-200 dark:border-charcoal-700">
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>Discount %</Label>
                  <Input type="number" min="0" max="100" step="0.5" value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} />
                </div>
                <div>
                  <Label>{settings.defaultTaxLabel} %</Label>
                  <Input type="number" min="0" max="50" step="0.5" value={taxPercent} onChange={(e) => setTaxPercent(Number(e.target.value))} />
                </div>
                <div>
                  <Label>Extra Charges</Label>
                  <Input type="number" min="0" value={extraCharges} onChange={(e) => setExtraCharges(Number(e.target.value))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Order Date</Label>
                  <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
                </div>
                <div>
                  <Label>Deposit (INR)</Label>
                  <Input type="number" min="0" value={depositAmount} onChange={(e) => setDepositAmount(Number(e.target.value))} />
                </div>
              </div>
              <div>
                <Label>Order Notes</Label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Commercial reference notes..." />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-ice-50 dark:bg-charcoal-800/70 border border-ice-200 dark:border-charcoal-700 text-xs space-y-1.5 h-fit">
              <div className="font-semibold text-charcoal-900 dark:text-white mb-2">Quote Calculation Preview</div>
              <div className="flex justify-between"><span>Total Commercial Area</span><span className="font-mono font-semibold">{quoteTotals.totalAreaSqft.toFixed(2)} sq.ft</span></div>
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatINR(quoteTotals.subtotal, true)}</span></div>
              <div className="flex justify-between"><span>Discount ({discountPercent}%)</span><span className="font-mono">-{formatINR(quoteTotals.discountAmount, true)}</span></div>
              <div className="flex justify-between"><span>Extra Charges</span><span className="font-mono">{formatINR(extraCharges, true)}</span></div>
              <div className="flex justify-between"><span>{settings.defaultTaxLabel} ({taxPercent}%)</span><span className="font-mono">{formatINR(quoteTotals.taxAmount, true)}</span></div>
              <div className="flex justify-between pt-2 border-t border-ice-200 dark:border-charcoal-700 text-sm font-bold text-charcoal-900 dark:text-white">
                <span>Grand Total (Demo)</span>
                <span className="font-mono text-ice-700 dark:text-ice-300">{formatINR(quoteTotals.grandTotal, true)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Commercial Quote</Button>
          </div>
        </form>
      </Modal>

      {/* Reserve Stock Modal */}
      <Modal
        open={!!reserveModal}
        onClose={() => setReserveModal(null)}
        title={`Reserve Stock for ${reserveModal?.orderNumber || ''}`}
        subtitle={`Order area: ${reserveModal?.totalAreaSqft.toFixed(2)} sq.ft · ${reserveModal?.customerName}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReserveSubmit} className="space-y-3">
          <div>
            <Label required>Select Available Sheet</Label>
            <Select
              value={selectedSheetId}
              onChange={(e) => {
                setSelectedSheetId(e.target.value);
                const sh = availableSheetsForReserve.find((s) => s.id === e.target.value);
                if (sh && reserveModal) setReserveArea(Math.min(sh.availableAreaSqft, reserveModal.totalAreaSqft));
              }}
            >
              {availableSheetsForReserve.length === 0 && <option value="">No available sheets in this branch</option>}
              {availableSheetsForReserve.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sheetId} ({s.sku}) — {s.availableAreaSqft.toFixed(2)} sq.ft avail
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label required>Reserve Area (sq.ft)</Label>
            <Input type="number" step="0.01" min="0.01" value={reserveArea} onChange={(e) => setReserveArea(Number(e.target.value))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setReserveModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!selectedSheetId}>Reserve Area</Button>
          </div>
        </form>
      </Modal>

      {/* Order Detail & Print Preview Drawer */}
      <SlideOver
        open={!!currentDetail}
        onClose={() => setDetailOrder(null)}
        title={currentDetail?.orderNumber || ''}
        subtitle={currentDetail?.customerName}
        width="max-w-2xl"
      >
        {currentDetail && (
          <div className="space-y-4 print-surface">
            <div className="flex items-center justify-between border-b border-charcoal-200 dark:border-charcoal-800 pb-3">
              <BrandLogo showTagline />
              <div className="text-right">
                <div className="font-mono text-sm font-bold">{currentDetail.orderNumber}</div>
                <div className="text-[11px] text-charcoal-500">Demo Quote / Order Document</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div><div className="text-charcoal-500">Status</div><div className="mt-0.5"><StatusBadge status={currentDetail.status} /></div></div>
              <div><div className="text-charcoal-500">Order Date</div><div className="font-medium mt-0.5">{formatDate(currentDetail.orderDate)}</div></div>
              <div><div className="text-charcoal-500">Due Date</div><div className="font-medium mt-0.5">{formatDate(currentDetail.dueDate)}</div></div>
              <div><div className="text-charcoal-500">Total Area</div><div className="font-mono font-semibold mt-0.5">{currentDetail.totalAreaSqft.toFixed(2)} sq.ft</div></div>
            </div>

            <div className="border border-charcoal-200 dark:border-charcoal-700 rounded-md overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-charcoal-50 dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300">
                  <tr>
                    <th className="px-2.5 py-2 text-left">Piece / SKU</th>
                    <th className="px-2.5 py-2 text-left">Dimensions</th>
                    <th className="px-2.5 py-2 text-right">Qty</th>
                    <th className="px-2.5 py-2 text-right">Area (sf)</th>
                    <th className="px-2.5 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                  {currentDetail.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2.5 py-2">
                        <div className="font-medium">{item.pieceLabel}</div>
                        <div className="text-[11px] text-charcoal-500">{item.sku} · {item.finishLabel}</div>
                      </td>
                      <td className="px-2.5 py-2 font-mono">{item.width} × {item.height} {item.unit}</td>
                      <td className="px-2.5 py-2 text-right font-mono">{item.qty}</td>
                      <td className="px-2.5 py-2 text-right font-mono">{item.totalAreaSqft.toFixed(2)}</td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold">{formatINR(item.lineTotal, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-md bg-charcoal-50 dark:bg-charcoal-800/60 text-xs space-y-1 ml-auto max-w-xs">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatINR(currentDetail.subtotal, true)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span className="font-mono">-{formatINR(currentDetail.discountAmount, true)}</span></div>
              <div className="flex justify-between"><span>Extra Charges</span><span className="font-mono">{formatINR(currentDetail.extraCharges, true)}</span></div>
              <div className="flex justify-between"><span>{currentDetail.taxLabel} ({currentDetail.taxPercent}%)</span><span className="font-mono">{formatINR(currentDetail.taxAmount, true)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-charcoal-200 dark:border-charcoal-700">
                <span>Grand Total</span>
                <span className="font-mono text-ice-700 dark:text-ice-300">{formatINR(currentDetail.grandTotal, true)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-charcoal-500 pt-1">
                <span>Deposit Recorded</span>
                <span className="font-mono">{formatINR(currentDetail.depositAmount, true)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-charcoal-200 dark:border-charcoal-800 no-print">
              <div className="text-[10px] text-charcoal-400">
                {currentDetail.snapshotLocked ? 'Snapshot locked · ' : ''}Demo document — not a statutory invoice.
              </div>
              <div className="flex gap-2">
                {canApprove && ['draft', 'quoted'].includes(currentDetail.status) && (
                  <Button variant="primary" onClick={() => { transitionOrderStatus(currentDetail.id, 'approved'); toast.success('Quote approved'); }}>
                    Approve Quote
                  </Button>
                )}
                <Button variant="secondary" onClick={() => window.print()}>
                  <Printer className="w-3.5 h-3.5" /> Print Quote
                </Button>
              </div>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
