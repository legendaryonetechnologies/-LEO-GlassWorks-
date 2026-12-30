import type { UnitSystem } from '@/types/domain';
import { formatDimensions } from '@/lib/calculations';

interface SheetPreviewProps {
  width: number;
  height: number;
  unit: UnitSystem;
  swatchHex?: string;
  label?: string;
  availableRatio?: number; // 0..1
  reservedRatio?: number; // 0..1
  className?: string;
}

/** Crisp proportional SVG visualization of a glass sheet with available/reserved overlay. */
export function SheetPreview({
  width,
  height,
  unit,
  swatchHex = '#BAE6FD',
  label,
  availableRatio,
  reservedRatio,
  className = '',
}: SheetPreviewProps) {
  const safeW = Math.max(1, width || 100);
  const safeH = Math.max(1, height || 100);
  const maxBoxW = 132;
  const maxBoxH = 74;
  const scale = Math.min(maxBoxW / safeW, maxBoxH / safeH);
  const rw = Math.max(24, safeW * scale);
  const rh = Math.max(18, safeH * scale);
  const x = (150 - rw) / 2;
  const y = (90 - rh) / 2;

  const hasSplit = typeof availableRatio === 'number' || typeof reservedRatio === 'number';
  const resPct = Math.min(1, Math.max(0, reservedRatio ?? 0));
  const resWidth = rw * resPct;

  return (
    <div className={`sheet-grid-bg rounded-md border border-charcoal-200/80 dark:border-charcoal-700/80 p-1.5 flex flex-col items-center justify-center ${className}`}>
      <svg viewBox="0 0 150 90" className="w-full h-20">
        <rect
          x={x}
          y={y}
          width={rw}
          height={rh}
          rx="2"
          fill={swatchHex}
          fillOpacity="0.45"
          stroke="#0284C7"
          strokeWidth="1.2"
        />
        {hasSplit && resWidth > 1 && (
          <rect
            x={x}
            y={y}
            width={resWidth}
            height={rh}
            rx="1"
            fill="#4F46E5"
            fillOpacity="0.32"
            stroke="#4F46E5"
            strokeWidth="0.9"
            strokeDasharray="3 2"
          />
        )}
        <line x1={x + 4} y1={y + rh - 5} x2={x + Math.min(rw - 4, 24)} y2={y + 5} stroke="#ffffff" strokeOpacity="0.65" strokeWidth="1.2" />
        <text x="75" y={Math.max(10, y - 3)} textAnchor="middle" fontSize="8" fill="currentColor" className="text-charcoal-500 dark:text-charcoal-400">
          {formatDimensions(width, height, unit)}
        </text>
        {label && (
          <text x="75" y={y + rh / 2 + 3} textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#0F172A">
            {label}
          </text>
        )}
      </svg>
    </div>
  );
}

