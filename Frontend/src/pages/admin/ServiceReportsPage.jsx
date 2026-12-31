import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  ErrorState,
  LoadingState,
  Modal,
  Select,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';

const REPORT_BADGE = {
  draft: 'neutral',
  submitted: 'warning',
  under_review: 'info',
  approved: 'success',
  revision_requested: 'danger',
};

export function ServiceReportsPage() {
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [decision, setDecision] = useState('approved');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/reports', { params: { limit: 100 } });
      setReports(Array.isArray(res?.data?.data) ? res.data.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleDownloadPdf = async (report) => {
    setDownloadingId(report._id);
    setFeedback(null);
    try {
      const res = await apiClient.get(`/reports/${report._id}/pdf`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `ProofLoop-${report.reportNumber || report._id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to download PDF.' });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleReviewSubmit = async () => {
    if (!reviewTarget) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiClient.post('/reviews', {
        reportId: reviewTarget._id,
        decision,
        comments,
      });
      setFeedback({ type: 'success', message: `Report marked as ${decision}.` });
      setReviewTarget(null);
      setComments('');
      await loadReports();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to submit review.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Service Reports</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Download PDFKit service reports and approve or request revisions on submitted reports.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadReports} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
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
        <LoadingState message="Loading service reports..." />
      ) : error ? (
        <ErrorState title="Unable to load reports" message={error.message} onRetry={loadReports} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Report ID</TableHead>
              <TableHead>Service Request</TableHead>
              <TableHead>Total Cost</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.length === 0 ? (
              <TableEmpty colSpan={6} message="No service reports submitted yet." />
            ) : (
              reports.map((report) => (
                <TableRow key={report._id}>
                  <TableCell className="font-mono text-xs">{report.reportNumber || report._id.slice(-8)}</TableCell>
                  <TableCell>
                    <p className="font-medium text-ink">
                      {report.serviceRequestId?.serviceTitle || '—'}
                    </p>
                    <p className="font-mono text-[11px] text-ink-secondary">
                      {report.serviceRequestId?.requestNumber || ''}
                    </p>
                  </TableCell>
                  <TableCell className="tabular-nums">INR {Number(report.totalCost || 0).toFixed(2)}</TableCell>
                  <TableCell>
                    <Badge variant={report.paymentStatus === 'paid' ? 'success' : 'neutral'}>
                      {report.paymentStatus}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={REPORT_BADGE[report.reportStatus] || 'neutral'} dot>
                      {report.reportStatus}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={downloadingId === report._id}
                        onClick={() => handleDownloadPdf(report)}
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                      >
                        PDF
                      </Button>
                      {report.reportStatus !== 'approved' && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setReviewTarget(report);
                            setDecision('approved');
                            setComments('');
                          }}
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        >
                          Review
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review Report ${reviewTarget?.reportNumber || ''}`}
        description="Approving this report marks the linked service request as completed and unlocks customer access."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewTarget(null)}>Cancel</Button>
            <Button isLoading={submitting} onClick={handleReviewSubmit}>Submit Decision</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Decision"
            options={[
              { value: 'approved', label: 'Approve Report' },
              { value: 'revision_requested', label: 'Request Revision' },
              { value: 'rejected', label: 'Reject Report' },
            ]}
            value={decision}
            onChange={(e) => setDecision(e.target.value)}
          />
          <Textarea
            label="Reviewer Comments"
            rows={3}
            placeholder="Add verification notes or revision instructions..."
            value={comments}
            onChange={(e) => setComments(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
