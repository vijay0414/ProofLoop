import { Link } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '../ui';

const HIGHLIGHTS = [
  'Capture structured photos, voice notes, and field measurements.',
  'Detect contradictions between observations and technician readings.',
  'Generate audit-ready service reports for customers and managers.',
];

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-[44%] xl:w-[40%] flex-col justify-between bg-sidebar border-r border-line p-10 xl:p-12">
        <Link to="/" className="flex items-center gap-2.5 w-fit">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white dark:bg-primary-accent dark:text-[#0B1610]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-semibold tracking-tight text-ink">
              ProofLoop
            </span>
            <span className="block text-xs text-ink-secondary">
              Evidence-First Field Task Copilot
            </span>
          </div>
        </Link>

        <div className="space-y-6 max-w-md">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-accent">
              Field Service Intelligence
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-ink leading-snug">
              Verified proof behind every repair job.
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Manage AC repair, washing machine, refrigerator, and electrical service tasks with
              accountable evidence trails and clear customer reports.
            </p>
          </div>

          <ul className="space-y-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-ink-secondary">
                <CheckCircle2
                  className="h-4 w-4 text-primary dark:text-primary-accent shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-ink-muted">
          ProofLoop · Minimal White &amp; Green Workspace
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex-1 flex flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between px-5 sm:px-8 h-16 border-b border-line lg:border-b-0">
          <Link to="/" className="flex lg:hidden items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white dark:bg-primary-accent dark:text-[#0B1610]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-ink">ProofLoop</span>
          </Link>

          <div className="hidden lg:block" />

          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </header>

        {/* Centered card */}
        <main className="flex-1 flex items-center justify-center px-5 py-8 sm:px-8">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-1.5 text-center sm:text-left">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">{title}</h2>
              {subtitle && <p className="text-sm text-ink-secondary">{subtitle}</p>}
            </div>

            <div className="rounded-card border border-line bg-surface p-6 sm:p-7 shadow-card">
              {children}
            </div>

            {footer && <div className="text-center text-sm text-ink-secondary">{footer}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}
