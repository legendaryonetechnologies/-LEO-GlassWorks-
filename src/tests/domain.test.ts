import { describe, expect, it } from 'vitest';
import {
  calculateAreaSqft,
  calculateMargin,
  calculateOrderLine,
  calculateQuoteTotals,
  calculateWastePercent,
  sqftToSqm,
} from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { LocalStorageRepository } from '@/lib/storage';
import { createSeedData } from '@/data/seedData';

describe('LEO GlassWorks domain calculations', () => {
  it('calculates sheet area accurately in mm, in and ft', () => {
    expect(calculateAreaSqft(2440, 1830, 'mm')).toBeCloseTo(48.06, 2);
    expect(calculateAreaSqft(24, 36, 'in')).toBe(6);
    expect(calculateAreaSqft(8, 6, 'ft')).toBe(48);
    expect(sqftToSqm(100)).toBeCloseTo(9.29, 2);
  });

  it('calculates order line total with quantity and labour charge', () => {
    const res = calculateOrderLine({
      width: 1200,
      height: 900,
      unit: 'mm',
      qty: 4,
      ratePerSqft: 112,
      labourCharge: 1200,
    });
    expect(res.unitAreaSqft).toBeCloseTo(11.63, 2);
    expect(res.totalAreaSqft).toBeCloseTo(46.52, 2);
    expect(res.lineTotal).toBeCloseTo(6410.24, 2);
  });

  it('calculates quote totals with discount, extra charges and GST demo tax', () => {
    const totals = calculateQuoteTotals({
      items: [{ totalAreaSqft: 50, lineTotal: 10000 }],
      discountPercent: 10,
      taxPercent: 18,
      extraCharges: 500,
    });
    expect(totals.discountAmount).toBe(1000);
    expect(totals.taxableAmount).toBe(9500);
    expect(totals.taxAmount).toBe(1710);
    expect(totals.grandTotal).toBe(11210);
  });

  it('calculates waste percentage and safe zero denominator', () => {
    expect(calculateWastePercent(0, 0)).toBe(0);
    expect(calculateWastePercent(90, 10)).toBe(10);
  });

  it('calculates margin amount and percentage', () => {
    const m = calculateMargin(10000, 6000, 1000);
    expect(m.marginAmount).toBe(3000);
    expect(m.marginPercent).toBe(30);
  });
});

describe('LEO GlassWorks permissions matrix', () => {
  it('enforces role privileges accurately', () => {
    expect(canAccess('super_admin', 'settings', 'configure')).toBe(true);
    expect(canAccess('estimator', 'orders', 'create')).toBe(true);
    expect(canAccess('estimator', 'settings', 'configure')).toBe(false);
    expect(canAccess('stock_clerk', 'inventory', 'create')).toBe(true);
    expect(canAccess('stock_clerk', 'orders', 'approve')).toBe(false);
    expect(canAccess('qa_reviewer', 'quality', 'approve')).toBe(true);
    expect(canAccess('employee', 'settings', 'view')).toBe(false);
  });
});

describe('LEO GlassWorks seed data & backup integrity', () => {
  it('validates clean seed backup JSON and rejects corrupted backups', () => {
    const repo = new LocalStorageRepository();
    const seed = createSeedData();
    const json = repo.exportJSON(seed);
    const valid = repo.validateAndParseBackup(json);
    expect(valid.ok).toBe(true);

    const invalidJson = repo.validateAndParseBackup('{not valid json');
    expect(invalidJson.ok).toBe(false);

    const badRef = {
      ...seed,
      sheets: [{ ...seed.sheets[0], availableAreaSqft: -5 }],
    };
    const rejected = repo.validateAndParseBackup(JSON.stringify(badRef));
    expect(rejected.ok).toBe(false);
  });
});
