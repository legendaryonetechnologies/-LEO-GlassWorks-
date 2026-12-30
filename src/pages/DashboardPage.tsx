import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Lock,
  Clock,
  Trash2,
  ShieldCheck,
  TrendingUp,
  ArrowRight,
  AlertTriangle,
  Plus,
  Scissors,
  ClipboardList,
  ReceiptText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { formatArea, calculateWastePercent } from '@/lib/calculations';
import { formatDate, formatINR, todayISO } from '@/lib/utils';
import { Card, Button, StatusBadge, PageHeader } from '@/components/ui/Primitives';

const PIE_COLORS = ['#0284C7', '#0EA5E9', '#38BDF8', '#6366F1', '#F59E0B', '#10B981', '#64748B'];

export function DashboardPage() {
  const navigate = useNavigate();
  const { activeBranchId, branches, sheets, orders, jobs, inspections, invoices, auditLog, settings } = useAppStore();
  const areaUnit = settings.defaultAreaUnit;
  const today = todayISO();

  const sSheets = useMemo(() => filterByBranch(sheets, activeBranchId).filter((s) => s.status !== 'archived'), [sheets, activeBranchId]);
  const sOrders = useMemo(() => filterByBranch(orders, activeBranchId).filter((o) => o.status !== 'archived' && o.status !== 'cancelled'), [orders, activeBranchId]);
  const sJobs = useMemo(() => filterByBranch(jobs, activeBranchId).filter((j) => j.stage !== 'archived' && j.stage !== 'cancelled'), [jobs, activeBranchId]);
  const sInspections = useMemo(() => filterByBranch(inspections, activeBranchId).filter((q) => !q.archived), [inspections, activeBranchId]);
  const sInvoices = useMemo(() => filterByBranch(invoices, activeBranchId).filter((i) => !i.archived && i.status !== 'void'), [invoices, activeBranchId]);
  const sAudit = useMemo(() => filterByBranch(auditLog, activeBranchId).slice(0, 7), [auditLog, activeBranchId]);

  const metrics = useMemo(() => {
    const availableSqft = sSheets.reduce((sum, s) => sum + s.availableAreaSqft, 0);
    const reservedSqft = sSheets.reduce((sum, s) => sum + s.reservedAreaSqft, 0);
    const dueOrders = sOrders.filter((o) => !['dispatched'].includes(o.status));
    const overdueOrders = dueOrders.filter((o) => o.dueDate < today);
    const totalUsedSqft = sJobs.reduce((sum, j) => sum + j.usedAreaSqft, 0);
    const totalWasteSqft = sJobs.reduce((sum, j) => sum + j.wasteAreaSqft, 0);
    const wastePct = calculateWastePercent(totalUsedSqft, totalWasteSqft);
    const acceptedPieces = sInspections.reduce((sum, q) => sum + q.acceptedQty, 0);
    const totalInspected = sInspections.reduce((sum, q) => sum + q.totalInspected, 0);
    const totalMargin = sInvoices.reduce((sum, i) => sum + i.estimatedMargin, 0);
    const totalRevenueExTax = sInvoices.reduce((sum, i) => sum + i.invoiceSubtotal, 0);
    const marginPct = totalRevenueExTax > 0 ? (totalMargin / totalRevenueExTax) * 100 : 0;
    const heldSheets = sSheets.filter((s) => s.status === 'held');
    const reworkQA = sInspections.filter((q) => ['rework', 'hold', 'pending'].includes(q.disposition));
    return {
      availableSqft,
      reservedSqft,
      dueOrders,
      overdueOrders,
      totalUsedSqft,
      totalWasteSqft,
      wastePct,
      acceptedPieces,
      totalInspected,
      totalMargin,
      totalRevenueExTax,
      marginPct,
      heldSheets,
      reworkQA,
    };
  }, [sSheets, sOrders, sJobs, sInspections, sInvoices, today]);

  // Stock by SKU chart
  const stockBySkuData = useMemo(() => {
    const map = new Map<string, { sku: string; available: number; reserved: number }>();
    for (const sh of sSheets) {
      if (sh.status === 'consumed') continue;
      const entry = map.get(sh.sku) || { sku: sh.sku.replace('GLS-', ''), available: 0, reserved: 0 };
      entry.available = Math.round((entry.available + sh.availableAreaSqft) * 10) / 10;
      entry.reserved = Math.round((entry.reserved + sh.reservedAreaSqft) * 10) / 10;
      map.set(sh.sku, entry);
    }
    return Array.from(map.values()).slice(0, 7);
  }, [sSheets]);

  // Order status breakdown chart
  const orderStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of sOrders) {
      counts.set(o.status, (counts.get(o.status) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, value]) => ({
      name: status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value,
    }));
  }, [sOrders]);

  // Job output vs waste chart
  const jobOutputData = useMemo(() => {
    return sJobs
      .filter((j) => j.usedAreaSqft > 0 || j.wasteAreaSqft > 0)
      .slice(0, 6)
      .map((j) => ({
        job: j.jobNumber.replace('JOB-', '#'),
        used: Number(j.usedAreaSqft.toFixed(1)),
        remnant: Number(j.remnantAreaSqft.toFixed(1)),
        waste: Number(j.wasteAreaSqft.toFixed(1)),
      }));
  }, [sJobs]);

  const activeBranchLabel =
    activeBranchId === 'all'
      ? `All ${branches.length} Branches`
      : branches.find((b) => b.id === activeBranchId)?.name || activeBranchId;

  const kpis = [
    {
      label: 'Sheet Stock Available',
      value: formatArea(metrics.availableSqft, areaUnit),
      sub: `${sSheets.filter((s) => s.status === 'available' || s.status === 'partially_reserved').length} active sheets / offcuts`,
      icon: Boxes,
      tone: 'text-ice-600 dark:text-ice-400 bg-ice-50 dark:bg-ice-900/40',
      to: '/inventory',
    },
    {
      label: 'Area Reserved',
      value: formatArea(metrics.reservedSqft, areaUnit),
      sub: `${sSheets.filter((s) => s.reservedAreaSqft > 0).length} sheet(s) committed`,
      icon: Lock,
      tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
      to: '/inventory',
    },
    {
      label: 'Cut Orders Due',
      value: String(metrics.dueOrders.length),
      sub:
        metrics.overdueOrders.length > 0
          ? `${metrics.overdueOrders.length} overdue past due date`
          : 'No overdue orders',
      icon: Clock,
      tone:
        metrics.overdueOrders.length > 0
          ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60'
          : 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60',
      to: '/orders',
    },
    {
      label: 'Recorded Waste',
      value: formatArea(metrics.totalWasteSqft, areaUnit),
      sub: `${metrics.wastePct.toFixed(1)}% of (${metrics.totalUsedSqft.toFixed(0)} used + ${metrics.totalWasteSqft.toFixed(0)} waste)`,
      icon: Trash2,
      tone:
        metrics.wastePct > settings.wasteWarningPercent
          ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60'
          : 'text-charcoal-600 dark:text-charcoal-300 bg-charcoal-100 dark:bg-charcoal-800',
      to: '/production',
    },
    {
      label: 'Accepted Pieces',
      value: `${metrics.acceptedPieces}`,
      sub: `of ${metrics.totalInspected} inspected pieces`,
      icon: ShieldCheck,
      tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
      to: '/quality',
    },
    {
      label: 'Estimated Job Margins',
      value: formatINR(metrics.totalMargin),
      sub: `${metrics.marginPct.toFixed(1)}% on ${formatINR(metrics.totalRevenueExTax)} ex-tax`,
      icon: TrendingUp,
      tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
      to: '/reports',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Dashboard"
        description={`Live local metrics for ${activeBranchLabel}. Synthetic demo records stored in browser persistence.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/inventory')}>
              <Plus className="w-3.5 h-3.5" /> Receive Sheet
            </Button>
            <Button variant="primary" onClick={() => navigate('/orders')}>
              <ClipboardList className="w-3.5 h-3.5" /> New Quote / Order
            </Button>
          </>
        }
      />

      {/* End-to-End Workflow Strip */}
      <Card className="p-3 bg-gradient-to-r from-charcoal-900 via-charcoal-800 to-ice-900 text-white border-charcoal-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-semibold text-ice-200 uppercase tracking-wider text-[10px]">
              Core Operational Sequence
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-charcoal-100">
              <button onClick={() => navigate('/inventory')} className="hover:text-ice-300 underline-offset-2 hover:underline cursor-pointer">1. Receive Sheet</button>
              <ArrowRight className="w-3 h-3 text-ice-400" />
              <button onClick={() => navigate('/orders')} className="hover:text-ice-300 underline-offset-2 hover:underline cursor-pointer">2. Order & Reserve</button>
              <ArrowRight className="w-3 h-3 text-ice-400" />
              <button onClick={() => navigate('/production')} className="hover:text-ice-300 underline-offset-2 hover:underline cursor-pointer">3. Log Job & Remnants</button>
              <ArrowRight className="w-3 h-3 text-ice-400" />
              <button onClick={() => navigate('/quality')} className="hover:text-ice-300 underline-offset-2 hover:underline cursor-pointer">4. Inspect & Pack</button>
              <ArrowRight className="w-3 h-3 text-ice-400" />
              <button onClick={() => navigate('/reports')} className="hover:text-ice-300 underline-offset-2 hover:underline cursor-pointer">5. Dispatch & Invoice</button>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => navigate('/assistant')}
              className="text-[11px] px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-ice-100 transition-colors cursor-pointer"
            >
              Ask Local Assistant →
            </button>
          </div>
        </div>
      </Card>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card
              key={kpi.label}
              onClick={() => navigate(kpi.to)}
              className="p-3.5 hover:border-ice-300 dark:hover:border-ice-700 transition-colors cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-medium text-charcoal-500 dark:text-charcoal-400 leading-tight">
                  {kpi.label}
                </span>
                <div className={`p-1.5 rounded-md shrink-0 ${kpi.tone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2.5">
                <div className="text-xl font-semibold tracking-tight text-charcoal-900 dark:text-white tabular-nums">
                  {kpi.value}
                </div>
                <div className="text-[10px] text-charcoal-500 dark:text-charcoal-400 mt-0.5 leading-snug">
                  {kpi.sub}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-xs font-semibold text-charcoal-900 dark:text-white">
                Sheet Stock & Reservations by SKU (sq.ft)
              </h2>
              <p className="text-[11px] text-charcoal-500">Available vs committed sheet area across active racks</p>
            </div>
            <Button variant="ghost" size="xs" onClick={() => navigate('/inventory')}>View Yard</Button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockBySkuData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.35} />
                <XAxis dataKey="sku" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="available" name="Available (sq.ft)" fill="#0284C7" radius={[3, 3, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved (sq.ft)" fill="#6366F1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-xs font-semibold text-charcoal-900 dark:text-white">Order Pipeline Status</h2>
              <p className="text-[11px] text-charcoal-500">{sOrders.length} active orders</p>
            </div>
            <Button variant="ghost" size="xs" onClick={() => navigate('/orders')}>Orders</Button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={orderStatusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={44}
                  outerRadius={72}
                  paddingAngle={2}
                >
                  {orderStatusData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Exceptions & Attention Queue */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold text-charcoal-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              Exceptions & Attention Queue
            </h2>
          </div>
          <div className="space-y-2.5">
            {metrics.overdueOrders.map((o) => (
              <div
                key={o.id}
                onClick={() => navigate('/orders')}
                className="p-2.5 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 cursor-pointer hover:border-rose-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">{o.orderNumber}</span>
                  <StatusBadge status="overdue" />
                </div>
                <div className="text-[11px] text-charcoal-600 dark:text-charcoal-300 mt-0.5">
                  {o.customerName} · Due {formatDate(o.dueDate)}
                </div>
              </div>
            ))}
            {metrics.heldSheets.map((sh) => (
              <div
                key={sh.id}
                onClick={() => navigate('/inventory')}
                className="p-2.5 rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 cursor-pointer hover:border-amber-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">{sh.sheetId}</span>
                  <StatusBadge status="held" />
                </div>
                <div className="text-[11px] text-charcoal-600 dark:text-charcoal-300 mt-0.5">
                  {sh.sku} · {sh.condition} ({sh.location})
                </div>
              </div>
            ))}
            {metrics.reworkQA.slice(0, 2).map((q) => (
              <div
                key={q.id}
                onClick={() => navigate('/quality')}
                className="p-2.5 rounded-md border border-charcoal-200 dark:border-charcoal-700 bg-charcoal-50/60 dark:bg-charcoal-800/40 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-charcoal-800 dark:text-charcoal-200">{q.inspectionNumber}</span>
                  <StatusBadge status={q.disposition} />
                </div>
                <div className="text-[11px] text-charcoal-500 mt-0.5 truncate">{q.visualObservation}</div>
              </div>
            ))}
            {metrics.overdueOrders.length === 0 && metrics.heldSheets.length === 0 && metrics.reworkQA.length === 0 && (
              <div className="text-xs text-charcoal-500 py-6 text-center">No active exceptions in this branch scope.</div>
            )}
          </div>
        </Card>

        {/* Job Output vs Waste */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-xs font-semibold text-charcoal-900 dark:text-white flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-ice-600" />
                Recorded Job Output (sq.ft)
              </h2>
            </div>
            <Button variant="ghost" size="xs" onClick={() => navigate('/production')}>Jobs</Button>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={jobOutputData} margin={{ top: 5, right: 8, left: -16, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.35} />
                <XAxis dataKey="job" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="used" name="Used" stackId="a" fill="#0284C7" />
                <Bar dataKey="remnant" name="Remnant" stackId="a" fill="#10B981" />
                <Bar dataKey="waste" name="Waste" stackId="a" fill="#F43F5E" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Recent Activity Log */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold text-charcoal-900 dark:text-white flex items-center gap-1.5">
              <ReceiptText className="w-3.5 h-3.5 text-ice-600" />
              Recent Local Activity
            </h2>
            <Button variant="ghost" size="xs" onClick={() => navigate('/settings')}>Audit</Button>
          </div>
          <div className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
            {sAudit.map((entry) => (
              <div key={entry.id} className="py-2 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold text-ice-700 dark:text-ice-300">
                    {entry.entityCode}
                  </span>
                  <span className="text-[10px] text-charcoal-400">{formatDate(entry.timestamp, 'dd MMM HH:mm')}</span>
                </div>
                <p className="text-[11px] text-charcoal-600 dark:text-charcoal-300 mt-0.5 leading-snug">
                  {entry.summary}
                </p>
                <div className="text-[10px] text-charcoal-400 mt-0.5">{entry.actorName}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
