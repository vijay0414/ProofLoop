import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Navigation,
  PlusCircle,
  RefreshCw,
  Search,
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
} from '../../components/ui';
import { customerPortalService } from '../../services/customerPortalService';

const STATUS_BADGE = {
  pending: 'warning',
  assigned: 'info',
  in_progress: 'info',
  awaiting_review: 'primary',
  completed: 'success',
  cancelled: 'danger',
};

export function CustomerOverviewPage() {
  const [stats, setStats] = useState(null);
  const [requests, setRequests] = useState([]);
  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [detailRequest, setDetailRequest] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadPortal = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [statsRes, reqRes, repData] = await Promise.all([
        customerPortalService.getDashboard(),
        customerPortalService.listServiceRequests({
          limit: 50,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        }),
        customerPortalService.listApprovedReports(),
      ]);
      setStats(statsRes);
      setRequests(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setReports(Array.isArray(repData) ? repData : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  const handleCancelRequest = async (req) => {
    if (!window.confirm(`Cancel service request ${req.requestNumber}?`)) return;
    setCancellingId(req._id);
    try {
      await customerPortalService.cancelServiceRequest(req._id);
      setDetailRequest(null);
      await loadPortal();
    } catch (err) {
      setError(err);
    } finally {
      setCancellingId(null);
    }
  };

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  if (isLoading) {
    return (
      <div className="page-container">
        <LoadingState message="Loading your service requests..." />
      </div>
    );
  }

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Customer Portal</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Track your service requests, view approved reports, and manage invoices securely.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadPortal} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Link to="/customer/request-service">
            <Button size="sm" leftIcon={<PlusCircle className="h-3.5 w-3.5" />}>
              Request a Service
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Unable to load customer portal"
          message={error?.message || 'Sign in with a customer account to view your records.'}
          onRetry={loadPortal}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label="Total Requests" value={stats?.totalRequests ?? 0} hint="Linked to your account" icon={ClipboardList} />
        <StatCard label="Pending Requests" value={stats?.pendingRequests ?? 0} hint="Awaiting assignment" icon={Clock} />
        <StatCard label="Active Services" value={stats?.activeServices ?? 0} hint="Assigned or in progress" icon={Wrench} />
        <StatCard label="Completed Services" value={stats?.completedServices ?? 0} hint="Finished appointments" icon={CheckCircle2} />
        <Link to="/customer/reports" className="block rounded-card">
          <StatCard label="Approved Reports" value={stats?.approvedReports ?? 0} hint="Ready to view & download" icon={FileText} className="h-full hover:border-primary/40 cursor-pointer" />
        </Link>
        <Link to="/customer/payments" className="block rounded-card">
          <StatCard label="Pending Payments" value={stats?.pendingPayments ?? 0} hint="Awaiting payment" icon={CreditCard} className="h-full hover:border-primary/40 cursor-pointer" />
        </Link>
      </div>

      {/* Search & Status Filter */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Search by request ID, title, or description..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="flex-1"
          />
          <Select
            options={[
              { value: '', label: 'All statuses' },
              { value: 'pending', label: 'Pending' },
              { value: 'assigned', label: 'Assigned' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'awaiting_review', label: 'Awaiting Review' },
              { value: 'completed', label: 'Completed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            containerClassName="sm:w-48"
          />
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Request ID</TableHead>
            <TableHead>Service</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Preferred Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Details</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.length === 0 ? (
            <TableEmpty colSpan={6} message="No service requests yet. Click 'Request a Service' to submit your first request." />
          ) : (
            requests.map((req) => (
              <TableRow key={req._id}>
                <TableCell className="font-mono text-xs">{req.requestNumber}</TableCell>
                <TableCell className="font-medium text-ink">{req.serviceTitle}</TableCell>
                <TableCell className="text-ink-secondary">{req.categoryId?.name || '—'}</TableCell>
                <TableCell className="text-xs text-ink-secondary">
                  {req.scheduledAt ? new Date(req.scheduledAt).toLocaleDateString() : '—'}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_BADGE[req.status] || 'neutral'} dot>
                    {req.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    <Link to="/customer/track" title="Track Service">
                      <Button variant="ghost" size="icon">
                        <Navigation className="h-4 w-4 text-primary dark:text-primary-accent" />
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDetailRequest(req)}
                      title="View Request Details"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {['pending', 'assigned'].includes(req.status) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        isLoading={cancellingId === req._id}
                        onClick={() => handleCancelRequest(req)}
                        title="Cancel Request"
                      >
                        <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Card>
        <CardHeader>
          <CardTitle>Approved Service Reports</CardTitle>
          <CardDescription>Only manager-approved reports for your service requests are visible here.</CardDescription>
        </CardHeader>
        <CardContent>
          {reports.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No approved reports yet"
              description="Once a technician completes your job and a manager approves the report, it will appear here."
              className="py-8"
            />
          ) : (
            <ul className="divide-y divide-line">
              {reports.map((rep) => (
                <li key={rep._id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-ink">{rep.reportNumber}</p>
                    <p className="text-xs text-ink-secondary">Total: {rep.totalCost} · {rep.finalStatus}</p>
                  </div>
                  <Badge variant="success" dot>Approved</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Customer-Safe Request Details Modal */}
      <Modal
        isOpen={Boolean(detailRequest)}
        onClose={() => setDetailRequest(null)}
        title={detailRequest ? `${detailRequest.requestNumber} — ${detailRequest.serviceTitle}` : 'Request Details'}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setDetailRequest(null)}>
            Close
          </Button>
        }
      >
        {detailRequest && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS_BADGE[detailRequest.status] || 'neutral'} dot>
                {detailRequest.status}
              </Badge>
              <Badge variant="neutral">{detailRequest.categoryId?.name || 'Service'}</Badge>
              <Badge variant="neutral">Priority: {detailRequest.priority}</Badge>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-ink-muted mb-1">Problem Description</p>
              <p className="text-ink-secondary">{detailRequest.complaint}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-control border border-line bg-canvas p-3 space-y-1">
                <p className="text-xs font-semibold uppercase text-ink-muted">Equipment</p>
                <p className="font-medium text-ink">
                  {detailRequest.equipment?.equipmentType} · {detailRequest.equipment?.brand}
                </p>
                <p className="text-xs text-ink-secondary">Model: {detailRequest.equipment?.model || '—'}</p>
              </div>
              <div className="rounded-control border border-line bg-canvas p-3 space-y-1">
                <p className="text-xs font-semibold uppercase text-ink-muted">Schedule</p>
                <p className="font-medium text-ink">
                  {detailRequest.scheduledAt
                    ? new Date(detailRequest.scheduledAt).toLocaleDateString()
                    : 'Not scheduled'}
                </p>
                <p className="text-xs text-ink-secondary">
                  {detailRequest.preferredTimeSlot || '—'}
                </p>
              </div>
            </div>
            {detailRequest.serviceAddress?.address && (
              <div className="rounded-control border border-line bg-canvas p-3 space-y-1">
                <p className="text-xs font-semibold uppercase text-ink-muted">Service Address</p>
                <p className="text-ink">
                  {detailRequest.serviceAddress.address}, {detailRequest.serviceAddress.city},{' '}
                  {detailRequest.serviceAddress.state} – {detailRequest.serviceAddress.postalCode}
                </p>
                <p className="text-xs text-ink-secondary">
                  Phone: {detailRequest.serviceAddress.contactPhone}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
