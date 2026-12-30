export type UnitSystem = 'mm' | 'in' | 'ft';
export type AreaUnit = 'sqft' | 'sqm';
export type ThemeMode = 'light' | 'dark';

export type DemoRole =
  | 'super_admin'
  | 'business_admin'
  | 'owner'
  | 'estimator'
  | 'stock_clerk'
  | 'production_recorder'
  | 'qa_reviewer'
  | 'dispatcher'
  | 'employee';

export type ModuleKey =
  | 'dashboard'
  | 'catalogue'
  | 'inventory'
  | 'orders'
  | 'production'
  | 'quality'
  | 'reports'
  | 'customers'
  | 'communications'
  | 'assistant'
  | 'settings';

export type ActionKey =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  gstinDemo: string;
  phoneDemo: string;
  managerName: string;
  workingHours: string;
  active: boolean;
}

export interface Customer {
  id: string;
  code: string;
  branchId: string;
  name: string;
  contactPerson: string;
  aliasPhone: string;
  city: string;
  address: string;
  gstinDemo: string;
  creditTermsDays: number;
  status: 'active' | 'archived';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type GlassMaterialType =
  | 'Clear Float'
  | 'Tinted Float'
  | 'Reflective'
  | 'Frosted / Acid-Etched'
  | 'Laminated (Ref)'
  | 'Low-E (Ref)'
  | 'Mirror'
  | 'Textured / Figured';

export type GlassGrade = 'Architectural' | 'Commercial' | 'Interior' | 'Standard' | 'Economy';

export interface GlassCatalogueItem {
  id: string;
  sku: string;
  branchId: string;
  name: string;
  materialType: GlassMaterialType;
  colour: string;
  swatchHex: string;
  thicknessMm: number;
  width: number;
  height: number;
  unit: UnitSystem;
  areaSqft: number;
  areaSqm: number;
  finish: string;
  grade: GlassGrade;
  pricePerSqft: number;
  costPerSqft: number;
  status: 'active' | 'inactive' | 'archived';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type SheetCondition = 'Good' | 'Minor Edge Chip' | 'Offcut / Remnant' | 'Damaged' | 'Quarantined';
export type SheetStatus = 'available' | 'partially_reserved' | 'reserved' | 'consumed' | 'held' | 'archived';

export interface SheetMovement {
  id: string;
  timestamp: string;
  type: 'receive' | 'reserve' | 'release' | 'consume' | 'remnant_create' | 'adjust' | 'hold' | 'archive' | 'restore';
  areaSqftDelta: number;
  reservedSqftDelta: number;
  referenceCode: string;
  reason: string;
  actorName: string;
}

export interface SheetStock {
  id: string;
  sheetId: string;
  branchId: string;
  catalogueItemId: string;
  sku: string;
  sourceLot: string;
  parentSheetId?: string;
  width: number;
  height: number;
  unit: UnitSystem;
  initialAreaSqft: number;
  availableAreaSqft: number;
  reservedAreaSqft: number;
  location: string;
  condition: SheetCondition;
  status: SheetStatus;
  receivedDate: string;
  costPerSqft: number;
  movements: SheetMovement[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus =
  | 'draft'
  | 'quoted'
  | 'approved'
  | 'reserved'
  | 'in_production'
  | 'qa_pending'
  | 'ready_dispatch'
  | 'partially_dispatched'
  | 'dispatched'
  | 'cancelled'
  | 'archived';

export interface OrderLineItem {
  id: string;
  pieceLabel: string;
  catalogueItemId: string;
  sku: string;
  description: string;
  width: number;
  height: number;
  unit: UnitSystem;
  qty: number;
  unitAreaSqft: number;
  totalAreaSqft: number;
  finishLabel: string;
  ratePerSqft: number;
  labourCharge: number;
  lineTotal: number;
}

export interface OrderQuote {
  id: string;
  orderNumber: string;
  branchId: string;
  customerId: string;
  customerName: string;
  items: OrderLineItem[];
  totalAreaSqft: number;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxPercent: number;
  taxLabel: string;
  taxAmount: number;
  extraCharges: number;
  grandTotal: number;
  depositAmount: number;
  dueDate: string;
  orderDate: string;
  status: OrderStatus;
  reservedSheetIds: string[];
  snapshotLocked: boolean;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type JobStage =
  | 'queued'
  | 'sheet_issued'
  | 'cutting_recorded'
  | 'edge_label_recorded'
  | 'output_logged'
  | 'completed'
  | 'on_hold'
  | 'cancelled'
  | 'archived';

export interface JobOutputLog {
  id: string;
  timestamp: string;
  sheetId: string;
  completedPieces: number;
  usedAreaSqft: number;
  remnantAreaSqft: number;
  wasteAreaSqft: number;
  remnantDimensions: string;
  note: string;
  recordedBy: string;
}

export interface ProductionJob {
  id: string;
  jobNumber: string;
  branchId: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  sheetRecordIds: string[];
  sheetCodes: string[];
  requiredPieceLabels: string[];
  targetPieces: number;
  recordedCompletedPieces: number;
  targetAreaSqft: number;
  usedAreaSqft: number;
  remnantAreaSqft: number;
  wasteAreaSqft: number;
  remnantNotes: string;
  assignedRecorder: string;
  machineLabel: string;
  scheduledDate: string;
  stage: JobStage;
  logs: JobOutputLog[];
  createdAt: string;
  updatedAt: string;
}

export type QualityDisposition = 'pending' | 'accepted' | 'rework' | 'rejected' | 'hold';
export type ReleaseStatus = 'pending_review' | 'released_for_packing' | 'packed' | 'dispatched' | 'held' | 'rejected';

export interface QualityInspection {
  id: string;
  inspectionNumber: string;
  branchId: string;
  jobId: string;
  jobNumber: string;
  orderId: string;
  orderNumber: string;
  pieceId: string;
  totalInspected: number;
  acceptedQty: number;
  rejectedQty: number;
  reworkQty: number;
  disposition: QualityDisposition;
  visualObservation: string;
  reviewerName: string;
  packagingRecord: string;
  crateCount: number;
  releaseStatus: ReleaseStatus;
  inspectionDate: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceStatus = 'draft' | 'posted' | 'partially_paid' | 'paid' | 'void';

export interface DispatchLineItem {
  pieceLabel: string;
  sku: string;
  qty: number;
  areaSqft: number;
  ratePerSqft: number;
  amount: number;
}

export interface PaymentEntry {
  id: string;
  date: string;
  amount: number;
  mode: 'Bank Transfer (Demo)' | 'UPI (Demo)' | 'Cheque (Demo)' | 'Cash (Demo)';
  reference: string;
  note: string;
}

export interface SalesInvoiceRecord {
  id: string;
  invoiceNumber: string;
  dispatchNumber: string;
  branchId: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  period: string; // YYYY-MM
  issueDate: string;
  deliveredItems: DispatchLineItem[];
  deliveredAreaSqft: number;
  invoiceSubtotal: number;
  taxPercent: number;
  taxLabel: string;
  taxAmount: number;
  invoiceTotal: number;
  payments: PaymentEntry[];
  paidAmount: number;
  balanceAmount: number;
  materialCost: number;
  jobExpense: number;
  estimatedMargin: number;
  status: InvoiceStatus;
  vehicleLabel: string;
  driverAlias: string;
  archived: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationLog {
  id: string;
  branchId: string;
  channel: 'whatsapp_demo' | 'local_reminder';
  recipientAlias: string;
  eventType: 'quote_ready' | 'stock_reserved' | 'job_update' | 'qa_release' | 'dispatch_ready' | 'invoice_due';
  referenceCode: string;
  messageBody: string;
  status: 'draft' | 'simulated_sent' | 'acknowledged';
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  branchId: string;
  module: ModuleKey;
  action: string;
  entityCode: string;
  summary: string;
  actorName: string;
  actorRole: DemoRole;
  reason?: string;
}

export interface AppSettings {
  companyName: string;
  tagline: string;
  website: string;
  defaultCurrency: string;
  defaultUnit: UnitSystem;
  defaultAreaUnit: AreaUnit;
  defaultTaxLabel: string;
  defaultTaxPercent: number;
  gstinDemo: string;
  invoiceFooterNote: string;
  numberPrefixes: {
    sku: string;
    sheet: string;
    order: string;
    job: string;
    inspection: string;
    invoice: string;
    dispatch: string;
    customer: string;
  };
  workingHours: string;
  lowStockThresholdSqft: number;
  wasteWarningPercent: number;
  theme: ThemeMode;
  notificationTemplates: {
    quote_ready: string;
    stock_reserved: string;
    job_update: string;
    qa_release: string;
    dispatch_ready: string;
    invoice_due: string;
  };
  referenceDictionaries: {
    finishes: string[];
    locations: string[];
    machines: string[];
    colours: { name: string; hex: string }[];
  };
}

export interface DatabaseState {
  schemaVersion: number;
  activeBranchId: string; // 'all' for combined admin view or specific branch id
  activeRole: DemoRole;
  activeUserName: string;
  settings: AppSettings;
  branches: Branch[];
  customers: Customer[];
  catalogue: GlassCatalogueItem[];
  sheets: SheetStock[];
  orders: OrderQuote[];
  jobs: ProductionJob[];
  inspections: QualityInspection[];
  invoices: SalesInvoiceRecord[];
  communications: CommunicationLog[];
  auditLog: AuditEntry[];
}
