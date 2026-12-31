import { cn } from '../../lib/utils';
import { Skeleton } from './States';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  badge = null,
  isLoading = false,
  className,
}) {
  return (
    <div
      className={cn(
        'rounded-card border border-line bg-surface p-5 shadow-card transition-colors duration-150',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary truncate">
            {label}
          </p>
          {isLoading ? (
            <Skeleton className="h-8 w-20 mt-1" />
          ) : (
            <p className="text-2xl font-semibold tracking-tight text-ink tabular-nums">
              {value === null || value === undefined ? '—' : value}
            </p>
          )}
        </div>

        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary dark:text-primary-accent">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>

      {(hint || badge) && (
        <div className="mt-3 flex items-center justify-between gap-2 pt-3 border-t border-line">
          {hint ? (
            <p className="text-xs text-ink-secondary truncate">{hint}</p>
          ) : (
            <span />
          )}
          {badge}
        </div>
      )}
    </div>
  );
}
