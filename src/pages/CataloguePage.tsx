import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  Download,
  Upload,
  Copy,
  Archive,
  RotateCcw,
  Pencil,
  Eye,
  Layers,
} from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess } from '@/lib/permissions';
import { calculateAreaSqft, formatArea, formatDimensions, sqftToSqm } from '@/lib/calculations';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/exporters';
import { formatDate, formatINR } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { GlassCatalogueItem, GlassGrade, GlassMaterialType, UnitSystem } from '@/types/domain';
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
import { ImportModal } from '@/components/ui/ImportModal';

const MATERIAL_TYPES: GlassMaterialType[] = [
  'Clear Float',
  'Tinted Float',
  'Reflective',
  'Frosted / Acid-Etched',
  'Laminated (Ref)',
  'Low-E (Ref)',
  'Mirror',
  'Textured / Figured',
];
const GRADES: GlassGrade[] = ['Architectural', 'Commercial', 'Interior', 'Standard', 'Economy'];

export function CataloguePage() {
  const {
    activeBranchId,
    activeRole,
    branches,
    catalogue,
    sheets,
    settings,
    addCatalogueItem,
    updateCatalogueItem,
    archiveCatalogueItem,
    duplicateCatalogueItem,
  } = useAppStore();

  const canCreate = canAccess(activeRole, 'catalogue', 'create');
  const canEdit = canAccess(activeRole, 'catalogue', 'edit');
  const canExport = canAccess(activeRole, 'catalogue', 'export');

  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [sortBy, setSortBy] = useState<'sku' | 'price' | 'area'>('sku');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GlassCatalogueItem | null>(null);
  const [detailItem, setDetailItem] = useState<GlassCatalogueItem | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  // Form state
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn');
  const [materialType, setMaterialType] = useState<GlassMaterialType>('Clear Float');
  const [colour, setColour] = useState('Extra Clear');
  const [swatchHex, setSwatchHex] = useState('#E0F2FE');
  const [thicknessMm, setThicknessMm] = useState(8);
  const [width, setWidth] = useState(2440);
  const [height, setHeight] = useState(1830);
  const [unit, setUnit] = useState<UnitSystem>(settings.defaultUnit);
  const [finish, setFinish] = useState('Flat Polished');
  const [grade, setGrade] = useState<GlassGrade>('Architectural');
  const [pricePerSqft, setPricePerSqft] = useState(110);
  const [costPerSqft, setCostPerSqft] = useState(72);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const scoped = useMemo(() => filterByBranch(catalogue, activeBranchId), [catalogue, activeBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (materialFilter !== 'all' && item.materialType !== materialFilter) return false;
        if (q && !(`${item.sku} ${item.name} ${item.colour} ${item.finish}`.toLowerCase().includes(q))) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price') return b.pricePerSqft - a.pricePerSqft;
        if (sortBy === 'area') return b.areaSqft - a.areaSqft;
        return a.sku.localeCompare(b.sku);
      });
  }, [scoped, search, materialFilter, statusFilter, sortBy]);

  const previewArea = calculateAreaSqft(width, height, unit);

  const openCreate = () => {
    setEditingItem(null);
    setSku('');
    setName('');
    setBranchId(activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn');
    setMaterialType('Clear Float');
    setColour('Extra Clear');
    setSwatchHex('#E0F2FE');
    setThicknessMm(8);
    setWidth(2440);
    setHeight(1830);
    setUnit(settings.defaultUnit);
    setFinish('Flat Polished');
    setGrade('Architectural');
    setPricePerSqft(110);
    setCostPerSqft(72);
    setNotes('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (item: GlassCatalogueItem) => {
    setEditingItem(item);
    setSku(item.sku);
    setName(item.name);
    setBranchId(item.branchId);
    setMaterialType(item.materialType);
    setColour(item.colour);
    setSwatchHex(item.swatchHex);
    setThicknessMm(item.thicknessMm);
    setWidth(item.width);
    setHeight(item.height);
    setUnit(item.unit);
    setFinish(item.finish);
    setGrade(item.grade);
    setPricePerSqft(item.pricePerSqft);
    setCostPerSqft(item.costPerSqft);
    setNotes(item.notes);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!sku.trim() || !name.trim()) {
      setFormError('Glass SKU and Product Name are required.');
      return;
    }
    if (thicknessMm <= 0 || width <= 0 || height <= 0 || pricePerSqft < 0 || costPerSqft < 0) {
      setFormError('Dimensions and thickness must be positive; rates cannot be negative.');
      return;
    }
    const payload = {
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      branchId,
      materialType,
      colour,
      swatchHex,
      thicknessMm: Number(thicknessMm),
      width: Number(width),
      height: Number(height),
      unit,
      finish,
      grade,
      pricePerSqft: Number(pricePerSqft),
      costPerSqft: Number(costPerSqft),
      status: editingItem?.status ?? ('active' as const),
      notes: notes.trim(),
    };
    const res = editingItem ? updateCatalogueItem(editingItem.id, payload) : addCatalogueItem(payload);
    if (!res.ok) {
      setFormError(res.error || 'Failed to save item.');
      return;
    }
    toast.success(editingItem ? 'SKU updated' : 'SKU created', `${payload.sku} — ${payload.name}`);
    setFormOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((c) => ({
      SKU: c.sku,
      Name: c.name,
      Material: c.materialType,
      Colour: c.colour,
      Thickness_mm: c.thicknessMm,
      Dimensions: formatDimensions(c.width, c.height, c.unit),
      Area_sqft: c.areaSqft,
      Area_sqm: c.areaSqm,
      Finish: c.finish,
      Grade: c.grade,
      Price_per_sqft_INR: c.pricePerSqft,
      Cost_per_sqft_INR: c.costPerSqft,
      Status: c.status,
    }));
    if (type === 'csv') exportRowsToCSV('leo-glassworks-catalogue.csv', rows);
    else exportRowsToExcel('leo-glassworks-catalogue.xlsx', 'Catalogue', rows);
    toast.success(`Exported ${rows.length} catalogue rows (${type.toUpperCase()})`);
  };

  const handleImportRows = (rows: Record<string, string>[]) => {
    let imported = 0;
    const errors: string[] = [];
    rows.forEach((r, idx) => {
      const rowNum = idx + 2;
      const w = Number(r.width) || 2440;
      const h = Number(r.height) || 1830;
      const t = Number(r.thicknessMm) || 6;
      const price = Number(r.pricePerSqft) || 0;
      const res = addCatalogueItem({
        branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn',
        sku: r.sku || '',
        name: r.name || '',
        materialType: (MATERIAL_TYPES.includes(r.materialType as GlassMaterialType)
          ? r.materialType
          : 'Clear Float') as GlassMaterialType,
        colour: r.colour || 'Extra Clear',
        swatchHex: '#E0F2FE',
        thicknessMm: t,
        width: w,
        height: h,
        unit: (['mm', 'in', 'ft'].includes(r.unit) ? r.unit : 'mm') as UnitSystem,
        finish: r.finish || 'Raw Edge',
        grade: (GRADES.includes(r.grade as GlassGrade) ? r.grade : 'Standard') as GlassGrade,
        pricePerSqft: price,
        costPerSqft: Math.round(price * 0.68),
        status: 'active',
        notes: 'Imported via spreadsheet.',
      });
      if (res.ok) imported += 1;
      else errors.push(`Row ${rowNum}: ${res.error}`);
    });
    return { imported, errors };
  };

  const linkedSheetsFor = (catId: string) => sheets.filter((s) => s.catalogueItemId === catId && s.status !== 'archived');

  return (
    <div className="space-y-4">
      <PageHeader
        title="01. Glass Catalogue & Dimensions"
        description="Dimension arithmetic, sheet gallery previews, finish & grade records. Reference specifications only — no structural recommendations."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="secondary" onClick={() => handleExport('csv')}>
                  <Download className="w-3.5 h-3.5" /> CSV
                </Button>
                <Button variant="secondary" onClick={() => handleExport('xlsx')}>
                  <Download className="w-3.5 h-3.5" /> Excel
                </Button>
              </>
            )}
            {canCreate && (
              <>
                <Button variant="secondary" onClick={() => setImportOpen(true)}>
                  <Upload className="w-3.5 h-3.5" /> Import
                </Button>
                <Button variant="primary" onClick={openCreate}>
                  <Plus className="w-3.5 h-3.5" /> Add Glass SKU
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <Card className="p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, name, colour..."
              className="pl-8 py-1 text-xs"
            />
          </div>
          <Select value={materialFilter} onChange={(e) => setMaterialFilter(e.target.value)} className="w-auto text-xs py-1">
            <option value="all">All Materials</option>
            {MATERIAL_TYPES.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto text-xs py-1">
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All Status</option>
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'sku' | 'price' | 'area')} className="w-auto text-xs py-1">
            <option value="sku">Sort: SKU</option>
            <option value="price">Sort: Price (High–Low)</option>
            <option value="area">Sort: Sheet Area</option>
          </Select>
        </div>

        <div className="flex items-center gap-1 bg-charcoal-100 dark:bg-charcoal-800 p-0.5 rounded-md self-start md:self-auto">
          <button
            onClick={() => setViewMode('gallery')}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
              viewMode === 'gallery' ? 'bg-white dark:bg-charcoal-900 text-ice-700 dark:text-ice-300 shadow-xs' : 'text-charcoal-500'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Gallery
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
              viewMode === 'table' ? 'bg-white dark:bg-charcoal-900 text-ice-700 dark:text-ice-300 shadow-xs' : 'text-charcoal-500'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" /> Table
          </button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Layers}
            title="No glass SKUs found"
            description="Adjust your filters or add a new glass sheet specification to the catalogue."
            action={canCreate ? <Button variant="primary" onClick={openCreate}>Add Glass SKU</Button> : undefined}
          />
        </Card>
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((item) => {
            const stockCount = linkedSheetsFor(item.id).filter((s) => s.status !== 'consumed').length;
            return (
              <Card key={item.id} className="p-3.5 flex flex-col gap-3 hover:border-ice-300 dark:hover:border-ice-700 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-ice-700 dark:text-ice-300">{item.sku}</div>
                    <div className="text-sm font-semibold text-charcoal-900 dark:text-white truncate">{item.name}</div>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <SheetPreview
                  width={item.width}
                  height={item.height}
                  unit={item.unit}
                  swatchHex={item.swatchHex}
                  label={`${item.thicknessMm} mm`}
                />

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  <div className="text-charcoal-500">Material</div>
                  <div className="text-right font-medium text-charcoal-800 dark:text-charcoal-200 truncate">{item.materialType}</div>
                  <div className="text-charcoal-500">Colour / Finish</div>
                  <div className="text-right font-medium text-charcoal-800 dark:text-charcoal-200 truncate">{item.colour}</div>
                  <div className="text-charcoal-500">Sheet Area</div>
                  <div className="text-right font-mono font-semibold tabular-nums">{formatArea(item.areaSqft, settings.defaultAreaUnit)}</div>
                  <div className="text-charcoal-500">Sell Rate / sq.ft</div>
                  <div className="text-right font-mono font-semibold text-ice-700 dark:text-ice-300 tabular-nums">{formatINR(item.pricePerSqft)}</div>
                </div>

                <div className="pt-2 border-t border-charcoal-100 dark:border-charcoal-800 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-charcoal-500">{stockCount} active sheet(s) in stock</span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="xs" title="View details" onClick={() => setDetailItem(item)}>
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                    {canEdit && (
                      <Button variant="ghost" size="xs" title="Edit SKU" onClick={() => openEdit(item)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    {canCreate && (
                      <Button
                        variant="ghost"
                        size="xs"
                        title="Duplicate SKU"
                        onClick={() => {
                          const res = duplicateCatalogueItem(item.id);
                          if (res.ok) toast.success('SKU duplicated');
                        }}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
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
                  <th className="px-3 py-2.5 text-left font-semibold">SKU / Name</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Material</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Colour</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Thick.</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Dimensions</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Area</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Rate / sq.ft</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-ice-50/40 dark:hover:bg-charcoal-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-semibold text-ice-700 dark:text-ice-300">{item.sku}</div>
                      <div className="text-[11px] text-charcoal-500">{item.name}</div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{item.materialType}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full border border-charcoal-300" style={{ background: item.swatchHex }} />
                        {item.colour}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{item.thicknessMm} mm</td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{formatDimensions(item.width, item.height, item.unit)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">{formatArea(item.areaSqft, settings.defaultAreaUnit)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">{formatINR(item.pricePerSqft)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={item.status} /></td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="xs" onClick={() => setDetailItem(item)}><Eye className="w-3.5 h-3.5" /></Button>
                        {canEdit && <Button variant="ghost" size="xs" onClick={() => openEdit(item)}><Pencil className="w-3.5 h-3.5" /></Button>}
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              const res = archiveCatalogueItem(item.id, item.status !== 'archived');
                              if (!res.ok) toast.error('Action blocked', res.error);
                              else toast.success(item.status === 'archived' ? 'SKU restored' : 'SKU archived');
                            }}
                          >
                            {item.status === 'archived' ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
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

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingItem ? `Edit SKU: ${editingItem.sku}` : 'Add Glass Catalogue SKU'}
        subtitle="Dimensions automatically compute commercial area in sq.ft and m²."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label required>Glass SKU</Label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="e.g. GLS-CLR-08" disabled={!!editingItem} />
            </div>
            <div>
              <Label required>Branch / Yard</Label>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label required>Specification Name / Label</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Clear Float 8mm Architectural" />
            </div>
            <div>
              <Label>Material / Type</Label>
              <Select value={materialType} onChange={(e) => setMaterialType(e.target.value as GlassMaterialType)}>
                {MATERIAL_TYPES.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </div>
            <div>
              <Label>Colour</Label>
              <Select
                value={colour}
                onChange={(e) => {
                  const chosen = settings.referenceDictionaries.colours.find((c) => c.name === e.target.value);
                  setColour(e.target.value);
                  if (chosen) setSwatchHex(chosen.hex);
                }}
              >
                {settings.referenceDictionaries.colours.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label required>Thickness (mm)</Label>
              <Input type="number" step="0.01" min="0.5" value={thicknessMm} onChange={(e) => setThicknessMm(Number(e.target.value))} />
            </div>
            <div>
              <Label>Grade</Label>
              <Select value={grade} onChange={(e) => setGrade(e.target.value as GlassGrade)}>
                {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
              </Select>
            </div>
            <div>
              <Label required>Sheet Width</Label>
              <Input type="number" step="0.1" min="1" value={width} onChange={(e) => setWidth(Number(e.target.value))} />
            </div>
            <div>
              <Label required>Sheet Height</Label>
              <Input type="number" step="0.1" min="1" value={height} onChange={(e) => setHeight(Number(e.target.value))} />
            </div>
            <div>
              <Label>Dimension Unit</Label>
              <Select value={unit} onChange={(e) => setUnit(e.target.value as UnitSystem)}>
                <option value="mm">Millimetres (mm)</option>
                <option value="in">Inches (in)</option>
                <option value="ft">Feet (ft)</option>
              </Select>
            </div>
            <div>
              <Label>Finish Label</Label>
              <Select value={finish} onChange={(e) => setFinish(e.target.value)}>
                {settings.referenceDictionaries.finishes.map((f) => <option key={f} value={f}>{f}</option>)}
              </Select>
            </div>
            <div>
              <Label required>Selling Price (INR / sq.ft)</Label>
              <Input type="number" step="0.5" min="0" value={pricePerSqft} onChange={(e) => setPricePerSqft(Number(e.target.value))} />
            </div>
            <div>
              <Label>Reference Cost (INR / sq.ft)</Label>
              <Input type="number" step="0.5" min="0" value={costPerSqft} onChange={(e) => setCostPerSqft(Number(e.target.value))} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center p-3 rounded-lg bg-ice-50 dark:bg-charcoal-800/60 border border-ice-200 dark:border-charcoal-700">
            <SheetPreview width={width} height={height} unit={unit} swatchHex={swatchHex} label={`${thicknessMm} mm`} />
            <div className="text-xs space-y-1">
              <div className="font-semibold text-charcoal-800 dark:text-charcoal-100">Calculated Sheet Area</div>
              <div className="font-mono text-base font-bold text-ice-700 dark:text-ice-300 tabular-nums">
                {previewArea.toFixed(2)} sq.ft <span className="text-xs font-normal text-charcoal-500">({sqftToSqm(previewArea).toFixed(2)} m²)</span>
              </div>
              <div className="text-[11px] text-charcoal-500">
                Full sheet reference value: <strong className="text-charcoal-800 dark:text-charcoal-200">{formatINR(previewArea * pricePerSqft)}</strong>
              </div>
            </div>
          </div>

          <div>
            <Label>Administrative Notes (no structural recommendations)</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional handling or catalogue label notes..." />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editingItem ? 'Save Changes' : 'Create SKU'}</Button>
          </div>
        </form>
      </Modal>

      {/* Detail SlideOver */}
      <SlideOver
        open={!!detailItem}
        onClose={() => setDetailItem(null)}
        title={detailItem?.sku || ''}
        subtitle={detailItem?.name}
      >
        {detailItem && (
          <div className="space-y-4">
            <SheetPreview
              width={detailItem.width}
              height={detailItem.height}
              unit={detailItem.unit}
              swatchHex={detailItem.swatchHex}
              label={`${detailItem.thicknessMm} mm`}
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-charcoal-500">Material Type</div><div className="font-medium mt-0.5">{detailItem.materialType}</div></div>
              <div><div className="text-charcoal-500">Grade</div><div className="font-medium mt-0.5">{detailItem.grade}</div></div>
              <div><div className="text-charcoal-500">Colour</div><div className="font-medium mt-0.5">{detailItem.colour}</div></div>
              <div><div className="text-charcoal-500">Finish</div><div className="font-medium mt-0.5">{detailItem.finish}</div></div>
              <div><div className="text-charcoal-500">Dimensions</div><div className="font-mono font-medium mt-0.5">{formatDimensions(detailItem.width, detailItem.height, detailItem.unit)}</div></div>
              <div><div className="text-charcoal-500">Area</div><div className="font-mono font-medium mt-0.5">{detailItem.areaSqft} sq.ft ({detailItem.areaSqm} m²)</div></div>
              <div><div className="text-charcoal-500">Sell Rate</div><div className="font-mono font-semibold text-ice-700 dark:text-ice-300 mt-0.5">{formatINR(detailItem.pricePerSqft)} / sq.ft</div></div>
              <div><div className="text-charcoal-500">Ref. Cost</div><div className="font-mono font-medium mt-0.5">{formatINR(detailItem.costPerSqft)} / sq.ft</div></div>
              <div><div className="text-charcoal-500">Status</div><div className="mt-0.5"><StatusBadge status={detailItem.status} /></div></div>
              <div><div className="text-charcoal-500">Updated</div><div className="font-medium mt-0.5">{formatDate(detailItem.updatedAt)}</div></div>
            </div>
            {detailItem.notes && (
              <div className="p-3 rounded-md bg-charcoal-50 dark:bg-charcoal-800/60 text-xs text-charcoal-600 dark:text-charcoal-300">
                {detailItem.notes}
              </div>
            )}
            <div>
              <h3 className="text-xs font-semibold mb-2">Linked Stock Sheets ({linkedSheetsFor(detailItem.id).length})</h3>
              <div className="space-y-1.5">
                {linkedSheetsFor(detailItem.id).map((sh) => (
                  <div key={sh.id} className="flex items-center justify-between p-2 rounded border border-charcoal-200 dark:border-charcoal-700 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">{sh.sheetId}</span>
                      <span className="text-charcoal-500 ml-2">{sh.location}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">{sh.availableAreaSqft} sq.ft avail</span>
                      <StatusBadge status={sh.status} />
                    </div>
                  </div>
                ))}
                {linkedSheetsFor(detailItem.id).length === 0 && (
                  <div className="text-xs text-charcoal-500">No active stock sheets linked to this SKU.</div>
                )}
              </div>
            </div>
          </div>
        )}
      </SlideOver>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Glass Catalogue (CSV / Excel)"
        fields={[
          { key: 'sku', label: 'SKU', required: true },
          { key: 'name', label: 'Name', required: true },
          { key: 'materialType', label: 'Material Type' },
          { key: 'colour', label: 'Colour' },
          { key: 'thicknessMm', label: 'Thickness (mm)' },
          { key: 'width', label: 'Width' },
          { key: 'height', label: 'Height' },
          { key: 'unit', label: 'Unit (mm/in/ft)' },
          { key: 'finish', label: 'Finish' },
          { key: 'grade', label: 'Grade' },
          { key: 'pricePerSqft', label: 'Price per sq.ft' },
        ]}
        onImportRows={handleImportRows}
      />
    </div>
  );
}
