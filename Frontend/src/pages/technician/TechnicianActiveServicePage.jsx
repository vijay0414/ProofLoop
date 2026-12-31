import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ClipboardCheck,
  MapPin,
  Phone,
  Play,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../../components/ui';
import { serviceRequestService } from '../../services/serviceRequestService';

const STATUS_BADGE = {
  assigned: 'info',
  in_progress: 'primary',
  awaiting_review: 'warning',
};

export function TechnicianActiveServicePage() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [startingId, setStartingId] = useState(null);

  const loadActiveJobs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await serviceRequestService.list({
        status: 'assigned,in_progress,awaiting_review',
        limit: 50,
      });
      setJobs(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err);
      setJobs([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActiveJobs();
  }, [loadActiveJobs]);

  const handleStartVisit = async (job) => {
    setFeedback(null);
    setStartingId(job._id);
    try {
      await serviceRequestService.transitionStatus(job._id, { status: 'in_progress' });
      setFeedback({ type: 'success', message: `Started visit for ${job.requestNumber}.` });
      navigate(`/technician/jobs/${job._id}`);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to start service visit.' });
      setStartingId(null);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Active Service
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Start assigned visits, continue in-progress inspections, and submit service reports.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadActiveJobs}
          isLoading={isLoading}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 rounded-control border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {isLoading ? (
        <LoadingState message="Loading active and assigned jobs..." />
      ) : error ? (
        <ErrorState title="Unable to load active services" message={error.message} onRetry={loadActiveJobs} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No active or pending visits"
          description="All your assigned jobs are completed or none have been assigned yet."
          action={
            <Link to="/technician/schedule">
              <Button variant="outline" size="sm">View Schedule</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const checklistTotal =
              job.templateSnapshot?.checklistItems?.length ||
              job.templateId?.checklistItems?.length ||
              0;
            const answeredCount = Array.isArray(job.checklistResponses)
              ? job.checklistResponses.length
              : 0;
            const percent = checklistTotal > 0 ? Math.min(100, Math.round((answeredCount / checklistTotal) * 100)) : 0;

            return (
              <Card key={job._id}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium text-primary dark:text-primary-accent">
                          {job.requestNumber}
                        </span>
                        <Badge variant={STATUS_BADGE[job.status] || 'neutral'} dot>
                          {job.status}
                        </Badge>
                        {job.categoryId?.name && (
                          <Badge variant="neutral">{job.categoryId.name}</Badge>
                        )}
                      </div>
                      <h3 className="text-lg font-semibold text-ink">{job.serviceTitle}</h3>
                      <p className="text-sm text-ink-secondary">{job.complaint}</p>
                      {(job.startedAt || job.templateSnapshot?.name || job.templateId?.name) && (
                        <p className="text-xs text-ink-muted">
                          {job.templateSnapshot?.name || job.templateId?.name
                            ? `Template: ${job.templateSnapshot?.name || job.templateId?.name}`
                            : ''}
                          {job.startedAt
                            ? ` · Started ${new Date(job.startedAt).toLocaleString()}`
                            : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {job.status === 'assigned' && (
                        <Button
                          size="sm"
                          isLoading={startingId === job._id}
                          onClick={() => handleStartVisit(job)}
                          leftIcon={<Play className="h-3.5 w-3.5" />}
                        >
                          Start Visit
                        </Button>
                      )}
                      <Link to={`/technician/jobs/${job._id}`}>
                        <Button
                          size="sm"
                          variant={job.status === 'assigned' ? 'outline' : 'primary'}
                          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                        >
                          {job.status === 'in_progress'
                            ? 'Continue Service'
                            : job.status === 'awaiting_review'
                            ? 'View Submission'
                            : 'Open Details'}
                        </Button>
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-line text-sm text-ink-secondary">
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-ink-muted shrink-0" />
                      <span className="truncate">
                        {job.customerId?.name || 'Customer'} · {job.customerId?.phone || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-ink-muted shrink-0" />
                      <span className="truncate">
                        {job.serviceAddress?.city || job.customerId?.city || 'City not provided'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-ink-muted shrink-0" />
                      <span className="truncate">
                        {job.equipment?.brand
                          ? `${job.equipment.brand} ${job.equipment.model || ''}`.trim()
                          : job.equipment?.equipmentType || 'Equipment'}
                      </span>
                    </div>
                  </div>

                  {checklistTotal > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-ink-secondary">
                        <span>Checklist Progress ({answeredCount}/{checklistTotal})</span>
                        <span className="font-medium text-ink">{percent}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full bg-primary dark:bg-primary-accent transition-all duration-200"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
