import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Eye,
  CreditCard,
  Printer,
  Ban,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/exporters';
import { formatDate, formatINR, round2, todayISO } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { PaymentEntry, SalesInvoiceRecord } from '@/types/domain';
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
} from '@/components/ui/Primitives';
import { BrandLogo } from '@/components/ui/BrandLogo';

export function ReportsPage() {
  const {
    activeBranchId,
    activeRole,
    branches,
    orders,
    invoices,
    settings,
    createInvoice,
    recordPayment,
    voidInvoice,
  } = useAppStore();

  const canCreate = canAccess(activeRole, 'reports', 'create');
  const canEdit = canAccess(activeRole, 'reports', 'edit');
  const canExport = canAccess(activeRole, 'reports', 'export');

  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [detailInv, setDetailInv] = useState<SalesInvoiceRecord | null>(null);
  const [payInv, setPayInv] = useState<SalesInvoiceRecord | null>(null);

  // Create invoice form
  const [orderId, setOrderId] = useState('');
  const [materialCost, setMaterialCost] = useState(2500);
  const [jobExpense, setJobExpense] = useState(450);
  const [initialDeposit, setInitialDeposit] = useState(0);
  const [vehicleLabel, setVehicleLabel] = useState('TN-01-DEMO-4410');
  const [driverAlias, setDriverAlias] = useState('Murugan (Demo)');
  const [formError, setFormError] = useState('');

  // Payment form
  const [payAmount, setPayAmount] = useState(0);
  const [payMode, setPayMode] = useState<PaymentEntry['mode']>('Bank Transfer (Demo)');
  const [payRef, setPayRef] = useState('NEFT-DEMO-');
  const [payError, setPayError] = useState('');

  const scoped = useMemo(() => filterByBranch(invoices, activeBranchId), [invoices, activeBranchId]);

  const periods = useMemo(() => Array.from(new Set(scoped.map((i) => i.period))).sort().reverse(), [scoped]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((i) => {
      if (i.archived) return false;
      if (periodFilter !== 'all' && i.period !== periodFilter) return false;
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (q && !(`${i.invoiceNumber} ${i.dispatchNumber} ${i.orderNumber} ${i.customerName}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [scoped, search, periodFilter, statusFilter]);

  const totals = useMemo(() => {
    const valid = filtered.filter((i) => i.status !== 'void');
    const revenue = valid.reduce((s, i) => s + i.invoiceSubtotal, 0);
    const totalWithTax = valid.reduce((s, i) => s + i.invoiceTotal, 0);
    const paid = valid.reduce((s, i) => s + i.paidAmount, 0);
    const balance = valid.reduce((s, i) => s + i.balanceAmount, 0);
    const cost = valid.reduce((s, i) => s + i.materialCost + i.jobExpense, 0);
    const margin = valid.reduce((s, i) => s + i.estimatedMargin, 0);
    return { revenue, totalWithTax, paid, balance, cost, margin };
  }, [filtered]);

  const chartData = useMemo(() => {
    return filtered
      .filter((i) => i.status !== 'void')
      .slice(0, 8)
      .map((i) => ({
        name: i.invoiceNumber,
        Revenue: Math.round(i.invoiceSubtotal),
        Cost: Math.round(i.materialCost + i.jobExpense),
        Margin: Math.round(i.estimatedMargin),
      }));
  }, [filtered]);

  const eligibleOrders = orders.filter(
    (o) => (activeBranchId === 'all' || o.branchId === activeBranchId) && !['cancelled', 'archived', 'draft'].includes(o.status)
  );

  const handleOrderSelect = (id: string) => {
    setOrderId(id);
    const ord = orders.find((o) => o.id === id);
    if (ord) {
      setMaterialCost(Math.round(ord.subtotal * 0.62));
      setJobExpense(Math.round(ord.subtotal * 0.08));
      setInitialDeposit(ord.depositAmount);
    }
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const ord = orders.find((o) => o.id === orderId);
    if (!ord) {
      setFormError('Select an order to dispatch & invoice.');
      return;
    }
    const res = createInvoice({
      branchId: ord.branchId,
      orderId: ord.id,
      orderNumber: ord.orderNumber,
      customerId: ord.customerId,
      customerName: ord.customerName,
      period: todayISO().slice(0, 7),
      issueDate: todayISO(),
      deliveredItems: ord.items.map((it) => ({
        pieceLabel: it.pieceLabel,
        sku: it.sku,
        qty: it.qty,
        areaSqft: it.totalAreaSqft,
        ratePerSqft: it.ratePerSqft,
        amount: round2(it.totalAreaSqft * it.ratePerSqft),
      })),
      deliveredAreaSqft: ord.totalAreaSqft,
      invoiceSubtotal: ord.subtotal,
      taxPercent: ord.taxPercent,
      taxLabel: ord.taxLabel,
      taxAmount: ord.taxAmount,
      invoiceTotal: ord.grandTotal,
      materialCost: Number(materialCost),
      jobExpense: Number(jobExpense),
      status: 'posted',
      vehicleLabel,
      driverAlias,
      notes: 'Dispatched from LEO GlassWorks demo workspace.',
      initialDeposit: Number(initialDeposit),
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create invoice.');
      return;
    }
    toast.success('Demo invoice & dispatch posted', `Linked to ${ord.orderNumber}`);
    setCreateOpen(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInv) return;
    setPayError('');
    const res = recordPayment(payInv.id, {
      date: todayISO(),
      amount: Number(payAmount),
      mode: payMode,
      reference: payRef.trim() || 'DEMO-PAY',
      note: 'Recorded locally in demo.',
    });
    if (!res.ok) {
      setPayError(res.error || 'Payment failed.');
      return;
    }
    toast.success('Payment recorded', `${formatINR(payAmount, true)} applied to ${payInv.invoiceNumber}`);
    setPayInv(null);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((i) => ({
      Invoice_Number: i.invoiceNumber,
      Dispatch_Number: i.dispatchNumber,
      Order_Number: i.orderNumber,
      Customer: i.customerName,
      Period: i.period,
      Delivered_Area_sqft: i.deliveredAreaSqft,
      Subtotal_INR: i.invoiceSubtotal,
      Tax_INR: i.taxAmount,
      Invoice_Total_INR: i.invoiceTotal,
      Paid_INR: i.paidAmount,
      Balance_INR: i.balanceAmount,
      Material_Cost_INR: i.materialCost,
      Job_Expense_INR: i.jobExpense,
      Estimated_Margin_INR: i.estimatedMargin,
      Status: i.status,
    }));
    if (type === 'csv') exportRowsToCSV('leo-glassworks-sales-report.csv', rows);
    else exportRowsToExcel('leo-glassworks-sales-report.xlsx', 'SalesAndCost', rows);
    toast.success(`Exported ${rows.length} report rows`);
  };

  const currentDetail = detailInv ? invoices.find((i) => i.id === detailInv.id) || detailInv : null;
  const invBranch = currentDetail ? branches.find((b) => b.id === currentDetail.branchId) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title="06. Sales, Dispatch & Cost Reports"
        description="Partial shipments, demo GST-style invoicing, payments and order profitability estimates from stored records."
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
                  if (eligibleOrders[0]) handleOrderSelect(eligibleOrders[0].id);
                  setFormError('');
                  setCreateOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Post Dispatch / Invoice
              </Button>
            )}
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Revenue (Ex-Tax)</div>
          <div className="text-lg font-semibold font-mono tabular-nums mt-0.5">{formatINR(totals.revenue)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Collected Payments</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">{formatINR(totals.paid)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Outstanding Balance</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">{formatINR(totals.balance)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-charcoal-500">Estimated Margin</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-ice-700 dark:text-ice-300 mt-0.5">
            {formatINR(totals.margin)}
            <span className="text-[11px] font-normal text-charcoal-500 ml-1">
              ({totals.revenue > 0 ? ((totals.margin / totals.revenue) * 100).toFixed(1) : '0.0'}%)
            </span>
          </div>
        </Card>
      </div>

      {/* Profitability Chart */}
      {chartData.length > 0 && (
        <Card className="p-4">
          <div className="text-xs font-semibold text-charcoal-900 dark:text-white mb-2">
            Invoice Revenue vs Cost & Estimated Margin (INR)
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.35} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} formatter={(v: number) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Revenue" fill="#0284C7" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Cost" fill="#64748B" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Margin" fill="#10B981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Filters */}
      <Card className="p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice #, dispatch #, customer..." className="pl-8 py-1 text-xs" />
        </div>
        <Select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)} className="w-auto text-xs py-1">
          <option value="all">All Periods</option>
          {periods.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto text-xs py-1">
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="posted">Posted</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
          <option value="void">Void</option>
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={BarChart3} title="No invoices match filter" description="Post a dispatch invoice or clear filters." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Invoice / Dispatch</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Customer / Order</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Total (Incl. Tax)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Paid / Balance</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Cost (Mat+Exp)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Est. Margin</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((i) => (
                  <tr key={i.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-semibold text-ice-700 dark:text-ice-300">{i.invoiceNumber}</div>
                      <div className="text-[11px] text-charcoal-500">{i.dispatchNumber} · {i.period}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{i.customerName}</div>
                      <div className="text-[11px] text-charcoal-500">{i.orderNumber} · {i.deliveredAreaSqft} sf</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">{formatINR(i.invoiceTotal, true)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="text-emerald-700 dark:text-emerald-300">{formatINR(i.paidAmount)}</div>
                      {i.balanceAmount > 0 && <div className="text-[10px] text-amber-700 dark:text-amber-300">Due: {formatINR(i.balanceAmount)}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">{formatINR(i.materialCost + i.jobExpense)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-ice-700 dark:text-ice-300 whitespace-nowrap">{formatINR(i.estimatedMargin)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={i.status} /></td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="xs" title="View / Print Demo Invoice" onClick={() => setDetailInv(i)}><Eye className="w-3.5 h-3.5" /></Button>
                        {canEdit && i.balanceAmount > 0 && i.status !== 'void' && (
                          <Button
                            variant="ghost"
                            size="xs"
                            title="Record Payment"
                            onClick={() => {
                              setPayInv(i);
                              setPayAmount(i.balanceAmount);
                              setPayRef(`DEMO-${Math.floor(Math.random() * 900 + 100)}`);
                              setPayError('');
                            }}
                          >
                            <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                          </Button>
                        )}
                        {canEdit && i.status !== 'void' && (
                          <Button
                            variant="ghost"
                            size="xs"
                            title="Void Invoice"
                            onClick={() => {
                              voidInvoice(i.id, 'Manual reversal in demo');
                              toast.warning('Invoice voided', i.invoiceNumber);
                            }}
                          >
                            <Ban className="w-3.5 h-3.5 text-rose-500" />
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

      {/* Create Invoice / Dispatch Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Post Dispatch & Demo Invoice" subtitle="Links an order to a delivery record, demo tax invoice and profitability estimate." maxWidth="max-w-lg">
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          {formError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{formError}</div>}
          <div>
            <Label required>Order to Dispatch</Label>
            <Select value={orderId} onChange={(e) => handleOrderSelect(e.target.value)}>
              {eligibleOrders.map((o) => <option key={o.id} value={o.id}>{o.orderNumber} — {o.customerName} ({formatINR(o.grandTotal)})</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Material Cost (INR)</Label><Input type="number" min="0" value={materialCost} onChange={(e) => setMaterialCost(Number(e.target.value))} /></div>
            <div><Label>Job Expense (INR)</Label><Input type="number" min="0" value={jobExpense} onChange={(e) => setJobExpense(Number(e.target.value))} /></div>
            <div><Label>Apply Deposit (INR)</Label><Input type="number" min="0" value={initialDeposit} onChange={(e) => setInitialDeposit(Number(e.target.value))} /></div>
            <div><Label>Vehicle Label (Demo)</Label><Input value={vehicleLabel} onChange={(e) => setVehicleLabel(e.target.value)} /></div>
          </div>
          <div><Label>Driver Alias</Label><Input value={driverAlias} onChange={(e) => setDriverAlias(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Post Demo Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={!!payInv} onClose={() => setPayInv(null)} title={`Record Local Payment — ${payInv?.invoiceNumber}`} subtitle={`Balance due: ${formatINR(payInv?.balanceAmount || 0, true)}`} maxWidth="max-w-md">
        <form onSubmit={handlePaymentSubmit} className="space-y-3">
          {payError && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{payError}</div>}
          <div><Label required>Payment Amount (INR)</Label><Input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} /></div>
          <div>
            <Label>Mode (Simulated)</Label>
            <Select value={payMode} onChange={(e) => setPayMode(e.target.value as PaymentEntry['mode'])}>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Cheque (Demo)">Cheque (Demo)</option>
              <option value="Cash (Demo)">Cash (Demo)</option>
            </Select>
          </div>
          <div><Label>Reference</Label><Input value={payRef} onChange={(e) => setPayRef(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayInv(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Printable Invoice Detail Drawer */}
      <SlideOver open={!!currentDetail} onClose={() => setDetailInv(null)} title={currentDetail?.invoiceNumber || ''} subtitle={`Dispatch ${currentDetail?.dispatchNumber} · ${currentDetail?.customerName}`} width="max-w-2xl">
        {currentDetail && (
          <div className="space-y-4 print-surface">
            <div className="flex items-start justify-between border-b border-charcoal-200 dark:border-charcoal-800 pb-3">
              <div>
                <BrandLogo showTagline />
                <div className="text-[10px] text-charcoal-500 mt-1.5">{invBranch?.address}</div>
                <div className="text-[10px] font-mono text-charcoal-500">GSTIN: {settings.gstinDemo}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase font-bold tracking-wider text-amber-600">Demo Invoice</div>
                <div className="font-mono text-sm font-bold">{currentDetail.invoiceNumber}</div>
                <div className="text-[11px] text-charcoal-500">Date: {formatDate(currentDetail.issueDate)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div><div className="text-charcoal-500">Customer</div><div className="font-semibold mt-0.5">{currentDetail.customerName}</div></div>
              <div><div className="text-charcoal-500">Order Ref</div><div className="font-mono mt-0.5">{currentDetail.orderNumber}</div></div>
              <div><div className="text-charcoal-500">Vehicle / Driver</div><div className="mt-0.5">{currentDetail.vehicleLabel} · {currentDetail.driverAlias}</div></div>
            </div>

            <div className="border border-charcoal-200 dark:border-charcoal-700 rounded-md overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-charcoal-50 dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300">
                  <tr>
                    <th className="px-2.5 py-2 text-left">Item / SKU</th>
                    <th className="px-2.5 py-2 text-right">Qty</th>
                    <th className="px-2.5 py-2 text-right">Area (sf)</th>
                    <th className="px-2.5 py-2 text-right">Rate</th>
                    <th className="px-2.5 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                  {currentDetail.deliveredItems.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-2.5 py-2">{it.pieceLabel} <span className="text-charcoal-500 font-mono text-[10px]">({it.sku})</span></td>
                      <td className="px-2.5 py-2 text-right font-mono">{it.qty}</td>
                      <td className="px-2.5 py-2 text-right font-mono">{it.areaSqft.toFixed(2)}</td>
                      <td className="px-2.5 py-2 text-right font-mono">{formatINR(it.ratePerSqft)}</td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold">{formatINR(it.amount, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-md bg-charcoal-50 dark:bg-charcoal-800/60 text-xs space-y-1 ml-auto max-w-xs">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatINR(currentDetail.invoiceSubtotal, true)}</span></div>
              <div className="flex justify-between"><span>{currentDetail.taxLabel} ({currentDetail.taxPercent}%)</span><span className="font-mono">{formatINR(currentDetail.taxAmount, true)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-charcoal-200 dark:border-charcoal-700">
                <span>Invoice Total</span><span className="font-mono">{formatINR(currentDetail.invoiceTotal, true)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-300"><span>Paid</span><span className="font-mono">{formatINR(currentDetail.paidAmount, true)}</span></div>
              <div className="flex justify-between font-semibold text-amber-700 dark:text-amber-300"><span>Balance Due</span><span className="font-mono">{formatINR(currentDetail.balanceAmount, true)}</span></div>
            </div>

            <div className="text-[10px] text-charcoal-400 border-t border-charcoal-200 dark:border-charcoal-800 pt-2">
              {settings.invoiceFooterNote}
            </div>

            <div className="flex justify-end no-print">
              <Button variant="primary" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print Demo Invoice</Button>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
