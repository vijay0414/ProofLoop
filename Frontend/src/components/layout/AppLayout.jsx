import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { useHealthCheck } from '../../hooks/useHealthCheck';
import { useAuth } from '../../context/AuthContext';
import {
  ADMIN_NAV_GROUPS,
  CUSTOMER_NAV_GROUPS,
  ROUTE_TITLES,
  TECHNICIAN_NAV_GROUPS,
} from '../../config/navigation';

export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const { pathname } = useLocation();
  const { user } = useAuth();
  const health = useHealthCheck();

  const role = user?.role;
  const navGroups =
    role === 'admin'
      ? ADMIN_NAV_GROUPS
      : role === 'technician'
      ? TECHNICIAN_NAV_GROUPS
      : CUSTOMER_NAV_GROUPS;

  const workspaceLabel =
    role === 'admin' ? 'Admin' : role === 'technician' ? 'Technician' : 'Customer';

  const title = ROUTE_TITLES[pathname] || 'ProofLoop';
  const apiOnline = health.isLoading ? null : Boolean(health.data?.status === 'ok');

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Sidebar
        navGroups={navGroups}
        workspaceLabel={workspaceLabel}
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        <Topbar
          title={title}
          workspaceLabel={workspaceLabel}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMenu={() => setMobileMenuOpen(true)}
          apiOnline={apiOnline}
        />

        <main className="flex-1">
          <Outlet context={{ health, searchQuery, setSearchQuery }} />
        </main>
      </div>
    </div>
  );
}
