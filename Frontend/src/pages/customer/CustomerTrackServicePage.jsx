import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Wrench,
  XCircle,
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
  ErrorState,
  LoadingState,
  Select,
} from '../../components/ui';
import { customerPortalService } from '../../services/customerPortalService';

const LIFECYCLE_STEPS = [
  { key: 'pending', label: 'Request Submitted', desc: 'Your request has been received and is awaiting review.' },
  { key: 'assigned', label: 'Technician Assigned', desc: 'A qualified technician has been assigned to your visit.' },
  { key: 'in_progress', label: 'Service In Progress', desc: 'Technician is actively inspecting and servicing your equipment.' },
  { key: 'awaiting_review', label: 'Inspection Completed · Manager Review', desc: 'Service report is under final quality review.' },
  { key: 'completed', label: 'Report Approved & Service Closed', desc: 'Your service is complete and approved report is available.' },
];

const STATUS_INDEX = {
  pending: 0,
  assigned: 1,
  in_progress: 2,
  awaiting_review: 3,
  completed: 4,
};

const STATUS_BADGE = {
  pending: 'warning',
  assigned: 'info',
  in_progress: 'primary',
  awaiting_review: 'warning',
  completed: 'success',
  cancelled: 'danger',
};

export function CustomerTrackServicePage() {
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [selected, setSelected] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadRequests = useCallback(async () => {
    setError(null);
    try {
      const res = await customerPortalService.listServiceRequests({ limit: 50 });
      const list = Array.isArray(res?.data) ? res.data : [];
      setRequests(list);
      if (list.length > 0 && !selectedId) {
        const active = list.find((r) => ['in_progress', 'assigned', 'awaiting_review'].includes(r.status)) || list[0];
        setSelectedId(active._id);
        setSelected(active);
      } else if (selectedId) {
        const updated = list.find((r) => r._id === selectedId);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadRequests();
    const timer = setInterval(loadRequests, 30000);
    return () => clearInterval(timer);
  }, [loadRequests]);

  const handleSelect = (id) => {
    setSelectedId(id);
    setSelected(requests.find((r) => r._id === id) || null);
  };

  const currentIdx = selected ? (STATUS_INDEX[selected.status] ?? -1) : -1;

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Track Service</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Live status updates for your service requests (auto-refreshes every 30 seconds).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadRequests} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh Now
        </Button>
      </div>

      {isLoading ? (
        <LoadingState message="Loading your service tracking details..." />
      ) : error ? (
        <ErrorState title="Unable to load tracking" message={error.message} onRetry={loadRequests} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Navigation}
          title="No service requests to track"
          description="Submit a service request to track its progress from assignment to report approval."
          action={
            <Link to="/customer/request-service">
              <Button size="sm">Request a Service</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="p-4">
              <Select
                label="Select Service Request"
                options={requests.map((r) => ({
                  value: r._id,
                  label: `${r.requestNumber} — ${r.serviceTitle} (${r.status})`,
                }))}
                value={selectedId}
                onChange={(e) => handleSelect(e.target.value)}
              />
            </CardContent>
          </Card>

          {selected && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Timeline */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>{selected.serviceTitle}</CardTitle>
                      <CardDescription className="font-mono text-xs mt-1">
                        {selected.requestNumber} · {selected.categoryId?.name || 'Service'}
                      </CardDescription>
                    </div>
                    <Badge variant={STATUS_BADGE[selected.status] || 'neutral'} dot>
                      {selected.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  {selected.status === 'cancelled' ? (
                    <div className="flex items-start gap-3 rounded-control border border-red-200 bg-red-50/70 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                      <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Request Cancelled</p>
                        <p className="text-xs mt-1">This service request has been cancelled and will not proceed further.</p>
                      </div>
                    </div>
                  ) : (
                    <ol className="space-y-4">
                      {LIFECYCLE_STEPS.map((step, idx) => {
                        const done = idx <= currentIdx;
                        const active = idx === currentIdx;
                        return (
                          <li key={step.key} className="flex items-start gap-3">
                            <div className="mt-0.5 shrink-0">
                              {done ? (
                                <CheckCircle2
                                  className={`h-5 w-5 ${
                                    active ? 'text-primary dark:text-primary-accent' : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                />
                              ) : (
                                <Circle className="h-5 w-5 text-ink-muted" />
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <p className={`text-sm font-semibold ${done ? 'text-ink' : 'text-ink-muted'}`}>
                                {step.label}
                                {active && (
                                  <span className="ml-2 text-[11px] font-medium text-primary dark:text-primary-accent">
                                    Current
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-ink-secondary">{step.desc}</p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </CardContent>
              </Card>

              {/* Details Panel */}
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Appointment &amp; Technician</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex items-start gap-2">
                      <CalendarClock className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-ink">
                          {selected.scheduledAt
                            ? new Date(selected.scheduledAt).toLocaleDateString()
                            : 'Pending scheduling'}
                        </p>
                        {selected.preferredTimeSlot && (
                          <p className="text-xs text-ink-secondary">{selected.preferredTimeSlot}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Phone className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-ink">
                          {selected.technicianId?.name || 'Not assigned yet'}
                        </p>
                        {selected.technicianId?.phone && (
                          <p className="text-xs text-ink-secondary">{selected.technicianId.phone}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Wrench className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-ink">
                          {selected.equipment?.equipmentType} · {selected.equipment?.brand}
                        </p>
                        <p className="text-xs text-ink-secondary">Model: {selected.equipment?.model || '—'}</p>
                      </div>
                    </div>
                    {selected.serviceAddress?.address && (
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" />
                        <p className="text-xs text-ink-secondary leading-relaxed">
                          {selected.serviceAddress.address}, {selected.serviceAddress.city},{' '}
                          {selected.serviceAddress.state} {selected.serviceAddress.postalCode}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Reported Problem</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-ink-secondary">{selected.complaint}</p>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
