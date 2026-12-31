import { cn } from '../../lib/utils';

export function Table({ className, containerClassName, children, ...props }) {
  return (
    <div className={cn('w-full overflow-x-auto rounded-card border border-line bg-surface', containerClassName)}>
      <table className={cn('w-full caption-bottom text-sm text-left', className)} {...props}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ className, ...props }) {
  return (
    <thead
      className={cn('bg-elevated/70 text-xs uppercase tracking-wider text-ink-secondary border-b border-line', className)}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }) {
  return <tbody className={cn('divide-y divide-line', className)} {...props} />;
}

export function TableRow({ className, ...props }) {
  return (
    <tr
      className={cn('transition-colors duration-100 hover:bg-elevated/50', className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }) {
  return (
    <th
      scope="col"
      className={cn('px-4 py-3 font-semibold text-ink-secondary whitespace-nowrap', className)}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }) {
  return <td className={cn('px-4 py-3.5 text-ink align-middle', className)} {...props} />;
}

export function TableEmpty({ colSpan, message = 'No records available yet.' }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-ink-secondary">
        {message}
      </td>
    </tr>
  );
}
