import React, { useEffect } from 'react';
import { X, AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/store/useToastStore';

// ---- Button ----
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'xs' | 'sm' | 'md';
}

export function Button({ variant = 'secondary', size = 'sm', className, ...props }: ButtonProps) {
  const variants = {
    primary: 'bg-ice-600 hover:bg-ice-700 text-white border border-ice-700/20 shadow-xs disabled:opacity-50',
    secondary: 'bg-white dark:bg-charcoal-800 hover:bg-ice-50 dark:hover:bg-charcoal-700 text-charcoal-800 dark:text-charcoal-100 border border-charcoal-200 dark:border-charcoal-700 disabled:opacity-50',
    outline: 'bg-transparent hover:bg-ice-50 dark:hover:bg-charcoal-800 text-ice-700 dark:text-ice-300 border border-ice-300 dark:border-ice-700 disabled:opacity-50',
    ghost: 'bg-transparent hover:bg-charcoal-100 dark:hover:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300 border border-transparent disabled:opacity-50',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white border border-rose-700/20 disabled:opacity-50',
  };
  const sizes = {
    xs: 'px-2 py-1 text-xs rounded-md gap-1',
    sm: 'px-3 py-1.5 text-xs font-medium rounded-md gap-1.5',
    md: 'px-4 py-2 text-sm font-medium rounded-lg gap-2',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ice-500/40 whitespace-nowrap',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

// ---- Card ----
export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'bg-white dark:bg-charcoal-900 border border-charcoal-200/90 dark:border-charcoal-800 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

// ---- Badge / Status Pill ----
const STATUS_STYLES: Record<string, string> = {
  // Neutral
  draft: 'bg-charcoal-100 text-charcoal-700 border-charcoal-200 dark:bg-charcoal-800 dark:text-charcoal-300 dark:border-charcoal-700',
  archived: 'bg-charcoal-100 text-charcoal-500 border-charcoal-200 dark:bg-charcoal-800 dark:text-charcoal-400 dark:border-charcoal-700',
  inactive: 'bg-charcoal-100 text-charcoal-500 border-charcoal-200 dark:bg-charcoal-800 dark:text-charcoal-400 dark:border-charcoal-700',
  consumed: 'bg-charcoal-100 text-charcoal-600 border-charcoal-300 dark:bg-charcoal-800 dark:text-charcoal-400 dark:border-charcoal-700',
  void: 'bg-charcoal-200 text-charcoal-600 border-charcoal-300 dark:bg-charcoal-800 dark:text-charcoal-400 dark:border-charcoal-700 line-through',
  // Ice blue / Active
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  available: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  dispatched: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  packed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  released_for_packing: 'bg-ice-50 text-ice-700 border-ice-200 dark:bg-ice-900/40 dark:text-ice-300 dark:border-ice-700/60',
  ready_dispatch: 'bg-ice-100 text-ice-800 border-ice-300 dark:bg-ice-900/50 dark:text-ice-200 dark:border-ice-700/70',
  quoted: 'bg-ice-50 text-ice-700 border-ice-200 dark:bg-ice-900/40 dark:text-ice-300 dark:border-ice-700/60',
  approved: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  reserved: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60',
  partially_reserved: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  in_production: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  queued: 'bg-charcoal-100 text-charcoal-700 border-charcoal-200 dark:bg-charcoal-800 dark:text-charcoal-300 dark:border-charcoal-700',
  sheet_issued: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60',
  cutting_recorded: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  edge_label_recorded: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800/60',
  output_logged: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60',
  posted: 'bg-ice-50 text-ice-700 border-ice-200 dark:bg-ice-900/40 dark:text-ice-300 dark:border-ice-700/60',
  simulated_sent: 'bg-ice-50 text-ice-700 border-ice-200 dark:bg-ice-900/40 dark:text-ice-300 dark:border-ice-700/60',
  acknowledged: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  // Warning
  qa_pending: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  pending: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  pending_review: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  partially_dispatched: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  partially_paid: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  rework: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/60',
  hold: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  held: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  on_hold: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  // Danger
  rejected: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
  overdue: 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const display = label ?? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.draft;
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border whitespace-nowrap',
        style,
        className
      )}
    >
      {display}
    </span>
  );
}

// ---- Form Field helpers ----
export function Label({ children, className, required }: { children: React.ReactNode; className?: string; required?: boolean }) {
  return (
    <label className={cn('block text-xs font-medium text-charcoal-700 dark:text-charcoal-300 mb-1', className)}>
      {children}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </label>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full px-3 py-1.5 text-sm rounded-md bg-white dark:bg-charcoal-950 border border-charcoal-300 dark:border-charcoal-700 text-charcoal-900 dark:text-charcoal-100 placeholder:text-charcoal-400 focus:outline-none focus:ring-2 focus:ring-ice-500/40 focus:border-ice-500',
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full px-2.5 py-1.5 text-sm rounded-md bg-white dark:bg-charcoal-950 border border-charcoal-300 dark:border-charcoal-700 text-charcoal-900 dark:text-charcoal-100 focus:outline-none focus:ring-2 focus:ring-ice-500/40 focus:border-ice-500',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full px-3 py-1.5 text-sm rounded-md bg-white dark:bg-charcoal-950 border border-charcoal-300 dark:border-charcoal-700 text-charcoal-900 dark:text-charcoal-100 placeholder:text-charcoal-400 focus:outline-none focus:ring-2 focus:ring-ice-500/40 focus:border-ice-500',
        className
      )}
      {...props}
    />
  );
}

// ---- Modal ----
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-charcoal-950/50 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className={cn(
          'relative w-full bg-white dark:bg-charcoal-900 border border-charcoal-200 dark:border-charcoal-700 rounded-xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-charcoal-200 dark:border-charcoal-800">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-charcoal-900 dark:text-white truncate">{title}</h2>
            {subtitle && <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-md text-charcoal-400 hover:text-charcoal-700 dark:hover:text-charcoal-200 hover:bg-charcoal-100 dark:hover:bg-charcoal-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

// ---- SlideOver Drawer ----
export function SlideOver({
  open,
  onClose,
  title,
  subtitle,
  children,
  width = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-charcoal-950/40" onClick={onClose} />
      <div
        className={cn(
          'relative w-full h-full bg-white dark:bg-charcoal-900 border-l border-charcoal-200 dark:border-charcoal-700 shadow-2xl flex flex-col',
          width
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-charcoal-200 dark:border-charcoal-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-charcoal-900 dark:text-white truncate">{title}</h2>
            {subtitle && <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close panel"
            className="p-1.5 rounded-md text-charcoal-400 hover:text-charcoal-700 dark:hover:text-charcoal-200 hover:bg-charcoal-100 dark:hover:bg-charcoal-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

// ---- Page Header ----
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-charcoal-900 dark:text-white">{title}</h1>
        {description && <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-0.5">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ---- Empty State ----
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-10 h-10 rounded-full bg-ice-50 dark:bg-charcoal-800 border border-ice-200 dark:border-charcoal-700 flex items-center justify-center text-ice-600 dark:text-ice-400 mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-sm font-medium text-charcoal-800 dark:text-charcoal-200">{title}</div>
      <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---- Toast Container ----
export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  if (toasts.length === 0) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
    error: <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
    info: <Info className="w-4 h-4 text-ice-500 shrink-0" />,
  };

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-lg bg-white dark:bg-charcoal-900 border border-charcoal-200 dark:border-charcoal-700 shadow-lg"
        >
          {iconMap[t.type]}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-charcoal-900 dark:text-white">{t.title}</div>
            {t.description && (
              <div className="text-[11px] text-charcoal-500 dark:text-charcoal-400 mt-0.5">{t.description}</div>
            )}
          </div>
          <button
            onClick={() => dismiss(t.id)}
            className="text-charcoal-400 hover:text-charcoal-600 dark:hover:text-charcoal-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

