import { cn } from '../../lib/utils';

const VARIANT_CLASSES = {
  neutral:
    'bg-elevated text-ink-secondary border-line',
  primary:
    'bg-primary-soft text-primary border-primary/20 dark:text-primary-accent dark:border-primary-accent/30',
  success:
    'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
  warning:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  danger:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60',
  info:
    'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
};

const DOT_CLASSES = {
  neutral: 'bg-ink-secondary',
  primary: 'bg-primary dark:bg-primary-accent',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  info: 'bg-sky-500',
};

export function Badge({ className, variant = 'neutral', dot = false, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral,
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full shrink-0', DOT_CLASSES[variant] || DOT_CLASSES.neutral)}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
