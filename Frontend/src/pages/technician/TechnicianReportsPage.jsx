import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  RefreshCw,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { apiClient } from '../../lib/api';
import { cn } from '../../lib/utils';

const REPORT_BADGE = {
  draft: 'neutral',
  submitted: 'info',
  under_review: 'warning',
  approved: 'success',
  revision_requested: 'danger',
};

export function TechnicianReportsPage() {
  const [activeTab, setActiveTab] = useState('reports');
  const [reports, setReports] = useState([]);
  const [completedJobs, setCompletedJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [repRes, compRes] = await Promise.all([
        apiClient.get('/technician/reports', { params: { limit: 50 } }),
        apiClient.get('/technician/jobs/completed'),
      ]);
      setReports(Array.isArray(repRes.data?.data) ? repRes.data.data : []);
      setCompletedJobs(Array.isArray(compRes.data?.data) ? compRes.data.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownloadPdf = async (report) => {
    setDownloadError(null);
    setDownloadingId(report._id);
    try {
      const response = await apiClient.get(`/reports/${report._id}/pdf`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${report.reportNumber || 'service-report'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(err?.message || 'Unable to download PDF report.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            My Reports &amp; Completed Services
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Track submitted service reports, manager reviews, revision requests, and completed visits.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          isLoading={isLoading}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
      </div>

      {downloadError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-control border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{downloadError}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-line">
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'reports'
              ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent'
              : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <FileText className="h-4 w-4" />
          Service Reports ({reports.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('completed')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'completed'
              ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent'
              : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <CheckCircle2 className="h-4 w-4" />
          Completed Services ({completedJobs.length})
        </button>
      </div>

      {isLoading ? (
        <LoadingState message="Loading reports and completed services..." />
      ) : error ? (
        <ErrorState
          title="Unable to load reports"
          message={error.message}
          onRetry={loadData}
        />
      ) : activeTab === 'reports' ? (
        reports.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No service reports yet"
            description="When you submit a report from a job workspace, it will appear here with its manager review status."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Report ID</TableHead>
                <TableHead>Job ID</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.map((report) => {
                const sr = report.serviceRequestId;
                return (
                  <TableRow key={report._id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {report.reportNumber}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {sr?._id ? (
                        <Link
                          to={`/technician/jobs/${sr._id}`}
                          className="text-primary hover:underline dark:text-primary-accent"
                        >
                          {sr.requestNumber}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>{sr?.customerId?.name || '—'}</TableCell>
                    <TableCell className="text-ink-secondary">{sr?.categoryId?.name || '—'}</TableCell>
                    <TableCell className="text-xs text-ink-secondary">
                      {report.createdAt ? new Date(report.createdAt).toLocaleDateString() : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={REPORT_BADGE[report.reportStatus] || 'neutral'} dot>
                        {report.reportStatus}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedReport(report)}
                          title="View Report Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          isLoading={downloadingId === report._id}
                          onClick={() => handleDownloadPdf(report)}
                          title="Download PDF"
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Job ID</TableHead>
              <TableHead>Service</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Completed</TableHead>
              <TableHead>Report Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {completedJobs.length === 0 ? (
              <TableEmpty colSpan={7} message="No completed services yet." />
            ) : (
              completedJobs.map((job) => (
                <TableRow key={job._id}>
                  <TableCell className="font-mono text-xs font-medium text-ink">
                    {job.requestNumber}
                  </TableCell>
                  <TableCell>{job.serviceTitle}</TableCell>
                  <TableCell>{job.customerId?.name || '—'}</TableCell>
                  <TableCell className="text-ink-secondary">{job.categoryId?.name || '—'}</TableCell>
                  <TableCell className="text-xs text-ink-secondary">
                    {job.completedAt
                      ? new Date(job.completedAt).toLocaleDateString()
                      : new Date(job.updatedAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {job.report ? (
                      <Badge variant={REPORT_BADGE[job.report.reportStatus] || 'neutral'} dot>
                        {job.report.reportStatus}
                      </Badge>
                    ) : (
                      <Badge variant="warning">Inspection Completed · No Report</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link to={`/technician/jobs/${job._id}`}>
                      <Button size="sm" variant="outline" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                        View Job
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      {/* Report Details Modal */}
      <Modal
        isOpen={Boolean(selectedReport)}
        onClose={() => setSelectedReport(null)}
        title={selectedReport ? `Report ${selectedReport.reportNumber}` : 'Service Report'}
        description={
          selectedReport?.serviceRequestId
            ? `${selectedReport.serviceRequestId.requestNumber} · ${selectedReport.serviceRequestId.serviceTitle}`
            : undefined
        }
        size="lg"
        footer={
          selectedReport ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {selectedReport.reportStatus === 'revision_requested' &&
                selectedReport.serviceRequestId?._id && (
                  <Link to={`/technician/jobs/${selectedReport.serviceRequestId._id}`}>
                    <Button variant="outline">Open Job to Revise</Button>
                  </Link>
                )}
              <Button
                isLoading={downloadingId === selectedReport._id}
                onClick={() => handleDownloadPdf(selectedReport)}
                leftIcon={<Download className="h-4 w-4" />}
              >
                Download PDF
              </Button>
            </div>
          ) : null
        }
      >
        {selectedReport && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={REPORT_BADGE[selectedReport.reportStatus] || 'neutral'} dot>
                {selectedReport.reportStatus}
              </Badge>
              <Badge variant="neutral">Final Status: {selectedReport.finalStatus || 'pending'}</Badge>
              <Badge variant="info">Total: ₹{selectedReport.totalCost ?? 0}</Badge>
            </div>

            <div>
              <p className="text-xs font-medium text-ink-muted">Diagnosis</p>
              <p className="mt-1 text-ink whitespace-pre-wrap">{selectedReport.diagnosis || '—'}</p>
            </div>

            {selectedReport.repairActivities?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-ink-muted">Repair Activities</p>
                <ul className="mt-1 list-disc list-inside space-y-0.5 text-ink">
                  {selectedReport.repairActivities.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedReport.technicianRemarks && (
              <div>
                <p className="text-xs font-medium text-ink-muted">Technician Remarks</p>
                <p className="mt-1 text-ink whitespace-pre-wrap">{selectedReport.technicianRemarks}</p>
              </div>
            )}

            {selectedReport.latestReview && (
              <div
                className={cn(
                  'rounded-control border p-3 space-y-1',
                  selectedReport.latestReview.decision === 'approved'
                    ? 'border-primary/30 bg-primary-soft'
                    : 'border-red-200 bg-red-50/70 dark:border-red-900/60 dark:bg-red-950/30'
                )}
              >
                <p className="text-xs font-semibold uppercase text-ink">
                  Manager Review — {selectedReport.latestReview.decision}
                </p>
                <p className="text-sm text-ink">
                  {selectedReport.latestReview.comments || 'No comments provided.'}
                </p>
                <p className="text-xs text-ink-secondary">
                  By {selectedReport.latestReview.reviewerId?.name || 'Administrator'} on{' '}
                  {selectedReport.latestReview.reviewedAt
                    ? new Date(selectedReport.latestReview.reviewedAt).toLocaleString()
                    : '—'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
