import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit3, MessageSquare, RefreshCw, Send, Star } from 'lucide-react';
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
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';

function StarRow({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium text-ink">{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${label} ${n} out of 5`}
            className="p-0.5"
          >
            <Star className={`h-4 w-4 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-ink-muted'}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function CustomerFeedbackPage() {
  const [eligibleRequests, setEligibleRequests] = useState([]);
  const [feedbackList, setFeedbackList] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState('');

  const [form, setForm] = useState({
    overallRating: 5,
    serviceQuality: 5,
    professionalism: 5,
    punctuality: 5,
    resolutionRating: 5,
    wouldRecommend: true,
    comment: '',
  });

  const [editTarget, setEditTarget] = useState(null);
  const [editComment, setEditComment] = useState('');
  const [editRating, setEditRating] = useState(5);
  const [savingEdit, setSavingEdit] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/feedback/my-feedback');
      const data = res.data?.data;
      const eligible = Array.isArray(data?.eligibleRequests) ? data.eligibleRequests : [];
      setEligibleRequests(eligible);
      setFeedbackList(Array.isArray(data?.feedback) ? data.feedback : []);
      if (eligible.length > 0 && !selectedRequestId) setSelectedRequestId(eligible[0]._id);
      if (eligible.length === 0) setSelectedRequestId('');
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedRequestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRequestId) return;
    setSubmitting(true);
    setNotice(null);
    try {
      await apiClient.post('/feedback', {
        serviceRequestId: selectedRequestId,
        ...form,
        comment: form.comment.trim(),
      });
      setNotice({ type: 'success', message: 'Thank you! Your feedback has been submitted.' });
      setForm({ overallRating: 5, serviceQuality: 5, professionalism: 5, punctuality: 5, resolutionRating: 5, wouldRecommend: true, comment: '' });
      setSelectedRequestId('');
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Unable to submit feedback.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      await apiClient.patch(`/feedback/${editTarget._id}`, {
        overallRating: editRating,
        comment: editComment.trim(),
      });
      setNotice({ type: 'success', message: 'Feedback updated successfully.' });
      setEditTarget(null);
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Unable to edit feedback.' });
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Feedback</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Rate your completed services across quality, professionalism, punctuality, and resolution.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-control border px-4 py-3 text-sm ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          {notice.type === 'error' ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-primary dark:text-primary-accent" />}
          <span>{notice.message}</span>
        </div>
      )}

      {isLoading ? (
        <LoadingState message="Loading feedback..." />
      ) : error ? (
        <ErrorState title="Unable to load feedback" message={error.message} onRetry={loadData} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Submit Feedback</CardTitle>
              <CardDescription>One review per completed service (editable for 48 hours).</CardDescription>
            </CardHeader>
            <CardContent>
              {eligibleRequests.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No completed services awaiting feedback"
                  description="Once a service is completed, you can submit your detailed ratings here."
                  className="py-8"
                />
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Select
                    label="Completed Service Request"
                    options={eligibleRequests.map((sr) => ({
                      value: sr._id,
                      label: `${sr.requestNumber} — ${sr.serviceTitle}`,
                    }))}
                    value={selectedRequestId}
                    onChange={(e) => setSelectedRequestId(e.target.value)}
                  />
                  <div className="rounded-control border border-line bg-canvas p-3 space-y-2.5">
                    <StarRow label="Overall Rating" value={form.overallRating} onChange={(v) => setForm((p) => ({ ...p, overallRating: v }))} />
                    <StarRow label="Service Quality" value={form.serviceQuality} onChange={(v) => setForm((p) => ({ ...p, serviceQuality: v }))} />
                    <StarRow label="Professionalism" value={form.professionalism} onChange={(v) => setForm((p) => ({ ...p, professionalism: v }))} />
                    <StarRow label="Punctuality" value={form.punctuality} onChange={(v) => setForm((p) => ({ ...p, punctuality: v }))} />
                    <StarRow label="Problem Resolution" value={form.resolutionRating} onChange={(v) => setForm((p) => ({ ...p, resolutionRating: v }))} />
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-ink">Would you recommend this service?</span>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant={form.wouldRecommend ? 'primary' : 'outline'} onClick={() => setForm((p) => ({ ...p, wouldRecommend: true }))}>Yes</Button>
                      <Button type="button" size="sm" variant={!form.wouldRecommend ? 'primary' : 'outline'} onClick={() => setForm((p) => ({ ...p, wouldRecommend: false }))}>No</Button>
                    </div>
                  </div>
                  <Textarea label="Comments" rows={3} placeholder="Share details about your service experience..." value={form.comment} onChange={(e) => setForm((p) => ({ ...p, comment: e.target.value }))} />
                  <Button type="submit" isLoading={submitting} leftIcon={<Send className="h-4 w-4" />}>Submit Feedback</Button>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Submitted Feedback ({feedbackList.length})</CardTitle>
              <CardDescription>Your reviews and ratings history.</CardDescription>
            </CardHeader>
            <CardContent>
              {feedbackList.length === 0 ? (
                <EmptyState icon={Star} title="No feedback submitted yet" description="Your submitted reviews will appear here." className="py-8" />
              ) : (
                <div className="space-y-3">
                  {feedbackList.map((item) => {
                    const editable = Date.now() - new Date(item.submittedAt || item.createdAt).getTime() <= 48 * 60 * 60 * 1000;
                    return (
                      <div key={item._id} className="rounded-control border border-line bg-canvas p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-medium text-ink">{item.serviceRequestId?.requestNumber || 'Service'}</span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="warning">{item.overallRating || item.rating} / 5 ★</Badge>
                            {editable && (
                              <Button variant="ghost" size="icon" onClick={() => { setEditTarget(item); setEditRating(item.overallRating || item.rating); setEditComment(item.comment || ''); }} title="Edit Feedback">
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <p className="text-sm font-medium text-ink">{item.serviceRequestId?.serviceTitle}</p>
                        {item.comment && <p className="text-xs text-ink-secondary">{item.comment}</p>}
                        <p className="text-[11px] text-ink-muted">
                          {item.technicianId?.name ? `Tech: ${item.technicianId.name} · ` : ''}
                          {new Date(item.submittedAt || item.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal isOpen={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Edit Feedback" description="Editable within 48 hours of submission. Edit history is preserved.">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <StarRow label="Overall Rating" value={editRating} onChange={setEditRating} />
          <Textarea label="Comments" rows={3} value={editComment} onChange={(e) => setEditComment(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={savingEdit}>Save Changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
