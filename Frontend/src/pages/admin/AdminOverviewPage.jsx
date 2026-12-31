import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSearch,
  Info,
  PieChart as PieChartIcon,
  RefreshCw,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { useTheme } from '../../context/ThemeContext';
import { dashboardService } from '../../services/dashboardService';

const STATUS_BADGE_MAP = {
  pending: 'warning',
  active: 'info',
  in_progress: 'info',
  completed: 'success',
  review: 'primary',
  cancelled: 'danger',
};

const CHART_COLORS_LIGHT = ['#166534', '#22C55E', '#15803D', '#4ADE80', '#86EFAC'];
const CHART_COLORS_DARK = ['#22C55E', '#4ADE80', '#16A34A', '#86EFAC', '#166534'];

export function AdminOverviewPage() {
  const { isDark } = useTheme();
  const { searchQuery = '' } = useOutletContext() || {};

  const [isLoading, setIsLoading] = useState(true);
  const [endpointPending, setEndpointPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const [overview, setOverview] = useState(null);
  const [activities, setActivities] = useState([]);
  const [categories, setCategories] = useState([]);
  const [monthlyStats, setMonthlyStats] = useState([]);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setEndpointPending(false);

    try {
      const [ovRes, actRes, catRes, monthRes] = await Promise.allSettled([
        dashboardService.getAdminOverview(),
        dashboardService.getAdminActivities({ limit: 8 }),
        dashboardService.getAdminCategoryDistribution(),
        dashboardService.getAdminMonthlyStats(),
      ]);

      const allFailed =
        ovRes.status === 'rejected' &&
        actRes.status === 'rejected' &&
        catRes.status === 'rejected' &&
        monthRes.status === 'rejected';

      const any404 = [ovRes, actRes, catRes, monthRes].some(
        (r) => r.status === 'rejected' && r.reason?.status === 404
      );

      if (ovRes.status === 'fulfilled') setOverview(ovRes.value);
      if (actRes.status === 'fulfilled' && Array.isArray(actRes.value)) setActivities(actRes.value);
      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value)) setCategories(catRes.value);
      if (monthRes.status === 'fulfilled' && Array.isArray(monthRes.value)) setMonthlyStats(monthRes.value);

      if (allFailed) {
        if (any404) {
          setEndpointPending(true);
        } else {
          setErrorMessage(ovRes.reason?.message || 'Unable to connect to the ProofLoop API.');
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredActivities = activities.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(item.reference || '').toLowerCase().includes(q) ||
      String(item.customer || '').toLowerCase().includes(q) ||
      String(item.category || '').toLowerCase().includes(q) ||
      String(item.status || '').toLowerCase().includes(q)
    );
  });

  const pieColors = isDark ? CHART_COLORS_DARK : CHART_COLORS_LIGHT;

  return (
    <div className="page-container space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Operations Overview
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Real-time metrics across customers, technicians, service requests, and report reviews.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadDashboard}
          isLoading={isLoading}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh Data
        </Button>
      </div>

      {/* Honest API Status Notice */}
      {!isLoading && (endpointPending || errorMessage) && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-card border border-line-strong bg-surface p-4 text-sm"
        >
          <Info
            className="h-4 w-4 text-primary dark:text-primary-accent shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-medium text-ink">
              {endpointPending
                ? 'Backend dashboard endpoints are not connected yet'
                : 'Backend API unavailable'}
            </p>
            <p className="text-xs text-ink-secondary">
              {endpointPending
                ? 'Cards and charts display empty states rather than mock data. Implement /api/admin/dashboard/* on the backend to populate live metrics.'
                : `${errorMessage} Start the backend with "npm run dev:server" and refresh.`}
            </p>
          </div>
        </div>
      )}

      {/* Primary KPI Grid (7 Requested Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Customers"
          value={overview?.totalCustomers}
          hint="Registered customer accounts"
          icon={Users}
          isLoading={isLoading}
        />
        <StatCard
          label="Total Technicians"
          value={overview?.totalTechnicians}
          hint="Verified field technicians"
          icon={Wrench}
          isLoading={isLoading}
        />
        <StatCard
          label="Total Service Requests"
          value={overview?.totalRequests}
          hint="All-time logged jobs"
          icon={ClipboardList}
          isLoading={isLoading}
        />
        <StatCard
          label="Reports Awaiting Review"
          value={overview?.reportsAwaitingReview}
          hint="Pending admin sign-off"
          icon={FileSearch}
          badge={
            overview?.reportsAwaitingReview > 0 ? (
              <Badge variant="warning" dot>
                Action needed
              </Badge>
            ) : null
          }
          isLoading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Pending Requests"
          value={overview?.pendingRequests}
          hint="Awaiting technician assignment"
          icon={Clock}
          isLoading={isLoading}
        />
        <StatCard
          label="Active Requests"
          value={overview?.activeRequests}
          hint="Currently in progress"
          icon={Activity}
          isLoading={isLoading}
        />
        <StatCard
          label="Completed Requests"
          value={overview?.completedRequests}
          hint="Closed with verified reports"
          icon={CheckCircle2}
          isLoading={isLoading}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Service Statistics */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary dark:text-primary-accent" aria-hidden="true" />
              Monthly Service Statistics
            </CardTitle>
            <CardDescription>
              Service request volume aggregated by month from the backend.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {monthlyStats.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No monthly statistics yet"
                description="Once /api/admin/dashboard/monthly-stats returns data, request trends will appear here."
                className="py-10"
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyStats} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#304238' : '#E2E8E5'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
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
                      name="Service Requests"
                      fill={isDark ? '#22C55E' : '#166534'}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Service Category Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-primary dark:text-primary-accent" aria-hidden="true" />
              Service Category Distribution
            </CardTitle>
            <CardDescription>
              Breakdown across AC, washing machine, fridge, and electrical jobs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {categories.length === 0 ? (
              <EmptyState
                icon={PieChartIcon}
                title="No category breakdown yet"
                description="Connect /api/admin/dashboard/categories to visualize job distribution."
                className="py-10"
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categories}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {categories.map((entry, idx) => (
                        <Cell key={entry.name || idx} fill={pieColors[idx % pieColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#1C2921' : '#FFFFFF',
                        borderColor: isDark ? '#304238' : '#E2E8E5',
                        borderRadius: '8px',
                        color: isDark ? '#F1F5F2' : '#1E293B',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Service Activities Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Recent Service Activities</h3>
          {searchQuery.trim() && (
            <Badge variant="neutral">Filtered by &ldquo;{searchQuery}&rdquo;</Badge>
          )}
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Request ID</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Technician</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredActivities.length === 0 ? (
              <TableEmpty
                colSpan={6}
                message={
                  isLoading
                    ? 'Loading service activities...'
                    : 'No service activities returned from the backend yet.'
                }
              />
            ) : (
              filteredActivities.map((row) => (
                <TableRow key={row.id || row.reference}>
                  <TableCell className="font-mono text-xs font-medium">{row.reference}</TableCell>
                  <TableCell>{row.customer}</TableCell>
                  <TableCell className="text-ink-secondary">{row.category}</TableCell>
                  <TableCell className="text-ink-secondary">{row.technician || 'Unassigned'}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE_MAP[row.status] || 'neutral'} dot>
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-ink-secondary">{row.updatedAt}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
