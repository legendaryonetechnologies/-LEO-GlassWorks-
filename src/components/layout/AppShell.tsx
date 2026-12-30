import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  Boxes,
  ClipboardList,
  Scissors,
  ShieldCheck,
  BarChart3,
  Users,
  MessageSquare,
  Sparkles,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  Building2,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { canAccess, DEMO_ROLES, getRoleDefinition } from '@/lib/permissions';
import type { ModuleKey } from '@/types/domain';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { cn, todayISO } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  module: ModuleKey;
  badgeKey?: 'overdue' | 'held' | 'qa';
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/catalogue', label: 'Glass Catalogue', icon: Layers, module: 'catalogue' },
      { to: '/inventory', label: 'Sheet Inventory', icon: Boxes, module: 'inventory', badgeKey: 'held' },
      { to: '/orders', label: 'Orders & Quotes', icon: ClipboardList, module: 'orders', badgeKey: 'overdue' },
      { to: '/production', label: 'Production Jobs', icon: Scissors, module: 'production' },
      { to: '/quality', label: 'Quality & Packing', icon: ShieldCheck, module: 'quality', badgeKey: 'qa' },
    ],
  },
  {
    title: 'Commercial & Intelligence',
    items: [
      { to: '/reports', label: 'Sales & Reports', icon: BarChart3, module: 'reports' },
      { to: '/customers', label: 'Customers', icon: Users, module: 'customers' },
      { to: '/communications', label: 'Communications', icon: MessageSquare, module: 'communications' },
      { to: '/assistant', label: 'Local AI Assistant', icon: Sparkles, module: 'assistant' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/settings', label: 'Settings & Backup', icon: Settings, module: 'settings' },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Operational Dashboard',
  '/catalogue': '01. Glass Catalogue & Dimensions',
  '/inventory': '02. Sheet Inventory',
  '/orders': '03. Orders & Quote Builder',
  '/production': '04. Production Job Records',
  '/quality': '05. Quality & Packing',
  '/reports': '06. Sales, Dispatch & Cost Reports',
  '/customers': 'Customers Directory',
  '/communications': 'Local Communications (Demo)',
  '/assistant': 'Local Assistant (Simulated)',
  '/settings': 'Settings, Roles & Data Management',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const {
    activeBranchId,
    activeRole,
    activeUserName,
    branches,
    catalogue,
    sheets,
    orders,
    jobs,
    inspections,
    invoices,
    customers,
    settings,
    setActiveBranch,
    setActiveRole,
    toggleTheme,
  } = useAppStore();

  const today = todayISO();
  const scopedOrders = useMemo(() => filterByBranch(orders, activeBranchId), [orders, activeBranchId]);
  const scopedSheets = useMemo(() => filterByBranch(sheets, activeBranchId), [sheets, activeBranchId]);
  const scopedInspections = useMemo(() => filterByBranch(inspections, activeBranchId), [inspections, activeBranchId]);

  const overdueOrders = useMemo(
    () =>
      scopedOrders.filter(
        (o) =>
          o.dueDate < today &&
          !['dispatched', 'cancelled', 'archived'].includes(o.status)
      ),
    [scopedOrders, today]
  );
  const heldSheets = useMemo(() => scopedSheets.filter((s) => s.status === 'held'), [scopedSheets]);
  const qaPending = useMemo(
    () => scopedInspections.filter((q) => !q.archived && ['pending', 'rework', 'hold'].includes(q.disposition)),
    [scopedInspections]
  );

  const badges = {
    overdue: overdueOrders.length,
    held: heldSheets.length,
    qa: qaPending.length,
  };

  const totalAlerts = badges.overdue + badges.held + badges.qa;

  // Global Search Results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; code: string; label: string; to: string }[] = [];
    catalogue
      .filter((c) => c.sku.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) => results.push({ type: 'SKU', code: c.sku, label: c.name, to: '/catalogue' }));
    sheets
      .filter((s) => s.sheetId.toLowerCase().includes(q) || s.sku.toLowerCase().includes(q) || s.sourceLot.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((s) => results.push({ type: 'Sheet', code: s.sheetId, label: `${s.sku} · ${s.location}`, to: '/inventory' }));
    orders
      .filter((o) => o.orderNumber.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((o) => results.push({ type: 'Order', code: o.orderNumber, label: o.customerName, to: '/orders' }));
    jobs
      .filter((j) => j.jobNumber.toLowerCase().includes(q) || j.orderNumber.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((j) => results.push({ type: 'Job', code: j.jobNumber, label: `${j.orderNumber} · ${j.stage}`, to: '/production' }));
    inspections
      .filter((i) => i.inspectionNumber.toLowerCase().includes(q) || i.pieceId.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((i) => results.push({ type: 'QA', code: i.inspectionNumber, label: i.pieceId, to: '/quality' }));
    invoices
      .filter((inv) => inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((inv) => results.push({ type: 'Invoice', code: inv.invoiceNumber, label: inv.customerName, to: '/reports' }));
    customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((c) => results.push({ type: 'Customer', code: c.code, label: c.name, to: '/customers' }));
    return results.slice(0, 10);
  }, [searchQuery, catalogue, sheets, orders, jobs, inspections, invoices, customers]);

  const roleDef = getRoleDefinition(activeRole);
  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'LEO GlassWorks';

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className={cn('h-14 flex items-center justify-between px-3 border-b border-charcoal-200 dark:border-charcoal-800 shrink-0', collapsed && !isMobile && 'justify-center px-2')}>
        <BrandLogo compact={collapsed && !isMobile} />
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-md text-charcoal-500 hover:bg-charcoal-100 dark:hover:bg-charcoal-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          !collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar"
              className="p-1 rounded-md text-charcoal-400 hover:text-charcoal-700 dark:hover:text-charcoal-200 hover:bg-charcoal-100 dark:hover:bg-charcoal-800 cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {collapsed && !isMobile && (
        <div className="flex justify-center py-2 border-b border-charcoal-100 dark:border-charcoal-800/80">
          <button
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            className="p-1.5 rounded-md text-charcoal-400 hover:text-charcoal-700 dark:hover:text-charcoal-200 hover:bg-charcoal-100 dark:hover:bg-charcoal-800 cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => canAccess(activeRole, item.module, 'view'));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-charcoal-400 dark:text-charcoal-500">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const badgeCount = item.badgeKey ? badges[item.badgeKey] : 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => isMobile && setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors',
                          collapsed && !isMobile && 'justify-center px-2',
                          isActive
                            ? 'bg-ice-50 dark:bg-ice-900/40 text-ice-700 dark:text-ice-300 border border-ice-200/80 dark:border-ice-700/50'
                            : 'text-charcoal-600 dark:text-charcoal-400 hover:bg-charcoal-100/80 dark:hover:bg-charcoal-800/70 hover:text-charcoal-900 dark:hover:text-charcoal-100 border border-transparent'
                        )
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {badgeCount > 0 && (
                            <span
                              className={cn(
                                'px-1.5 py-0.5 text-[10px] font-semibold rounded-full tabular-nums',
                                item.badgeKey === 'overdue'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              )}
                            >
                              {badgeCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className={cn('p-3 border-t border-charcoal-200 dark:border-charcoal-800 shrink-0', collapsed && !isMobile && 'px-2 text-center')}>
        {!collapsed || isMobile ? (
          <div className="space-y-1">
            <div className="text-[10px] font-medium text-charcoal-500 dark:text-charcoal-400">
              Demo Session · Local Storage
            </div>
            <div className="text-[10px] text-charcoal-400 dark:text-charcoal-500">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="text-ice-600 dark:text-ice-400 hover:underline font-medium"
              >
                Legendary One
              </a>
            </div>
          </div>
        ) : (
          <div className="text-[9px] text-charcoal-400 font-semibold">L1</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-ice-50 dark:bg-charcoal-950 text-charcoal-900 dark:text-charcoal-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col shrink-0 bg-white dark:bg-charcoal-900 border-r border-charcoal-200 dark:border-charcoal-800 transition-all duration-200 no-print sticky top-0 h-screen',
          collapsed ? 'w-[60px]' : 'w-60'
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div className="fixed inset-0 bg-charcoal-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-64 bg-white dark:bg-charcoal-900 border-r border-charcoal-200 dark:border-charcoal-800 z-10">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-14 sticky top-0 z-30 bg-white/95 dark:bg-charcoal-900/95 backdrop-blur-sm border-b border-charcoal-200 dark:border-charcoal-800 px-3 sm:px-5 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-charcoal-600 dark:text-charcoal-300 hover:bg-charcoal-100 dark:hover:bg-charcoal-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-charcoal-500 dark:text-charcoal-400 truncate">
              <span className="font-medium text-charcoal-700 dark:text-charcoal-300">LEO GlassWorks</span>
              <span>/</span>
              <span className="font-semibold text-charcoal-900 dark:text-white truncate">{currentTitle}</span>
            </div>
            <div className="sm:hidden font-semibold text-sm truncate text-charcoal-900 dark:text-white">
              {currentTitle}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search */}
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-charcoal-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search SKU, sheet, order, job..."
                className="w-56 lg:w-64 pl-8 pr-3 py-1.5 text-xs rounded-md bg-charcoal-50 dark:bg-charcoal-950 border border-charcoal-200 dark:border-charcoal-700 focus:outline-none focus:ring-2 focus:ring-ice-500/40 focus:border-ice-500"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-lg bg-white dark:bg-charcoal-900 border border-charcoal-200 dark:border-charcoal-700 shadow-xl py-1.5 z-40">
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-charcoal-500">No matching local records.</div>
                  ) : (
                    searchResults.map((r, idx) => (
                      <button
                        key={idx}
                        onMouseDown={() => {
                          navigate(r.to);
                          setSearchQuery('');
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-ice-50 dark:hover:bg-charcoal-800 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-charcoal-900 dark:text-white truncate">{r.code}</div>
                          <div className="text-[11px] text-charcoal-500 truncate">{r.label}</div>
                        </div>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-charcoal-100 dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300 shrink-0">
                          {r.type}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Branch Selector */}
            <div className="hidden sm:flex items-center gap-1.5 bg-charcoal-50 dark:bg-charcoal-950 border border-charcoal-200 dark:border-charcoal-700 rounded-md px-2 py-1">
              <Building2 className="w-3.5 h-3.5 text-ice-600 dark:text-ice-400 shrink-0" />
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranch(e.target.value)}
                aria-label="Active branch"
                className="text-xs bg-transparent focus:outline-none text-charcoal-800 dark:text-charcoal-200 cursor-pointer max-w-[140px]"
              >
                <option value="all">All Branches</option>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>{b.city} ({b.code})</option>
                ))}
              </select>
            </div>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="p-1.5 rounded-md border border-charcoal-200 dark:border-charcoal-700 bg-white dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300 hover:bg-ice-50 dark:hover:bg-charcoal-700 cursor-pointer"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Alerts Popover */}
            <div className="relative">
              <button
                onClick={() => { setNotifOpen((v) => !v); setRoleOpen(false); }}
                aria-label="Alerts"
                className="relative p-1.5 rounded-md border border-charcoal-200 dark:border-charcoal-700 bg-white dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300 hover:bg-ice-50 dark:hover:bg-charcoal-700 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {totalAlerts > 9 ? '9+' : totalAlerts}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-lg bg-white dark:bg-charcoal-900 border border-charcoal-200 dark:border-charcoal-700 shadow-xl z-40 overflow-hidden">
                  <div className="px-3 py-2 border-b border-charcoal-200 dark:border-charcoal-800 flex items-center justify-between">
                    <span className="text-xs font-semibold">Local Operational Alerts</span>
                    <button onClick={() => setNotifOpen(false)} className="text-charcoal-400 hover:text-charcoal-600 cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-charcoal-100 dark:divide-charcoal-800">
                    {totalAlerts === 0 && (
                      <div className="p-4 text-xs text-charcoal-500 text-center">No active alerts in current branch scope.</div>
                    )}
                    {overdueOrders.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => { navigate('/orders'); setNotifOpen(false); }}
                        className="w-full text-left px-3 py-2.5 hover:bg-rose-50/50 dark:hover:bg-charcoal-800 flex items-start gap-2 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                        <div className="text-[11px]">
                          <div className="font-semibold text-charcoal-900 dark:text-white">Overdue: {o.orderNumber}</div>
                          <div className="text-charcoal-500">{o.customerName} · Due {o.dueDate}</div>
                        </div>
                      </button>
                    ))}
                    {heldSheets.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => { navigate('/inventory'); setNotifOpen(false); }}
                        className="w-full text-left px-3 py-2.5 hover:bg-amber-50/50 dark:hover:bg-charcoal-800 flex items-start gap-2 cursor-pointer"
                      >
                        <Boxes className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
                        <div className="text-[11px]">
                          <div className="font-semibold text-charcoal-900 dark:text-white">Held Sheet: {s.sheetId}</div>
                          <div className="text-charcoal-500">{s.sku} · {s.condition}</div>
                        </div>
                      </button>
                    ))}
                    {qaPending.map((q) => (
                      <button
                        key={q.id}
                        onClick={() => { navigate('/quality'); setNotifOpen(false); }}
                        className="w-full text-left px-3 py-2.5 hover:bg-ice-50/50 dark:hover:bg-charcoal-800 flex items-start gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-ice-600 mt-0.5 shrink-0" />
                        <div className="text-[11px]">
                          <div className="font-semibold text-charcoal-900 dark:text-white">QA {q.disposition}: {q.inspectionNumber}</div>
                          <div className="text-charcoal-500">{q.pieceId} · {q.jobNumber}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div className="relative">
              <button
                onClick={() => { setRoleOpen((v) => !v); setNotifOpen(false); }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-md border border-charcoal-200 dark:border-charcoal-700 bg-white dark:bg-charcoal-800 hover:bg-ice-50 dark:hover:bg-charcoal-700 cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-charcoal-900 dark:bg-ice-600 text-ice-200 dark:text-white flex items-center justify-center text-[10px] font-bold">
                  {activeUserName.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <div className="text-[11px] font-semibold text-charcoal-900 dark:text-white max-w-[110px] truncate">{activeUserName}</div>
                  <div className="text-[10px] text-ice-600 dark:text-ice-300 truncate">{roleDef.label}</div>
                </div>
              </button>
              {roleOpen && (
                <div className="absolute right-0 mt-1.5 w-72 rounded-lg bg-white dark:bg-charcoal-900 border border-charcoal-200 dark:border-charcoal-700 shadow-xl z-40 overflow-hidden">
                  <div className="px-3 py-2 border-b border-charcoal-200 dark:border-charcoal-800 bg-charcoal-50 dark:bg-charcoal-800/60">
                    <div className="text-[11px] font-semibold text-charcoal-900 dark:text-white flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-ice-600" />
                      Switch Demo Role
                    </div>
                    <div className="text-[10px] text-charcoal-500 mt-0.5">Demo roles — not secure authentication</div>
                  </div>
                  <div className="max-h-80 overflow-y-auto py-1">
                    {DEMO_ROLES.map((role) => (
                      <button
                        key={role.id}
                        onClick={() => {
                          setActiveRole(role.id);
                          setRoleOpen(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-2 hover:bg-ice-50 dark:hover:bg-charcoal-800 transition-colors cursor-pointer',
                          activeRole === role.id && 'bg-ice-50 dark:bg-ice-900/30'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-charcoal-900 dark:text-white">{role.label}</span>
                          {activeRole === role.id && (
                            <span className="text-[10px] font-semibold text-ice-600 dark:text-ice-300">Active</span>
                          )}
                        </div>
                        <div className="text-[10px] text-charcoal-500 dark:text-charcoal-400 mt-0.5">{role.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

