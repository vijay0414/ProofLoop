import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  Copy,
  Power,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Wrench,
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
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { adminService } from '../../services/adminService';
import { technicianService } from '../../services/technicianService';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';

const TABS = [
  { id: 'admin', label: 'Administrators', icon: ShieldCheck },
  { id: 'technician', label: 'Technicians', icon: Wrench },
  { id: 'customer', label: 'Customers', icon: Users },
];

const INVITE_BADGE = {
  pending: 'warning',
  accepted: 'success',
  expired: 'danger',
  revoked: 'neutral',
};

export function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('admin');
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tokenModal, setTokenModal] = useState(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminService.listUsers({
        role: activeTab,
        limit: 100,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setUsers(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, search, statusFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleStatus = async (userRow) => {
    const nextStatus = userRow.status === 'active' ? 'inactive' : 'active';
    setFeedback(null);
    try {
      await adminService.updateUserStatus(userRow._id, nextStatus);
      setFeedback({ type: 'success', message: `${userRow.name} is now ${nextStatus}.` });
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update status.' });
    }
  };

  const handleDeleteUser = async (userRow) => {
    const confirmed = window.confirm(
      `Remove ${userRow.role} "${userRow.name}"? Accounts with service history will be deactivated instead of deleted.`
    );
    if (!confirmed) return;
    setFeedback(null);
    try {
      const res = await adminService.deleteUser(userRow._id);
      setFeedback({ type: 'success', message: res?.message || 'Account removed.' });
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to delete account.' });
    }
  };

  const handleResendInvite = async (tech) => {
    setFeedback(null);
    try {
      const res = await technicianService.resendInvitation(tech._id);
      setFeedback({ type: 'success', message: `Fresh 24-hour invitation issued for ${tech.email}.` });
      if (res?.data?.invitationToken) {
        setTokenModal({ email: tech.email, token: res.data.invitationToken, expiresAt: res.data.expiresAt });
      }
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to resend invitation.' });
    }
  };

  const handleRevokeInvite = async (tech) => {
    if (!window.confirm(`Revoke invitation for ${tech.email}?`)) return;
    setFeedback(null);
    try {
      await technicianService.revokeInvitation(tech._id);
      setFeedback({ type: 'success', message: `Invitation revoked for ${tech.email}.` });
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to revoke invitation.' });
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">User Management</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage administrators, technician invitations (24-hour single-use tokens), and customer accounts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadUsers} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          {activeTab === 'admin' && (
            <Link to="/admin/settings">
              <Button size="sm">Add Administrator</Button>
            </Link>
          )}
          {activeTab === 'technician' && (
            <Link to="/admin/technicians">
              <Button size="sm">Invite / Add Technician</Button>
            </Link>
          )}
          {activeTab === 'customer' && (
            <Link to="/admin/customers">
              <Button size="sm">Manage Customers</Button>
            </Link>
          )}
        </div>
      </div>

      {/* Role Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-control px-3.5 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary-soft text-primary dark:text-primary-accent'
                  : 'text-ink-secondary hover:bg-elevated hover:text-ink'
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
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

      {/* Search & Status Filter */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder={`Search ${activeTab}s by name, email, or phone...`}
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="flex-1"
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
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState message={`Loading ${activeTab} accounts...`} />
      ) : error ? (
        <ErrorState title="Unable to load users" message={error.message} onRetry={loadUsers} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>User</TableHead>
              <TableHead>Phone</TableHead>
              {activeTab === 'technician' && <TableHead>Skills</TableHead>}
              <TableHead>Status</TableHead>
              <TableHead>Invitation</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableEmpty colSpan={activeTab === 'technician' ? 6 : 5} message={`No ${activeTab} accounts found.`} />
            ) : (
              users.map((row) => {
                const isSelf = String(row._id) === String(currentUser?._id);
                const inviteStatus = row.invitationStatus || 'none';
                return (
                  <TableRow key={row._id}>
                    <TableCell>
                      <p className="font-medium text-ink">
                        {row.name}
                        {isSelf && <span className="ml-1.5 text-[11px] text-ink-muted">(You)</span>}
                      </p>
                      <p className="text-xs text-ink-secondary">{row.email}</p>
                    </TableCell>
                    <TableCell className="text-ink-secondary">{row.phone}</TableCell>
                    {activeTab === 'technician' && (
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(row.skills || []).length > 0
                            ? row.skills.map((s) => (
                                <Badge key={s} variant="neutral">
                                  {s}
                                </Badge>
                              ))
                            : <span className="text-xs text-ink-muted">—</span>}
                        </div>
                      </TableCell>
                    )}
                    <TableCell>
                      <Badge variant={row.status === 'active' ? 'success' : 'neutral'} dot>
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {inviteStatus === 'none' ? (
                        <span className="text-xs text-ink-muted">—</span>
                      ) : (
                        <Badge variant={INVITE_BADGE[inviteStatus] || 'neutral'}>
                          {inviteStatus}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {activeTab === 'technician' && inviteStatus !== 'accepted' && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleResendInvite(row)}
                              title="Resend Invitation (24h)"
                            >
                              <Send className="h-4 w-4 text-primary dark:text-primary-accent" />
                            </Button>
                            {inviteStatus === 'pending' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleRevokeInvite(row)}
                                title="Revoke Invitation"
                              >
                                <Ban className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                              </Button>
                            )}
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isSelf}
                          onClick={() => handleToggleStatus(row)}
                          title={isSelf ? 'Cannot deactivate yourself' : row.status === 'active' ? 'Deactivate' : 'Activate'}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                        {(activeTab === 'technician' || activeTab === 'customer') && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteUser(row)}
                            aria-label={`Delete ${row.name}`}
                            title={`Delete / Deactivate ${activeTab}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}

      {/* Resent Invitation Token Modal (Development Only) */}
      <Modal
        isOpen={Boolean(tokenModal)}
        onClose={() => setTokenModal(null)}
        title="Invitation Resent"
        description={tokenModal ? `Development activation token for ${tokenModal.email} (valid 24 hours)` : ''}
        footer={
          <Button variant="outline" onClick={() => setTokenModal(null)}>
            Close
          </Button>
        }
      >
        {tokenModal && (
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded bg-canvas border border-line px-3 py-2 text-xs font-mono">
              {tokenModal.token}
            </code>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Copy className="h-3.5 w-3.5" />}
              onClick={() => navigator.clipboard?.writeText(tokenModal.token)}
            >
              Copy
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
