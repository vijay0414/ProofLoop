import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Download, Eye, FileText, RefreshCw } from 'lucide-react';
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
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { customerPortalService } from '../../services/customerPortalService';
import { apiClient } from '../../lib/api';

export function CustomerReportsPage() {
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState(null);

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await customerPortalService.listApprovedReports();
      setReports(Array.isArray(data) ? data : []);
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
    setDownloadError(null);
    setDownloadingId(report._id);
    try {
      const response = await apiClient.get(`/reports/${report._id}/pdf`, { responseType: 'blob' });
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
          <h2 className="text-2xl font-semibold tracking-tight text-ink">My Service Reports</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            View and download manager-approved PDF service reports for your completed appointments.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadReports} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {downloadError && (
        <div role="alert" className="flex items-center gap-2 rounded-control border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{downloadError}</span>
        </div>
      )}

      {isLoading ? (
        <LoadingState message="Loading your approved reports..." />
      ) : error ? (
        <ErrorState title="Unable to load reports" message={error.message} onRetry={loadReports} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No approved reports yet"
          description="Only finalized, manager-approved service reports are shown here. Draft or unapproved reports remain internal."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Report ID</TableHead>
              <TableHead>Request ID</TableHead>
              <TableHead>Category / Equipment</TableHead>
              <TableHead>Technician</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((rep) => {
              const sr = rep.serviceRequestId;
              return (
                <TableRow key={rep._id}>
                  <TableCell className="font-mono text-xs font-medium text-ink">{rep.reportNumber}</TableCell>
                  <TableCell className="font-mono text-xs text-ink-secondary">{sr?.requestNumber || '—'}</TableCell>
                  <TableCell>
                    <div className="text-sm text-ink">{sr?.categoryId?.name || 'Service'}</div>
                    <div className="text-xs text-ink-secondary">
                      {sr?.equipment?.brand ? `${sr.equipment.brand} ${sr.equipment.model || ''}`.trim() : sr?.equipment?.equipmentType || '—'}
                    </div>
                  </TableCell>
                  <TableCell className="text-ink-secondary">{sr?.technicianId?.name || '—'}</TableCell>
                  <TableCell className="font-medium text-ink">₹{rep.totalCost ?? 0}</TableCell>
                  <TableCell>
                    <Badge variant="success" dot>Approved</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setSelected(rep)} title="View Report">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        isLoading={downloadingId === rep._id}
                        onClick={() => handleDownloadPdf(rep)}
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
      )}

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Service Report — ${selected.reportNumber}` : 'Service Report'}
        description={selected?.serviceRequestId?.serviceTitle}
        size="lg"
        footer={
          selected ? (
            <Button
              isLoading={downloadingId === selected._id}
              onClick={() => handleDownloadPdf(selected)}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Download PDF
            </Button>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge variant="success" dot>Approved</Badge>
              <Badge variant="neutral">Final Status: {selected.finalStatus}</Badge>
              <Badge variant="info">Payment: {selected.paymentStatus || 'unpaid'}</Badge>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-ink-muted">Diagnosis</p>
              <p className="mt-1 text-ink">{selected.diagnosis || '—'}</p>
            </div>
            {selected.repairActivities?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase text-ink-muted">Repair Activities</p>
                <ul className="mt-1 list-disc list-inside space-y-0.5 text-ink">
                  {selected.repairActivities.map((act, i) => <li key={i}>{act}</li>)}
                </ul>
              </div>
            )}
            {selected.partsUsed?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase text-ink-muted">Parts Used</p>
                <ul className="mt-1 space-y-1 text-ink-secondary">
                  {selected.partsUsed.map((part, i) => (
                    <li key={i}>{part.name} × {part.quantity} — ₹{part.totalCost ?? part.unitCost}</li>
                  ))}
                </ul>
              </div>
            )}
            {selected.recommendations && (
              <div>
                <p className="text-xs font-semibold uppercase text-ink-muted">Recommendations</p>
                <p className="mt-1 text-ink-secondary">{selected.recommendations}</p>
              </div>
            )}
            <div className="rounded-control border border-line bg-canvas p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div><p className="text-ink-muted">Service</p><p className="font-semibold text-ink">₹{selected.serviceCharge ?? 0}</p></div>
              <div><p className="text-ink-muted">Parts</p><p className="font-semibold text-ink">₹{selected.partsCost ?? 0}</p></div>
              <div><p className="text-ink-muted">Additional</p><p className="font-semibold text-ink">₹{selected.additionalCharges ?? 0}</p></div>
              <div><p className="text-ink-muted">Total</p><p className="font-semibold text-primary dark:text-primary-accent">₹{selected.totalCost ?? 0}</p></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
