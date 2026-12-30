import { useState } from 'react';
import {
  Building2,
  Download,
  Upload,
  RotateCcw,
  ShieldAlert,
  History,
  Settings as SettingsIcon,
  Sun,
  Moon,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { DEMO_ROLES, PERMISSIONS_MATRIX } from '@/lib/permissions';
import { repository } from '@/lib/storage';
import { downloadTextFile } from '@/lib/exporters';
import { formatDateTime } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { AreaUnit, ModuleKey, UnitSystem } from '@/types/domain';
import {
  Button,
  Card,
  Input,
  Label,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui/Primitives';
import { BrandLogo } from '@/components/ui/BrandLogo';

type SettingsTab = 'general' | 'branches' | 'roles' | 'audit' | 'data';

const MODULE_LIST: ModuleKey[] = [
  'dashboard',
  'catalogue',
  'inventory',
  'orders',
  'production',
  'quality',
  'reports',
  'customers',
  'communications',
  'assistant',
  'settings',
];

export function SettingsPage() {
  const state = useAppStore();
  const { settings, branches, auditLog, updateSettings, restoreFromBackup, resetDemoData, toggleTheme, upsertBranch } = state;

  const [tab, setTab] = useState<SettingsTab>('general');
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [gstinDemo, setGstinDemo] = useState(settings.gstinDemo);
  const [defaultUnit, setDefaultUnit] = useState<UnitSystem>(settings.defaultUnit);
  const [defaultAreaUnit, setDefaultAreaUnit] = useState<AreaUnit>(settings.defaultAreaUnit);
  const [defaultTaxLabel, setDefaultTaxLabel] = useState(settings.defaultTaxLabel);
  const [defaultTaxPercent, setDefaultTaxPercent] = useState(settings.defaultTaxPercent);
  const [wasteWarningPercent, setWasteWarningPercent] = useState(settings.wasteWarningPercent);
  const [workingHours, setWorkingHours] = useState(settings.workingHours);
  const [invoiceFooterNote, setInvoiceFooterNote] = useState(settings.invoiceFooterNote);

  const [resetOpen, setResetOpen] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  // Add branch state
  const [brOpen, setBrOpen] = useState(false);
  const [brCode, setBrCode] = useState('');
  const [brName, setBrName] = useState('');
  const [brCity, setBrCity] = useState('');
  const [brAddress, setBrAddress] = useState('');

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      companyName: companyName.trim() || 'LEO GlassWorks',
      gstinDemo: gstinDemo.trim(),
      defaultUnit,
      defaultAreaUnit,
      defaultTaxLabel: defaultTaxLabel.trim() || 'GST (Demo)',
      defaultTaxPercent: Number(defaultTaxPercent),
      wasteWarningPercent: Number(wasteWarningPercent),
      workingHours: workingHours.trim(),
      invoiceFooterNote: invoiceFooterNote.trim(),
    });
    toast.success('Settings saved', 'Applied to live calculations and printable documents.');
  };

  const handleExportBackup = () => {
    const json = repository.exportJSON({
      schemaVersion: state.schemaVersion,
      activeBranchId: state.activeBranchId,
      activeRole: state.activeRole,
      activeUserName: state.activeUserName,
      settings: state.settings,
      branches: state.branches,
      customers: state.customers,
      catalogue: state.catalogue,
      sheets: state.sheets,
      orders: state.orders,
      jobs: state.jobs,
      inspections: state.inspections,
      invoices: state.invoices,
      communications: state.communications,
      auditLog: state.auditLog,
    });
    downloadTextFile(`leo-glassworks-backup-${new Date().toISOString().slice(0, 10)}.json`, json);
    toast.success('Backup JSON downloaded');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = restoreFromBackup(text);
    if (!res.ok) {
      setRestoreError(res.error || 'Backup validation failed. Existing data was preserved.');
      toast.error('Restore failed', res.error);
      return;
    }
    toast.success('Backup restored', 'All records validated and loaded.');
    e.target.value = '';
  };

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertBranch({
      code: brCode.trim().toUpperCase(),
      name: brName.trim(),
      city: brCity.trim(),
      address: brAddress.trim() || 'Industrial Estate, TN',
      gstinDemo: '33AAACL0000D4Z2 (DEMO)',
      phoneDemo: '+91-0000-000-000 (Demo)',
      managerName: state.activeUserName,
      workingHours: settings.workingHours,
      active: true,
    });
    if (!res.ok) {
      toast.error('Could not save branch', res.error);
      return;
    }
    toast.success('Branch added', brName);
    setBrOpen(false);
    setBrCode('');
    setBrName('');
    setBrCity('');
    setBrAddress('');
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'general', label: 'General & Tax', icon: SettingsIcon },
    { id: 'branches', label: 'Branches / Yards', icon: Building2 },
    { id: 'roles', label: 'Demo Roles Matrix', icon: ShieldAlert },
    { id: 'audit', label: 'Audit History', icon: History },
    { id: 'data', label: 'Backup & Reset', icon: Download },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings, Roles & Data Management"
        description="Configure defaults, units, demo GST labels, branches, roles matrix, audit log and local JSON backup/restore."
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-charcoal-200 dark:border-charcoal-800 pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-ice-600 text-white'
                  : 'bg-white dark:bg-charcoal-900 text-charcoal-600 dark:text-charcoal-300 border border-charcoal-200 dark:border-charcoal-700 hover:bg-ice-50 dark:hover:bg-charcoal-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-5 lg:col-span-2">
            <form onSubmit={handleSaveGeneral} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><Label>Company / Product Name</Label><Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} /></div>
                <div><Label>GSTIN (Demo Placeholder)</Label><Input value={gstinDemo} onChange={(e) => setGstinDemo(e.target.value)} /></div>
                <div>
                  <Label>Default Dimension Unit</Label>
                  <Select value={defaultUnit} onChange={(e) => setDefaultUnit(e.target.value as UnitSystem)}>
                    <option value="mm">Millimetres (mm)</option>
                    <option value="in">Inches (in)</option>
                    <option value="ft">Feet (ft)</option>
                  </Select>
                </div>
                <div>
                  <Label>Default Area Display</Label>
                  <Select value={defaultAreaUnit} onChange={(e) => setDefaultAreaUnit(e.target.value as AreaUnit)}>
                    <option value="sqft">Square Feet (sq.ft)</option>
                    <option value="sqm">Square Metres (m²)</option>
                  </Select>
                </div>
                <div><Label>Tax Label (Configurable)</Label><Input value={defaultTaxLabel} onChange={(e) => setDefaultTaxLabel(e.target.value)} /></div>
                <div><Label>Default Tax Rate (%)</Label><Input type="number" step="0.5" min="0" max="50" value={defaultTaxPercent} onChange={(e) => setDefaultTaxPercent(Number(e.target.value))} /></div>
                <div><Label>Waste Warning Threshold (%)</Label><Input type="number" step="0.5" min="1" max="50" value={wasteWarningPercent} onChange={(e) => setWasteWarningPercent(Number(e.target.value))} /></div>
                <div><Label>Working Hours</Label><Input value={workingHours} onChange={(e) => setWorkingHours(e.target.value)} /></div>
              </div>
              <div>
                <Label>Printable Invoice Footer Note</Label>
                <Textarea rows={2} value={invoiceFooterNote} onChange={(e) => setInvoiceFooterNote(e.target.value)} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary">Save Settings</Button>
              </div>
            </form>
          </Card>

          <Card className="p-5 space-y-4 h-fit">
            <BrandLogo showTagline />
            <div className="text-xs text-charcoal-500 dark:text-charcoal-400 leading-relaxed">
              Official branding for <strong>LEO GlassWorks</strong>. All records operate locally in browser storage with zero backend dependencies.
            </div>
            <div className="pt-3 border-t border-charcoal-200 dark:border-charcoal-800 flex items-center justify-between">
              <span className="text-xs font-medium">Appearance Theme</span>
              <Button variant="secondary" size="xs" onClick={toggleTheme}>
                {settings.theme === 'dark' ? <><Sun className="w-3.5 h-3.5" /> Light</> : <><Moon className="w-3.5 h-3.5" /> Dark</>}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'branches' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setBrOpen(true)}>Add Branch / Yard</Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {branches.map((b) => (
              <Card key={b.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-mono font-bold text-ice-700 dark:text-ice-300">{b.code}</div>
                    <div className="text-sm font-semibold text-charcoal-900 dark:text-white">{b.name}</div>
                  </div>
                  <StatusBadge status={b.active ? 'active' : 'inactive'} />
                </div>
                <div className="text-charcoal-500">{b.address}</div>
                <div className="text-charcoal-500">Manager: <span className="text-charcoal-800 dark:text-charcoal-200">{b.managerName}</span></div>
                <div className="font-mono text-[10px] text-charcoal-400">{b.gstinDemo}</div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <Card className="p-4 space-y-3">
          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md p-2.5">
            <strong>Demo roles — not secure authentication.</strong> Switch roles in the top-right profile menu to preview module guards and action visibility.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300">
                <tr>
                  <th className="px-2.5 py-2 text-left font-semibold">Module</th>
                  {DEMO_ROLES.map((r) => (
                    <th key={r.id} className="px-2 py-2 text-center font-semibold whitespace-nowrap">{r.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {MODULE_LIST.map((mod) => (
                  <tr key={mod}>
                    <td className="px-2.5 py-2 font-mono font-medium capitalize">{mod}</td>
                    {DEMO_ROLES.map((r) => {
                      const acts = PERMISSIONS_MATRIX[r.id]?.[mod] || [];
                      return (
                        <td key={r.id} className="px-2 py-2 text-center">
                          {acts.length === 0 ? (
                            <span className="text-charcoal-300 dark:text-charcoal-600">—</span>
                          ) : (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-ice-50 dark:bg-ice-900/40 text-ice-700 dark:text-ice-300 font-medium">
                              {acts.length >= 7 ? 'Full' : `${acts.length} perm`}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-charcoal-50 dark:bg-charcoal-800/80 border-b border-charcoal-200 dark:border-charcoal-700">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Timestamp</th>
                  <th className="px-3 py-2 text-left font-semibold">Module / Code</th>
                  <th className="px-3 py-2 text-left font-semibold">Summary</th>
                  <th className="px-3 py-2 text-left font-semibold">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {auditLog.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-charcoal-500">{formatDateTime(a.timestamp)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">{a.entityCode}</span>
                      <span className="text-[10px] text-charcoal-400 ml-1.5 uppercase">{a.module}</span>
                    </td>
                    <td className="px-3 py-2">{a.summary}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-charcoal-500">{a.actorName} ({a.actorRole})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">JSON Backup & Restore</h3>
            <p className="text-xs text-charcoal-500 leading-relaxed">
              Export your complete local workspace as a JSON backup or restore a previously exported file. Restores validate schema version and foreign-key integrity before overwriting data.
            </p>
            {restoreError && (
              <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{restoreError}</div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="primary" onClick={handleExportBackup}>
                <Download className="w-3.5 h-3.5" /> Export JSON Backup
              </Button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-charcoal-200 dark:border-charcoal-700 bg-white dark:bg-charcoal-800 hover:bg-ice-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Restore JSON Backup
                <input type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreFile} />
              </label>
            </div>
          </Card>

          <Card className="p-5 space-y-3 border-rose-200 dark:border-rose-900/60">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-charcoal-500 leading-relaxed">
              Replaces all local edits, quotes, stock movements, and settings with the initial Tamil Nadu fictional dataset.
            </p>
            <Button variant="danger" onClick={() => setResetOpen(true)}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
            </Button>
          </Card>

          <Card className="p-4 md:col-span-2 bg-charcoal-50 dark:bg-charcoal-900/60 text-xs text-charcoal-500 leading-relaxed">
            <strong>Local Data & Privacy Notice:</strong> LEO GlassWorks is a standalone frontend-only demonstration using browser LocalStorage. Local storage is <strong>not</strong> production-grade security, encryption, or multi-tenant isolation. Do not enter real personal information, actual tax credentials, or sensitive commercial secrets.
          </Card>
        </div>
      )}

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Confirm Reset Demo Data" maxWidth="max-w-sm">
        <p className="text-xs text-charcoal-600 dark:text-charcoal-300 mb-4">
          This will discard all local changes and restore the original demo records. Consider exporting a JSON backup first.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              resetDemoData();
              setResetOpen(false);
              toast.success('Demo data reset');
            }}
          >
            Yes, Reset Data
          </Button>
        </div>
      </Modal>

      <Modal open={brOpen} onClose={() => setBrOpen(false)} title="Add Branch / Yard" maxWidth="max-w-md">
        <form onSubmit={handleAddBranch} className="space-y-3">
          <div><Label required>Branch Code</Label><Input value={brCode} onChange={(e) => setBrCode(e.target.value)} placeholder="e.g. TRZ-04" /></div>
          <div><Label required>Branch Name</Label><Input value={brName} onChange={(e) => setBrName(e.target.value)} placeholder="e.g. Tiruchirappalli Depot" /></div>
          <div><Label required>City</Label><Input value={brCity} onChange={(e) => setBrCity(e.target.value)} placeholder="e.g. Trichy" /></div>
          <div><Label>Address</Label><Input value={brAddress} onChange={(e) => setBrAddress(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setBrOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Branch</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
