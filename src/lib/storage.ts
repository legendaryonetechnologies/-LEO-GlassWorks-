import type { DatabaseState } from '@/types/domain';
import { createSeedData } from '@/data/seedData';

export const STORAGE_KEY = 'leo_glassworks_db_v1';
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Repository interface designed so an authorized production backend adapter
 * (REST / GraphQL / SQL) can replace LocalStorage later without rewriting UI pages.
 */
export interface GlassWorksRepository {
  load(): DatabaseState;
  save(state: DatabaseState): void;
  reset(): DatabaseState;
  exportJSON(state: DatabaseState): string;
  validateAndParseBackup(rawJson: string): { ok: true; data: DatabaseState } | { ok: false; error: string };
}

function validateIntegrity(data: unknown): { ok: true; data: DatabaseState } | { ok: false; error: string } {
  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'Backup JSON must be an object.' };
  }
  const db = data as Partial<DatabaseState>;
  const requiredArrays: (keyof DatabaseState)[] = [
    'branches',
    'customers',
    'catalogue',
    'sheets',
    'orders',
    'jobs',
    'inspections',
    'invoices',
    'communications',
    'auditLog',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(db[key])) {
      return { ok: false, error: `Missing or invalid "${String(key)}" array in backup.` };
    }
  }
  if (!db.settings || typeof db.settings !== 'object') {
    return { ok: false, error: 'Missing "settings" object in backup.' };
  }
  if (typeof db.schemaVersion !== 'number' || db.schemaVersion < 1) {
    return { ok: false, error: 'Invalid or unsupported schemaVersion.' };
  }

  // Cross-reference integrity checks
  const branchIds = new Set(db.branches!.map((b) => b.id));
  for (const c of db.customers!) {
    if (c.branchId && !branchIds.has(c.branchId)) {
      return { ok: false, error: `Customer "${c.code}" references unknown branch "${c.branchId}".` };
    }
  }
  const catIds = new Set(db.catalogue!.map((c) => c.id));
  for (const s of db.sheets!) {
    if (s.catalogueItemId && !catIds.has(s.catalogueItemId)) {
      return { ok: false, error: `Sheet "${s.sheetId}" references unknown catalogue item "${s.catalogueItemId}".` };
    }
    if (s.availableAreaSqft < 0 || s.reservedAreaSqft < 0) {
      return { ok: false, error: `Sheet "${s.sheetId}" has negative area values.` };
    }
  }
  const orderIds = new Set(db.orders!.map((o) => o.id));
  for (const j of db.jobs!) {
    if (j.orderId && !orderIds.has(j.orderId)) {
      return { ok: false, error: `Job "${j.jobNumber}" references unknown order "${j.orderId}".` };
    }
  }

  return { ok: true, data: db as DatabaseState };
}

export class LocalStorageRepository implements GlassWorksRepository {
  load(): DatabaseState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedData();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      const checked = validateIntegrity(parsed);
      if (!checked.ok) {
        console.warn('LEO GlassWorks: saved data failed validation, initializing seed.', checked.error);
        const seed = createSeedData();
        this.save(seed);
        return seed;
      }
      return checked.data;
    } catch {
      const seed = createSeedData();
      this.save(seed);
      return seed;
    }
  }

  save(state: DatabaseState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to persist LEO GlassWorks state to LocalStorage:', e);
    }
  }

  reset(): DatabaseState {
    const seed = createSeedData();
    this.save(seed);
    return seed;
  }

  exportJSON(state: DatabaseState): string {
    return JSON.stringify(state, null, 2);
  }

  validateAndParseBackup(rawJson: string): { ok: true; data: DatabaseState } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(rawJson);
      return validateIntegrity(parsed);
    } catch (err) {
      return { ok: false, error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unknown error'}` };
    }
  }
}

export const repository: GlassWorksRepository = new LocalStorageRepository();
