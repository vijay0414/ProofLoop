import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, EyeOff, Flag, MessageSquare, RefreshCw, RotateCcw, Search, Star } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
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
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';

const STATUS_BADGE = {
  published: 'success',
  flagged: 'warning',
  hidden: 'danger',
};

export function AdminFeedbackPage() {
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [modTarget, setModTarget] = useState(null);
  const [modStatus, setModStatus] = useState('flagged');
  const [modReason, setModReason] = useState('');
  const [savingMod, setSavingMod] = useState(false);

  const loadFeedback = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/feedback/admin', {
        params: {
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(ratingFilter ? { rating: ratingFilter } : {}),
        },
      });
      setStats(res.data?.data?.stats || null);
      setItems(Array.isArray(res.data?.data?.items) ? res.data.data.items : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, ratingFilter]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const handleModerate = async (e) => {
    e.preventDefault();
    if (!modTarget) return;
    setSavingMod(true);
    setNotice(null);
    try {
      await apiClient.patch(`/feedback/${modTarget._id}/status`, {
        status: modStatus,
        reason: modReason.trim(),
      });
      setNotice({ type: 'success', message: `Feedback updated to ${modStatus}.` });
      setModTarget(null);
      setModReason('');
      await loadFeedback();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Unable to moderate feedback.' });
    } finally {
      setSavingMod(false);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Customer Feedback</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Monitor ratings across all technicians and moderate flagged or inappropriate reviews.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadFeedback} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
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
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{notice.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Submissions" value={stats?.totalSubmissions ?? 0} hint="All feedback records" icon={MessageSquare} isLoading={isLoading} />
        <StatCard label="Average Rating" value={stats ? `${stats.averageRating} / 5` : '0 / 5'} hint="Excludes hidden reviews" icon={Star} isLoading={isLoading} />
        <StatCard label="Flagged" value={stats?.flaggedCount ?? 0} hint="Marked for review" icon={Flag} isLoading={isLoading} />
        <StatCard label="Hidden" value={stats?.hiddenCount ?? 0} hint="Excluded from public ratings" icon={EyeOff} isLoading={isLoading} />
      </div>

      {stats && stats.eligibleCount > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Rating Distribution</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = stats.distribution?.[star] || 0;
              const pct = stats.eligibleCount > 0 ? Math.round((count / stats.eligibleCount) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs">
                  <span className="w-12 font-medium text-ink">{star} ★</span>
                  <div className="flex-1 h-2 rounded-full bg-elevated overflow-hidden">
                    <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-12 text-right text-ink-secondary tabular-nums">{count} ({pct}%)</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Search customer, tech, request..." leftIcon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select
            options={[
              { value: '', label: 'All ratings' },
              { value: '5', label: '5 Stars' },
              { value: '4', label: '4 Stars' },
              { value: '3', label: '3 Stars' },
              { value: '2', label: '2 Stars' },
              { value: '1', label: '1 Star' },
            ]}
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
          />
          <Select
            options={[
              { value: '', label: 'All statuses' },
              { value: 'published', label: 'Published' },
              { value: 'flagged', label: 'Flagged' },
              { value: 'hidden', label: 'Hidden' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState message="Loading customer feedback..." />
      ) : error ? (
        <ErrorState title="Unable to load feedback" message={error.message} onRetry={loadFeedback} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Request</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Technician</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Comment</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Moderate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableEmpty colSpan={7} message="No feedback submissions found." />
            ) : (
              items.map((f) => (
                <TableRow key={f._id}>
                  <TableCell>
                    <div className="font-mono text-xs text-ink">{f.serviceRequestId?.requestNumber || '—'}</div>
                    <div className="text-[11px] text-ink-muted">{f.serviceRequestId?.categoryId?.name || ''}</div>
                  </TableCell>
                  <TableCell>{f.customerId?.name || '—'}</TableCell>
                  <TableCell className="text-ink-secondary">{f.technicianId?.name || '—'}</TableCell>
                  <TableCell className="font-medium text-amber-500">{f.overallRating || f.rating} / 5 ★</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-ink-secondary">{f.comment || '—'}</TableCell>
                  <TableCell><Badge variant={STATUS_BADGE[f.status] || 'neutral'} dot>{f.status}</Badge></TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Flag"
                        onClick={() => { setModTarget(f); setModStatus('flagged'); setModReason(f.moderationReason || ''); }}
                      >
                        <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title={f.status === 'hidden' ? 'Restore' : 'Hide'}
                        onClick={() => {
                          setModTarget(f);
                          setModStatus(f.status === 'hidden' ? 'published' : 'hidden');
                          setModReason(f.moderationReason || '');
                        }}
                      >
                        {f.status === 'hidden' ? <RotateCcw className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-red-600 dark:text-red-400" />}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      <Modal isOpen={Boolean(modTarget)} onClose={() => setModTarget(null)} title="Moderate Feedback" description="Changes are recorded in the Audit Log.">
        <form onSubmit={handleModerate} className="space-y-4">
          <Select
            label="Moderation Status"
            options={[
              { value: 'published', label: 'Published' },
              { value: 'flagged', label: 'Flagged' },
              { value: 'hidden', label: 'Hidden' },
            ]}
            value={modStatus}
            onChange={(e) => setModStatus(e.target.value)}
          />
          <Textarea label="Reason / Note" rows={3} value={modReason} onChange={(e) => setModReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setModTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={savingMod}>Save Decision</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
