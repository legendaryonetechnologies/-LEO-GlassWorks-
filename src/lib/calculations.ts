import type { UnitSystem, OrderLineItem, AreaUnit } from '@/types/domain';
import { round2 } from './utils';

const MM_TO_FT = 1 / 304.8;
const IN_TO_FT = 1 / 12;
const SQFT_TO_SQM = 0.09290304;

export function toFeet(value: number, unit: UnitSystem): number {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  if (unit === 'mm') return safe * MM_TO_FT;
  if (unit === 'in') return safe * IN_TO_FT;
  return safe;
}

export function toMm(value: number, unit: UnitSystem): number {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  if (unit === 'mm') return safe;
  if (unit === 'in') return safe * 25.4;
  return safe * 304.8;
}

export function calculateAreaSqft(width: number, height: number, unit: UnitSystem): number {
  const wFt = toFeet(width, unit);
  const hFt = toFeet(height, unit);
  return round2(wFt * hFt);
}

export function sqftToSqm(sqft: number): number {
  return round2(sqft * SQFT_TO_SQM);
}

export function formatArea(sqft: number, areaUnit: AreaUnit = 'sqft'): string {
  if (areaUnit === 'sqm') {
    return `${sqftToSqm(sqft).toFixed(2)} m²`;
  }
  return `${round2(sqft).toFixed(2)} sq.ft`;
}

export function formatDimensions(width: number, height: number, unit: UnitSystem): string {
  return `${round2(width)} × ${round2(height)} ${unit}`;
}

export function calculateOrderLine(params: {
  width: number;
  height: number;
  unit: UnitSystem;
  qty: number;
  ratePerSqft: number;
  labourCharge: number;
}): { unitAreaSqft: number; totalAreaSqft: number; lineTotal: number } {
  const qty = Math.max(1, Math.floor(params.qty || 1));
  const unitAreaSqft = calculateAreaSqft(params.width, params.height, params.unit);
  const totalAreaSqft = round2(unitAreaSqft * qty);
  const materialAmount = round2(totalAreaSqft * Math.max(0, params.ratePerSqft || 0));
  const lineTotal = round2(materialAmount + Math.max(0, params.labourCharge || 0));
  return { unitAreaSqft, totalAreaSqft, lineTotal };
}

export function calculateQuoteTotals(params: {
  items: Pick<OrderLineItem, 'totalAreaSqft' | 'lineTotal'>[];
  discountPercent: number;
  taxPercent: number;
  extraCharges: number;
}): {
  totalAreaSqft: number;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
} {
  const totalAreaSqft = round2(params.items.reduce((sum, i) => sum + (i.totalAreaSqft || 0), 0));
  const subtotal = round2(params.items.reduce((sum, i) => sum + (i.lineTotal || 0), 0));
  const discPct = Math.min(100, Math.max(0, params.discountPercent || 0));
  const discountAmount = round2((subtotal * discPct) / 100);
  const extra = Math.max(0, params.extraCharges || 0);
  const taxableAmount = round2(Math.max(0, subtotal - discountAmount + extra));
  const taxPct = Math.min(50, Math.max(0, params.taxPercent || 0));
  const taxAmount = round2((taxableAmount * taxPct) / 100);
  const grandTotal = round2(taxableAmount + taxAmount);
  return { totalAreaSqft, subtotal, discountAmount, taxableAmount, taxAmount, grandTotal };
}

export function calculateWastePercent(usedAreaSqft: number, wasteAreaSqft: number): number {
  const denom = usedAreaSqft + wasteAreaSqft;
  if (denom <= 0) return 0;
  return round2((wasteAreaSqft / denom) * 100);
}

export function calculateMargin(revenueExTax: number, materialCost: number, jobExpense: number): {
  marginAmount: number;
  marginPercent: number;
} {
  const marginAmount = round2(revenueExTax - materialCost - jobExpense);
  const marginPercent = revenueExTax > 0 ? round2((marginAmount / revenueExTax) * 100) : 0;
  return { marginAmount, marginPercent };
}
