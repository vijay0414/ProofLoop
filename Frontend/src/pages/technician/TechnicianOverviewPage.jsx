import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Briefcase,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Info,
  RefreshCw,
} from 'lucide-react';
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
import { dashboardService } from '../../services/dashboardService';
import { serviceRequestService } from '../../services/serviceRequestService';

const STATUS_BADGE_MAP = {
  pending: 'warning',
  active: 'info',
  in_progress: 'info',
  completed: 'success',
  review: 'primary',
};

export function TechnicianOverviewPage() {
  const { searchQuery = '' } = useOutletContext() || {};

  const [isLoading, setIsLoading] = useState(true);
  const [endpointPending, setEndpointPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const [overview, setOverview] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [reports, setReports] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setEndpointPending(false);

    try {
      const now = new Date();
      const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      const [ovRes, jobsRes, repRes] = await Promise.allSettled([
        dashboardService.getTechnicianOverview({ date: localDate }),
        serviceRequestService.list({ limit: 100 }),
        dashboardService.getTechnicianReports({ limit: 5 }),
      ]);

      const any404 = [ovRes, jobsRes, repRes].some(
        (r) => r.status === 'rejected' && r.reason?.status === 404
      );

      if (ovRes.status === 'fulfilled') setOverview(ovRes.value);
      if (jobsRes.status === 'fulfilled' && Array.isArray(jobsRes.value?.data)) {
        setJobs(jobsRes.value.data);
      }
      if (repRes.status === 'fulfilled' && Array.isArray(repRes.value)) setReports(repRes.value);

      if (ovRes.status === 'rejected' || jobsRes.status === 'rejected') {
        if (any404) {
          setEndpointPending(true);
        } else {
          setErrorMessage(
            ovRes.reason?.message ||
              jobsRes.reason?.message ||
              'Unable to connect to the ProofLoop API.'
          );
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const filteredJobs = jobs.filter((job) => {
    if (statusFilter && job.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(job.requestNumber || job.reference || '').toLowerCase().includes(q) ||
      String(job.customerId?.name || job.customer || '').toLowerCase().includes(q) ||
      String(job.categoryId?.name || '').toLowerCase().includes(q) ||
      String(job.equipment?.equipmentType || job.equipment || '').toLowerCase().includes(q) ||
      String(job.serviceTitle || '').toLowerCase().includes(q) ||
      String(job.status || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="page-container space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Technician Workspace
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Track assigned field visits, capture proof, and review submitted service reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadWorkspace}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh Jobs
          </Button>
          <Link to="/technician/evidence">
            <Button size="sm" leftIcon={<Camera className="h-3.5 w-3.5" />}>
              Collect Evidence
            </Button>
          </Link>
        </div>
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
                ? 'Technician backend endpoints are not connected yet'
                : 'Backend API unavailable'}
            </p>
            <p className="text-xs text-ink-secondary">
              {endpointPending
                ? 'No mock jobs or reports are shown. Implement /api/technician/* routes on the backend to populate live assignments.'
                : `${errorMessage} Start the backend with "npm run dev:server" and refresh.`}
            </p>
          </div>
        </div>
      )}

      {/* KPI Grid (6 Requested Technician Metrics — primary 4 are clickable) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link to="/technician/jobs" className="block rounded-card focus:outline-none focus:ring-2 focus:ring-primary/40">
          <StatCard
            label="Assigned Jobs"
            value={overview?.assignedJobs}
            hint="Total jobs assigned to you"
            icon={Briefcase}
            isLoading={isLoading}
            className="h-full hover:border-primary/40 dark:hover:border-primary-accent/40 cursor-pointer"
          />
        </Link>
        <Link to="/technician/schedule" className="block rounded-card focus:outline-none focus:ring-2 focus:ring-primary/40">
          <StatCard
            label="Today's Visits"
            value={overview?.todaysVisits}
            hint="Scheduled for today"
            icon={CalendarClock}
            isLoading={isLoading}
            className="h-full hover:border-primary/40 dark:hover:border-primary-accent/40 cursor-pointer"
          />
        </Link>
        <StatCard
          label="Pending Jobs"
          value={overview?.pendingJobs}
          hint="Not yet started"
          icon={Clock}
          isLoading={isLoading}
        />
        <Link to="/technician/active-service" className="block rounded-card focus:outline-none focus:ring-2 focus:ring-primary/40">
          <StatCard
            label="Active Service"
            value={overview?.activeServices ?? overview?.activeServiceCount}
            hint="Currently in progress"
            icon={ClipboardCheck}
            isLoading={isLoading}
            className="h-full hover:border-primary/40 dark:hover:border-primary-accent/40 cursor-pointer"
          />
        </Link>
        <Link to="/technician/reports" className="block rounded-card focus:outline-none focus:ring-2 focus:ring-primary/40">
          <StatCard
            label="Completed Services"
            value={overview?.completedServices}
            hint="Finished field tasks"
            icon={CheckCircle2}
            isLoading={isLoading}
            className="h-full hover:border-primary/40 dark:hover:border-primary-accent/40 cursor-pointer"
          />
        </Link>
        <StatCard
          label="Recent Reports"
          value={overview?.recentReportsCount}
          hint="Submitted for review"
          icon={FileText}
          isLoading={isLoading}
        />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Assigned Jobs Table */}
        <div className="xl:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-ink">Assigned Jobs ({filteredJobs.length})</h3>
            <div className="flex flex-wrap gap-1.5">
              {[
                { value: '', label: 'All' },
                { value: 'pending', label: 'Pending' },
                { value: 'assigned', label: 'Assigned' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ].map((pill) => (
                <button
                  key={pill.value || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(pill.value)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === pill.value
                      ? 'border-primary bg-primary-soft text-primary dark:border-primary-accent dark:text-primary-accent'
                      : 'border-line bg-surface text-ink-secondary hover:text-ink'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Job ID</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Category / Equipment</TableHead>
                <TableHead>Scheduled</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredJobs.length === 0 ? (
                <TableEmpty
                  colSpan={5}
                  message={
                    isLoading
                      ? 'Loading assigned jobs...'
                      : 'No assigned jobs match the current filter.'
                  }
                />
              ) : (
                filteredJobs.map((job) => (
                  <TableRow key={job._id || job.id || job.requestNumber}>
                    <TableCell className="font-mono text-xs font-medium">
                      <Link
                        to={`/technician/jobs/${job._id || job.id}`}
                        className="text-primary hover:underline dark:text-primary-accent"
                      >
                        {job.requestNumber || job.reference}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-ink">{job.customerId?.name || job.customer || '—'}</div>
                      {job.customerId?.phone && (
                        <div className="text-[11px] text-ink-secondary">{job.customerId.phone}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-ink-secondary">
                      <div>{job.categoryId?.name || job.equipment?.equipmentType || job.equipment || '—'}</div>
                      <div className="text-[11px] text-ink-muted">
                        {job.templateSnapshot?.name || job.templateId?.name || job.equipment?.equipmentType || ''}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-ink-secondary">
                      {job.scheduledAt ? new Date(job.scheduledAt).toLocaleString() : 'Unscheduled'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE_MAP[job.status] || 'neutral'} dot>
                        {job.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Recent Reports */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary dark:text-primary-accent" aria-hidden="true" />
              Recent Reports
            </CardTitle>
            <CardDescription>
              Service reports generated from your field evidence.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No reports yet"
                description="Submitted service reports for your assigned jobs will appear here."
                className="py-10"
              />
            ) : (
              <ul className="divide-y divide-line">
                {reports.map((report) => {
                  const status = report.reportStatus || report.status || 'draft';
                  const jobId = report.serviceRequestId?._id || report.serviceRequestId;
                  return (
                    <li
                      key={report._id || report.id || report.reportNumber}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        {jobId ? (
                          <Link
                            to={`/technician/jobs/${jobId}`}
                            className="text-sm font-medium text-primary hover:underline dark:text-primary-accent truncate block"
                          >
                            {report.reportNumber || report.reference || 'Service Report'}
                          </Link>
                        ) : (
                          <p className="text-sm font-medium text-ink truncate">
                            {report.reportNumber || report.title || report.reference}
                          </p>
                        )}
                        <p className="text-xs text-ink-secondary truncate">
                          {report.serviceRequestId?.serviceTitle || ''}
                          {report.createdAt
                            ? ` · ${new Date(report.createdAt).toLocaleDateString()}`
                            : ''}
                        </p>
                      </div>
                      <Badge variant={STATUS_BADGE_MAP[status] || 'neutral'}>
                        {status}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
