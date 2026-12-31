import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Copy,
  Eye,
  History,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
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
} from '../../components/ui';
import { adminService } from '../../services/adminService';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';

export function AdminSettingsPage() {
  const { user: currentUser } = useAuth();

  const [admins, setAdmins] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inviteResult, setInviteResult] = useState(null);
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    phone: '',
    activationMethod: 'invitation',
    password: '',
  });

  const [detailAdmin, setDetailAdmin] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [usersRes, logs] = await Promise.all([
        adminService.listUsers({
          role: 'admin',
          limit: 100,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        }),
        adminService.listAuditLogs(15),
      ]);
      setAdmins(Array.isArray(usersRes?.data) ? usersRes.data : []);
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setInviteResult(null);

    if (!formState.name.trim() || !formState.email.trim() || !formState.phone.trim()) {
      setFeedback({ type: 'error', message: 'Full name, email, and phone number are required.' });
      return;
    }

    if (formState.activationMethod === 'password' && formState.password.length < 8) {
      setFeedback({ type: 'error', message: 'Password must be at least 8 characters with a letter and number.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formState.name.trim(),
        email: formState.email.trim(),
        phone: formState.phone.trim(),
        activationMethod: formState.activationMethod,
        ...(formState.activationMethod === 'password' ? { password: formState.password } : {}),
      };
      const res = await authService.provisionAdmin(payload);
      if (formState.activationMethod === 'invitation') {
        setInviteResult(res?.data ?? null);
        setFeedback({ type: 'success', message: 'Administrator invitation issued securely.' });
      } else {
        setAddOpen(false);
        setFeedback({ type: 'success', message: 'Administrator account created.' });
      }
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to create administrator.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (admin) => {
    const nextStatus = admin.status === 'active' ? 'inactive' : 'active';
    setFeedback(null);
    try {
      await adminService.updateUserStatus(admin._id, nextStatus);
      setFeedback({
        type: 'success',
        message: `${admin.name} is now ${nextStatus}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update administrator status.' });
    }
  };

  return (
    <div className="page-container space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-accent">
            Admin Settings · User Management
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Administrators
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Provision additional administrator accounts, manage activation status, and review audit logs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setInviteResult(null);
              setFormState({ name: '', email: '', phone: '', activationMethod: 'invitation', password: '' });
              setAddOpen(true);
            }}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Add Administrator
          </Button>
        </div>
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
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Search & Filter */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Search administrators by name, email, or phone..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="flex-1"
            aria-label="Search administrators"
          />
          <Select
            options={[
              { value: '', label: 'All statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'suspended', label: 'Suspended' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            containerClassName="sm:w-48"
            aria-label="Filter administrators by status"
          />
        </CardContent>
      </Card>

      {/* Administrators Table */}
      {isLoading ? (
        <LoadingState message="Loading administrators..." />
      ) : error ? (
        <ErrorState title="Unable to load administrators" message={error.message} onRetry={loadData} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Administrator</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.length === 0 ? (
              <TableEmpty colSpan={5} message="No administrator accounts found." />
            ) : (
              admins.map((admin) => {
                const isSelf = String(admin._id) === String(currentUser?._id);
                return (
                  <TableRow key={admin._id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary dark:text-primary-accent">
                          <ShieldCheck className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-ink truncate">
                            {admin.name}
                            {isSelf && <span className="ml-1.5 text-[11px] text-ink-muted">(You)</span>}
                          </p>
                          <p className="text-xs text-ink-secondary truncate">{admin.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-ink-secondary">{admin.phone}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={admin.status === 'active' ? 'success' : 'neutral'} dot>
                          {admin.status}
                        </Badge>
                        {admin.invitationStatus === 'pending' && (
                          <Badge variant="warning">Invite Pending</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-ink-secondary">
                      {admin.createdAt ? new Date(admin.createdAt).toLocaleDateString() : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDetailAdmin(admin)}
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isSelf}
                          onClick={() => handleToggleStatus(admin)}
                          title={isSelf ? 'Cannot deactivate yourself' : admin.status === 'active' ? 'Deactivate' : 'Activate'}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}

      {/* Audit Log */}
      {/* <Card>
        {/* <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary dark:text-primary-accent" />
            Administrator Audit Log
          </CardTitle>
          <CardDescription>
            Records every administrator creation, activation, and status change.
          </CardDescription>
        </CardHeader> */}
        {/* <CardContent>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-ink-secondary">No administrative audit entries yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {auditLogs.map((log) => (
                <li key={log._id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge variant="neutral" className="font-mono text-[11px] mr-2">
                      {log.action}
                    </Badge>
                    <span className="text-ink">
                      {log.targetUserId?.email || log.metadata?.email || '—'}
                    </span>
                    <span className="text-xs text-ink-secondary ml-2">
                      by {log.actorId?.name || 'System Bootstrap'}
                    </span>
                  </div>
                  <span className="text-xs text-ink-muted">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent> */}
      {/* /*</Card> */}

      {/* Add Administrator Modal */}
      <Modal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Administrator"
        description="Role is automatically assigned as admin on the backend."
      >
        {inviteResult ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-control border border-primary/25 bg-primary-soft p-3.5 space-y-2">
              <p className="font-medium text-ink">
                Invitation issued for {inviteResult.user?.email}
              </p>
              <p className="text-xs text-ink-secondary">
                Expires: {inviteResult.expiresAt ? new Date(inviteResult.expiresAt).toLocaleString() : '72 hours'}
              </p>
              {inviteResult.invitationToken && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-semibold uppercase text-ink-muted">
                    Development Activation Token
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-surface border border-line px-2.5 py-1.5 text-xs font-mono">
                      {inviteResult.invitationToken}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<Copy className="h-3.5 w-3.5" />}
                      onClick={() => navigator.clipboard?.writeText(inviteResult.invitationToken)}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddAdmin} className="space-y-4">
            <Input
              label="Full Name"
              required
              value={formState.name}
              onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
            />
            <Input
              label="Email Address"
              type="email"
              required
              value={formState.email}
              onChange={(e) => setFormState((prev) => ({ ...prev, email: e.target.value }))}
            />
            <Input
              label="Phone Number"
              required
              value={formState.phone}
              onChange={(e) => setFormState((prev) => ({ ...prev, phone: e.target.value }))}
            />
            <Select
              label="Account Activation Method"
              options={[
                { value: 'invitation', label: 'Send secure invitation (Recommended)' },
                { value: 'password', label: 'Set initial password directly' },
              ]}
              value={formState.activationMethod}
              onChange={(e) => setFormState((prev) => ({ ...prev, activationMethod: e.target.value }))}
            />
            {formState.activationMethod === 'password' && (
              <Input
                label="Initial Password"
                type="password"
                required
                hint="Minimum 8 characters including a letter and a number."
                value={formState.password}
                onChange={(e) => setFormState((prev) => ({ ...prev, password: e.target.value }))}
              />
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={submitting}>
                {formState.activationMethod === 'invitation' ? 'Send Invitation' : 'Create Administrator'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Administrator Details Modal */}
      <Modal
        isOpen={Boolean(detailAdmin)}
        onClose={() => setDetailAdmin(null)}
        title={detailAdmin?.name || 'Administrator Details'}
        footer={
          <Button variant="outline" onClick={() => setDetailAdmin(null)}>
            Close
          </Button>
        }
      >
        {detailAdmin && (
          <div className="space-y-3 text-sm">
            <div className="rounded-control border border-line bg-canvas p-3.5 space-y-1.5">
              <p><span className="text-ink-secondary">Email:</span> {detailAdmin.email}</p>
              <p><span className="text-ink-secondary">Phone:</span> {detailAdmin.phone}</p>
              <p><span className="text-ink-secondary">Role:</span> <span className="capitalize">{detailAdmin.role}</span></p>
              <p><span className="text-ink-secondary">Status:</span> <span className="capitalize">{detailAdmin.status}</span></p>
              <p><span className="text-ink-secondary">Invitation Status:</span> <span className="capitalize">{detailAdmin.invitationStatus || 'none'}</span></p>
              <p>
                <span className="text-ink-secondary">Created By:</span>{' '}
                {detailAdmin.createdBy?.name
                  ? `${detailAdmin.createdBy.name} (${detailAdmin.createdBy.email})`
                  : 'Initial Bootstrap'}
              </p>
              <p>
                <span className="text-ink-secondary">Created At:</span>{' '}
                {detailAdmin.createdAt ? new Date(detailAdmin.createdAt).toLocaleString() : '—'}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
