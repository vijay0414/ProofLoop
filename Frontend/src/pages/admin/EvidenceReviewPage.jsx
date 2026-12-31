import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FileAudio,
  FileText,
  FileVideo,
  History,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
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
import { apiClient } from '../../lib/api';

const VERIFICATION_BADGE = {
  verified: 'success',
  rejected: 'danger',
  recapture_required: 'warning',
  pending: 'info',
};

const PROCESSING_BADGE = {
  processed: 'success',
  processing: 'info',
  failed: 'danger',
  pending: 'neutral',
};

export function EvidenceReviewPage() {
  const [evidenceList, setEvidenceList] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [requestCustomerMap, setRequestCustomerMap] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [analyzingId, setAnalyzingId] = useState(null);
  const [expandedGroupKey, setExpandedGroupKey] = useState(null);

  const groupedEvidence = useMemo(() => {
    const map = new Map();
    for (const ev of evidenceList) {
      const sr = ev.serviceRequestId;
      const key = sr?._id || 'unlinked';
      if (!map.has(key)) {
        map.set(key, {
          key,
          requestNumber: sr?.requestNumber || '—',
          serviceTitle: sr?.serviceTitle || 'Service Request',
          customerName: sr?.customerId?.name || requestCustomerMap[key] || 'Customer',
          technicianName: ev.uploadedBy?.name || 'Technician',
          latestUploadedAt: ev.uploadedAt || ev.createdAt,
          items: [],
        });
      }
      const group = map.get(key);
      group.items.push(ev);
      if (
        ev.uploadedAt &&
        (!group.latestUploadedAt || new Date(ev.uploadedAt) > new Date(group.latestUploadedAt))
      ) {
        group.latestUploadedAt = ev.uploadedAt;
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.latestUploadedAt || 0) - new Date(a.latestUploadedAt || 0)
    );
  }, [evidenceList, requestCustomerMap]);

  // Manual Review Modal state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewDetail, setReviewDetail] = useState(null); // { evidence, observations, reviews }
  const [reviewComments, setReviewComments] = useState('');
  const [reviewActionBusy, setReviewActionBusy] = useState(null);
  const [reviewError, setReviewError] = useState(null);

  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolutionStatus, setResolutionStatus] = useState('resolved');
  const [resolutionNote, setResolutionNote] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [evRes, confRes, srRes] = await Promise.all([
        apiClient.get('/evidence', { params: { limit: 100 } }),
        apiClient.get('/evidence/conflicts'),
        apiClient.get('/service-requests', { params: { limit: 100 } }).catch(() => null),
      ]);
      setEvidenceList(Array.isArray(evRes?.data?.data) ? evRes.data.data : []);
      setConflicts(Array.isArray(confRes?.data?.data) ? confRes.data.data : []);
      const map = {};
      for (const sr of Array.isArray(srRes?.data?.data) ? srRes.data.data : []) {
        if (sr?._id && sr?.customerId?.name) map[sr._id] = sr.customerId.name;
      }
      setRequestCustomerMap(map);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openReviewModal = async (ev) => {
    setReviewOpen(true);
    setReviewLoading(true);
    setReviewError(null);
    setReviewComments('');
    setReviewDetail(null);
    try {
      const res = await apiClient.get(`/evidence/${ev._id}`);
      setReviewDetail(res?.data?.data || null);
    } catch (err) {
      setReviewError(err?.message || 'Unable to load evidence details.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleAnalyze = async (ev) => {
    setAnalyzingId(ev._id);
    setFeedback(null);
    try {
      const res = await apiClient.post(`/ai/analyze-evidence/${ev._id}`);
      const out = res?.data?.data;
      setFeedback({
        type: 'success',
        message: `AI analysis completed: ${out?.observationsCreated ?? 0} observation(s), ${out?.conflictsDetected ?? 0} new conflict(s). Human review is still required to verify evidence.`,
      });
      await loadData();
      if (reviewOpen && reviewDetail?.evidence?._id === ev._id) {
        const refreshed = await apiClient.get(`/evidence/${ev._id}`);
        setReviewDetail(refreshed?.data?.data || null);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: `${err?.message || 'AI analysis failed.'} AI analysis unavailable. You can continue with manual evidence verification.`,
      });
      await loadData();
      if (reviewOpen && reviewDetail?.evidence?._id === ev._id) {
        const refreshed = await apiClient.get(`/evidence/${ev._id}`).catch(() => null);
        if (refreshed?.data?.data) setReviewDetail(refreshed.data.data);
      }
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleDecision = async (action) => {
    const ev = reviewDetail?.evidence;
    if (!ev) return;

    const trimmed = reviewComments.trim();
    if (['reject', 'request-recapture'].includes(action) && trimmed.length < 5) {
      setReviewError('Please enter a clear reason (at least 5 characters) before continuing.');
      return;
    }

    setReviewError(null);
    setReviewActionBusy(action);
    try {
      const res = await apiClient.post(`/evidence/${ev._id}/${action}`, {
        reviewComments: trimmed,
      });
      setFeedback({
        type: 'success',
        message: res?.data?.message || 'Verification decision saved.',
      });
      setReviewComments('');
      const refreshed = await apiClient.get(`/evidence/${ev._id}`);
      setReviewDetail(refreshed?.data?.data || null);
      await loadData();
    } catch (err) {
      setReviewError(err?.message || 'Unable to save verification decision.');
    } finally {
      setReviewActionBusy(null);
    }
  };

  const handleResolveConflict = async () => {
    if (!resolveTarget) return;
    setFeedback(null);
    try {
      await apiClient.patch(`/evidence/conflicts/${resolveTarget._id}`, {
        resolutionStatus,
        resolutionNote,
      });
      setFeedback({ type: 'success', message: `Conflict marked as ${resolutionStatus}.` });
      setResolveTarget(null);
      setResolutionNote('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update conflict.' });
    }
  };

  const activeEv = reviewDetail?.evidence;

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Evidence Review</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            One verified review (AI-assisted or manual) is enough. If AI analysis fails or is unavailable, verify the evidence manually.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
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

      {isLoading ? (
        <LoadingState message="Loading evidence and conflict records..." />
      ) : error ? (
        <ErrorState title="Unable to load evidence review" message={error.message} onRetry={loadData} />
      ) : (
        <>
          {/* Conflicts Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TriangleAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Detected Conflicts ({conflicts.length})
              </CardTitle>
              <CardDescription>
                AI never silently resolves contradictions. Human verification is required.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {conflicts.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No conflicts flagged"
                  description="Absence of flagged conflicts does not guarantee inspection accuracy; review evidence directly."
                  className="py-8"
                />
              ) : (
                <div className="space-y-3">
                  {conflicts.map((conflict) => (
                    <div
                      key={conflict._id}
                      className="rounded-control border border-line bg-canvas p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={conflict.resolutionStatus === 'open' ? 'warning' : 'success'}>
                            {conflict.resolutionStatus}
                          </Badge>
                          <Badge variant="neutral">{conflict.conflictType}</Badge>
                        </div>
                        <p className="text-sm text-ink">{conflict.description}</p>
                        {conflict.resolutionNote && (
                          <p className="text-xs text-ink-secondary">Note: {conflict.resolutionNote}</p>
                        )}
                      </div>
                      {conflict.resolutionStatus === 'open' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setResolveTarget(conflict);
                            setResolutionStatus('resolved');
                            setResolutionNote('');
                          }}
                        >
                          Resolve
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Grouped Evidence Table (one row per customer/request — click to expand files) */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-ink">
              Uploaded Evidence ({groupedEvidence.length} request{groupedEvidence.length === 1 ? '' : 's'} · {evidenceList.length} file{evidenceList.length === 1 ? '' : 's'})
            </h3>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10" />
                  <TableHead>Customer / Problem</TableHead>
                  <TableHead>Request ID</TableHead>
                  <TableHead>Technician</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Files</TableHead>
                  <TableHead>AI Status</TableHead>
                  <TableHead>Verification</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupedEvidence.length === 0 ? (
                  <TableEmpty colSpan={8} message="No evidence records uploaded yet." />
                ) : (
                  groupedEvidence.map((group) => {
                    const isExpanded = expandedGroupKey === group.key;
                    const processedCount = group.items.filter((i) => i.processingStatus === 'processed').length;
                    const failedUnverifiedCount = group.items.filter(
                      (i) => i.processingStatus === 'failed' && i.verificationStatus !== 'verified'
                    ).length;
                    const verifiedCount = group.items.filter((i) => i.verificationStatus === 'verified').length;
                    const rejectedCount = group.items.filter((i) =>
                      ['rejected', 'recapture_required'].includes(i.verificationStatus)
                    ).length;
                    const allVerified = group.items.length > 0 && verifiedCount === group.items.length;

                    return (
                      <Fragment key={group.key}>
                        <TableRow
                          className="cursor-pointer hover:bg-elevated/70"
                          onClick={() => setExpandedGroupKey(isExpanded ? null : group.key)}
                        >
                          <TableCell className="text-ink-muted">
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-primary dark:text-primary-accent" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="font-semibold text-ink">{group.customerName}</div>
                            <div className="text-xs text-ink-secondary">{group.serviceTitle}</div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-primary dark:text-primary-accent">
                            {group.requestNumber}
                          </TableCell>
                          <TableCell className="text-sm text-ink-secondary">
                            {group.technicianName}
                          </TableCell>
                          <TableCell className="text-xs text-ink-secondary">
                            {group.latestUploadedAt
                              ? new Date(group.latestUploadedAt).toLocaleDateString()
                              : '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="neutral">{group.items.length} file{group.items.length === 1 ? '' : 's'}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                allVerified
                                  ? 'success'
                                  : failedUnverifiedCount > 0
                                  ? 'danger'
                                  : processedCount === group.items.length
                                  ? 'success'
                                  : 'neutral'
                              }
                            >
                              {allVerified && processedCount < group.items.length
                                ? 'Not needed (verified)'
                                : failedUnverifiedCount > 0
                                ? `${failedUnverifiedCount} AI failed · manual ok`
                                : `${processedCount}/${group.items.length} processed`}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                rejectedCount > 0
                                  ? 'warning'
                                  : verifiedCount === group.items.length
                                  ? 'success'
                                  : 'info'
                              }
                              dot
                            >
                              {verifiedCount}/{group.items.length} verified
                            </Badge>
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow className="bg-canvas/70 hover:bg-canvas/70">
                            <TableCell colSpan={8} className="p-0">
                              <div className="border-t border-line px-4 py-3 sm:px-6 overflow-x-auto">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="text-left text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                                      <th className="py-2 pr-3 font-medium">Evidence ID</th>
                                      <th className="py-2 pr-3 font-medium">File / Item</th>
                                      <th className="py-2 pr-3 font-medium">Type</th>
                                      <th className="py-2 pr-3 font-medium">AI Processing</th>
                                      <th className="py-2 pr-3 font-medium">Verification</th>
                                      <th className="py-2 text-right font-medium">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-line">
                                    {group.items.map((ev) => (
                                      <tr key={ev._id}>
                                        <td className="py-2.5 pr-3">
                                          <div className="font-mono text-xs font-medium text-ink">
                                            {ev.evidenceId || ev._id.slice(-8)}
                                          </div>
                                          <div className="text-[11px] text-ink-muted">
                                            {ev.uploadedAt ? new Date(ev.uploadedAt).toLocaleString() : '—'}
                                          </div>
                                        </td>
                                        <td className="py-2.5 pr-3">
                                          <div className="flex items-center gap-1.5 text-sm text-ink">
                                            {ev.fileType === 'audio' ? (
                                              <FileAudio className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
                                            ) : ev.fileType === 'video' ? (
                                              <FileVideo className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
                                            ) : ev.fileType === 'document' ? (
                                              <FileText className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
                                            ) : (
                                              <Camera className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
                                            )}
                                            <span className="truncate max-w-[220px]">{ev.originalFileName}</span>
                                          </div>
                                          {ev.checklistItemId && (
                                            <div className="text-[11px] text-ink-muted">Item: {ev.checklistItemId}</div>
                                          )}
                                        </td>
                                        <td className="py-2.5 pr-3 capitalize text-ink-secondary">{ev.fileType}</td>
                                        <td className="py-2.5 pr-3">
                                          {ev.verificationStatus === 'verified' && ev.processingStatus !== 'processed' ? (
                                            <Badge variant="success">optional · verified</Badge>
                                          ) : (
                                            <Badge variant={PROCESSING_BADGE[ev.processingStatus] || 'neutral'}>
                                              {ev.processingStatus}
                                            </Badge>
                                          )}
                                        </td>
                                        <td className="py-2.5 pr-3">
                                          <div className="flex flex-col gap-0.5">
                                            <Badge variant={VERIFICATION_BADGE[ev.verificationStatus] || 'info'} dot>
                                              {ev.verificationStatus || 'pending'}
                                            </Badge>
                                            {ev.verificationMethod && (
                                              <span className="text-[10px] uppercase tracking-wide text-ink-muted">
                                                {ev.verificationMethod.replace('_', ' ')}
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="py-2.5 text-right">
                                          <div className="inline-flex items-center gap-1.5">
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openReviewModal(ev);
                                              }}
                                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                                            >
                                              Review
                                            </Button>
                                            {ev.verificationStatus !== 'verified' && (
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                isLoading={analyzingId === ev._id}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleAnalyze(ev);
                                                }}
                                                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                                                title="Run AI Evidence Analysis (optional — manual review is also enough)"
                                              >
                                                Analyze
                                              </Button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {/* Manual Evidence Verification Modal */}
      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title={activeEv ? `Review Evidence — ${activeEv.evidenceId}` : 'Review Evidence'}
        description={
          activeEv
            ? `${activeEv.serviceRequestId?.requestNumber || 'Service Request'} · Uploaded by ${activeEv.uploadedBy?.name || 'Technician'}`
            : undefined
        }
        size="lg"
      >
        {reviewLoading ? (
          <LoadingState message="Loading evidence, AI observations, and review history..." className="py-8" />
        ) : !activeEv ? (
          <p className="text-sm text-red-600 dark:text-red-400">{reviewError || 'Unable to load evidence.'}</p>
        ) : (
          <div className="space-y-5">
            {/* Original Media Preview */}
            <div className="rounded-control border border-line bg-canvas p-3">
              {activeEv.fileType === 'image' ? (
                <img
                  src={activeEv.fileUrl}
                  alt={activeEv.originalFileName}
                  className="max-h-72 w-full object-contain rounded-md bg-black/5 dark:bg-black/30"
                />
              ) : activeEv.fileType === 'video' ? (
                <video controls src={activeEv.fileUrl} className="max-h-72 w-full rounded-md bg-black" />
              ) : (
                <audio controls src={activeEv.fileUrl} className="w-full" />
              )}
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <p className="text-ink-muted">File</p>
                  <p className="font-medium text-ink truncate">{activeEv.originalFileName}</p>
                </div>
                <div>
                  <p className="text-ink-muted">Checklist Item</p>
                  <p className="font-medium text-ink">{activeEv.checklistItemId || 'General'}</p>
                </div>
                <div>
                  <p className="text-ink-muted">AI Processing</p>
                  {activeEv.verificationStatus === 'verified' && activeEv.processingStatus !== 'processed' ? (
                    <Badge variant="success">optional · verified</Badge>
                  ) : (
                    <Badge variant={PROCESSING_BADGE[activeEv.processingStatus] || 'neutral'}>
                      {activeEv.processingStatus}
                    </Badge>
                  )}
                </div>
                <div>
                  <p className="text-ink-muted">Verification</p>
                  <Badge variant={VERIFICATION_BADGE[activeEv.verificationStatus] || 'info'} dot>
                    {activeEv.verificationStatus}
                  </Badge>
                </div>
              </div>
            </div>

            {/* AI Unavailable Notice (Never blocks manual verification; hidden once manually verified) */}
            {activeEv.verificationStatus === 'verified' && activeEv.processingStatus !== 'processed' ? (
              <div className="flex items-center gap-2.5 rounded-control border border-primary/25 bg-primary-soft p-3 text-xs text-ink">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary dark:text-primary-accent" />
                <span>Verified manually — AI analysis is not required for this evidence.</span>
              </div>
            ) : activeEv.processingStatus === 'failed' ? (
              <div className="flex items-start gap-2.5 rounded-control border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <p className="font-medium">
                    AI analysis unavailable. You can verify this evidence manually below — one verified review is enough.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={analyzingId === activeEv._id}
                    onClick={() => handleAnalyze(activeEv)}
                    leftIcon={<Sparkles className="h-3 w-3" />}
                  >
                    Retry AI Analysis
                  </Button>
                </div>
              </div>
            ) : null}

            {/* AI Observations (read-only, separate from human verification) */}
            {reviewDetail.observations?.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  AI-Assisted Observations ({reviewDetail.observations.length})
                </h4>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {reviewDetail.observations.map((obs) => (
                    <div key={obs._id} className="rounded-control border border-line bg-surface p-3 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="neutral">{obs.sourceType}</Badge>
                          <span className="text-ink-muted">Confidence: {Math.round((obs.confidence ?? 0) * 100)}%</span>
                        </div>
                        <span className="text-[11px] text-ink-muted">{obs.modelVersion || 'AI'}</span>
                      </div>
                      <p className="text-sm text-ink">{obs.extractedText}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Manual Verification Controls (ALWAYS enabled regardless of AI status) */}
            <div className="space-y-3 border-t border-line pt-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary dark:text-primary-accent" />
                <h4 className="text-sm font-semibold text-ink">Manual Verification Decision</h4>
              </div>

              {reviewError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {reviewError}
                </p>
              )}

              <Textarea
                label="Reviewer Comments / Reason"
                rows={2}
                placeholder="Optional for Verify; required (min 5 chars) for Reject or Request Recapture..."
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  isLoading={reviewActionBusy === 'verify'}
                  disabled={Boolean(reviewActionBusy)}
                  onClick={() => handleDecision('verify')}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                >
                  Verify Evidence
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={reviewActionBusy === 'request-recapture'}
                  disabled={Boolean(reviewActionBusy)}
                  onClick={() => handleDecision('request-recapture')}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Request Recapture
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  isLoading={reviewActionBusy === 'reject'}
                  disabled={Boolean(reviewActionBusy)}
                  onClick={() => handleDecision('reject')}
                  leftIcon={<XCircle className="h-3.5 w-3.5" />}
                >
                  Reject Evidence
                </Button>
              </div>
            </div>

            {/* Append-Only Review History */}
            <div className="space-y-2 border-t border-line pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                Review History ({reviewDetail.reviews?.length || 0})
              </h4>
              {!reviewDetail.reviews || reviewDetail.reviews.length === 0 ? (
                <p className="text-xs text-ink-muted">No manual review decisions recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {reviewDetail.reviews.map((rev) => (
                    <div key={rev._id} className="rounded-control border border-line bg-canvas p-2.5 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={VERIFICATION_BADGE[rev.decision] || 'neutral'}>{rev.decision}</Badge>
                          <span className="text-ink-muted">
                            {rev.previousVerificationStatus} → {rev.newVerificationStatus}
                          </span>
                          <Badge variant="neutral">{rev.verificationMethod}</Badge>
                        </div>
                        <span className="text-[11px] text-ink-muted">
                          {new Date(rev.reviewedAt).toLocaleString()}
                        </span>
                      </div>
                      {rev.reviewComments && <p className="text-ink">{rev.reviewComments}</p>}
                      <p className="text-[11px] text-ink-secondary">
                        Reviewer: {rev.reviewerId?.name || 'Administrator'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title="Resolve Conflict"
        description={resolveTarget?.description}
        footer={
          <>
            <Button variant="ghost" onClick={() => setResolveTarget(null)}>Cancel</Button>
            <Button onClick={handleResolveConflict}>Save Resolution</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Resolution Status"
            options={[
              { value: 'in_review', label: 'In Review' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'dismissed', label: 'Dismissed' },
            ]}
            value={resolutionStatus}
            onChange={(e) => setResolutionStatus(e.target.value)}
          />
          <Textarea
            label="Resolution Note"
            rows={3}
            placeholder="Document how the contradiction was verified..."
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
