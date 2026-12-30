import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { PermissionGuard } from '@/components/layout/PermissionGuard';
import { ToastContainer } from '@/components/ui/Primitives';
import { DashboardPage } from '@/pages/DashboardPage';
import { CataloguePage } from '@/pages/CataloguePage';
import { InventoryPage } from '@/pages/InventoryPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { ProductionPage } from '@/pages/ProductionPage';
import { QualityPage } from '@/pages/QualityPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { CommunicationsPage } from '@/pages/CommunicationsPage';
import { AssistantPage } from '@/pages/AssistantPage';
import { SettingsPage } from '@/pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<PermissionGuard module="dashboard"><DashboardPage /></PermissionGuard>} />
          <Route path="/catalogue" element={<PermissionGuard module="catalogue"><CataloguePage /></PermissionGuard>} />
          <Route path="/inventory" element={<PermissionGuard module="inventory"><InventoryPage /></PermissionGuard>} />
          <Route path="/orders" element={<PermissionGuard module="orders"><OrdersPage /></PermissionGuard>} />
          <Route path="/production" element={<PermissionGuard module="production"><ProductionPage /></PermissionGuard>} />
          <Route path="/quality" element={<PermissionGuard module="quality"><QualityPage /></PermissionGuard>} />
          <Route path="/reports" element={<PermissionGuard module="reports"><ReportsPage /></PermissionGuard>} />
          <Route path="/customers" element={<PermissionGuard module="customers"><CustomersPage /></PermissionGuard>} />
          <Route path="/communications" element={<PermissionGuard module="communications"><CommunicationsPage /></PermissionGuard>} />
          <Route path="/assistant" element={<PermissionGuard module="assistant"><AssistantPage /></PermissionGuard>} />
          <Route path="/settings" element={<PermissionGuard module="settings"><SettingsPage /></PermissionGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <ToastContainer />
    </BrowserRouter>
  );
}

