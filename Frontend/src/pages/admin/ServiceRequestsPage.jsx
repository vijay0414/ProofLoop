import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ClipboardList,
  Eye,
  Plus,
  RefreshCw,
  RotateCcw,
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
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../components/ui';
import { customerService } from '../../services/customerService';
import { categoryService } from '../../services/categoryService';
import { templateService } from '../../services/templateService';
import { technicianService } from '../../services/technicianService';
import { serviceRequestService } from '../../services/serviceRequestService';

const STATUS_BADGE_MAP = {
  pending: 'warning',
  assigned: 'info',
  in_progress: 'info',
  awaiting_review: 'primary',
  completed: 'success',
  cancelled: 'danger',
};

const PRIORITY_BADGE_MAP = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
};

const EMPTY_FORM = {
  customerId: '',
  categoryId: '',
  templateId: '',
  technicianId: '',
  serviceTitle: '',
  complaint: '',
  priority: 'medium',
  scheduledAt: '',
  equipment: {
    equipmentType: '',
    brand: '',
    model: '',
    serialNumber: '',
    warrantyStatus: 'unknown',
    purchaseDate: '',
  },
};

export function ServiceRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [categoryTemplates, setCategoryTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [detailRequest, setDetailRequest] = useState(null);
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignTechId, setAssignTechId] = useState('');
  const [assignTemplateId, setAssignTemplateId] = useState('');
  const [assignTemplates, setAssignTemplates] = useState([]);
  const [assignReason, setAssignReason] = useState('');
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [reqRes, custRes, catRes, techRes] = await Promise.all([
        serviceRequestService.list({
          limit: 100,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(categoryFilter ? { categoryId: categoryFilter } : {}),
        }),
        customerService.list({ limit: 100, status: 'active' }),
        categoryService.list({ limit: 100, status: 'active' }),
        technicianService.list({ limit: 100, status: 'active' }),
      ]);

      setRequests(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setCustomers(Array.isArray(custRes?.data) ? custRes.data : []);
      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      setTechnicians(Array.isArray(techRes?.data) ? techRes.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, categoryFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Dynamically load matching ServiceTemplate(s) whenever a category is chosen
  useEffect(() => {
    let active = true;
    async function loadTemplatesForCategory() {
      if (!formState.categoryId) {
        setCategoryTemplates([]);
        setSelectedTemplate(null);
        return;
      }
      try {
        const res = await templateService.list({
          categoryId: formState.categoryId,
          status: 'active',
          limit: 50,
        });
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setCategoryTemplates(list);
        if (list.length > 0) {
          setSelectedTemplate(list[0]);
          setFormState((prev) => ({
            ...prev,
            templateId: list[0]._id,
            equipment: {
              ...prev.equipment,
              equipmentType:
                prev.equipment.equipmentType ||
                categories.find((c) => c._id === formState.categoryId)?.name ||
                '',
            },
          }));
        } else {
          setSelectedTemplate(null);
          setFormState((prev) => ({ ...prev, templateId: '' }));
        }
      } catch {
        if (active) {
          setCategoryTemplates([]);
          setSelectedTemplate(null);
        }
      }
    }
    loadTemplatesForCategory();
    return () => {
      active = false;
    };
  }, [formState.categoryId, categories]);

  const handleTemplateSelect = (templateId) => {
    const found = categoryTemplates.find((t) => t._id === templateId) || null;
    setSelectedTemplate(found);
    setFormState((prev) => ({ ...prev, templateId }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!formState.customerId || !formState.categoryId || !formState.serviceTitle.trim() || !formState.complaint.trim() || !formState.equipment.equipmentType.trim()) {
      setFeedback({ type: 'error', message: 'Customer, category, service title, complaint, and equipment type are required.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerId: formState.customerId,
        categoryId: formState.categoryId,
        templateId: formState.templateId || null,
        technicianId: formState.technicianId || null,
        serviceTitle: formState.serviceTitle.trim(),
        complaint: formState.complaint.trim(),
        priority: formState.priority,
        scheduledAt: formState.scheduledAt ? new Date(formState.scheduledAt).toISOString() : null,
        equipment: {
          ...formState.equipment,
          purchaseDate: formState.equipment.purchaseDate
            ? new Date(formState.equipment.purchaseDate).toISOString()
            : null,
        },
      };
      await serviceRequestService.create(payload);
      setFeedback({ type: 'success', message: 'Service request created successfully.' });
      setCreateOpen(false);
      setFormState(EMPTY_FORM);
      setSelectedTemplate(null);
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to create service request.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignTechnician = async () => {
    if (!assignTarget || !assignTechId) return;
    const isReassignInProgress =
      assignTarget.status === 'in_progress' &&
      assignTarget.technicianId?._id &&
      assignTarget.technicianId._id !== assignTechId;
    if (isReassignInProgress && assignReason.trim().length < 5) {
      setFeedback({
        type: 'error',
        message: 'A clear reason (at least 5 characters) is required to reassign an in-progress request.',
      });
      return;
    }
    setFeedback(null);
    try {
      await serviceRequestService.transitionStatus(assignTarget._id, {
        status: assignTarget.status === 'pending' ? 'assigned' : assignTarget.status,
        technicianId: assignTechId,
        ...(assignTemplateId && !assignTarget.templateSnapshot ? { templateId: assignTemplateId } : {}),
        ...(assignReason.trim() ? { reason: assignReason.trim() } : {}),
      });
      setFeedback({
        type: 'success',
        message: assignTarget.technicianId ? 'Technician reassigned successfully.' : 'Technician assigned with checklist snapshot.',
      });
      setAssignTarget(null);
      setAssignTechId('');
      setAssignTemplateId('');
      setAssignTemplates([]);
      setAssignReason('');
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to assign technician.' });
    }
  };

  const handleReopenRequest = async () => {
    if (!reopenTarget) return;
    if (reopenReason.trim().length < 5) {
      setFeedback({
        type: 'error',
        message: 'A reason (at least 5 characters) is required to reopen a completed request.',
      });
      return;
    }
    setReopening(true);
    setFeedback(null);
    try {
      await serviceRequestService.reopen(reopenTarget._id, reopenReason.trim());
      setFeedback({
        type: 'success',
        message: `Request ${reopenTarget.requestNumber} reopened and moved back to pending. Previous history is preserved.`,
      });
      setReopenTarget(null);
      setReopenReason('');
      setDetailRequest(null);
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to reopen request.' });
    } finally {
      setReopening(false);
    }
  };

  const handleViewDetail = async (reqRow) => {
    try {
      const full = await serviceRequestService.getById(reqRow._id);
      setDetailRequest(full || reqRow);
    } catch {
      setDetailRequest(reqRow);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Service Requests</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Single dynamic workflow: select a customer &amp; category to load its MongoDB checklist template, capture equipment info, and assign a technician.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadAll} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            New Service Request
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

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Search request ID, title, complaint..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search service requests"
          />
          <Select
            options={[
              { value: '', label: 'All categories' },
              ...categories.map((c) => ({ value: c._id, label: c.name })),
            ]}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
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
            aria-label="Filter by status"
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState message="Loading service requests..." />
      ) : error ? (
        <ErrorState title="Unable to load service requests" message={error.message} onRetry={loadAll} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Request ID</TableHead>
              <TableHead>Service &amp; Customer</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Technician</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableEmpty colSpan={7} message="No service requests yet. Click 'New Service Request' to start." />
            ) : (
              requests.map((reqRow) => (
                <TableRow key={reqRow._id}>
                  <TableCell className="font-mono text-xs">{reqRow.requestNumber}</TableCell>
                  <TableCell>
                    <p className="font-medium text-ink">{reqRow.serviceTitle}</p>
                    <p className="text-xs text-ink-secondary">{reqRow.customerId?.name || '—'}</p>
                  </TableCell>
                  <TableCell className="text-ink-secondary">{reqRow.categoryId?.name || '—'}</TableCell>
                  <TableCell>
                    <Badge variant={PRIORITY_BADGE_MAP[reqRow.priority] || 'neutral'}>
                      {reqRow.priority}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-ink-secondary">
                    {reqRow.technicianId?.name || 'Unassigned'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE_MAP[reqRow.status] || 'neutral'} dot>
                      {reqRow.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleViewDetail(reqRow)} title="View Details">
                        <Eye className="h-4 w-4" />
                      </Button>
                      {['completed', 'cancelled'].includes(reqRow.status) ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled
                          title={`Technician assignment is unavailable because this request is ${reqRow.status}.`}
                        >
                          <UserPlus className="h-4 w-4 opacity-40" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            setAssignTarget(reqRow);
                            setAssignTechId(reqRow.technicianId?._id || '');
                            setAssignTemplateId(reqRow.templateId?._id || reqRow.templateId || '');
                            setAssignReason('');
                            if (!reqRow.templateSnapshot) {
                              try {
                                const tRes = reqRow.categoryId?._id
                                  ? await templateService.list({
                                      categoryId: reqRow.categoryId._id,
                                      status: 'active',
                                      limit: 50,
                                    })
                                  : null;
                                const catList = Array.isArray(tRes?.data) ? tRes.data : [];
                                if (catList.length > 0) {
                                  setAssignTemplates(catList);
                                } else {
                                  const allRes = await templateService.list({ status: 'active', limit: 50 });
                                  setAssignTemplates(Array.isArray(allRes?.data) ? allRes.data : []);
                                }
                              } catch {
                                setAssignTemplates([]);
                              }
                            } else {
                              setAssignTemplates([]);
                            }
                          }}
                          title={reqRow.technicianId ? 'Reassign Technician' : 'Assign Technician'}
                        >
                          <UserPlus className="h-4 w-4" />
                        </Button>
                      )}
                      {reqRow.status === 'completed' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setReopenTarget(reqRow);
                            setReopenReason('');
                          }}
                          title="Reopen Completed Request"
                        >
                          <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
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

      {/* Create Dynamic Service Request Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Service Request"
        description="Dynamically loads the inspection template for the selected category."
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Customer"
              required
              placeholder="Select customer"
              options={customers.map((c) => ({ value: c._id, label: `${c.name} (${c.city})` }))}
              value={formState.customerId}
              onChange={(e) => setFormState((prev) => ({ ...prev, customerId: e.target.value }))}
            />
            <Select
              label="Service Category"
              required
              placeholder="Select category"
              options={categories.map((c) => ({ value: c._id, label: c.name }))}
              value={formState.categoryId}
              onChange={(e) => setFormState((prev) => ({ ...prev, categoryId: e.target.value }))}
            />

            {categoryTemplates.length > 0 && (
              <Select
                label="Service Template (Auto-loaded)"
                options={categoryTemplates.map((t) => ({
                  value: t._id,
                  label: `${t.name} (v${t.version} · ${t.checklistItems?.length || 0} items)`,
                }))}
                value={formState.templateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                containerClassName="sm:col-span-2"
              />
            )}
          </div>

          {/* Dynamic Template Checklist Preview */}
          {selectedTemplate && (
            <div className="rounded-control border border-primary/25 bg-primary-soft/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-primary dark:text-primary-accent flex items-center gap-1.5">
                  <ClipboardList className="h-3.5 w-3.5" />
                  Dynamic Checklist Loaded: {selectedTemplate.name}
                </p>
                <Badge variant="primary">{selectedTemplate.checklistItems?.length || 0} items</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(selectedTemplate.checklistItems || []).map((item) => (
                  <Badge key={item.itemId} variant={item.required ? 'neutral' : 'info'}>
                    {item.title}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Service Title"
              required
              placeholder="e.g., Split AC not cooling"
              value={formState.serviceTitle}
              onChange={(e) => setFormState((prev) => ({ ...prev, serviceTitle: e.target.value }))}
              containerClassName="sm:col-span-2"
            />
            <div className="sm:col-span-2">
              <Textarea
                label="Customer Complaint"
                required
                rows={3}
                placeholder="Describe symptoms reported by the customer..."
                value={formState.complaint}
                onChange={(e) => setFormState((prev) => ({ ...prev, complaint: e.target.value }))}
              />
            </div>
            <Select
              label="Priority"
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
              value={formState.priority}
              onChange={(e) => setFormState((prev) => ({ ...prev, priority: e.target.value }))}
            />
            <Input
              label="Schedule Appointment"
              type="datetime-local"
              value={formState.scheduledAt}
              onChange={(e) => setFormState((prev) => ({ ...prev, scheduledAt: e.target.value }))}
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-line">
            <h4 className="text-sm font-semibold text-ink">Equipment Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Equipment Type"
                required
                placeholder="e.g., Split AC, Front-load Washer"
                value={formState.equipment.equipmentType}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    equipment: { ...prev.equipment, equipmentType: e.target.value },
                  }))
                }
              />
              <Input
                label="Brand"
                value={formState.equipment.brand}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    equipment: { ...prev.equipment, brand: e.target.value },
                  }))
                }
              />
              <Input
                label="Model"
                value={formState.equipment.model}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    equipment: { ...prev.equipment, model: e.target.value },
                  }))
                }
              />
              <Input
                label="Serial Number"
                value={formState.equipment.serialNumber}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    equipment: { ...prev.equipment, serialNumber: e.target.value },
                  }))
                }
              />
              <Select
                label="Warranty Status"
                options={[
                  { value: 'unknown', label: 'Unknown' },
                  { value: 'in_warranty', label: 'In Warranty' },
                  { value: 'out_of_warranty', label: 'Out of Warranty' },
                  { value: 'extended', label: 'Extended' },
                ]}
                value={formState.equipment.warrantyStatus}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    equipment: { ...prev.equipment, warrantyStatus: e.target.value },
                  }))
                }
              />
              <Input
                label="Purchase Date"
                type="date"
                value={formState.equipment.purchaseDate}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    equipment: { ...prev.equipment, purchaseDate: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          <Select
            label="Assign Technician (Optional)"
            placeholder="Leave unassigned for now"
            options={technicians.map((t) => ({ value: t._id, label: `${t.name} (${t.email})` }))}
            value={formState.technicianId}
            onChange={(e) => setFormState((prev) => ({ ...prev, technicianId: e.target.value }))}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Create Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign / Reassign Technician Modal */}
      <Modal
        isOpen={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={assignTarget?.technicianId ? 'Reassign Technician' : 'Assign Technician'}
        description={assignTarget ? `${assignTarget.requestNumber} · ${assignTarget.serviceTitle} (${assignTarget.status})` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleAssignTechnician} disabled={!assignTechId}>
              {assignTarget?.technicianId ? 'Confirm Reassignment' : 'Assign'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {assignTarget?.status === 'in_progress' && (
            <div className="rounded-control border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
              This request is currently <strong>in_progress</strong>. A clear reason is required to reassign it, and existing service history will be preserved.
            </div>
          )}
          {assignTarget && !assignTarget.templateSnapshot ? (
            <Select
              label="Service Template (Optional)"
              placeholder={
                assignTemplates.length > 0
                  ? 'No template (optional)'
                  : 'No active templates available (optional)'
              }
              options={[
                { value: '', label: 'No template (optional)' },
                ...assignTemplates.map((t) => ({
                  value: t._id,
                  label: `${t.name} (v${t.version} · ${t.checklistItems?.length || 0} items)`,
                })),
              ]}
              value={assignTemplateId}
              onChange={(e) => setAssignTemplateId(e.target.value)}
            />
          ) : assignTarget?.templateSnapshot ? (
            <div className="rounded-control border border-line bg-canvas px-3 py-2 text-xs text-ink-secondary">
              Assigned Template (locked):{' '}
              <strong className="text-ink">
                {assignTarget.templateSnapshot.name || assignTarget.templateId?.name || 'Checklist Snapshot'}
              </strong>
            </div>
          ) : null}
          <Select
            label="Select Active Technician"
            placeholder="Choose an active technician"
            options={technicians.map((t) => ({ value: t._id, label: `${t.name} (${t.phone})` }))}
            value={assignTechId}
            onChange={(e) => setAssignTechId(e.target.value)}
          />
          <Textarea
            label={assignTarget?.status === 'in_progress' ? 'Reassignment Reason (Required)' : 'Assignment Note / Reason (Optional)'}
            rows={2}
            placeholder="Document reason for assignment or reassignment..."
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
          />
        </div>
      </Modal>

      {/* Reopen Completed Request Modal */}
      <Modal
        isOpen={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title={reopenTarget ? `Reopen Request — ${reopenTarget.requestNumber}` : 'Reopen Request'}
        description="Moves the completed request back to pending without erasing reports, evidence, or previous completion history."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReopenTarget(null)}>
              Cancel
            </Button>
            <Button isLoading={reopening} onClick={handleReopenRequest}>
              Confirm Reopen
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason for Reopening (Required)"
          required
          rows={3}
          placeholder="Explain why this completed request needs to be reopened..."
          value={reopenReason}
          onChange={(e) => setReopenReason(e.target.value)}
        />
      </Modal>

      {/* Request Details Modal */}
      <Modal
        isOpen={Boolean(detailRequest)}
        onClose={() => setDetailRequest(null)}
        title={detailRequest ? `${detailRequest.requestNumber} — ${detailRequest.serviceTitle}` : 'Details'}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setDetailRequest(null)}>
            Close
          </Button>
        }
      >
        {detailRequest && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-control border border-line bg-canvas p-3">
                <p className="text-xs font-semibold uppercase text-ink-muted">Customer</p>
                <p className="font-medium text-ink mt-1">{detailRequest.customerId?.name || '—'}</p>
                <p className="text-xs text-ink-secondary">{detailRequest.customerId?.phone}</p>
              </div>
              <div className="rounded-control border border-line bg-canvas p-3">
                <p className="text-xs font-semibold uppercase text-ink-muted">Equipment</p>
                <p className="font-medium text-ink mt-1">
                  {detailRequest.equipment?.equipmentType}
                  {detailRequest.equipment?.brand ? ` · ${detailRequest.equipment.brand}` : ''}
                </p>
                <p className="text-xs text-ink-secondary">
                  Model: {detailRequest.equipment?.model || '—'} · S/N:{' '}
                  {detailRequest.equipment?.serialNumber || '—'}
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-ink-muted mb-1">Complaint</p>
              <p className="text-ink-secondary">{detailRequest.complaint}</p>
            </div>
            {detailRequest.templateId?.checklistItems?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-ink-muted">
                  Assigned Template Checklist ({detailRequest.templateId.name})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {detailRequest.templateId.checklistItems.map((item) => (
                    <div key={item.itemId} className="rounded-control border border-line bg-canvas px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink truncate">{item.title}</span>
                      <Badge variant={item.required ? 'warning' : 'neutral'}>
                        {item.required ? 'Required' : 'Optional'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {detailRequest.assignmentHistory?.length > 0 && (
              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-xs font-semibold uppercase text-ink-muted">
                  Assignment History ({detailRequest.assignmentHistory.length})
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {detailRequest.assignmentHistory.map((h, i) => (
                    <div key={i} className="rounded-control border border-line bg-canvas p-2 text-xs">
                      <span className="font-medium text-ink">
                        {h.previousTechnicianId?.name || 'Unassigned'} → {h.newTechnicianId?.name || '—'}
                      </span>{' '}
                      <span className="text-ink-muted">
                        ({h.previousStatus} → {h.currentStatus}) · by {h.assignedBy?.name || 'Admin'}
                      </span>
                      {h.reason && <p className="text-ink-secondary mt-0.5">Reason: {h.reason}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {detailRequest.reopenHistory?.length > 0 && (
              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-xs font-semibold uppercase text-ink-muted">
                  Reopen History ({detailRequest.reopenHistory.length})
                </p>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {detailRequest.reopenHistory.map((h, i) => (
                    <div key={i} className="rounded-control border border-amber-200 bg-amber-50/60 p-2 text-xs dark:border-amber-900/60 dark:bg-amber-950/20">
                      <span className="font-medium text-ink">Reopened by {h.reopenedBy?.name || 'Admin'}</span>{' '}
                      <span className="text-ink-muted">on {new Date(h.reopenedAt).toLocaleString()}</span>
                      <p className="text-ink-secondary mt-0.5">Reason: {h.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
