import { useMemo, useState } from 'react';
import { Plus, Search, Archive, RotateCcw, Users } from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { formatINR } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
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

export function CustomersPage() {
  const { activeBranchId, activeRole, branches, customers, orders, addCustomer, archiveCustomer } = useAppStore();
  const canCreate = canAccess(activeRole, 'customers', 'create');
  const canEdit = canAccess(activeRole, 'customers', 'edit');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [aliasPhone, setAliasPhone] = useState('');
  const [city, setCity] = useState('Chennai');
  const [address, setAddress] = useState('');
  const [branchId, setBranchId] = useState(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn');
  const [gstinDemo, setGstinDemo] = useState('33DEMO0000A1Z0 (DEMO)');
  const [creditTermsDays, setCreditTermsDays] = useState(30);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  const scoped = useMemo(() => filterByBranch(customers, activeBranchId), [customers, activeBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q && !(`${c.code} ${c.name} ${c.contactPerson} ${c.city}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [scoped, search, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const res = addCustomer({
      branchId,
      name: name.trim(),
      contactPerson: contactPerson.trim() || 'Demo Contact',
      aliasPhone: aliasPhone.trim() || 'customer@alias',
      city: city.trim() || 'Chennai',
      address: address.trim() || 'Demo Industrial Area, TN',
      gstinDemo: gstinDemo.trim(),
      creditTermsDays: Number(creditTermsDays),
      status: 'active',
      notes: notes.trim(),
    });
    if (!res.ok) {
      setErr(res.error || 'Could not add customer.');
      return;
    }
    toast.success('Customer added', name);
    setCreateOpen(false);
    setName('');
    setContactPerson('');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers Directory"
        description="Fictional commercial buyers, interior studios and glazing contractors linked to quotes and invoices."
        actions={canCreate ? <Button variant="primary" onClick={() => setCreateOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Customer</Button> : undefined}
      />

      <Card className="p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, code, city..." className="pl-8 py-1 text-xs" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto text-xs py-1">
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={Users} title="No customers found" description="Add a fictional customer record to link quotes." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Code / Name</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Contact Alias</th>
                  <th className="px-3 py-2.5 text-left font-semibold">City</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Orders</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Order Value</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((c) => {
                  const custOrders = orders.filter((o) => o.customerId === c.id && o.status !== 'cancelled');
                  const totalVal = custOrders.reduce((s, o) => s + o.grandTotal, 0);
                  return (
                    <tr key={c.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-semibold text-ice-700 dark:text-ice-300">{c.code}</div>
                        <div className="font-medium text-charcoal-900 dark:text-white">{c.name}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{c.contactPerson}</div>
                        <div className="text-[11px] text-charcoal-500">{c.aliasPhone}</div>
                      </td>
                      <td className="px-3 py-2.5">{c.city}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{custOrders.length}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">{formatINR(totalVal)}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={c.status} /></td>
                      <td className="px-3 py-2.5 text-right">
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              archiveCustomer(c.id, c.status !== 'archived');
                              toast.info(c.status === 'archived' ? 'Customer restored' : 'Customer archived');
                            }}
                          >
                            {c.status === 'archived' ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Fictional Customer" subtitle="Use placeholder/demo aliases only — no real personal contact details." maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-3">
          {err && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><Label required>Business Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Thanjavur Glazing Co" /></div>
            <div><Label>Contact Alias</Label><Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="e.g. Demo Contact" /></div>
            <div><Label>Demo Alias / Handle</Label><Input value={aliasPhone} onChange={(e) => setAliasPhone(e.target.value)} placeholder="name@alias" /></div>
            <div><Label>Branch</Label><Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>{branches.map((b) => <option key={b.id} value={b.id}>{b.city}</option>)}</Select></div>
            <div><Label>City</Label><Input value={city} onChange={(e) => setCity(e.target.value)} /></div>
            <div><Label>GSTIN (Demo)</Label><Input value={gstinDemo} onChange={(e) => setGstinDemo(e.target.value)} /></div>
            <div><Label>Credit Terms (Days)</Label><Input type="number" min="0" value={creditTermsDays} onChange={(e) => setCreditTermsDays(Number(e.target.value))} /></div>
          </div>
          <div><Label>Notes</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Customer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
