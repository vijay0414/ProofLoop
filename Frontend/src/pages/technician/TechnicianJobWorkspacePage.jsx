import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  MapPin,
  Phone,
  Play,
  ShieldCheck,
  Wrench,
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
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';
import { MediaCaptureControl } from '../../components/evidence/MediaCaptureControl';
import { serviceRequestService } from '../../services/serviceRequestService';
import { evidenceService } from '../../services/evidenceService';
import { reportService } from '../../services/reportService';

const STATUS_BADGE = {
  pending: 'warning',
  assigned: 'info',
  in_progress: 'primary',
  awaiting_review: 'warning',
  completed: 'success',
  cancelled: 'danger',
};

export function TechnicianJobWorkspacePage() {
  const { id } = useParams();

  const [job, setJob] = useState(null);
  const [evidenceList, setEvidenceList] = useState([]);
  const [observations, setObservations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Local checklist values, measurements, and mandatory evidence exceptions
  const [checklistValues, setChecklistValues] = useState({});
  const [checklistSnapshot, setChecklistSnapshot] = useState(null);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [exceptions, setExceptions] = useState({});
  const [startingVisit, setStartingVisit] = useState(false);

  // Report submission fields (technician proposes charges; Admin approves final invoice)
  const [reportForm, setReportForm] = useState({
    diagnosis: '',
    repairActivities: '',
    serviceCharge: '',
    additionalCharges: '',
    finalStatus: 'resolved',
    technicianRemarks: '',
  });
  const [partsUsed, setPartsUsed] = useState([]);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Unable to Attend recovery request state (never cancels the customer's job)
  const [unavailOpen, setUnavailOpen] = useState(false);
  const [unavailReason, setUnavailReason] = useState('Emergency');
  const [unavailDesc, setUnavailDesc] = useState('');
  const [unavailAlt, setUnavailAlt] = useState('');
  const [unavailInformed, setUnavailInformed] = useState(false);
  const [submittingUnavail, setSubmittingUnavail] = useState(false);

  const handleReportUnavailable = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSubmittingUnavail(true);
    try {
      const res = await apiClient.post('/service-recovery/technician', {
        serviceRequestId: job._id,
        recoveryReason: unavailReason,
        description: unavailDesc.trim(),
        alternativeAvailability: unavailAlt.trim(),
        customerInformed: unavailInformed,
      });
      setFeedback({ type: 'success', message: res?.data?.message || 'Unavailability reported to Admin.' });
      setUnavailOpen(false);
      setUnavailDesc('');
      setUnavailAlt('');
      setUnavailInformed(false);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to submit unavailability report.' });
    } finally {
      setSubmittingUnavail(false);
    }
  };

  const loadJobWorkspace = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [jobData, evRes, obsData, checklistData] = await Promise.all([
        serviceRequestService.getById(id),
        evidenceService.list({ serviceRequestId: id, limit: 100 }),
        evidenceService.listObservations({ serviceRequestId: id }),
        serviceRequestService.getChecklist(id).catch(() => null),
      ]);
      setJob(jobData);
      setEvidenceList(Array.isArray(evRes?.data) ? evRes.data : []);
      setObservations(Array.isArray(obsData) ? obsData : []);
      if (checklistData?.template) {
        setChecklistSnapshot(checklistData.template);
      }
      if (Array.isArray(checklistData?.responses)) {
        const hydrated = {};
        for (const entry of checklistData.responses) {
          hydrated[entry.itemId] = entry.value ?? '';
        }
        setChecklistValues(hydrated);
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) loadJobWorkspace();
  }, [id, loadJobWorkspace]);

  const checklistItems = useMemo(() => {
    const items =
      checklistSnapshot?.checklistItems?.length > 0
        ? checklistSnapshot.checklistItems
        : job?.templateSnapshot?.checklistItems?.length > 0
        ? job.templateSnapshot.checklistItems
        : job?.templateId?.checklistItems || [];
    return [...items].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [checklistSnapshot, job]);

  const handleSaveChecklist = async () => {
    if (!job?._id || checklistItems.length === 0) return;
    setSavingChecklist(true);
    setFeedback(null);
    try {
      const responses = checklistItems
        .filter((item) => checklistValues[item.itemId] !== undefined && checklistValues[item.itemId] !== '')
        .map((item) => ({
          itemId: item.itemId,
          value: checklistValues[item.itemId],
        }));
      if (responses.length === 0) {
        setFeedback({ type: 'error', message: 'Enter at least one checklist response before saving.' });
        return;
      }
      await serviceRequestService.saveChecklist(job._id, responses);
      setFeedback({ type: 'success', message: 'Checklist responses saved to MongoDB.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to save checklist responses.' });
    } finally {
      setSavingChecklist(false);
    }
  };

  const evidenceByItem = useMemo(() => {
    const map = {};
    for (const ev of evidenceList) {
      const key = ev.checklistItemId || '_general';
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    }
    return map;
  }, [evidenceList]);

  const progressStats = useMemo(() => {
    const total = checklistItems.length;
    if (total === 0) return { completed: 0, total: 0, percent: 0 };

    const completed = checklistItems.filter((item) => {
      const hasEvidence = (evidenceByItem[item.itemId] || []).length > 0;
      const hasException = String(exceptions[item.itemId] || '').trim().length >= 5;
      const hasValue = Boolean(String(checklistValues[item.itemId] ?? '').trim());
      if (item.required && item.evidenceTypes?.length > 0) {
        return hasEvidence || hasException;
      }
      return hasValue || hasEvidence;
    }).length;

    return {
      completed,
      total,
      percent: Math.round((completed / total) * 100),
    };
  }, [checklistItems, evidenceByItem, exceptions, checklistValues]);

  const handleStartVisit = async () => {
    setFeedback(null);
    setStartingVisit(true);
    try {
      const res = await serviceRequestService.transitionStatus(job._id, { status: 'in_progress' });
      setJob((prev) => ({ ...prev, ...(res?.data || {}), status: 'in_progress' }));
      setFeedback({ type: 'success', message: 'Service visit started. Capture checklist evidence below.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to start visit.' });
    } finally {
      setStartingVisit(false);
    }
  };

  const handleUploaded = (newEvidence) => {
    if (newEvidence) {
      setEvidenceList((prev) => [newEvidence, ...prev]);
    } else {
      loadJobWorkspace();
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!reportForm.diagnosis.trim()) {
      setFeedback({ type: 'error', message: 'Diagnosis is required before submitting the report.' });
      return;
    }

    const evidenceExceptions = Object.entries(exceptions)
      .filter(([, reason]) => reason && reason.trim().length >= 5)
      .map(([checklistItemId, reason]) => ({ checklistItemId, reason: reason.trim() }));

    const validParts = partsUsed
      .filter((p) => p.name.trim() && Number(p.quantity) > 0 && Number(p.unitCost) >= 0)
      .map((p) => ({
        name: p.name.trim(),
        quantity: Number(p.quantity),
        unitCost: Number(p.unitCost),
        totalCost: Number((Number(p.quantity) * Number(p.unitCost)).toFixed(2)),
      }));

    setSubmittingReport(true);
    try {
      await reportService.create({
        serviceRequestId: job._id,
        diagnosis: reportForm.diagnosis.trim(),
        inspectionDetails: checklistValues,
        measurements: Object.fromEntries(
          checklistItems
            .filter((item) => item.inputType === 'measurement' && checklistValues[item.itemId])
            .map((item) => [item.title, checklistValues[item.itemId]])
        ),
        repairActivities: reportForm.repairActivities
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        partsUsed: validParts,
        serviceCharge: Number(reportForm.serviceCharge) || 0,
        additionalCharges: Number(reportForm.additionalCharges) || 0,
        finalStatus: reportForm.finalStatus,
        technicianRemarks: reportForm.technicianRemarks.trim(),
        evidenceExceptions,
        submitImmediately: true,
      });
      setFeedback({ type: 'success', message: 'Service report submitted for admin review!' });
      await loadJobWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to submit service report. Check mandatory evidence items.',
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  if (isLoading) {
    return (
      <div className="page-container">
        <LoadingState message="Loading service workspace..." />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="page-container space-y-4">
        <Link to="/technician" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline dark:text-primary-accent">
          <ArrowLeft className="h-4 w-4" /> Back to My Jobs
        </Link>
        <ErrorState
          title="Unable to open service job"
          message={error?.message || 'Job not found or not assigned to your account.'}
          onRetry={loadJobWorkspace}
        />
      </div>
    );
  }

  return (
    <div className="page-container max-w-4xl space-y-5 pb-16">
      {/* Top Breadcrumb + Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/technician" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to My Jobs
        </Link>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-ink-secondary">{job.requestNumber}</span>
          <Badge variant={STATUS_BADGE[job.status] || 'neutral'} dot>
            {job.status}
          </Badge>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-card border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Customer & Equipment Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-lg">{job.serviceTitle}</CardTitle>
              <CardDescription className="mt-1">{job.complaint}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {job.status === 'assigned' && (
                <Button
                  onClick={handleStartVisit}
                  isLoading={startingVisit}
                  leftIcon={<Play className="h-4 w-4" />}
                >
                  Start Service Visit
                </Button>
              )}
              {!['completed', 'cancelled'].includes(job.status) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setUnavailOpen(true)}
                >
                  Unable to Attend
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-control border border-line bg-canvas p-3.5 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Customer</p>
            <p className="font-semibold text-ink">{job.customerId?.name || '—'}</p>
            {job.customerId?.phone && (
              <a
                href={`tel:${job.customerId.phone}`}
                className="inline-flex items-center gap-1.5 text-primary hover:underline dark:text-primary-accent text-xs font-medium"
              >
                <Phone className="h-3.5 w-3.5" /> {job.customerId.phone}
              </a>
            )}
            <p className="flex items-start gap-1.5 text-xs text-ink-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                {job.customerId?.address}, {job.customerId?.city}
              </span>
            </p>
          </div>

          <div className="rounded-control border border-line bg-canvas p-3.5 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Equipment</p>
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Wrench className="h-3.5 w-3.5 text-primary dark:text-primary-accent" />
              {job.equipment?.equipmentType}
              {job.equipment?.brand ? ` · ${job.equipment.brand}` : ''}
            </p>
            <p className="text-xs text-ink-secondary">
              Model: {job.equipment?.model || '—'} · S/N: {job.equipment?.serialNumber || '—'}
            </p>
            <Badge variant="neutral">Warranty: {job.equipment?.warrantyStatus || 'unknown'}</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Checklist Progress Bar */}
      <Card>
        <CardContent className="p-4 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-ink flex items-center gap-1.5">
              <ClipboardCheck className="h-4 w-4 text-primary dark:text-primary-accent" />
              Checklist Progress
            </span>
            <span className="text-xs font-semibold text-ink-secondary tabular-nums">
              {progressStats.completed} / {progressStats.total} ({progressStats.percent}%)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-elevated overflow-hidden">
            <div
              className="h-full bg-primary dark:bg-primary-accent transition-all duration-200"
              style={{ width: `${progressStats.percent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Dynamic Checklist Items + Evidence Capture */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-ink">
            Dynamic Inspection Checklist
            {checklistSnapshot?.name
              ? ` · ${checklistSnapshot.name} (v${checklistSnapshot.version || 1})`
              : job.templateId?.name
              ? ` · ${job.templateId.name}`
              : ''}
          </h3>
          {checklistItems.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              isLoading={savingChecklist}
              onClick={handleSaveChecklist}
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
            >
              Save Checklist Responses
            </Button>
          )}
        </div>

        {checklistItems.length === 0 ? (
          <Card>
            <CardContent className="space-y-3">
              <p className="text-sm text-ink-secondary">
                No template checklist attached to this job. You can still capture general field evidence below.
              </p>
              <MediaCaptureControl
                serviceRequestId={job._id}
                allowedTypes={['image', 'audio']}
                onUploaded={handleUploaded}
              />
            </CardContent>
          </Card>
        ) : (
          checklistItems.map((item) => {
            const linkedEvidence = evidenceByItem[item.itemId] || [];
            const requiresEvidence = item.required && item.evidenceTypes?.length > 0;
            const rawSelectOptions =
              Array.isArray(item.options) && item.options.length > 0
                ? item.options
                : Array.isArray(item.validationRules?.options)
                ? item.validationRules.options
                : [];
            const selectOptions = rawSelectOptions
              .map((opt) =>
                typeof opt === 'string'
                  ? { value: opt.trim(), label: opt.trim() }
                  : {
                      value: String(opt?.value ?? opt?.label ?? '').trim(),
                      label: String(opt?.label ?? opt?.value ?? '').trim(),
                    }
              )
              .filter((o) => o.value);

            return (
              <Card key={item.itemId}>
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-ink">
                        {item.displayOrder}. {item.title}
                      </p>
                      {item.description && (
                        <p className="text-xs text-ink-secondary">{item.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {linkedEvidence.length > 0 && (
                        <Badge variant="success" dot>
                          {linkedEvidence.length} proof
                        </Badge>
                      )}
                      <Badge variant={item.required ? 'warning' : 'neutral'}>
                        {item.required ? 'Mandatory' : 'Optional'}
                      </Badge>
                    </div>
                  </div>

                  {/* Dynamic Input Field */}
                  {['select', 'radio'].includes(item.inputType) && selectOptions.length > 0 ? (
                    <Select
                      placeholder="Select observation"
                      options={selectOptions}
                      value={checklistValues[item.itemId] || ''}
                      onChange={(e) =>
                        setChecklistValues((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                      }
                    />
                  ) : item.inputType === 'boolean' ? (
                    <Select
                      placeholder="Select result"
                      options={[
                        { value: 'pass', label: 'Pass / Working' },
                        { value: 'fail', label: 'Fail / Fault Found' },
                      ]}
                      value={checklistValues[item.itemId] || ''}
                      onChange={(e) =>
                        setChecklistValues((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                      }
                    />
                  ) : (
                    <Input
                      type={item.inputType === 'number' ? 'number' : 'text'}
                      placeholder={
                        item.inputType === 'measurement'
                          ? `Enter reading${item.validationRules?.unit ? ` (${item.validationRules.unit})` : ''}`
                          : 'Enter inspection note...'
                      }
                      value={checklistValues[item.itemId] || ''}
                      onChange={(e) =>
                        setChecklistValues((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                      }
                    />
                  )}

                  {/* Evidence Capture Linked to Checklist Item */}
                  <div className="rounded-control border border-line bg-canvas p-3 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5" />
                      Evidence Capture
                      {item.evidenceTypes?.length > 0 && ` (${item.evidenceTypes.join(', ')})`}
                    </p>
                    <MediaCaptureControl
                      serviceRequestId={job._id}
                      checklistItemId={item.itemId}
                      allowedTypes={item.evidenceTypes?.length ? item.evidenceTypes : ['image', 'audio']}
                      onUploaded={handleUploaded}
                    />

                    {/* Documented exception for mandatory evidence */}
                    {requiresEvidence && linkedEvidence.length === 0 && (
                      <Input
                        label="Exception Reason (only if evidence cannot be captured)"
                        placeholder="e.g., Outdoor unit inaccessible due to rain"
                        value={exceptions[item.itemId] || ''}
                        onChange={(e) =>
                          setExceptions((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                        }
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Evidence Passport History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary dark:text-primary-accent" />
            Evidence Passport History ({evidenceList.length})
          </CardTitle>
          <CardDescription>
            Immutable original media records. AI observations ({observations.length}) are stored separately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {evidenceList.length === 0 ? (
            <EmptyState
              icon={Camera}
              title="No evidence captured yet"
              description="Photos and voice notes uploaded above will appear here with Evidence IDs and timestamps."
              className="py-8"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {evidenceList.map((ev) => (
                <div key={ev._id} className="rounded-control border border-line bg-canvas p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ink">
                      {ev.evidenceId || ev._id?.slice(-8)}
                    </span>
                    <div className="flex items-center gap-1">
                      <Badge variant="neutral">{ev.processingStatus}</Badge>
                      <Badge variant={ev.verificationStatus === 'verified' ? 'success' : 'info'}>
                        {ev.verificationStatus || 'pending'}
                      </Badge>
                    </div>
                  </div>
                  {ev.fileType === 'image' && ev.fileUrl && (
                    <img
                      src={ev.fileUrl}
                      alt={ev.originalFileName}
                      className="h-32 w-full object-cover rounded border border-line"
                    />
                  )}
                  {ev.fileType === 'audio' && ev.fileUrl && (
                    <audio controls src={ev.fileUrl} className="w-full h-9" />
                  )}
                  <p className="text-ink-secondary truncate">{ev.originalFileName}</p>
                  {ev.description && <p className="text-ink">{ev.description}</p>}
                  <p className="text-[11px] text-ink-muted">
                    Captured: {ev.capturedAt ? new Date(ev.capturedAt).toLocaleString() : '—'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Submit Service Report */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary dark:text-primary-accent" />
            Submit Service Report
          </CardTitle>
          <CardDescription>
            Submits diagnosis, repair activities, and linked evidence for admin review.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmitReport} className="space-y-4">
            <Textarea
              label="Diagnosis"
              required
              rows={3}
              placeholder="Summarize root cause supported by evidence..."
              value={reportForm.diagnosis}
              onChange={(e) => setReportForm((prev) => ({ ...prev, diagnosis: e.target.value }))}
            />
            <Textarea
              label="Repair Activities (one per line)"
              rows={3}
              placeholder="Cleaned indoor evaporator coils&#10;Tightened flare nut & recharged gas"
              value={reportForm.repairActivities}
              onChange={(e) => setReportForm((prev) => ({ ...prev, repairActivities: e.target.value }))}
            />
            <div className="space-y-3 rounded-control border border-line bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-ink">Proposed Service Charges</h4>
                  <p className="text-xs text-ink-secondary">
                    Submitted as a proposal for Admin review. Final invoice is generated only after Admin approval.
                  </p>
                </div>
                <Badge variant="warning">Pending Admin Review</Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Labour / Service Charge (INR)"
                  type="number"
                  min={0}
                  step="0.01"
                  value={reportForm.serviceCharge}
                  onChange={(e) => setReportForm((prev) => ({ ...prev, serviceCharge: e.target.value }))}
                />
                <Input
                  label="Additional Charges (INR)"
                  type="number"
                  min={0}
                  step="0.01"
                  value={reportForm.additionalCharges}
                  onChange={(e) => setReportForm((prev) => ({ ...prev, additionalCharges: e.target.value }))}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink">Parts &amp; Materials</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPartsUsed((prev) => [...prev, { name: '', quantity: 1, unitCost: '' }])}
                  >
                    + Add Part
                  </Button>
                </div>
                {partsUsed.map((part, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <Input
                      placeholder="Part name"
                      containerClassName="sm:col-span-5"
                      value={part.name}
                      onChange={(e) =>
                        setPartsUsed((prev) => prev.map((p, i) => (i === idx ? { ...p, name: e.target.value } : p)))
                      }
                    />
                    <Input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      containerClassName="sm:col-span-2"
                      value={part.quantity}
                      onChange={(e) =>
                        setPartsUsed((prev) => prev.map((p, i) => (i === idx ? { ...p, quantity: e.target.value } : p)))
                      }
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Unit ₹"
                      containerClassName="sm:col-span-3"
                      value={part.unitCost}
                      onChange={(e) =>
                        setPartsUsed((prev) => prev.map((p, i) => (i === idx ? { ...p, unitCost: e.target.value } : p)))
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="sm:col-span-2"
                      onClick={() => setPartsUsed((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-line flex items-center justify-between text-sm">
                <span className="text-ink-secondary">Proposed Total (recalculated on backend)</span>
                <span className="font-semibold text-primary dark:text-primary-accent tabular-nums">
                  ₹{(
                    (Number(reportForm.serviceCharge) || 0) +
                    (Number(reportForm.additionalCharges) || 0) +
                    partsUsed.reduce((sum, p) => sum + (Number(p.quantity) || 0) * (Number(p.unitCost) || 0), 0)
                  ).toFixed(2)}
                </span>
              </div>
            </div>

            <Select
              label="Final Status"
              options={[
                { value: 'resolved', label: 'Resolved' },
                { value: 'follow_up_required', label: 'Follow-up Required' },
                { value: 'unrepairable', label: 'Unrepairable' },
              ]}
              value={reportForm.finalStatus}
              onChange={(e) => setReportForm((prev) => ({ ...prev, finalStatus: e.target.value }))}
            />
            <Textarea
              label="Technician Remarks"
              rows={2}
              value={reportForm.technicianRemarks}
              onChange={(e) => setReportForm((prev) => ({ ...prev, technicianRemarks: e.target.value }))}
            />
            <Button
              type="submit"
              className="w-full"
              isLoading={submittingReport}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Submit Report for Review
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Unable to Attend Modal */}
      <Modal
        isOpen={unavailOpen}
        onClose={() => setUnavailOpen(false)}
        title="Report Unable to Attend"
        description="Notifies administration to reassign or reschedule. This will NOT cancel the customer's service request."
      >
        <form onSubmit={handleReportUnavailable} className="space-y-4">
          <Select
            label="Reason"
            options={[
              { value: 'Emergency', label: 'Emergency' },
              { value: 'Personal or health emergency', label: 'Personal or health emergency' },
              { value: 'Vehicle breakdown', label: 'Vehicle breakdown' },
              { value: 'Previous job delayed', label: 'Previous job delayed' },
              { value: 'Equipment unavailable', label: 'Equipment unavailable' },
              { value: 'Other', label: 'Other' },
            ]}
            value={unavailReason}
            onChange={(e) => setUnavailReason(e.target.value)}
          />
          <Textarea
            label="Explanation (Required)"
            required
            rows={3}
            placeholder="Explain why you cannot attend this visit..."
            value={unavailDesc}
            onChange={(e) => setUnavailDesc(e.target.value)}
          />
          <Input
            label="Alternative Availability (Optional)"
            placeholder="e.g., Tomorrow after 2:00 PM"
            value={unavailAlt}
            onChange={(e) => setUnavailAlt(e.target.value)}
          />
          <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={unavailInformed}
              onChange={(e) => setUnavailInformed(e.target.checked)}
              className="accent-primary"
            />
            <span>Customer has already been informed</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setUnavailOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submittingUnavail}>Notify Administration</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
