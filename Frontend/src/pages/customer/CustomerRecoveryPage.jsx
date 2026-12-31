import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, LifeBuoy, RefreshCw, Send } from 'lucide-react';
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
  Select,
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';
import { customerPortalService } from '../../services/customerPortalService';

const STATUS_BADGE = {
  reported: 'warning',
  under_review: 'info',
  approved: 'primary',
  reassigned: 'info',
  rescheduled: 'info',
  escalated: 'danger',
  resolved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function CustomerRecoveryPage() {
  const [requests, setRequests] = useState([]);
  const [recoveryList, setRecoveryList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    serviceRequestId: '',
    recoveryReason: 'Technician did not arrive',
    description: '',
    preferredDate: '',
    preferredTimeSlot: '',
    requestAnotherTechnician: false,
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [reqRes, recRes] = await Promise.all([
        customerPortalService.listServiceRequests({ limit: 50 }),
        apiClient.get('/service-recovery/my'),
      ]);
      const active = (Array.isArray(reqRes?.data) ? reqRes.data : []).filter(
        (r) => !['completed', 'cancelled'].includes(r.status)
      );
      setRequests(active);
      setRecoveryList(Array.isArray(recRes?.data?.data) ? recRes.data.data : []);
      if (active.length > 0 && !form.serviceRequestId) {
        setForm((p) => ({ ...p, serviceRequestId: active[0]._id }));
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [form.serviceRequestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiClient.post('/service-recovery/customer', {
        ...form,
        preferredDate: form.preferredDate || null,
      });
      setNotice({ type: 'success', message: res?.data?.message || 'Help request submitted.' });
      setForm((p) => ({ ...p, description: '', preferredDate: '', preferredTimeSlot: '', requestAnotherTechnician: false }));
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Unable to submit recovery request.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Need Help with Service</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Report a technician no-show, request rescheduling, or ask for another technician.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-control border px-4 py-3 text-sm ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          {notice.type === 'error' ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-primary dark:text-primary-accent" />}
          <span>{notice.message}</span>
        </div>
      )}

      {isLoading ? (
        <LoadingState message="Loading service help..." />
      ) : error ? (
        <ErrorState title="Unable to load service help" message={error.message} onRetry={loadData} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Submit Recovery Request</CardTitle>
              <CardDescription>Only active service requests are eligible.</CardDescription>
            </CardHeader>
            <CardContent>
              {requests.length === 0 ? (
                <EmptyState icon={LifeBuoy} title="No active requests" description="You have no active appointments needing service recovery right now." className="py-8" />
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Select
                    label="Service Request"
                    options={requests.map((r) => ({ value: r._id, label: `${r.requestNumber} — ${r.serviceTitle}` }))}
                    value={form.serviceRequestId}
                    onChange={(e) => setForm((p) => ({ ...p, serviceRequestId: e.target.value }))}
                  />
                  <Select
                    label="Reason"
                    options={[
                      { value: 'Technician did not arrive', label: 'Technician did not arrive' },
                      { value: 'Request rescheduling', label: 'Request rescheduling' },
                      { value: 'Request another technician', label: 'Request another technician' },
                      { value: 'Technician unable to complete repair', label: 'Technician unable to complete repair' },
                      { value: 'Report service-related issue', label: 'Report service-related issue' },
                    ]}
                    value={form.recoveryReason}
                    onChange={(e) => setForm((p) => ({ ...p, recoveryReason: e.target.value }))}
                  />
                  <Textarea label="Description" required rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input label="Preferred New Date (Optional)" type="date" value={form.preferredDate} onChange={(e) => setForm((p) => ({ ...p, preferredDate: e.target.value }))} />
                    <Input label="Preferred Time Slot" placeholder="e.g., 10 AM - 12 PM" value={form.preferredTimeSlot} onChange={(e) => setForm((p) => ({ ...p, preferredTimeSlot: e.target.value }))} />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.requestAnotherTechnician}
                      onChange={(e) => setForm((p) => ({ ...p, requestAnotherTechnician: e.target.checked }))}
                      className="accent-primary"
                    />
                    <span>Request another technician</span>
                  </label>
                  <Button type="submit" isLoading={submitting} leftIcon={<Send className="h-4 w-4" />}>Submit Request</Button>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recovery Timeline ({recoveryList.length})</CardTitle>
              <CardDescription>Track admin review, reassignments, and rescheduling updates.</CardDescription>
            </CardHeader>
            <CardContent>
              {recoveryList.length === 0 ? (
                <EmptyState icon={LifeBuoy} title="No recovery requests" description="Your submitted help requests and updates will appear here." className="py-8" />
              ) : (
                <div className="space-y-3">
                  {recoveryList.map((rec) => (
                    <div key={rec._id} className="rounded-control border border-line bg-canvas p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-ink">{rec.recoveryNumber}</span>
                        <Badge variant={STATUS_BADGE[rec.recoveryStatus] || 'neutral'} dot>{rec.recoveryStatus}</Badge>
                      </div>
                      <p className="text-sm font-semibold text-ink">{rec.recoveryReason}</p>
                      <p className="text-ink-secondary">{rec.description}</p>
                      <div className="pt-1 border-t border-line space-y-1">
                        {(rec.statusHistory || []).map((h, i) => (
                          <p key={i} className="text-[11px] text-ink-muted">
                            • <span className="font-medium text-ink">{h.newStatus}</span> — {new Date(h.updatedAt).toLocaleString()}
                            {h.reason ? ` (${h.reason})` : ''}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
