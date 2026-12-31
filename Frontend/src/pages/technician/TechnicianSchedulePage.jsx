import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatCard,
} from '../../components/ui';
import { serviceRequestService } from '../../services/serviceRequestService';

const STATUS_BADGE = {
  pending: 'warning',
  assigned: 'info',
  in_progress: 'primary',
  awaiting_review: 'warning',
  completed: 'success',
  cancelled: 'danger',
};

const PRIORITY_BADGE = {
  urgent: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
};

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatAddress(job) {
  if (job.serviceAddress?.address) {
    return [
      job.serviceAddress.address,
      job.serviceAddress.city,
      job.serviceAddress.state,
      job.serviceAddress.postalCode,
    ]
      .filter(Boolean)
      .join(', ');
  }
  if (job.customerId) {
    return [
      job.customerId.address,
      job.customerId.city,
      job.customerId.state,
      job.customerId.postalCode,
    ]
      .filter(Boolean)
      .join(', ');
  }
  return 'Address not provided';
}

export function TechnicianSchedulePage() {
  const todayStr = useMemo(() => getTodayDateString(), []);
  const [dateFilter, setDateFilter] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [allJobs, setAllJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSchedule = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await serviceRequestService.list({
        limit: 100,
        ...(dateFilter ? { date: dateFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setAllJobs(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err);
      setAllJobs([]);
    } finally {
      setIsLoading(false);
    }
  }, [dateFilter, statusFilter]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const filteredJobs = useMemo(() => {
    if (!search.trim()) return allJobs;
    const q = search.toLowerCase();
    return allJobs.filter((job) =>
      [
        job.requestNumber,
        job.serviceTitle,
        job.customerId?.name,
        job.customerId?.phone,
        job.categoryId?.name,
        job.templateSnapshot?.name || job.templateId?.name,
        formatAddress(job),
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [allJobs, search]);

  const stats = useMemo(() => {
    const total = filteredJobs.length;
    const upcoming = filteredJobs.filter((j) =>
      ['pending', 'assigned', 'in_progress', 'awaiting_review'].includes(j.status)
    ).length;
    const completed = filteredJobs.filter((j) => j.status === 'completed').length;
    return { total, upcoming, completed };
  }, [filteredJobs]);

  const formattedToday = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Today&apos;s Schedule
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">{formattedToday}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={dateFilter === todayStr ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setDateFilter(todayStr)}
          >
            Today
          </Button>
          <Button
            variant={dateFilter === '' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setDateFilter('')}
          >
            All Scheduled Dates
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={loadSchedule}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Assigned Visits"
          value={stats.total}
          hint={dateFilter ? `Scheduled for ${dateFilter}` : 'All dates'}
          icon={CalendarClock}
          isLoading={isLoading}
        />
        <StatCard
          label="Upcoming / Active"
          value={stats.upcoming}
          hint="Pending, assigned, or in progress"
          icon={Clock}
          isLoading={isLoading}
        />
        <StatCard
          label="Completed Visits"
          value={stats.completed}
          hint="Finished service appointments"
          icon={CheckCircle2}
          isLoading={isLoading}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Search customer, request ID, address..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search schedule"
          />
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by date"
          />
          <Select
            options={[
              { value: '', label: 'All statuses' },
              { value: 'assigned', label: 'Assigned' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'awaiting_review', label: 'Awaiting Review' },
              { value: 'completed', label: 'Completed' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          />
        </CardContent>
      </Card>

      {/* Content */}
      {isLoading ? (
        <LoadingState message="Loading your schedule..." />
      ) : error ? (
        <ErrorState
          title="Unable to load schedule"
          message={error.message}
          onRetry={loadSchedule}
        />
      ) : filteredJobs.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={dateFilter ? 'No appointments scheduled for this date' : 'No assigned appointments found'}
          description={
            dateFilter
              ? 'Switch to "All Scheduled Dates" to view upcoming or previous assigned visits.'
              : 'When an administrator assigns a service request to you, it will appear here automatically.'
          }
          action={
            dateFilter ? (
              <Button variant="outline" size="sm" onClick={() => setDateFilter('')}>
                Show All Dates
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredJobs.map((job) => {
            const templateName =
              job.templateSnapshot?.name || job.templateId?.name || 'No template assigned';
            const phone = job.serviceAddress?.contactPhone || job.customerId?.phone || '';
            const address = formatAddress(job);

            return (
              <Card key={job._id} className="flex flex-col justify-between">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium text-primary dark:text-primary-accent">
                          {job.requestNumber}
                        </span>
                        <Badge variant={PRIORITY_BADGE[job.priority] || 'neutral'}>
                          {job.priority}
                        </Badge>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-ink truncate">
                        {job.serviceTitle}
                      </h3>
                    </div>
                    <Badge variant={STATUS_BADGE[job.status] || 'neutral'} dot>
                      {job.status}
                    </Badge>
                  </div>

                  <div className="space-y-2 text-sm text-ink-secondary">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 shrink-0 text-ink-muted" />
                      <span>
                        {job.scheduledAt
                          ? new Date(job.scheduledAt).toLocaleString()
                          : 'Time not scheduled'}
                        {job.preferredTimeSlot ? ` (${job.preferredTimeSlot})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Wrench className="h-4 w-4 shrink-0 text-ink-muted" />
                      <span>
                        {job.categoryId?.name || 'Uncategorized'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 shrink-0 text-ink-muted" />
                      <span>Template: {templateName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0 text-ink-muted" />
                      <span className="text-ink font-medium">
                        {job.customerId?.name || 'Customer'}
                      </span>
                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          className="text-primary hover:underline dark:text-primary-accent"
                        >
                          {phone}
                        </a>
                      )}
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-ink-muted" />
                      <span className="text-xs leading-relaxed">{address}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-line flex justify-end">
                    <Link to={`/technician/jobs/${job._id}`}>
                      <Button size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                        Open Workspace
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
