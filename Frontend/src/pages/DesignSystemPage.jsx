import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Info, Plus, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../components/ui';
import { useTheme } from '../context/ThemeContext';

const COLOR_TOKENS = [
  { name: 'Primary Green', hex: '#166534', swatch: 'bg-[#166534]' },
  { name: 'Accent Green', hex: '#22C55E', swatch: 'bg-[#22C55E]' },
  { name: 'Light Background', hex: '#F8FAF9', swatch: 'bg-[#F8FAF9] border border-[#E2E8E5]' },
  { name: 'Light Border', hex: '#E2E8E5', swatch: 'bg-[#E2E8E5]' },
  { name: 'Primary Text', hex: '#1E293B', swatch: 'bg-[#1E293B]' },
  { name: 'Secondary Text', hex: '#64748B', swatch: 'bg-[#64748B]' },
  { name: 'Dark Background', hex: '#101713', swatch: 'bg-[#101713]' },
  { name: 'Dark Sidebar', hex: '#17221B', swatch: 'bg-[#17221B]' },
  { name: 'Dark Card', hex: '#1C2921', swatch: 'bg-[#1C2921]' },
  { name: 'Dark Border', hex: '#304238', swatch: 'bg-[#304238]' },
];

const SERVICE_CATEGORIES = [
  { value: 'ac_repair', label: 'AC Repair & Servicing' },
  { value: 'washing_machine', label: 'Washing Machine Repair' },
  { value: 'refrigerator', label: 'Refrigerator Service' },
  { value: 'electrical', label: 'Electrical Repair' },
  { value: 'other', label: 'Other Customer Care' },
];

const formPreviewSchema = z.object({
  customerName: z.string().min(2, 'Enter at least 2 characters'),
  category: z.string().min(1, 'Select a service category'),
  observation: z.string().min(10, 'Provide at least 10 characters of observation'),
});

const TOKEN_SPEC_ROWS = [
  { component: 'Button', variants: 'primary, secondary, outline, ghost, danger', status: 'Ready' },
  { component: 'Input / Textarea / Select', variants: 'label, hint, error, ARIA states, ref', status: 'Ready' },
  { component: 'Card', variants: 'Header, Title, Description, Content, Footer', status: 'Ready' },
  { component: 'Badge', variants: 'neutral, primary, success, warning, danger, info', status: 'Ready' },
  { component: 'Table', variants: 'Responsive overflow, hover rows, empty row', status: 'Ready' },
  { component: 'Modal', variants: 'Escape close, backdrop close, scroll lock, ARIA', status: 'Ready' },
  { component: 'State Views', variants: 'LoadingState, Skeleton, EmptyState, ErrorState', status: 'Ready' },
];

const CHART_PREVIEW_DATA = [
  { label: 'Photo', count: 12 },
  { label: 'Audio', count: 7 },
  { label: 'Readings', count: 15 },
  { label: 'Notes', count: 9 },
];

export function DesignSystemPage() {
  const { isDark } = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  const [submittedSample, setSubmittedSample] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(formPreviewSchema),
    defaultValues: {
      customerName: '',
      category: '',
      observation: '',
    },
  });

  const onSubmit = (values) => {
    setSubmittedSample(values);
  };

  return (
    <div className="page-container space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          Minimal White &amp; Green Design System
        </h2>
        <p className="text-sm text-ink-secondary">
          Reusable ProofLoop UI primitives styled with Inter typography and persisted light/dark tokens.
        </p>
      </div>

      {/* Color Tokens */}
      <Card>
        <CardHeader>
          <CardTitle>Color Tokens</CardTitle>
          <CardDescription>
            Finalized palette configured in Tailwind and CSS custom properties.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {COLOR_TOKENS.map((token) => (
              <div key={token.name} className="space-y-2">
                <div className={`h-14 w-full rounded-control ${token.swatch}`} />
                <div>
                  <p className="text-xs font-semibold text-ink">{token.name}</p>
                  <p className="text-[11px] font-mono text-ink-secondary">{token.hex}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Buttons & Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Buttons</CardTitle>
            <CardDescription>Consistent sizing, loading indicators, and focus rings.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />}>
                Primary
              </Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
              <Button isLoading>Saving</Button>
              <Button variant="outline" onClick={() => setModalOpen(true)}>
                Open Modal
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Badges</CardTitle>
            <CardDescription>Semantic status pills with optional indicator dots.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            <Badge variant="neutral">Neutral</Badge>
            <Badge variant="primary" dot>
              Evidence Verified
            </Badge>
            <Badge variant="success" dot>
              Completed
            </Badge>
            <Badge variant="warning" dot>
              Contradiction Flag
            </Badge>
            <Badge variant="danger" dot>
              Critical Fault
            </Badge>
            <Badge variant="info" dot>
              In Progress
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Accessible Form (React Hook Form + Zod) */}
      <Card>
        <CardHeader>
          <CardTitle>Accessible Form Controls (React Hook Form + Zod)</CardTitle>
          <CardDescription>
            Client-side validation demo without submitting to any dummy backend.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Customer Name"
              placeholder="e.g., Ramesh Kumar"
              required
              leftIcon={<Search className="h-4 w-4" />}
              error={errors.customerName?.message}
              {...register('customerName')}
            />
            <Select
              label="Service Category"
              placeholder="Select a service type"
              required
              options={SERVICE_CATEGORIES}
              error={errors.category?.message}
              {...register('category')}
            />
            <div className="md:col-span-2">
              <Textarea
                label="Inspection Observation"
                placeholder="Describe unit condition, readings, or visible defects..."
                hint="Include at least 10 characters to pass validation."
                required
                rows={3}
                error={errors.observation?.message}
                {...register('observation')}
              />
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-ink-secondary">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Labels, required markers, and ARIA error alerts are wired automatically.</span>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    reset();
                    setSubmittedSample(null);
                  }}
                >
                  Reset
                </Button>
                <Button type="submit">Validate Form</Button>
              </div>
            </div>
          </form>

          {submittedSample && (
            <div className="mt-4 flex items-start gap-2.5 rounded-control border border-primary/25 bg-primary-soft p-3.5 text-sm text-ink">
              <CheckCircle2 className="h-4 w-4 text-primary dark:text-primary-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Validation passed locally</p>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Customer: {submittedSample.customerName} · Category: {submittedSample.category}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Table & Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-3">
          <h3 className="text-base font-semibold text-ink">Component Inventory Table</h3>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Component</TableHead>
                <TableHead>Capabilities</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {TOKEN_SPEC_ROWS.map((row) => (
                <TableRow key={row.component}>
                  <TableCell className="font-medium whitespace-nowrap">{row.component}</TableCell>
                  <TableCell className="text-ink-secondary">{row.variants}</TableCell>
                  <TableCell>
                    <Badge variant="success" dot>
                      {row.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recharts Styling Check</CardTitle>
            <CardDescription>Static preview verifying chart token contrast.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={CHART_PREVIEW_DATA} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#304238' : '#E2E8E5'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: isDark ? '#A3B3A8' : '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: isDark ? '#A3B3A8' : '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1C2921' : '#FFFFFF',
                      borderColor: isDark ? '#304238' : '#E2E8E5',
                      borderRadius: '8px',
                      color: isDark ? '#F1F5F2' : '#1E293B',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill={isDark ? '#22C55E' : '#166534'}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Loading, Empty & Error States */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-0">
            <LoadingState message="Extracting evidence notes..." />
          </CardContent>
        </Card>
        <EmptyState
          title="No service jobs yet"
          description="Jobs created in Phase 2 will appear here with equipment and evidence status."
        />
        <ErrorState
          title="Unable to sync"
          message="Example error state demonstrating recovery action styling."
          onRetry={() => {}}
        />
      </div>

      {/* Accessible Modal Example */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reusable ProofLoop Modal"
        description="Press Escape or click outside to close this accessible dialog."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>Confirm</Button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary leading-relaxed">
          This modal component locks background scrolling while open, handles keyboard dismissal,
          and applies semantic theme tokens for both light and dark modes.
        </p>
      </Modal>
    </div>
  );
}
