import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { canAccess, getRoleDefinition } from '@/lib/permissions';
import type { ModuleKey } from '@/types/domain';
import { Card } from '@/components/ui/Primitives';

export function PermissionGuard({ module, children }: { module: ModuleKey; children: React.ReactNode }) {
  const activeRole = useAppStore((s) => s.activeRole);
  if (canAccess(activeRole, module, 'view')) {
    return <>{children}</>;
  }
  const roleDef = getRoleDefinition(activeRole);
  return (
    <Card className="p-8 max-w-lg mx-auto mt-10 text-center">
      <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-3">
        <ShieldAlert className="w-5 h-5" />
      </div>
      <h2 className="text-base font-semibold text-charcoal-900 dark:text-white">Access Restricted for Demo Role</h2>
      <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-1.5 leading-relaxed">
        The current demo role <strong className="text-charcoal-700 dark:text-charcoal-200">{roleDef.label}</strong> does not have view access to the <code className="font-mono text-[11px] bg-charcoal-100 dark:bg-charcoal-800 px-1 rounded">{module}</code> module. Switch roles from the top-right selector to inspect this screen.
      </p>
      <div className="text-[11px] text-charcoal-400 mt-3">Demo roles — not secure authentication</div>
    </Card>
  );
}

