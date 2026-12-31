import { NavLink } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { cn } from '../../lib/utils';

function SidebarContent({ navGroups, workspaceLabel, onNavigate, onClose }) {
  return (
    <div className="flex h-full flex-col bg-sidebar border-r border-line">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-line shrink-0">
        <NavLink
          to={workspaceLabel === 'Technician' ? '/technician' : '/admin'}
          onClick={onNavigate}
          className="flex items-center gap-2.5 focus-visible:rounded-md"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white dark:bg-primary-accent dark:text-[#0B1610]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-ink">
              ProofLoop
            </span>
            <span className="block text-[11px] text-ink-secondary">
              {workspaceLabel} Console
            </span>
          </div>
        </NavLink>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-control p-1.5 text-ink-secondary hover:bg-elevated hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav aria-label={`${workspaceLabel} navigation`} className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {group.label}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-150',
                          isActive
                            ? 'bg-primary-soft text-primary dark:text-primary-accent'
                            : 'text-ink-secondary hover:bg-elevated hover:text-ink'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer Metadata */}
      <div className="px-5 py-4 border-t border-line text-xs text-ink-secondary shrink-0">
        <p className="font-medium text-ink">ProofLoop v0.2.0</p>
        <p className="mt-0.5 text-ink-muted">Evidence-First Copilot</p>
      </div>
    </div>
  );
}

export function Sidebar({ navGroups, workspaceLabel, mobileOpen, onClose }) {
  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        <SidebarContent navGroups={navGroups} workspaceLabel={workspaceLabel} />
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#101713]/50 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 max-w-[80vw] shadow-modal">
            <SidebarContent
              navGroups={navGroups}
              workspaceLabel={workspaceLabel}
              onNavigate={onClose}
              onClose={onClose}
            />
          </aside>
        </div>
      )}
    </>
  );
}
