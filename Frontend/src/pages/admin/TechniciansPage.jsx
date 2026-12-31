import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Ban,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  Eye,
  MailPlus,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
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
  Textarea,
} from '../../components/ui';
import { technicianService } from '../../services/technicianService';
import { technicianApplicationService } from '../../services/technicianApplicationService';
import { cn } from '../../lib/utils';

const createTechSchema = z.object({
  name: z.string().trim().min(2, 'Enter full name'),
  email: z.string().trim().email('Enter valid email'),
  phone: z.string().trim().min(8, 'Enter valid phone number'),
  password: z
    .string()
    .min(8, 'Min 8 characters')
    .regex(/[A-Za-z]/, 'Include a letter')
    .regex(/[0-9]/, 'Include a number')
    .or(z.literal(''))
    .optional(),
});

export function TechniciansPage() {
  const [technicians, setTechnicians] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTech, setEditingTech] = useState(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: '', email: '', phone: '', skills: '', address: '' });
  const [inviteResult, setInviteResult] = useState(null);
  const [inviting, setInviting] = useState(false);

  const [activeTab, setActiveTab] = useState('technicians');
  const [applications, setApplications] = useState([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState(null);
  const [appStatusFilter, setAppStatusFilter] = useState('');
  const [appSearch, setAppSearch] = useState('');
  const [reviewApp, setReviewApp] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);

  const [jobsTech, setJobsTech] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [jobsLoading, setJobsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createTechSchema),
    defaultValues: { name: '', email: '', phone: '', password: '' },
  });

  const loadTechnicians = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await technicianService.list({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setTechnicians(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err);
      setTechnicians([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadTechnicians();
  }, [loadTechnicians]);

  const loadApplications = useCallback(async () => {
    setAppsLoading(true);
    setAppsError(null);
    try {
      const data = await technicianApplicationService.list({
        ...(appSearch.trim() ? { search: appSearch.trim() } : {}),
        ...(appStatusFilter ? { status: appStatusFilter } : {}),
      });
      setApplications(Array.isArray(data) ? data : []);
    } catch (err) {
      setAppsError(err);
      setApplications([]);
    } finally {
      setAppsLoading(false);
    }
  }, [appSearch, appStatusFilter]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const pendingApprovalCount = applications.filter((a) => a.status === 'pending_approval').length;

  const handleApproveApplication = async (app) => {
    setFeedback(null);
    setActionBusyId(app._id);
    try {
      const res = await technicianApplicationService.approve(app._id);
      setFeedback({ type: 'success', message: res?.message || `${app.name} approved.` });
      setReviewApp(null);
      await Promise.all([loadApplications(), loadTechnicians()]);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to approve application.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 5) {
      setFeedback({ type: 'error', message: 'Provide a rejection reason (at least 5 characters).' });
      return;
    }
    setFeedback(null);
    setActionBusyId(rejectTarget._id);
    try {
      const res = await technicianApplicationService.reject(rejectTarget._id, rejectReason.trim());
      setFeedback({ type: 'success', message: res?.message || 'Application rejected.' });
      setRejectTarget(null);
      setRejectReason('');
      setReviewApp(null);
      await loadApplications();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to reject application.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const getAppStatusVariant = (status) => {
    if (status === 'approved') return 'success';
    if (status === 'rejected') return 'danger';
    if (status === 'pending_approval') return 'warning';
    return 'neutral';
  };

  const openCreate = () => {
    setEditingTech(null);
    reset({ name: '', email: '', phone: '', password: '' });
    setFormOpen(true);
  };

  const openEdit = (tech) => {
    setEditingTech(tech);
    reset({ name: tech.name, email: tech.email, phone: tech.phone, password: '' });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setFeedback(null);
    try {
      if (editingTech) {
        await technicianService.update(editingTech._id, {
          name: values.name,
          phone: values.phone,
        });
        setFeedback({ type: 'success', message: 'Technician updated successfully.' });
      } else {
        if (!values.password || values.password.length < 8) {
          setFeedback({ type: 'error', message: 'A strong password (min 8 chars, letter + number) is required.' });
          return;
        }
        await technicianService.create(values);
        setFeedback({ type: 'success', message: 'Technician account created successfully.' });
      }
      setFormOpen(false);
      await loadTechnicians();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to save technician.' });
    }
  };

  const toggleStatus = async (tech) => {
    const nextStatus = tech.status === 'active' ? 'inactive' : 'active';
    setFeedback(null);
    try {
      await technicianService.update(tech._id, { status: nextStatus });
      setFeedback({
        type: 'success',
        message: `${tech.name} is now ${nextStatus}.`,
      });
      await loadTechnicians();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to update status.' });
    }
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setInviteResult(null);
    if (!inviteForm.name.trim() || !inviteForm.email.trim() || !inviteForm.phone.trim()) {
      setFeedback({ type: 'error', message: 'Name, email, and phone are required to invite a technician.' });
      return;
    }
    setInviting(true);
    try {
      const res = await technicianService.invite({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        phone: inviteForm.phone.trim(),
        skills: inviteForm.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        address: inviteForm.address.trim(),
      });
      const delivery = res?.data?.emailDelivery;
      setInviteResult(res?.data ?? null);
      if (delivery?.status === 'sent') {
        setFeedback({ type: 'success', message: 'Invitation email successfully sent.' });
      } else {
        setFeedback({
          type: 'error',
          message: `Invitation was created, but the email could not be delivered. Please check the email configuration and retry.${delivery?.error ? ` (${delivery.error})` : ''}`,
        });
      }
      await loadTechnicians();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to create technician invitation.' });
    } finally {
      setInviting(false);
    }
  };

  const handleResendInvitation = async (tech) => {
    setFeedback(null);
    setActionBusyId(tech._id);
    try {
      const res = await technicianService.resendInvitation(tech._id);
      const delivery = res?.data?.emailDelivery;
      if (delivery?.status === 'sent') {
        setFeedback({ type: 'success', message: `Invitation email successfully sent to ${tech.email}.` });
      } else {
        setFeedback({
          type: 'error',
          message: `Invitation was created, but the email could not be delivered. Please check the email configuration and retry.${delivery?.error ? ` (${delivery.error})` : ''}`,
        });
      }
      await loadTechnicians();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to resend invitation.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRevokeInvitation = async (tech) => {
    if (!window.confirm(`Cancel pending invitation for ${tech.email}?`)) return;
    setFeedback(null);
    setActionBusyId(tech._id);
    try {
      await technicianService.revokeInvitation(tech._id);
      setFeedback({ type: 'success', message: `Invitation for ${tech.email} cancelled.` });
      await loadTechnicians();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to cancel invitation.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteTechnician = async (tech) => {
    const confirmed = window.confirm(
      `Remove technician "${tech.name}"? Technicians with assigned service history will be deactivated instead of deleted.`
    );
    if (!confirmed) return;
    setFeedback(null);
    try {
      const res = await technicianService.remove(tech._id);
      setFeedback({ type: 'success', message: res?.message || 'Technician removed.' });
      await loadTechnicians();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to delete technician.' });
    }
  };

  const viewJobs = async (tech) => {
    setJobsTech(tech);
    setJobs([]);
    setJobsLoading(true);
    try {
      const data = await technicianService.getJobs(tech._id);
      setJobs(Array.isArray(data) ? data : []);
    } catch {
      setJobs([]);
    } finally {
      setJobsLoading(false);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Technicians</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Create technician accounts, manage active status, and inspect assigned service jobs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadTechnicians} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setInviteResult(null);
              setInviteForm({ name: '', email: '', phone: '', skills: '', address: '' });
              setInviteOpen(true);
            }}
            leftIcon={<MailPlus className="h-3.5 w-3.5" />}
          >
            Invite Technician
          </Button>
          <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Create Technician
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

      <div className="flex flex-wrap gap-2 border-b border-line">
        <button
          type="button"
          onClick={() => setActiveTab('technicians')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'technicians'
              ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent'
              : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <Wrench className="h-4 w-4" />
          Technicians ({technicians.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('applications')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'applications'
              ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent'
              : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <ClipboardCheck className="h-4 w-4" />
          Approval Requests
          {pendingApprovalCount > 0 && (
            <Badge variant="warning">{pendingApprovalCount}</Badge>
          )}
        </button>
      </div>

      {activeTab === 'technicians' ? (
        <>
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Search technicians by name, email, or phone..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="flex-1"
            aria-label="Search technicians"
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
            aria-label="Filter technicians by status"
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState message="Loading technicians..." />
      ) : error ? (
        <ErrorState title="Unable to load technicians" message={error.message} onRetry={loadTechnicians} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Technician</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {technicians.length === 0 ? (
              <TableEmpty colSpan={5} message="No technicians found. Create your first technician account." />
            ) : (
              technicians.map((tech) => (
                <TableRow key={tech._id}>
                  <TableCell className="font-medium text-ink">{tech.name}</TableCell>
                  <TableCell className="text-ink-secondary">{tech.email}</TableCell>
                  <TableCell className="text-ink-secondary">{tech.phone}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={tech.status === 'active' ? 'success' : 'neutral'} dot>
                        {tech.status}
                      </Badge>
                      {tech.invitationStatus === 'pending' && (
                        <Badge variant="warning">Invite Pending</Badge>
                      )}
                      {tech.invitationStatus === 'pending' && tech.invitationEmailStatus === 'sent' && (
                        <Badge variant="success">Email Sent</Badge>
                      )}
                      {tech.invitationStatus === 'pending' && tech.invitationEmailStatus === 'failed' && (
                        <Badge variant="danger" title={tech.invitationEmailError || 'Email delivery failed'}>
                          Email Failed
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      {tech.invitationStatus === 'pending' && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={actionBusyId === tech._id}
                            onClick={() => handleResendInvitation(tech)}
                            title="Resend Invitation Email"
                          >
                            <Send className="h-4 w-4 text-primary dark:text-primary-accent" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={actionBusyId === tech._id}
                            onClick={() => handleRevokeInvitation(tech)}
                            title="Cancel Invitation"
                          >
                            <Ban className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          </Button>
                        </>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => viewJobs(tech)} title="View Assigned Jobs">
                        <Briefcase className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(tech)} title="Edit Technician">
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => toggleStatus(tech)}
                        title={tech.status === 'active' ? 'Deactivate' : 'Activate'}
                      >
                        <Power className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteTechnician(tech)}
                        aria-label={`Delete ${tech.name}`}
                        title="Delete / Deactivate Technician"
                      >
                        <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}
        </>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
              <Input
                placeholder="Search applicants by name, email, or phone..."
                leftIcon={<Search className="h-4 w-4" />}
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                containerClassName="flex-1"
                aria-label="Search technician applications"
              />
              <Select
                options={[
                  { value: '', label: 'All statuses' },
                  { value: 'pending_approval', label: 'Pending Approval' },
                  { value: 'pending_email', label: 'Pending Email' },
                  { value: 'approved', label: 'Approved' },
                  { value: 'rejected', label: 'Rejected' },
                ]}
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value)}
                containerClassName="sm:w-52"
                aria-label="Filter applications by status"
              />
              <Button variant="outline" size="sm" onClick={loadApplications} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
                Refresh
              </Button>
            </CardContent>
          </Card>

          {appsLoading ? (
            <LoadingState message="Loading approval requests..." />
          ) : appsError ? (
            <ErrorState title="Unable to load applications" message={appsError.message} onRetry={loadApplications} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Applicant</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Specializations</TableHead>
                  <TableHead>Experience</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.length === 0 ? (
                  <TableEmpty colSpan={6} message="No technician applications found." />
                ) : (
                  applications.map((app) => (
                    <TableRow key={app._id}>
                      <TableCell>
                        <div className="font-medium text-ink">{app.name}</div>
                        <div className="text-xs text-ink-secondary">{app.emailVerified ? 'Email verified' : 'Email unverified'}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm text-ink-secondary">{app.email}</div>
                        <div className="text-xs text-ink-muted">{app.phone}</div>
                      </TableCell>
                      <TableCell className="text-sm text-ink-secondary">
                        {(app.specializations || []).join(', ') || '—'}
                      </TableCell>
                      <TableCell className="text-sm text-ink-secondary">
                        {app.experienceYears ?? 0} yrs
                      </TableCell>
                      <TableCell>
                        <Badge variant={getAppStatusVariant(app.status)} dot>
                          {app.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="icon" onClick={() => setReviewApp(app)} title="Review Details">
                            <Eye className="h-4 w-4" />
                          </Button>
                          {app.status === 'pending_approval' && app.emailVerified && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={actionBusyId === app._id}
                              onClick={() => handleApproveApplication(app)}
                              title="Approve Application"
                            >
                              <CheckCircle2 className="h-4 w-4 text-primary dark:text-primary-accent" />
                            </Button>
                          )}
                          {(app.status === 'pending_approval' || app.status === 'pending_email') && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={actionBusyId === app._id}
                              onClick={() => {
                                setRejectTarget(app);
                                setRejectReason('');
                              }}
                              title="Reject Application"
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
          )}
        </div>
      )}

      {/* Create / Edit Technician Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingTech ? 'Edit Technician' : 'Create Technician'}
        description="Technician credentials are hashed with bcrypt on the backend."
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input label="Full Name" required error={errors.name?.message} {...register('name')} />
          <Input
            label="Email"
            type="email"
            required
            disabled={Boolean(editingTech)}
            error={errors.email?.message}
            {...register('email')}
          />
          <Input label="Phone" required error={errors.phone?.message} {...register('phone')} />
          {!editingTech && (
            <Input
              label="Temporary Password"
              type="password"
              required
              hint="Minimum 8 characters including a letter and a number."
              error={errors.password?.message}
              {...register('password')}
            />
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {editingTech ? 'Save Changes' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Invite Technician Modal */}
      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Technician"
        description="Generates a time-limited activation token so the technician can set their own password securely."
      >
        {inviteResult ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-control border border-primary/25 bg-primary-soft p-3.5 space-y-2">
              <p className="font-medium text-ink">
                Invitation issued for {inviteResult.technician?.email}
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
              <Button variant="outline" onClick={() => setInviteOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInviteSubmit} className="space-y-4">
            <Input
              label="Full Name"
              required
              value={inviteForm.name}
              onChange={(e) => setInviteForm((prev) => ({ ...prev, name: e.target.value }))}
            />
            <Input
              label="Email"
              type="email"
              required
              value={inviteForm.email}
              onChange={(e) => setInviteForm((prev) => ({ ...prev, email: e.target.value }))}
            />
            <Input
              label="Phone"
              required
              value={inviteForm.phone}
              onChange={(e) => setInviteForm((prev) => ({ ...prev, phone: e.target.value }))}
            />
            <Input
              label="Skills / Specializations"
              placeholder="e.g., AC Repair, Electrical, Washing Machine"
              hint="Comma-separated list"
              value={inviteForm.skills}
              onChange={(e) => setInviteForm((prev) => ({ ...prev, skills: e.target.value }))}
            />
            <Input
              label="Address (Optional)"
              value={inviteForm.address}
              onChange={(e) => setInviteForm((prev) => ({ ...prev, address: e.target.value }))}
            />
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button type="button" variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={inviting}>
                Send Invitation
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Assigned Jobs Modal */}
      <Modal
        isOpen={Boolean(jobsTech)}
        onClose={() => setJobsTech(null)}
        title={jobsTech ? `Assigned Jobs — ${jobsTech.name}` : 'Assigned Jobs'}
        description="Active and historical service requests assigned to this technician."
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setJobsTech(null)}>
            Close
          </Button>
        }
      >
        {jobsLoading ? (
          <LoadingState message="Loading assigned jobs..." className="py-6" />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="No assigned jobs"
            description="Assign service requests to this technician from the Service Requests module."
            className="py-8"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Request ID</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.map((job) => (
                <TableRow key={job._id}>
                  <TableCell className="font-mono text-xs">{job.requestNumber}</TableCell>
                  <TableCell>{job.serviceTitle}</TableCell>
                  <TableCell className="text-ink-secondary">{job.customerId?.name || '—'}</TableCell>
                  <TableCell>
                    <Badge variant="primary" dot>
                      {job.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Modal>
      {/* Application Review Details Modal */}
      <Modal
        isOpen={Boolean(reviewApp)}
        onClose={() => setReviewApp(null)}
        title={reviewApp ? `Application — ${reviewApp.name}` : 'Application Details'}
        description="Review applicant qualifications and email verification before approving or rejecting."
        size="lg"
        footer={
          reviewApp ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="outline" onClick={() => setReviewApp(null)}>
                Close
              </Button>
              {(reviewApp.status === 'pending_approval' || reviewApp.status === 'pending_email') && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setRejectTarget(reviewApp);
                    setRejectReason('');
                  }}
                >
                  Reject
                </Button>
              )}
              {reviewApp.status === 'pending_approval' && reviewApp.emailVerified && (
                <Button
                  isLoading={actionBusyId === reviewApp._id}
                  onClick={() => handleApproveApplication(reviewApp)}
                >
                  Approve Technician
                </Button>
              )}
            </div>
          ) : null
        }
      >
        {reviewApp && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs font-medium text-ink-muted">Status</p>
              <div className="mt-1 flex items-center gap-2">
                <Badge variant={getAppStatusVariant(reviewApp.status)} dot>
                  {reviewApp.status}
                </Badge>
                <Badge variant={reviewApp.emailVerified ? 'success' : 'neutral'}>
                  {reviewApp.emailVerified ? 'Email Verified' : 'Email Unverified'}
                </Badge>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Submitted</p>
              <p className="mt-1 text-ink">{new Date(reviewApp.createdAt).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Email</p>
              <p className="mt-1 text-ink">{reviewApp.email}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Phone</p>
              <p className="mt-1 text-ink">{reviewApp.phone}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-ink-muted">Address</p>
              <p className="mt-1 text-ink">{reviewApp.address}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Specializations</p>
              <p className="mt-1 text-ink">{(reviewApp.specializations || []).join(', ') || '—'}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Experience</p>
              <p className="mt-1 text-ink">{reviewApp.experienceYears ?? 0} years</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-ink-muted">Qualifications</p>
              <p className="mt-1 text-ink whitespace-pre-wrap">{reviewApp.qualifications || '—'}</p>
            </div>
            {reviewApp.rejectionReason && (
              <div className="sm:col-span-2 rounded-control border border-red-200 bg-red-50/70 p-3 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                <p className="text-xs font-semibold uppercase">Rejection Reason</p>
                <p className="mt-1 text-sm">{reviewApp.rejectionReason}</p>
              </div>
            )}
            {reviewApp.reviewedBy && (
              <div className="sm:col-span-2 text-xs text-ink-secondary">
                Reviewed by {reviewApp.reviewedBy.name} ({reviewApp.reviewedBy.email}) on{' '}
                {reviewApp.reviewedAt ? new Date(reviewApp.reviewedAt).toLocaleString() : '—'}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Reject Application Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={rejectTarget ? `Reject Application — ${rejectTarget.name}` : 'Reject Application'}
        description="The application record and rejection reason will be preserved in the audit trail."
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <Textarea
            label="Rejection Reason"
            required
            rows={3}
            placeholder="Explain why this application is being declined..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={rejectTarget && actionBusyId === rejectTarget._id}
            >
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
