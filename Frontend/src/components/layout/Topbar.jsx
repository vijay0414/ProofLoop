import { useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCircle,
} from 'lucide-react';
import {
  Badge,
  DropdownItem,
  DropdownMenu,
  DropdownSeparator,
  ThemeToggle,
} from '../ui';
import { useAuth } from '../../context/AuthContext';

export function Topbar({
  title,
  workspaceLabel,
  searchQuery,
  onSearchChange,
  onOpenMenu,
  apiOnline,
}) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const displayName = user?.name || user?.email || 'Account';
  const displayRole = user?.role || workspaceLabel;

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'PL';

  const profilePath =
    user?.role === 'admin'
      ? '/admin/settings'
      : user?.role === 'technician'
      ? '/technician/profile'
      : '/customer/profile';

  const handleLogout = async (close) => {
    close();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-sidebar/95 backdrop-blur px-4 sm:px-6 lg:px-8">
      {/* Left: Mobile Menu + Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-ink-secondary hover:bg-elevated hover:text-ink"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
        <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight text-ink">
          {title}
        </h1>
      </div>

      {/* Right: Search, Status, Notifications, Theme, Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Search Input (Desktop / Tablet) */}
        <div className="hidden md:flex items-center relative w-52 lg:w-64">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search view..."
            aria-label="Search current dashboard view"
            className="h-9 w-full rounded-control border border-line bg-canvas pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-primary dark:focus:border-primary-accent focus:outline-none focus:ring-2 focus:ring-primary-accent/25"
          />
        </div>

        {/* Live API Offline indicator (Admins only) */}
        {user?.role === 'admin' && apiOnline === false && (
          <Badge variant="warning" dot className="hidden xl:inline-flex">
            API Offline
          </Badge>
        )}

        {/* Notifications Dropdown */}
        <DropdownMenu
          align="right"
          className="w-72 p-0"
          trigger={
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line bg-surface text-ink-secondary hover:bg-elevated hover:text-ink transition-colors"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </span>
          }
        >
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Notifications</span>
            <Badge variant="neutral">0</Badge>
          </div>
          <div className="px-4 py-6 text-center space-y-1">
            <p className="text-sm font-medium text-ink">No live notifications yet</p>
            <p className="text-xs text-ink-secondary">
              Notifications for your account will appear here.
            </p>
          </div>
        </DropdownMenu>

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Role-locked Profile Dropdown (NO unrestricted console switching) */}
        <DropdownMenu
          align="right"
          className="w-56"
          trigger={
            <span className="inline-flex h-9 items-center gap-2 rounded-control border border-line bg-surface pl-1.5 pr-2.5 text-sm hover:bg-elevated transition-colors">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary dark:text-primary-accent">
                {initials}
              </span>
              <span className="hidden sm:inline max-w-[110px] truncate text-xs font-medium text-ink">
                {displayName}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            </span>
          }
        >
          {({ close }) => (
            <>
              <div className="px-3.5 py-2 border-b border-line mb-1">
                <p className="text-xs font-semibold text-ink truncate">{displayName}</p>
                <p className="text-[11px] text-ink-secondary capitalize truncate">
                  {displayRole} · {workspaceLabel} Console
                </p>
              </div>

              <DropdownItem
                icon={user?.role === 'admin' ? Settings : UserCircle}
                onClick={() => {
                  close();
                  navigate(profilePath);
                }}
              >
                {user?.role === 'admin' ? 'Settings' : 'My Profile'}
              </DropdownItem>

              <DropdownSeparator />

              <DropdownItem icon={LogOut} danger onClick={() => handleLogout(close)}>
                Sign Out
              </DropdownItem>
            </>
          )}
        </DropdownMenu>
      </div>
    </header>
  );
}
