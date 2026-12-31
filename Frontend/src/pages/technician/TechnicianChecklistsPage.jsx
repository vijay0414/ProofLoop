import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ListChecks,
  RefreshCw,
  Save,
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
  Select,
  Textarea,
} from '../../components/ui';
import { serviceRequestService } from '../../services/serviceRequestService';

export function TechnicianChecklistsPage() {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [checklistMeta, setChecklistMeta] = useState(null);
  const [responses, setResponses] = useState({});
  const [notes, setNotes] = useState({});

  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [isLoadingChecklist, setIsLoadingChecklist] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadJobs = useCallback(async () => {
    setIsLoadingJobs(true);
    setError(null);
    try {
      const res = await serviceRequestService.list({ limit: 100 });
      const list = Array.isArray(res?.data) ? res.data : [];
      setJobs(list);
      if (list.length > 0 && !selectedJobId) {
        const preferred = list.find((j) => j.status === 'in_progress') || list[0];
        setSelectedJobId(preferred._id);
      }
    } catch (err) {
      setError(err);
      setJobs([]);
    } finally {
      setIsLoadingJobs(false);
    }
  }, [selectedJobId]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const loadChecklist = useCallback(async (jobId) => {
    if (!jobId) return;
    setIsLoadingChecklist(true);
    setFeedback(null);
    try {
      const data = await serviceRequestService.getChecklist(jobId);
      setChecklistMeta(data);
      const nextValues = {};
      const nextNotes = {};
      for (const entry of data?.responses || []) {
        nextValues[entry.itemId] = entry.value ?? '';
        nextNotes[entry.itemId] = entry.notes ?? '';
      }
      setResponses(nextValues);
      setNotes(nextNotes);
    } catch (err) {
      setChecklistMeta(null);
      setFeedback({ type: 'error', message: err.message || 'Unable to load checklist.' });
    } finally {
      setIsLoadingChecklist(false);
    }
  }, []);

  useEffect(() => {
    if (selectedJobId) loadChecklist(selectedJobId);
  }, [selectedJobId, loadChecklist]);

  const items = useMemo(() => {
    const raw = checklistMeta?.template?.checklistItems || [];
    return [...raw].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [checklistMeta]);

  const stats = useMemo(() => {
    const total = items.length;
    const mandatoryItems = items.filter((item) => item.required);
    const completed = items.filter((item) => {
      const val = responses[item.itemId];
      return val !== undefined && val !== null && String(val).trim() !== '';
    }).length;
    const missingMandatory = mandatoryItems.filter((item) => {
      const val = responses[item.itemId];
      return val === undefined || val === null || String(val).trim() === '';
    });
    return {
      total,
      completed,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
      missingMandatory,
    };
  }, [items, responses]);

  const handleSave = async () => {
    if (!selectedJobId || items.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload = items
        .filter((item) => {
          const v = responses[item.itemId];
          const n = notes[item.itemId];
          return (v !== undefined && v !== null && String(v).trim() !== '') || (n && n.trim());
        })
        .map((item) => ({
          itemId: item.itemId,
          value: responses[item.itemId] ?? '',
          notes: (notes[item.itemId] || '').trim(),
        }));

      if (payload.length === 0) {
        setFeedback({ type: 'error', message: 'Fill in at least one checklist item before saving.' });
        return;
      }

      await serviceRequestService.saveChecklist(selectedJobId, payload);
      setFeedback({
        type: 'success',
        message:
          stats.missingMandatory.length === 0
            ? 'Checklist saved! All mandatory items are complete.'
            : `Progress saved to MongoDB. ${stats.missingMandatory.length} mandatory item(s) remaining.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to save checklist responses.' });
    } finally {
      setSaving(false);
    }
  };

  const renderControl = (item) => {
    const val = responses[item.itemId] ?? '';
    const setVal = (next) =>
      setResponses((prev) => ({
        ...prev,
        [item.itemId]: next,
      }));

    switch (item.inputType) {
      case 'textarea':
        return (
          <Textarea
            value={val}
            onChange={(e) => setVal(e.target.value)}
            rows={2}
            placeholder="Enter inspection findings..."
          />
        );
      case 'number':
      case 'measurement':
        return (
          <Input
            type="text"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder={item.inputType === 'measurement' ? 'e.g., 12.4 A / 68 PSI / 21°C' : 'Enter value'}
          />
        );
      case 'date':
        return (
          <Input
            type="date"
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
        );
      case 'boolean':
      case 'checkbox':
        return (
          <Select
            options={[
              { value: '', label: 'Select status...' },
              { value: 'yes', label: 'Yes / Pass' },
              { value: 'no', label: 'No / Fail' },
              { value: 'na', label: 'Not Applicable' },
            ]}
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
        );
      case 'select':
      case 'radio': {
        const rawOpts = Array.isArray(item.options) && item.options.length > 0
          ? item.options
          : Array.isArray(item.validationRules?.options)
          ? item.validationRules.options
          : [];
        const opts = rawOpts
          .map((opt) =>
            typeof opt === 'string'
              ? { value: opt.trim(), label: opt.trim() }
              : {
                  value: String(opt?.value ?? opt?.label ?? '').trim(),
                  label: String(opt?.label ?? opt?.value ?? '').trim(),
                }
          )
          .filter((o) => o.value);

        if (opts.length === 0) {
          return (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              No options configured in the service template for this item. Ask an administrator to update the template.
            </p>
          );
        }

        if (item.inputType === 'radio') {
          return (
            <div className="flex flex-wrap gap-3 pt-1">
              {opts.map((opt) => (
                <label key={opt.value} className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                  <input
                    type="radio"
                    name={`item-${item.itemId}`}
                    value={opt.value}
                    checked={val === opt.value}
                    onChange={() => setVal(opt.value)}
                    className="accent-primary"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          );
        }
        return (
          <Select
            options={[
              { value: '', label: 'Select an option...' },
              ...opts,
            ]}
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
        );
      }
      default:
        return (
          <Input
            type="text"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder="Enter response or note..."
          />
        );
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">My Checklists</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Complete dynamic, version-locked checklists for your assigned service jobs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadJobs}
            isLoading={isLoadingJobs}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
          {selectedJobId && (
            <Link to={`/technician/jobs/${selectedJobId}`}>
              <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                Full Workspace
              </Button>
            </Link>
          )}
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
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {isLoadingJobs ? (
        <LoadingState message="Loading assigned jobs..." />
      ) : error ? (
        <ErrorState title="Unable to load jobs" message={error.message} onRetry={loadJobs} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No assigned checklists"
          description="Once an administrator assigns a service request with a template to you, its checklist will appear here."
        />
      ) : (
        <>
          <Card>
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-end gap-4">
              <Select
                label="Select Assigned Job"
                options={jobs.map((job) => ({
                  value: job._id,
                  label: `${job.requestNumber} — ${job.serviceTitle} (${job.status})`,
                }))}
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                containerClassName="flex-1"
              />
              <Button
                size="sm"
                isLoading={saving}
                disabled={items.length === 0}
                onClick={handleSave}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Progress
              </Button>
            </CardContent>
          </Card>

          {isLoadingChecklist ? (
            <LoadingState message="Loading template checklist..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No checklist template attached"
              description="This service request does not have a service template assigned yet. Ask an administrator to assign a template."
            />
          ) : (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>{checklistMeta?.template?.name || 'Inspection Checklist'}</CardTitle>
                    <CardDescription>
                      Version v{checklistMeta?.template?.version || 1} · {stats.completed} of {stats.total} completed
                    </CardDescription>
                  </div>
                  <Badge variant={stats.missingMandatory.length === 0 ? 'success' : 'warning'}>
                    {stats.missingMandatory.length === 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mandatory Ready
                      </span>
                    ) : (
                      `${stats.missingMandatory.length} mandatory left`
                    )}
                  </Badge>
                </div>
                <div className="mt-3 h-2 w-full rounded-full bg-elevated overflow-hidden">
                  <div
                    className="h-full bg-primary dark:bg-primary-accent transition-all duration-200"
                    style={{ width: `${stats.percent}%` }}
                  />
                </div>
              </CardHeader>

              <CardContent className="divide-y divide-line">
                {items.map((item, idx) => (
                  <div key={item.itemId} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {idx + 1}. {item.title}
                        </p>
                        {item.description && (
                          <p className="text-xs text-ink-secondary mt-0.5">{item.description}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={item.required ? 'danger' : 'neutral'}>
                          {item.required ? 'Required' : 'Optional'}
                        </Badge>
                        <Badge variant="info">{item.inputType}</Badge>
                        {(item.evidenceTypes || []).map((evType) => (
                          <Badge key={evType} variant="neutral">
                            {evType}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    {renderControl(item)}

                    <Input
                      placeholder="Optional technician note for this item..."
                      value={notes[item.itemId] ?? ''}
                      onChange={(e) =>
                        setNotes((prev) => ({
                          ...prev,
                          [item.itemId]: e.target.value,
                        }))
                      }
                    />
                  </div>
                ))}

                <div className="pt-4 flex justify-end gap-2">
                  <Button
                    isLoading={saving}
                    onClick={handleSave}
                    leftIcon={<Save className="h-4 w-4" />}
                  >
                    Save Checklist Progress
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
