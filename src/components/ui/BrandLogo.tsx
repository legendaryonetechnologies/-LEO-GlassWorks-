import { useState } from 'react';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
  showTagline?: boolean;
}

export function BrandLogo({ compact = false, className, showTagline = false }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      {!imgFailed ? (
        <img
          src="/logo.png"
          alt="Legendary One"
          onError={() => setImgFailed(true)}
          className={cn(
            'rounded-md object-contain shrink-0 bg-white/95 p-0.5 border border-charcoal-200 dark:border-charcoal-700',
            compact ? 'h-8 w-8' : 'h-9 w-9'
          )}
        />
      ) : (
        <div
          className={cn(
            'rounded-md bg-charcoal-900 dark:bg-ice-500 text-ice-200 dark:text-white flex items-center justify-center font-bold text-xs shrink-0 border border-ice-400/40',
            compact ? 'h-8 w-8' : 'h-9 w-9'
          )}
        >
          L1
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-semibold text-sm tracking-tight text-charcoal-900 dark:text-white truncate">
            LEO GlassWorks
          </div>
          {showTagline ? (
            <div className="text-[10px] text-charcoal-500 dark:text-charcoal-400 truncate">
              Where Innovation Meets Excellence
            </div>
          ) : (
            <div className="text-[10px] text-ice-600 dark:text-ice-300 font-medium truncate">
              Powered by Legendary One
            </div>
          )}
        </div>
      )}
    </div>
  );
}

