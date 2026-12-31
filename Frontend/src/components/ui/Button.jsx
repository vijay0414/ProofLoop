import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-white hover:bg-primary-hover border border-transparent shadow-sm dark:bg-primary-accent dark:text-[#0B1610] dark:hover:bg-[#1EB356]',
  secondary:
    'bg-elevated text-ink hover:bg-line/70 border border-line',
  outline:
    'bg-transparent text-ink hover:bg-elevated border border-line-strong',
  ghost:
    'bg-transparent text-ink-secondary hover:text-ink hover:bg-elevated border border-transparent',
  danger:
    'bg-red-600 text-white hover:bg-red-700 border border-transparent dark:bg-red-500 dark:hover:bg-red-600',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
  icon: 'h-9 w-9 p-0',
};

export const Button = forwardRef(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    type = 'button',
    isLoading = false,
    disabled = false,
    leftIcon = null,
    rightIcon = null,
    children,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex items-center justify-center rounded-control font-medium transition-colors duration-150',
        'disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0">{leftIcon}</span>
      )}
      {children}
      {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
});
