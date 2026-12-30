import type { ActionKey, DemoRole, ModuleKey } from '@/types/domain';

export interface RoleDefinition {
  id: DemoRole;
  label: string;
  description: string;
  defaultName: string;
}

export const DEMO_ROLES: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    description: 'Full access across all branches, modules, approvals and settings.',
    defaultName: 'Aravind Sundaram',
  },
  {
    id: 'business_admin',
    label: 'Business Admin',
    description: 'Full operational access with branch configuration and exports.',
    defaultName: 'Meenakshi Iyer',
  },
  {
    id: 'owner',
    label: 'Owner',
    description: 'Executive visibility, approvals, pricing and profitability reports.',
    defaultName: 'Karthik Narayanan',
  },
  {
    id: 'estimator',
    label: 'Estimator',
    description: 'Catalogue lookups, customer quotes and commercial area calculations.',
    defaultName: 'Priya Balasubramanian',
  },
  {
    id: 'stock_clerk',
    label: 'Stock Clerk',
    description: 'Sheet receiving, offcut logging, reservations and movements.',
    defaultName: 'Senthil Murugan',
  },
  {
    id: 'production_recorder',
    label: 'Production Recorder',
    description: 'Logs job stages, completed pieces, remnants and waste.',
    defaultName: 'Vignesh Kumar',
  },
  {
    id: 'qa_reviewer',
    label: 'QA Reviewer',
    description: 'Piece inspection, accept/rework/hold disposition and packing release.',
    defaultName: 'Divya Krishnan',
  },
  {
    id: 'dispatcher',
    label: 'Dispatcher',
    description: 'Partial shipments, dispatch documents and customer notifications.',
    defaultName: 'Ramesh Babu',
  },
  {
    id: 'employee',
    label: 'Employee',
    description: 'Standard read access to dashboard, catalogue, stock and jobs.',
    defaultName: 'Anitha Rajan',
  },
];

const ALL_ACTIONS: ActionKey[] = ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export', 'configure'];
const ALL_MODULES: ModuleKey[] = [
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

function fullAccess(): Record<ModuleKey, ActionKey[]> {
  const map = {} as Record<ModuleKey, ActionKey[]>;
  for (const m of ALL_MODULES) map[m] = [...ALL_ACTIONS];
  return map;
}

export const PERMISSIONS_MATRIX: Record<DemoRole, Partial<Record<ModuleKey, ActionKey[]>>> = {
  super_admin: fullAccess(),
  business_admin: fullAccess(),
  owner: {
    dashboard: ['view', 'export'],
    catalogue: ['view', 'create', 'edit', 'approve', 'export'],
    inventory: ['view', 'approve', 'export'],
    orders: ['view', 'create', 'edit', 'approve', 'export'],
    production: ['view', 'approve', 'review', 'export'],
    quality: ['view', 'approve', 'review', 'export'],
    reports: ['view', 'export'],
    customers: ['view', 'create', 'edit', 'export'],
    communications: ['view', 'create', 'edit', 'export'],
    assistant: ['view'],
    settings: ['view', 'configure'],
  },
  estimator: {
    dashboard: ['view'],
    catalogue: ['view', 'export'],
    inventory: ['view'],
    orders: ['view', 'create', 'edit', 'export'],
    production: ['view'],
    quality: ['view'],
    reports: ['view', 'export'],
    customers: ['view', 'create', 'edit'],
    communications: ['view', 'create', 'edit'],
    assistant: ['view'],
  },
  stock_clerk: {
    dashboard: ['view'],
    catalogue: ['view'],
    inventory: ['view', 'create', 'edit', 'archive', 'export'],
    orders: ['view'],
    production: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
  },
  production_recorder: {
    dashboard: ['view'],
    catalogue: ['view'],
    inventory: ['view', 'edit'],
    orders: ['view'],
    production: ['view', 'create', 'edit', 'export'],
    quality: ['view'],
    assistant: ['view'],
  },
  qa_reviewer: {
    dashboard: ['view'],
    catalogue: ['view'],
    orders: ['view'],
    production: ['view', 'review'],
    quality: ['view', 'create', 'edit', 'approve', 'review', 'export'],
    reports: ['view', 'export'],
    communications: ['view', 'create'],
    assistant: ['view'],
  },
  dispatcher: {
    dashboard: ['view'],
    orders: ['view', 'edit'],
    quality: ['view'],
    reports: ['view', 'create', 'edit', 'export'],
    customers: ['view'],
    communications: ['view', 'create', 'edit'],
    assistant: ['view'],
  },
  employee: {
    dashboard: ['view'],
    catalogue: ['view'],
    inventory: ['view'],
    orders: ['view'],
    production: ['view'],
    quality: ['view'],
    customers: ['view'],
    assistant: ['view'],
  },
};

export function canAccess(role: DemoRole, module: ModuleKey, action: ActionKey = 'view'): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module];
  if (!allowed) return false;
  return allowed.includes(action);
}

export function getRoleDefinition(role: DemoRole): RoleDefinition {
  return DEMO_ROLES.find((r) => r.id === role) ?? DEMO_ROLES[0];
}
