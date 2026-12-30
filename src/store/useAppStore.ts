import { create } from 'zustand';
import type {
  AppSettings,
  AuditEntry,
  Branch,
  CommunicationLog,
  Customer,
  DatabaseState,
  DemoRole,
  GlassCatalogueItem,
  JobStage,
  ModuleKey,
  OrderQuote,
  OrderStatus,
  PaymentEntry,
  ProductionJob,
  QualityInspection,
  ReleaseStatus,
  SalesInvoiceRecord,
  SheetCondition,
  SheetStock,
  UnitSystem,
} from '@/types/domain';
import { repository } from '@/lib/storage';
import { calculateAreaSqft, calculateMargin, sqftToSqm } from '@/lib/calculations';
import { getRoleDefinition } from '@/lib/permissions';
import { generateId, nowISO, round2, todayISO } from '@/lib/utils';

export interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

interface AppStore extends DatabaseState {
  // Navigation / Session / Theme
  setActiveBranch: (branchId: string) => void;
  setActiveRole: (role: DemoRole) => void;
  setActiveUserName: (name: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleTheme: () => void;

  // Branches
  upsertBranch: (branch: Omit<Branch, 'id'> & { id?: string }) => ActionResult;

  // Customers
  addCustomer: (input: Omit<Customer, 'id' | 'code' | 'createdAt' | 'updatedAt'> & { code?: string }) => ActionResult;
  updateCustomer: (id: string, patch: Partial<Customer>) => ActionResult;
  archiveCustomer: (id: string, archive: boolean) => ActionResult;

  // Module 01: Catalogue
  addCatalogueItem: (input: Omit<GlassCatalogueItem, 'id' | 'areaSqft' | 'areaSqm' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateCatalogueItem: (id: string, patch: Partial<GlassCatalogueItem>) => ActionResult;
  archiveCatalogueItem: (id: string, archive: boolean) => ActionResult;
  duplicateCatalogueItem: (id: string) => ActionResult;

  // Module 02: Sheet Inventory
  receiveSheet: (input: {
    sheetId?: string;
    branchId: string;
    catalogueItemId: string;
    sourceLot: string;
    width: number;
    height: number;
    unit: UnitSystem;
    location: string;
    condition: SheetCondition;
    receivedDate: string;
    costPerSqft?: number;
    notes?: string;
    parentSheetId?: string;
  }) => ActionResult;
  updateSheet: (id: string, patch: Partial<Pick<SheetStock, 'location' | 'condition' | 'notes' | 'sourceLot'>>) => ActionResult;
  reserveSheetArea: (sheetId: string, areaSqft: number, referenceCode: string, reason: string) => ActionResult;
  releaseSheetArea: (sheetId: string, areaSqft: number, referenceCode: string, reason: string) => ActionResult;
  holdSheet: (sheetId: string, hold: boolean, reason: string) => ActionResult;
  archiveSheet: (sheetId: string, archive: boolean, reason?: string) => ActionResult;

  // Module 03: Orders & Quotes
  createOrder: (input: Omit<OrderQuote, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt' | 'createdBy'> & { orderNumber?: string }) => ActionResult;
  updateOrder: (id: string, patch: Partial<OrderQuote>) => ActionResult;
  transitionOrderStatus: (id: string, nextStatus: OrderStatus, reason?: string) => ActionResult;
  reserveStockForOrder: (orderId: string, sheetRecordId: string, areaSqft: number) => ActionResult;

  // Module 04: Production Job Records
  createJob: (input: Omit<ProductionJob, 'id' | 'jobNumber' | 'logs' | 'createdAt' | 'updatedAt'> & { jobNumber?: string }) => ActionResult;
  updateJobStage: (jobId: string, nextStage: JobStage, note?: string) => ActionResult;
  logJobOutput: (jobId: string, entry: {
    sheetRecordId?: string;
    sheetCode: string;
    completedPieces: number;
    usedAreaSqft: number;
    remnantAreaSqft: number;
    wasteAreaSqft: number;
    remnantDimensions: string;
    createRemnantSheet: boolean;
    remnantWidth?: number;
    remnantHeight?: number;
    remnantUnit?: UnitSystem;
    note: string;
  }) => ActionResult;

  // Module 05: Quality & Packing
  createInspection: (input: Omit<QualityInspection, 'id' | 'inspectionNumber' | 'archived' | 'createdAt' | 'updatedAt'> & { inspectionNumber?: string }) => ActionResult;
  updateInspection: (id: string, patch: Partial<QualityInspection>) => ActionResult;
  updateReleaseStatus: (id: string, nextRelease: ReleaseStatus, packagingRecord?: string, crateCount?: number) => ActionResult;
  archiveInspection: (id: string, archive: boolean) => ActionResult;

  // Module 06: Sales, Dispatch & Invoices
  createInvoice: (input: Omit<SalesInvoiceRecord, 'id' | 'invoiceNumber' | 'dispatchNumber' | 'payments' | 'paidAmount' | 'balanceAmount' | 'estimatedMargin' | 'archived' | 'createdAt' | 'updatedAt'> & { invoiceNumber?: string; dispatchNumber?: string; initialDeposit?: number }) => ActionResult;
  recordPayment: (invoiceId: string, payment: Omit<PaymentEntry, 'id'>) => ActionResult;
  voidInvoice: (invoiceId: string, reason: string) => ActionResult;
  archiveInvoice: (invoiceId: string, archive: boolean) => ActionResult;

  // Communications
  addCommunication: (input: Omit<CommunicationLog, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateCommunicationStatus: (id: string, status: CommunicationLog['status'], messageBody?: string) => ActionResult;

  // Backup / Restore / Reset
  restoreFromBackup: (rawJson: string) => ActionResult;
  resetDemoData: () => void;
}

function makeAudit(
  state: DatabaseState,
  module: ModuleKey,
  action: string,
  entityCode: string,
  summary: string,
  branchId?: string,
  reason?: string
): AuditEntry {
  return {
    id: generateId('aud'),
    timestamp: nowISO(),
    branchId: branchId || (state.activeBranchId !== 'all' ? state.activeBranchId : state.branches[0]?.id || 'br-chn'),
    module,
    action,
    entityCode,
    summary,
    actorName: state.activeUserName,
    actorRole: state.activeRole,
    reason,
  };
}

function nextCode(prefix: string, existing: string[]): string {
  let maxNum = 2600;
  for (const code of existing) {
    const match = code.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${maxNum + 1}`;
}

function extractSnapshot(state: AppStore): DatabaseState {
  return {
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
  };
}

const initialState = repository.load();

// Apply persisted theme immediately
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialState.settings.theme === 'dark');
}

export const useAppStore = create<AppStore>((set, get) => {
  const persist = () => {
    repository.save(extractSnapshot(get()));
  };

  return {
    ...initialState,

    setActiveBranch: (branchId) => {
      set({ activeBranchId: branchId });
      persist();
    },

    setActiveRole: (role) => {
      const def = getRoleDefinition(role);
      set({ activeRole: role, activeUserName: def.defaultName });
      persist();
    },

    setActiveUserName: (name) => {
      set({ activeUserName: name });
      persist();
    },

    updateSettings: (patch) => {
      set((s) => {
        const nextSettings = { ...s.settings, ...patch };
        if (typeof document !== 'undefined' && patch.theme) {
          document.documentElement.classList.toggle('dark', patch.theme === 'dark');
        }
        return {
          settings: nextSettings,
          auditLog: [
            makeAudit(s, 'settings', 'configure', 'SETTINGS', 'Updated application settings.'),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
    },

    toggleTheme: () => {
      const next = get().settings.theme === 'dark' ? 'light' : 'dark';
      get().updateSettings({ theme: next });
    },

    upsertBranch: (branch) => {
      if (!branch.name.trim() || !branch.code.trim()) {
        return { ok: false, error: 'Branch code and name are required.' };
      }
      const id = branch.id || generateId('br');
      set((s) => {
        const exists = s.branches.some((b) => b.id === id);
        const nextBranches = exists
          ? s.branches.map((b) => (b.id === id ? { ...branch, id } : b))
          : [...s.branches, { ...branch, id }];
        return {
          branches: nextBranches,
          auditLog: [
            makeAudit(s, 'settings', exists ? 'edit' : 'create', branch.code, `${exists ? 'Updated' : 'Added'} branch ${branch.name}.`, id),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
      return { ok: true, id };
    },

    addCustomer: (input) => {
      if (!input.name.trim()) return { ok: false, error: 'Customer name is required.' };
      const s = get();
      const code = input.code?.trim() || nextCode(s.settings.numberPrefixes.customer, s.customers.map((c) => c.code));
      if (s.customers.some((c) => c.code.toLowerCase() === code.toLowerCase())) {
        return { ok: false, error: `Customer code "${code}" already exists.` };
      }
      const id = generateId('cus');
      const now = nowISO();
      set((st) => ({
        customers: [{ ...input, id, code, createdAt: now, updatedAt: now }, ...st.customers],
        auditLog: [
          makeAudit(st, 'customers', 'create', code, `Added customer ${input.name}.`, input.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateCustomer: (id, patch) => {
      set((s) => {
        const existing = s.customers.find((c) => c.id === id);
        if (!existing) return s;
        return {
          customers: s.customers.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowISO() } : c)),
          auditLog: [
            makeAudit(s, 'customers', 'edit', existing.code, `Updated customer ${patch.name || existing.name}.`, existing.branchId),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
      return { ok: true, id };
    },

    archiveCustomer: (id, archive) => {
      set((s) => {
        const existing = s.customers.find((c) => c.id === id);
        if (!existing) return s;
        return {
          customers: s.customers.map((c) =>
            c.id === id ? { ...c, status: archive ? 'archived' : 'active', updatedAt: nowISO() } : c
          ),
          auditLog: [
            makeAudit(s, 'customers', archive ? 'archive' : 'restore', existing.code, `${archive ? 'Archived' : 'Restored'} customer ${existing.name}.`, existing.branchId),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
      return { ok: true, id };
    },

    // ---- MODULE 01: CATALOGUE ----
    addCatalogueItem: (input) => {
      const s = get();
      if (!input.sku.trim()) return { ok: false, error: 'Glass SKU is required.' };
      if (!input.name.trim()) return { ok: false, error: 'Product name is required.' };
      if (input.thicknessMm <= 0 || input.width <= 0 || input.height <= 0) {
        return { ok: false, error: 'Thickness, width and height must be positive numbers.' };
      }
      if (s.catalogue.some((c) => c.sku.toLowerCase() === input.sku.trim().toLowerCase())) {
        return { ok: false, error: `SKU "${input.sku}" already exists in the catalogue.` };
      }
      const areaSqft = calculateAreaSqft(input.width, input.height, input.unit);
      const id = generateId('cat');
      const now = nowISO();
      const item: GlassCatalogueItem = {
        ...input,
        id,
        sku: input.sku.trim().toUpperCase(),
        areaSqft,
        areaSqm: sqftToSqm(areaSqft),
        createdAt: now,
        updatedAt: now,
      };
      set((st) => ({
        catalogue: [item, ...st.catalogue],
        auditLog: [
          makeAudit(st, 'catalogue', 'create', item.sku, `Added glass SKU ${item.sku} (${item.name}, ${item.areaSqft} sq.ft).`, item.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateCatalogueItem: (id, patch) => {
      const s = get();
      const existing = s.catalogue.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Catalogue item not found.' };
      const nextWidth = patch.width ?? existing.width;
      const nextHeight = patch.height ?? existing.height;
      const nextUnit = patch.unit ?? existing.unit;
      const areaSqft = calculateAreaSqft(nextWidth, nextHeight, nextUnit);
      set((st) => ({
        catalogue: st.catalogue.map((c) =>
          c.id === id
            ? { ...c, ...patch, areaSqft, areaSqm: sqftToSqm(areaSqft), updatedAt: nowISO() }
            : c
        ),
        auditLog: [
          makeAudit(st, 'catalogue', 'edit', existing.sku, `Updated glass SKU ${existing.sku}.`, existing.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    archiveCatalogueItem: (id, archive) => {
      const s = get();
      const existing = s.catalogue.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Catalogue item not found.' };
      if (archive) {
        const activeSheets = s.sheets.filter((sh) => sh.catalogueItemId === id && sh.status !== 'archived' && sh.status !== 'consumed');
        if (activeSheets.length > 0) {
          return { ok: false, error: `Cannot archive SKU "${existing.sku}" while ${activeSheets.length} active sheet(s) reference it.` };
        }
      }
      set((st) => ({
        catalogue: st.catalogue.map((c) =>
          c.id === id ? { ...c, status: archive ? 'archived' : 'active', updatedAt: nowISO() } : c
        ),
        auditLog: [
          makeAudit(st, 'catalogue', archive ? 'archive' : 'restore', existing.sku, `${archive ? 'Archived' : 'Restored'} SKU ${existing.sku}.`, existing.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    duplicateCatalogueItem: (id) => {
      const s = get();
      const src = s.catalogue.find((c) => c.id === id);
      if (!src) return { ok: false, error: 'Item not found.' };
      const copySku = `${src.sku}-COPY-${Math.floor(Math.random() * 90 + 10)}`;
      return get().addCatalogueItem({
        branchId: src.branchId,
        sku: copySku,
        name: `${src.name} (Copy)`,
        materialType: src.materialType,
        colour: src.colour,
        swatchHex: src.swatchHex,
        thicknessMm: src.thicknessMm,
        width: src.width,
        height: src.height,
        unit: src.unit,
        finish: src.finish,
        grade: src.grade,
        pricePerSqft: src.pricePerSqft,
        costPerSqft: src.costPerSqft,
        status: 'active',
        notes: src.notes,
      });
    },

    // ---- MODULE 02: SHEET INVENTORY ----
    receiveSheet: (input) => {
      const s = get();
      const catItem = s.catalogue.find((c) => c.id === input.catalogueItemId);
      if (!catItem) return { ok: false, error: 'Select a valid glass SKU from the catalogue.' };
      if (input.width <= 0 || input.height <= 0) return { ok: false, error: 'Sheet dimensions must be greater than 0.' };
      if (!input.sourceLot.trim()) return { ok: false, error: 'Source lot reference is required.' };
      const branchCode = s.branches.find((b) => b.id === input.branchId)?.code.split('-')[0] || 'GEN';
      const generatedCode = `${s.settings.numberPrefixes.sheet}-${branchCode}-${String(s.sheets.length + 1).padStart(3, '0')}`;
      const sheetId = input.sheetId?.trim().toUpperCase() || generatedCode;
      if (s.sheets.some((sh) => sh.sheetId.toLowerCase() === sheetId.toLowerCase())) {
        return { ok: false, error: `Sheet ID "${sheetId}" already exists.` };
      }
      const areaSqft = calculateAreaSqft(input.width, input.height, input.unit);
      const id = generateId('sht');
      const now = nowISO();
      const newSheet: SheetStock = {
        id,
        sheetId,
        branchId: input.branchId,
        catalogueItemId: catItem.id,
        sku: catItem.sku,
        sourceLot: input.sourceLot.trim(),
        parentSheetId: input.parentSheetId,
        width: input.width,
        height: input.height,
        unit: input.unit,
        initialAreaSqft: areaSqft,
        availableAreaSqft: areaSqft,
        reservedAreaSqft: 0,
        location: input.location.trim() || 'Rack A-01',
        condition: input.condition,
        status: input.condition === 'Quarantined' ? 'held' : 'available',
        receivedDate: input.receivedDate || todayISO(),
        costPerSqft: input.costPerSqft ?? catItem.costPerSqft,
        movements: [
          {
            id: generateId('mv'),
            timestamp: now,
            type: input.parentSheetId ? 'remnant_create' : 'receive',
            areaSqftDelta: areaSqft,
            reservedSqftDelta: 0,
            referenceCode: input.sourceLot.trim(),
            reason: input.parentSheetId ? `Offcut created from ${input.parentSheetId}` : 'Sheet received into inventory',
            actorName: s.activeUserName,
          },
        ],
        notes: input.notes || '',
        createdAt: now,
        updatedAt: now,
      };
      set((st) => ({
        sheets: [newSheet, ...st.sheets],
        auditLog: [
          makeAudit(st, 'inventory', 'receive', sheetId, `Received sheet ${sheetId} (${catItem.sku}, ${areaSqft} sq.ft).`, input.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateSheet: (id, patch) => {
      set((s) => {
        const existing = s.sheets.find((sh) => sh.id === id);
        if (!existing) return s;
        return {
          sheets: s.sheets.map((sh) => (sh.id === id ? { ...sh, ...patch, updatedAt: nowISO() } : sh)),
          auditLog: [
            makeAudit(s, 'inventory', 'edit', existing.sheetId, `Updated sheet metadata for ${existing.sheetId}.`, existing.branchId),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
      return { ok: true, id };
    },

    reserveSheetArea: (id, areaSqft, referenceCode, reason) => {
      const s = get();
      const sheet = s.sheets.find((sh) => sh.id === id);
      if (!sheet) return { ok: false, error: 'Sheet record not found.' };
      if (sheet.status === 'held' || sheet.status === 'archived' || sheet.status === 'consumed') {
        return { ok: false, error: `Sheet ${sheet.sheetId} is ${sheet.status} and cannot be reserved.` };
      }
      const req = round2(areaSqft);
      if (req <= 0) return { ok: false, error: 'Reserve area must be greater than 0.' };
      if (req > sheet.availableAreaSqft + 0.001) {
        return {
          ok: false,
          error: `Over-allocation blocked: requested ${req} sq.ft, but only ${sheet.availableAreaSqft} sq.ft is available on ${sheet.sheetId}.`,
        };
      }
      const nextAvail = round2(Math.max(0, sheet.availableAreaSqft - req));
      const nextRes = round2(sheet.reservedAreaSqft + req);
      const nextStatus = nextAvail <= 0.01 ? 'reserved' : 'partially_reserved';
      const now = nowISO();
      set((st) => ({
        sheets: st.sheets.map((sh) =>
          sh.id === id
            ? {
                ...sh,
                availableAreaSqft: nextAvail,
                reservedAreaSqft: nextRes,
                status: nextStatus,
                movements: [
                  ...sh.movements,
                  {
                    id: generateId('mv'),
                    timestamp: now,
                    type: 'reserve',
                    areaSqftDelta: -req,
                    reservedSqftDelta: req,
                    referenceCode,
                    reason: reason || 'Stock reservation',
                    actorName: st.activeUserName,
                  },
                ],
                updatedAt: now,
              }
            : sh
        ),
        auditLog: [
          makeAudit(st, 'inventory', 'reserve', sheet.sheetId, `Reserved ${req} sq.ft on ${sheet.sheetId} for ${referenceCode}.`, sheet.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    releaseSheetArea: (id, areaSqft, referenceCode, reason) => {
      const s = get();
      const sheet = s.sheets.find((sh) => sh.id === id);
      if (!sheet) return { ok: false, error: 'Sheet not found.' };
      const rel = round2(areaSqft);
      if (rel <= 0) return { ok: false, error: 'Release area must be positive.' };
      if (rel > sheet.reservedAreaSqft + 0.001) {
        return { ok: false, error: `Cannot release ${rel} sq.ft; only ${sheet.reservedAreaSqft} sq.ft is reserved.` };
      }
      const nextRes = round2(Math.max(0, sheet.reservedAreaSqft - rel));
      const nextAvail = round2(sheet.availableAreaSqft + rel);
      const nextStatus = nextRes <= 0.01 ? 'available' : 'partially_reserved';
      const now = nowISO();
      set((st) => ({
        sheets: st.sheets.map((sh) =>
          sh.id === id
            ? {
                ...sh,
                availableAreaSqft: nextAvail,
                reservedAreaSqft: nextRes,
                status: nextStatus,
                movements: [
                  ...sh.movements,
                  {
                    id: generateId('mv'),
                    timestamp: now,
                    type: 'release',
                    areaSqftDelta: rel,
                    reservedSqftDelta: -rel,
                    referenceCode,
                    reason: reason || 'Reservation released',
                    actorName: st.activeUserName,
                  },
                ],
                updatedAt: now,
              }
            : sh
        ),
        auditLog: [
          makeAudit(st, 'inventory', 'release', sheet.sheetId, `Released ${rel} sq.ft back to available on ${sheet.sheetId}.`, sheet.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    holdSheet: (id, hold, reason) => {
      const s = get();
      const sheet = s.sheets.find((sh) => sh.id === id);
      if (!sheet) return { ok: false, error: 'Sheet not found.' };
      const now = nowISO();
      set((st) => ({
        sheets: st.sheets.map((sh) =>
          sh.id === id
            ? {
                ...sh,
                status: hold ? 'held' : sh.reservedAreaSqft > 0 ? 'partially_reserved' : 'available',
                movements: [
                  ...sh.movements,
                  {
                    id: generateId('mv'),
                    timestamp: now,
                    type: hold ? 'hold' : 'release',
                    areaSqftDelta: 0,
                    reservedSqftDelta: 0,
                    referenceCode: hold ? 'HOLD' : 'UNHOLD',
                    reason: reason || (hold ? 'Manual hold placed' : 'Hold cleared'),
                    actorName: st.activeUserName,
                  },
                ],
                updatedAt: now,
              }
            : sh
        ),
        auditLog: [
          makeAudit(st, 'inventory', hold ? 'hold' : 'restore', sheet.sheetId, `${hold ? 'Held' : 'Cleared hold on'} ${sheet.sheetId}.`, sheet.branchId, reason),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    archiveSheet: (id, archive, reason) => {
      const s = get();
      const sheet = s.sheets.find((sh) => sh.id === id);
      if (!sheet) return { ok: false, error: 'Sheet not found.' };
      if (archive && sheet.reservedAreaSqft > 0) {
        return { ok: false, error: `Cannot archive ${sheet.sheetId} while ${sheet.reservedAreaSqft} sq.ft is reserved.` };
      }
      const now = nowISO();
      set((st) => ({
        sheets: st.sheets.map((sh) =>
          sh.id === id
            ? {
                ...sh,
                status: archive ? 'archived' : 'available',
                movements: [
                  ...sh.movements,
                  {
                    id: generateId('mv'),
                    timestamp: now,
                    type: archive ? 'archive' : 'restore',
                    areaSqftDelta: 0,
                    reservedSqftDelta: 0,
                    referenceCode: archive ? 'ARCH' : 'RESTORE',
                    reason: reason || (archive ? 'Archived sheet record' : 'Restored sheet record'),
                    actorName: st.activeUserName,
                  },
                ],
                updatedAt: now,
              }
            : sh
        ),
        auditLog: [
          makeAudit(st, 'inventory', archive ? 'archive' : 'restore', sheet.sheetId, `${archive ? 'Archived' : 'Restored'} sheet ${sheet.sheetId}.`, sheet.branchId, reason),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    // ---- MODULE 03: ORDERS & QUOTES ----
    createOrder: (input) => {
      const s = get();
      if (!input.customerId) return { ok: false, error: 'Select a customer.' };
      if (!input.items.length) return { ok: false, error: 'Add at least one glass piece line item.' };
      if (input.dueDate < input.orderDate) return { ok: false, error: 'Due date cannot be earlier than order date.' };
      const orderNumber = input.orderNumber?.trim().toUpperCase() || nextCode(s.settings.numberPrefixes.order, s.orders.map((o) => o.orderNumber));
      if (s.orders.some((o) => o.orderNumber.toLowerCase() === orderNumber.toLowerCase())) {
        return { ok: false, error: `Order number "${orderNumber}" already exists.` };
      }
      const id = generateId('ord');
      const now = nowISO();
      const order: OrderQuote = {
        ...input,
        id,
        orderNumber,
        createdBy: s.activeUserName,
        createdAt: now,
        updatedAt: now,
      };
      set((st) => ({
        orders: [order, ...st.orders],
        auditLog: [
          makeAudit(st, 'orders', 'create', orderNumber, `Created order ${orderNumber} for ${order.customerName} (${order.totalAreaSqft} sq.ft).`, order.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateOrder: (id, patch) => {
      set((s) => {
        const existing = s.orders.find((o) => o.id === id);
        if (!existing) return s;
        return {
          orders: s.orders.map((o) => (o.id === id ? { ...o, ...patch, updatedAt: nowISO() } : o)),
          auditLog: [
            makeAudit(s, 'orders', 'edit', existing.orderNumber, `Updated order ${existing.orderNumber}.`, existing.branchId),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
      return { ok: true, id };
    },

    transitionOrderStatus: (id, nextStatus, reason) => {
      const s = get();
      const order = s.orders.find((o) => o.id === id);
      if (!order) return { ok: false, error: 'Order not found.' };
      const lockSnapshot = ['approved', 'reserved', 'in_production', 'qa_pending', 'ready_dispatch', 'partially_dispatched', 'dispatched'].includes(nextStatus);
      set((st) => ({
        orders: st.orders.map((o) =>
          o.id === id
            ? { ...o, status: nextStatus, snapshotLocked: o.snapshotLocked || lockSnapshot, updatedAt: nowISO() }
            : o
        ),
        auditLog: [
          makeAudit(st, 'orders', 'status', order.orderNumber, `Order ${order.orderNumber} moved from "${order.status}" to "${nextStatus}".`, order.branchId, reason),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    reserveStockForOrder: (orderId, sheetRecordId, areaSqft) => {
      const s = get();
      const order = s.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      const res = get().reserveSheetArea(sheetRecordId, areaSqft, order.orderNumber, `Reserved for ${order.customerName}`);
      if (!res.ok) return res;
      set((st) => ({
        orders: st.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                reservedSheetIds: Array.from(new Set([...o.reservedSheetIds, sheetRecordId])),
                status: ['draft', 'quoted', 'approved'].includes(o.status) ? 'reserved' : o.status,
                snapshotLocked: true,
                updatedAt: nowISO(),
              }
            : o
        ),
      }));
      persist();
      return { ok: true, id: orderId };
    },

    // ---- MODULE 04: PRODUCTION JOBS ----
    createJob: (input) => {
      const s = get();
      if (!input.orderId) return { ok: false, error: 'Linked order is required.' };
      const jobNumber = input.jobNumber?.trim().toUpperCase() || nextCode(s.settings.numberPrefixes.job, s.jobs.map((j) => j.jobNumber));
      if (s.jobs.some((j) => j.jobNumber.toLowerCase() === jobNumber.toLowerCase())) {
        return { ok: false, error: `Job number "${jobNumber}" already exists.` };
      }
      const id = generateId('job');
      const now = nowISO();
      const job: ProductionJob = {
        ...input,
        id,
        jobNumber,
        logs: [],
        createdAt: now,
        updatedAt: now,
      };
      set((st) => ({
        jobs: [job, ...st.jobs],
        orders: st.orders.map((o) =>
          o.id === input.orderId && ['approved', 'reserved'].includes(o.status)
            ? { ...o, status: 'in_production', snapshotLocked: true, updatedAt: now }
            : o
        ),
        auditLog: [
          makeAudit(st, 'production', 'create', jobNumber, `Created production job ${jobNumber} for order ${input.orderNumber}.`, input.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateJobStage: (jobId, nextStage, note) => {
      const s = get();
      const job = s.jobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Job not found.' };
      const now = nowISO();
      set((st) => ({
        jobs: st.jobs.map((j) => (j.id === jobId ? { ...j, stage: nextStage, updatedAt: now } : j)),
        orders: st.orders.map((o) => {
          if (o.id !== job.orderId) return o;
          if (nextStage === 'output_logged' || nextStage === 'completed') {
            if (['in_production', 'reserved', 'approved'].includes(o.status)) {
              return { ...o, status: 'qa_pending', updatedAt: now };
            }
          }
          return o;
        }),
        auditLog: [
          makeAudit(st, 'production', 'stage', job.jobNumber, `Job ${job.jobNumber} stage changed to "${nextStage}".`, job.branchId, note),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id: jobId };
    },

    logJobOutput: (jobId, entry) => {
      const s = get();
      const job = s.jobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Job not found.' };
      if (entry.completedPieces < 0 || entry.usedAreaSqft < 0 || entry.remnantAreaSqft < 0 || entry.wasteAreaSqft < 0) {
        return { ok: false, error: 'Recorded pieces and areas cannot be negative.' };
      }
      const now = nowISO();
      const logEntry = {
        id: generateId('jl'),
        timestamp: now,
        sheetId: entry.sheetCode,
        completedPieces: entry.completedPieces,
        usedAreaSqft: round2(entry.usedAreaSqft),
        remnantAreaSqft: round2(entry.remnantAreaSqft),
        wasteAreaSqft: round2(entry.wasteAreaSqft),
        remnantDimensions: entry.remnantDimensions,
        note: entry.note,
        recordedBy: s.activeUserName,
      };

      const totalCompleted = job.recordedCompletedPieces + entry.completedPieces;
      const nextStage: JobStage = totalCompleted >= job.targetPieces ? 'output_logged' : 'cutting_recorded';

      set((st) => ({
        jobs: st.jobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                recordedCompletedPieces: totalCompleted,
                usedAreaSqft: round2(j.usedAreaSqft + entry.usedAreaSqft),
                remnantAreaSqft: round2(j.remnantAreaSqft + entry.remnantAreaSqft),
                wasteAreaSqft: round2(j.wasteAreaSqft + entry.wasteAreaSqft),
                stage: nextStage,
                logs: [logEntry, ...j.logs],
                updatedAt: now,
              }
            : j
        ),
        orders: st.orders.map((o) =>
          o.id === job.orderId && nextStage === 'output_logged' && ['in_production', 'reserved'].includes(o.status)
            ? { ...o, status: 'qa_pending', updatedAt: now }
            : o
        ),
        // Consume from sheet if linked
        sheets: entry.sheetRecordId
          ? st.sheets.map((sh) => {
              if (sh.id !== entry.sheetRecordId) return sh;
              const consumeTotal = round2(entry.usedAreaSqft + entry.wasteAreaSqft);
              const fromReserved = Math.min(sh.reservedAreaSqft, consumeTotal);
              const fromAvail = Math.min(sh.availableAreaSqft, round2(consumeTotal - fromReserved));
              const nextRes = round2(Math.max(0, sh.reservedAreaSqft - fromReserved));
              const nextAvail = round2(Math.max(0, sh.availableAreaSqft - fromAvail));
              const status = nextAvail <= 0.01 && nextRes <= 0.01 ? 'consumed' : nextRes > 0 ? 'partially_reserved' : 'available';
              return {
                ...sh,
                availableAreaSqft: nextAvail,
                reservedAreaSqft: nextRes,
                status,
                movements: [
                  ...sh.movements,
                  {
                    id: generateId('mv'),
                    timestamp: now,
                    type: 'consume',
                    areaSqftDelta: -fromAvail,
                    reservedSqftDelta: -fromReserved,
                    referenceCode: job.jobNumber,
                    reason: `Logged ${entry.completedPieces} pcs (${entry.usedAreaSqft} used, ${entry.wasteAreaSqft} waste)`,
                    actorName: st.activeUserName,
                  },
                ],
                updatedAt: now,
              };
            })
          : st.sheets,
        auditLog: [
          makeAudit(st, 'production', 'output', job.jobNumber, `Logged ${entry.completedPieces} pcs, ${entry.usedAreaSqft} sq.ft used, ${entry.wasteAreaSqft} sq.ft waste.`, job.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));

      // Optionally create a tracked offcut sheet
      if (entry.createRemnantSheet && entry.remnantAreaSqft > 0 && entry.remnantWidth && entry.remnantHeight) {
        const srcSheet = get().sheets.find((sh) => sh.id === entry.sheetRecordId || sh.sheetId === entry.sheetCode);
        if (srcSheet) {
          get().receiveSheet({
            sheetId: `${srcSheet.sheetId}-OF-${Math.floor(Math.random() * 90 + 10)}`,
            branchId: job.branchId,
            catalogueItemId: srcSheet.catalogueItemId,
            sourceLot: srcSheet.sourceLot,
            parentSheetId: srcSheet.sheetId,
            width: entry.remnantWidth,
            height: entry.remnantHeight,
            unit: entry.remnantUnit || srcSheet.unit,
            location: 'Offcut Bay 1',
            condition: 'Offcut / Remnant',
            receivedDate: todayISO(),
            costPerSqft: srcSheet.costPerSqft,
            notes: `Remnant logged from ${job.jobNumber}.`,
          });
        }
      }

      persist();
      return { ok: true, id: jobId };
    },

    // ---- MODULE 05: QUALITY & PACKING ----
    createInspection: (input) => {
      const s = get();
      if (input.acceptedQty + input.rejectedQty + input.reworkQty > input.totalInspected) {
        return { ok: false, error: 'Accepted + Rejected + Rework quantities cannot exceed total inspected quantity.' };
      }
      const inspectionNumber = input.inspectionNumber?.trim().toUpperCase() || nextCode(s.settings.numberPrefixes.inspection, s.inspections.map((q) => q.inspectionNumber));
      const id = generateId('qai');
      const now = nowISO();
      const record: QualityInspection = {
        ...input,
        id,
        inspectionNumber,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      set((st) => ({
        inspections: [record, ...st.inspections],
        orders: st.orders.map((o) => {
          if (o.id !== input.orderId) return o;
          if (['packed', 'released_for_packing'].includes(input.releaseStatus) && input.disposition === 'accepted') {
            return { ...o, status: 'ready_dispatch', updatedAt: now };
          }
          return o;
        }),
        auditLog: [
          makeAudit(st, 'quality', 'create', inspectionNumber, `Logged QA inspection ${inspectionNumber} (${input.disposition}) for ${input.jobNumber}.`, input.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateInspection: (id, patch) => {
      set((s) => {
        const existing = s.inspections.find((q) => q.id === id);
        if (!existing) return s;
        return {
          inspections: s.inspections.map((q) => (q.id === id ? { ...q, ...patch, updatedAt: nowISO() } : q)),
          auditLog: [
            makeAudit(s, 'quality', 'edit', existing.inspectionNumber, `Updated QA inspection ${existing.inspectionNumber}.`, existing.branchId),
            ...s.auditLog.slice(0, 199),
          ],
        };
      });
      persist();
      return { ok: true, id };
    },

    updateReleaseStatus: (id, nextRelease, packagingRecord, crateCount) => {
      const s = get();
      const existing = s.inspections.find((q) => q.id === id);
      if (!existing) return { ok: false, error: 'Inspection record not found.' };
      const now = nowISO();
      set((st) => ({
        inspections: st.inspections.map((q) =>
          q.id === id
            ? {
                ...q,
                releaseStatus: nextRelease,
                packagingRecord: packagingRecord ?? q.packagingRecord,
                crateCount: crateCount ?? q.crateCount,
                updatedAt: now,
              }
            : q
        ),
        orders: st.orders.map((o) => {
          if (o.id !== existing.orderId) return o;
          if (nextRelease === 'packed' || nextRelease === 'released_for_packing') {
            if (['qa_pending', 'in_production'].includes(o.status)) {
              return { ...o, status: 'ready_dispatch', updatedAt: now };
            }
          }
          if (nextRelease === 'dispatched') {
            return { ...o, status: 'dispatched', updatedAt: now };
          }
          return o;
        }),
        auditLog: [
          makeAudit(st, 'quality', 'review', existing.inspectionNumber, `Inspection ${existing.inspectionNumber} release status → "${nextRelease}".`, existing.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    archiveInspection: (id, archive) => {
      set((s) => ({
        inspections: s.inspections.map((q) => (q.id === id ? { ...q, archived: archive, updatedAt: nowISO() } : q)),
      }));
      persist();
      return { ok: true, id };
    },

    // ---- MODULE 06: SALES & COST REPORTS / INVOICES ----
    createInvoice: (input) => {
      const s = get();
      if (!input.deliveredItems.length) return { ok: false, error: 'Add at least one delivered item.' };
      const invoiceNumber = input.invoiceNumber?.trim().toUpperCase() || nextCode(s.settings.numberPrefixes.invoice, s.invoices.map((i) => i.invoiceNumber));
      const dispatchNumber = input.dispatchNumber?.trim().toUpperCase() || nextCode(s.settings.numberPrefixes.dispatch, s.invoices.map((i) => i.dispatchNumber));
      if (s.invoices.some((i) => i.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase())) {
        return { ok: false, error: `Invoice number "${invoiceNumber}" already exists.` };
      }
      const deposit = round2(Math.max(0, input.initialDeposit || 0));
      const payments: PaymentEntry[] = deposit > 0
        ? [
            {
              id: generateId('pay'),
              date: input.issueDate || todayISO(),
              amount: deposit,
              mode: 'Bank Transfer (Demo)',
              reference: 'DEPOSIT-APPLIED',
              note: 'Initial deposit applied',
            },
          ]
        : [];
      const paidAmount = deposit;
      const balanceAmount = round2(Math.max(0, input.invoiceTotal - paidAmount));
      const { marginAmount } = calculateMargin(input.invoiceSubtotal, input.materialCost, input.jobExpense);
      const status =
        paidAmount >= input.invoiceTotal && input.invoiceTotal > 0
          ? 'paid'
          : paidAmount > 0
            ? 'partially_paid'
            : input.status;

      const id = generateId('inv');
      const now = nowISO();
      const rec: SalesInvoiceRecord = {
        ...input,
        id,
        invoiceNumber,
        dispatchNumber,
        payments,
        paidAmount,
        balanceAmount,
        estimatedMargin: marginAmount,
        status,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      set((st) => ({
        invoices: [rec, ...st.invoices],
        orders: st.orders.map((o) =>
          o.id === input.orderId ? { ...o, status: 'dispatched', updatedAt: now } : o
        ),
        auditLog: [
          makeAudit(st, 'reports', 'create', invoiceNumber, `Posted demo invoice ${invoiceNumber} / ${dispatchNumber} for ${input.customerName}.`, input.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    recordPayment: (invoiceId, payment) => {
      const s = get();
      const inv = s.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'void') return { ok: false, error: 'Cannot record payment on a voided invoice.' };
      const amt = round2(payment.amount);
      if (amt <= 0) return { ok: false, error: 'Payment amount must be greater than 0.' };
      if (amt > inv.balanceAmount + 0.05) {
        return { ok: false, error: `Payment exceeds balance due (₹${inv.balanceAmount.toFixed(2)}).` };
      }
      const nextPaid = round2(inv.paidAmount + amt);
      const nextBal = round2(Math.max(0, inv.invoiceTotal - nextPaid));
      const nextStatus = nextBal <= 0.01 ? 'paid' : 'partially_paid';
      set((st) => ({
        invoices: st.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                payments: [...i.payments, { ...payment, id: generateId('pay'), amount: amt }],
                paidAmount: nextPaid,
                balanceAmount: nextBal,
                status: nextStatus,
                updatedAt: nowISO(),
              }
            : i
        ),
        auditLog: [
          makeAudit(st, 'reports', 'payment', inv.invoiceNumber, `Recorded payment of ₹${amt} on ${inv.invoiceNumber}.`, inv.branchId),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id: invoiceId };
    },

    voidInvoice: (invoiceId, reason) => {
      const s = get();
      const inv = s.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      set((st) => ({
        invoices: st.invoices.map((i) =>
          i.id === invoiceId
            ? { ...i, status: 'void', balanceAmount: 0, notes: `${i.notes} [VOID: ${reason}]`.trim(), updatedAt: nowISO() }
            : i
        ),
        auditLog: [
          makeAudit(st, 'reports', 'void', inv.invoiceNumber, `Voided invoice ${inv.invoiceNumber}.`, inv.branchId, reason),
          ...st.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id: invoiceId };
    },

    archiveInvoice: (invoiceId, archive) => {
      set((s) => ({
        invoices: s.invoices.map((i) => (i.id === invoiceId ? { ...i, archived: archive, updatedAt: nowISO() } : i)),
      }));
      persist();
      return { ok: true, id: invoiceId };
    },

    // ---- COMMUNICATIONS ----
    addCommunication: (input) => {
      const id = generateId('com');
      const now = nowISO();
      set((s) => ({
        communications: [{ ...input, id, createdAt: now, updatedAt: now }, ...s.communications],
        auditLog: [
          makeAudit(s, 'communications', 'create', input.referenceCode, `Created ${input.channel} draft for ${input.recipientAlias}.`, input.branchId),
          ...s.auditLog.slice(0, 199),
        ],
      }));
      persist();
      return { ok: true, id };
    },

    updateCommunicationStatus: (id, status, messageBody) => {
      set((s) => ({
        communications: s.communications.map((c) =>
          c.id === id ? { ...c, status, messageBody: messageBody ?? c.messageBody, updatedAt: nowISO() } : c
        ),
      }));
      persist();
      return { ok: true, id };
    },

    // ---- BACKUP / RESTORE / RESET ----
    restoreFromBackup: (rawJson) => {
      const checked = repository.validateAndParseBackup(rawJson);
      if (!checked.ok) return { ok: false, error: checked.error };
      set({ ...checked.data });
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', checked.data.settings.theme === 'dark');
      }
      repository.save(checked.data);
      return { ok: true };
    },

    resetDemoData: () => {
      const seed = repository.reset();
      set({ ...seed });
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', seed.settings.theme === 'dark');
      }
    },
  };
});

/** Helper selector for branch-scoped filtering */
export function filterByBranch<T extends { branchId: string }>(items: T[], activeBranchId: string): T[] {
  if (activeBranchId === 'all') return items;
  return items.filter((item) => item.branchId === activeBranchId);
}
