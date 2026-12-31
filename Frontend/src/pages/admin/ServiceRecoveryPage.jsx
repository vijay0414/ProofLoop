import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Eye,
  LifeBuoy,
  RefreshCw,
  Search,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Select,
  StatCard,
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
import { technicianService } from '../../services/technicianService';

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

export function ServiceRecoveryPage() {
  const [items, setItems] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [detailItem, setDetailItem] = useState(null);
  const [reassignTarget, setReassignTarget] = useState(null);
  const [reassignTechId, setReassignTechId] = useState('');
  const [reassignReason, setReassignReason] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newSlot, setNewSlot] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');

  const [statusTarget, setStatusTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('under_review');
  const [statusReason, setStatusReason] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [recRes, techRes] = await Promise.all([
        apiClient.get('/service-recovery/admin', {
          params: {
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
          },
        }),
        technicianService.list({ limit: 100, status: 'active' }),
      ]);
      setItems(Array.isArray(recRes?.data?.data) ? recRes.data.data : []);
      setTechnicians(Array.isArray(techRes?.data) ? techRes.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReassign = async (e) => {
    e.preventDefault();
    if (!reassignTarget || !reassignTechId) return;
    setFeedback(null);
    try {
      await apiClient.post(`/service-recovery/${reassignTarget._id}/reassign`, {
        technicianId: reassignTechId,
        reason: reassignReason.trim(),
      });
      setFeedback({ type: 'success', message: 'Technician reassigned and history preserved.' });
      setReassignTarget(null);
      setReassignTechId('');
      setReassignReason('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to reassign technician.' });
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !newDate) return;
    setFeedback(null);
    try {
      await apiClient.post(`/service-recovery/${rescheduleTarget._id}/reschedule`, {
        newScheduledAt: new Date(newDate).toISOString(),
        newTimeSlot: newSlot.trim(),
        reason: rescheduleReason.trim(),
      });
      setFeedback({ type: 'success', message: 'Appointment rescheduled and previous schedule preserved.' });
      setRescheduleTarget(null);
      setNewDate('');
      setNewSlot('');
      setRescheduleReason('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to reschedule appointment.' });
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusTarget) return;
    setFeedback(null);
    try {
      await apiClient.patch(`/service-recovery/${statusTarget._id}/status`, {
        recoveryStatus: nextStatus,
        reason: statusReason.trim(),
      });
      setFeedback({ type: 'success', message: `Recovery updated to ${nextStatus}.` });
      setStatusTarget(null);
      setStatusReason('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update status.' });
    }
  };

  const openCount = items.filter((i) => ['reported', 'under_review', 'escalated'].includes(i.recoveryStatus)).length;
  const resolvedCount = items.filter((i) => ['resolved', 'reassigned', 'rescheduled'].includes(i.recoveryStatus)).length;

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Service Recovery</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage technician no-shows, unavailability alerts, reassignments, and rescheduling requests.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-control border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Recovery Cases" value={items.length} hint="All recorded cases" icon={LifeBuoy} isLoading={isLoading} />
        <StatCard label="Needs Attention" value={openCount} hint="Reported, reviewing, escalated" icon={AlertCircle} isLoading={isLoading} />
        <StatCard label="Handled / Resolved" value={resolvedCount} hint="Reassigned, rescheduled, resolved" icon={CheckCircle2} isLoading={isLoading} />
      </div>

      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input placeholder="Search ID, customer, technician, reason..." leftIcon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select
            options={[
              { value: '', label: 'All statuses' },
              { value: 'reported', label: 'Reported' },
              { value: 'under_review', label: 'Under Review' },
              { value: 'reassigned', label: 'Reassigned' },
              { value: 'rescheduled', label: 'Rescheduled' },
              { value: 'escalated', label: 'Escalated' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'rejected', label: 'Rejected' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState message="Loading recovery cases..." />
      ) : error ? (
        <ErrorState title="Unable to load service recovery" message={error.message} onRetry={loadData} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Recovery ID</TableHead>
              <TableHead>Request</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Technician</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableEmpty colSpan={7} message="No service recovery requests found." />
            ) : (
              items.map((rec) => (
                <TableRow key={rec._id}>
                  <TableCell className="font-mono text-xs font-medium text-ink">{rec.recoveryNumber}</TableCell>
                  <TableCell className="font-mono text-xs text-ink-secondary">{rec.serviceRequestId?.requestNumber || '—'}</TableCell>
                  <TableCell>{rec.customerId?.name || '—'}</TableCell>
                  <TableCell className="text-ink-secondary">{rec.currentTechnicianId?.name || 'Unassigned'}</TableCell>
                  <TableCell>
                    <div className="text-sm text-ink">{rec.recoveryReason}</div>
                    <div className="text-[11px] text-ink-muted capitalize">{rec.reportedByRole}</div>
                  </TableCell>
                  <TableCell><Badge variant={STATUS_BADGE[rec.recoveryStatus] || 'neutral'} dot>{rec.recoveryStatus}</Badge></TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setDetailItem(rec)} title="View Details"><Eye className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => { setReassignTarget(rec); setReassignTechId(''); setReassignReason(''); }} title="Reassign Technician"><UserPlus className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => { setRescheduleTarget(rec); setNewDate(''); setNewSlot(rec.preferredTimeSlot || ''); setRescheduleReason(''); }} title="Reschedule Appointment"><CalendarClock className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      {/* Details & Status Modal */}
      <Modal
        isOpen={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.recoveryNumber} — ${detailItem.recoveryReason}` : 'Details'}
        size="lg"
        footer={
          detailItem ? (
            <Button size="sm" variant="outline" onClick={() => { setStatusTarget(detailItem); setNextStatus('under_review'); setStatusReason(''); setDetailItem(null); }}>
              Update Status
            </Button>
          ) : null
        }
      >
        {detailItem && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge variant={STATUS_BADGE[detailItem.recoveryStatus] || 'neutral'} dot>{detailItem.recoveryStatus}</Badge>
              <Badge variant="neutral">Reported by: {detailItem.reportedByRole}</Badge>
            </div>
            <p className="text-ink-secondary">{detailItem.description}</p>
            {detailItem.alternativeAvailability && (
              <p className="text-xs text-ink-secondary">Alternative availability: {detailItem.alternativeAvailability}</p>
            )}
            <div className="space-y-2 border-t border-line pt-3">
              <p className="text-xs font-semibold uppercase text-ink-muted">Status Timeline</p>
              {(detailItem.statusHistory || []).map((h, i) => (
                <div key={i} className="rounded-control border border-line bg-canvas p-2 text-xs">
                  <span className="font-medium text-ink">{h.previousStatus || 'new'} → {h.newStatus}</span>
                  <span className="text-ink-muted"> · {new Date(h.updatedAt).toLocaleString()}</span>
                  {h.reason && <p className="text-ink-secondary mt-0.5">{h.reason}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Reassign Modal */}
      <Modal isOpen={Boolean(reassignTarget)} onClose={() => setReassignTarget(null)} title="Reassign Technician">
        <form onSubmit={handleReassign} className="space-y-4">
          <Select
            label="Select Active Technician"
            required
            placeholder="Choose technician"
            options={technicians.map((t) => ({ value: t._id, label: `${t.name} (${t.phone})` }))}
            value={reassignTechId}
            onChange={(e) => setReassignTechId(e.target.value)}
          />
          <Textarea label="Reassignment Reason (Required)" required rows={3} value={reassignReason} onChange={(e) => setReassignReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setReassignTarget(null)}>Cancel</Button>
            <Button type="submit">Confirm Reassignment</Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal isOpen={Boolean(rescheduleTarget)} onClose={() => setRescheduleTarget(null)} title="Approve Rescheduling">
        <form onSubmit={handleReschedule} className="space-y-4">
          <Input label="New Appointment Date & Time" type="datetime-local" required value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          <Input label="Preferred Time Slot" placeholder="e.g., 10:00 AM - 12:00 PM" value={newSlot} onChange={(e) => setNewSlot(e.target.value)} />
          <Textarea label="Reason (Required)" required rows={2} value={rescheduleReason} onChange={(e) => setRescheduleReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button type="submit">Confirm Reschedule</Button>
          </div>
        </form>
      </Modal>

      {/* Status Modal */}
      <Modal isOpen={Boolean(statusTarget)} onClose={() => setStatusTarget(null)} title="Update Recovery Status">
        <form onSubmit={handleUpdateStatus} className="space-y-4">
          <Select
            label="New Status"
            options={[
              { value: 'under_review', label: 'Under Review' },
              { value: 'approved', label: 'Approved' },
              { value: 'escalated', label: 'Escalated' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value)}
          />
          <Textarea label="Reason / Resolution Note" rows={3} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setStatusTarget(null)}>Cancel</Button>
            <Button type="submit">Save Status</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
