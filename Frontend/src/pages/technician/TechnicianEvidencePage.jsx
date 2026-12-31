import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  Plus,
  RefreshCw,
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
import { MediaCaptureControl } from '../../components/evidence/MediaCaptureControl';
import { serviceRequestService } from '../../services/serviceRequestService';
import { evidenceService } from '../../services/evidenceService';

export function TechnicianEvidencePage() {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [checklistItems, setChecklistItems] = useState([]);

  const [evidenceList, setEvidenceList] = useState([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [isLoadingEvidence, setIsLoadingEvidence] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Manual observation / measurement form
  const [obsEvidenceId, setObsEvidenceId] = useState('');
  const [obsSourceType, setObsSourceType] = useState('manual_measurement');
  const [obsText, setObsText] = useState('');
  const [savingObs, setSavingObs] = useState(false);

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

  const loadJobEvidence = useCallback(async (jobId) => {
    if (!jobId) return;
    setIsLoadingEvidence(true);
    try {
      const [evRes, checklistData] = await Promise.all([
        evidenceService.list({ serviceRequestId: jobId, limit: 100 }),
        serviceRequestService.getChecklist(jobId).catch(() => null),
      ]);
      const items = Array.isArray(evRes?.data) ? evRes.data : [];
      setEvidenceList(items);
      if (items.length > 0 && !obsEvidenceId) {
        setObsEvidenceId(items[0]._id);
      }
      setChecklistItems(checklistData?.template?.checklistItems || []);
    } catch {
      setEvidenceList([]);
    } finally {
      setIsLoadingEvidence(false);
    }
  }, [obsEvidenceId]);

  useEffect(() => {
    if (selectedJobId) {
      setSelectedItemId('');
      loadJobEvidence(selectedJobId);
    }
  }, [selectedJobId, loadJobEvidence]);

  const checklistTitleMap = useMemo(() => {
    const map = {};
    for (const item of checklistItems) {
      map[item.itemId] = item.title;
    }
    return map;
  }, [checklistItems]);

  const handleUploaded = (newEv) => {
    setFeedback({ type: 'success', message: 'Evidence uploaded securely and stored in MongoDB.' });
    if (newEv) {
      setEvidenceList((prev) => [newEv, ...prev]);
      setObsEvidenceId(newEv._id);
    } else {
      loadJobEvidence(selectedJobId);
    }
  };

  const handleAddObservation = async (e) => {
    e.preventDefault();
    setFeedback(null);
    if (!obsEvidenceId || !obsText.trim()) {
      setFeedback({ type: 'error', message: 'Select an evidence item and enter your observation or measurement.' });
      return;
    }
    setSavingObs(true);
    try {
      await evidenceService.createObservation({
        evidenceId: obsEvidenceId,
        serviceRequestId: selectedJobId,
        sourceType: obsSourceType,
        extractedText: obsText.trim(),
        structuredData: {},
        confidence: 1,
        verificationStatus: 'pending',
      });
      setObsText('');
      setFeedback({ type: 'success', message: 'Manual observation saved separately from original media.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to save observation.' });
    } finally {
      setSavingObs(false);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Evidence Collection
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Capture inspection photos, videos, voice notes, and measurements linked to your assigned jobs.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            loadJobs();
            if (selectedJobId) loadJobEvidence(selectedJobId);
          }}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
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
          icon={Camera}
          title="No assigned jobs available"
          description="Assign a service request to your account before collecting field evidence."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Capture & Observation Controls */}
          <div className="xl:col-span-1 space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Upload New Evidence</CardTitle>
                <CardDescription>
                  Files are validated by type & size on the backend and stored via Cloudinary.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  label="Service Request"
                  options={jobs.map((job) => ({
                    value: job._id,
                    label: `${job.requestNumber} — ${job.serviceTitle}`,
                  }))}
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                />

                <Select
                  label="Checklist Item (Optional)"
                  options={[
                    { value: '', label: 'General job evidence' },
                    ...checklistItems.map((item) => ({
                      value: item.itemId,
                      label: item.title,
                    })),
                  ]}
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                />

                <MediaCaptureControl
                  serviceRequestId={selectedJobId}
                  checklistItemId={selectedItemId || null}
                  allowedTypes={['image', 'video', 'audio']}
                  onUploaded={handleUploaded}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Add Manual Observation</CardTitle>
                <CardDescription>
                  Stored separately from original media to preserve evidence integrity.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddObservation} className="space-y-3">
                  <Select
                    label="Linked Evidence"
                    options={
                      evidenceList.length === 0
                        ? [{ value: '', label: 'Upload evidence first' }]
                        : evidenceList.map((ev) => ({
                            value: ev._id,
                            label: `${ev.evidenceId || ev.originalFileName} (${ev.fileType})`,
                          }))
                    }
                    value={obsEvidenceId}
                    onChange={(e) => setObsEvidenceId(e.target.value)}
                  />
                  <Select
                    label="Type"
                    options={[
                      { value: 'manual_measurement', label: 'Measurement Reading' },
                      { value: 'technician_note', label: 'Technician Observation' },
                    ]}
                    value={obsSourceType}
                    onChange={(e) => setObsSourceType(e.target.value)}
                  />
                  <Textarea
                    label="Observation / Reading"
                    rows={2}
                    placeholder="e.g., Suction pressure measured at 68 PSI; coil fins clean."
                    value={obsText}
                    onChange={(e) => setObsText(e.target.value)}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    isLoading={savingObs}
                    disabled={evidenceList.length === 0}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Save Observation
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Evidence Passport History */}
          <div className="xl:col-span-2 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Evidence Passport ({evidenceList.length})</CardTitle>
                <CardDescription>
                  Immutable uploaded files with timestamps, job link, and processing status.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingEvidence ? (
                  <LoadingState message="Loading evidence history..." className="py-8" />
                ) : evidenceList.length === 0 ? (
                  <EmptyState
                    icon={Camera}
                    title="No evidence uploaded for this job"
                    description="Capture a photo, upload a video, or record a voice note using the panel on the left."
                    className="py-10"
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {evidenceList.map((ev) => (
                      <div
                        key={ev._id}
                        className="rounded-card border border-line bg-canvas p-3 space-y-3"
                      >
                        {ev.fileType === 'image' ? (
                          <img
                            src={ev.fileUrl}
                            alt={ev.originalFileName}
                            className="h-40 w-full object-cover rounded-md border border-line"
                          />
                        ) : ev.fileType === 'video' ? (
                          <video
                            controls
                            src={ev.fileUrl}
                            className="h-40 w-full rounded-md border border-line bg-black"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-line bg-surface p-4">
                            <FileAudio className="h-6 w-6 text-primary dark:text-primary-accent" />
                            <audio controls src={ev.fileUrl} className="w-full h-9" />
                          </div>
                        )}

                        <div className="space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-medium text-ink truncate">
                              {ev.evidenceId || ev.originalFileName}
                            </span>
                            <Badge variant={ev.fileType === 'image' ? 'primary' : ev.fileType === 'video' ? 'warning' : 'info'}>
                              <span className="inline-flex items-center gap-1">
                                {ev.fileType === 'image' ? (
                                  <ImageIcon className="h-3 w-3" />
                                ) : ev.fileType === 'video' ? (
                                  <FileVideo className="h-3 w-3" />
                                ) : (
                                  <FileAudio className="h-3 w-3" />
                                )}
                                {ev.fileType}
                              </span>
                            </Badge>
                          </div>
                          <p className="text-ink-secondary truncate">{ev.originalFileName}</p>
                          {ev.checklistItemId && (
                            <p className="text-ink-secondary">
                              Item: <span className="font-medium text-ink">{checklistTitleMap[ev.checklistItemId] || ev.checklistItemId}</span>
                            </p>
                          )}
                          {ev.description && (
                            <p className="text-ink-secondary">{ev.description}</p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-ink-muted">
                              {ev.uploadedAt ? new Date(ev.uploadedAt).toLocaleString() : '—'}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <Badge variant={ev.processingStatus === 'processed' ? 'success' : ev.processingStatus === 'failed' ? 'danger' : 'neutral'}>
                                AI: {ev.processingStatus || 'pending'}
                              </Badge>
                              <Badge
                                variant={
                                  ev.verificationStatus === 'verified'
                                    ? 'success'
                                    : ev.verificationStatus === 'rejected'
                                    ? 'danger'
                                    : ev.verificationStatus === 'recapture_required'
                                    ? 'warning'
                                    : 'info'
                                }
                              >
                                Review: {ev.verificationStatus || 'pending'}
                              </Badge>
                            </div>
                          </div>
                          {(ev.verificationStatus === 'rejected' || ev.verificationStatus === 'recapture_required') && (
                            <div className="mt-2 rounded-md border border-amber-200 bg-amber-50/70 p-2 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                              <p className="font-semibold">
                                {ev.verificationStatus === 'rejected' ? 'Rejected by manager' : 'Recapture requested'}
                              </p>
                              {ev.latestReviewComments && <p className="mt-0.5">{ev.latestReviewComments}</p>}
                              <p className="mt-0.5 opacity-85">Upload replacement evidence above (original record is preserved).</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
