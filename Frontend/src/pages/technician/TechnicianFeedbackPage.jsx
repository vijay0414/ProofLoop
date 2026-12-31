import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, RefreshCw, Star } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  StatCard,
} from '../../components/ui';
import { apiClient } from '../../lib/api';

export function TechnicianFeedbackPage() {
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadFeedback = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/feedback/technician');
      setStats(res.data?.data?.stats || null);
      setItems(Array.isArray(res.data?.data?.items) ? res.data.data.items : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">My Feedback</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Read-only ratings and comments submitted by customers for your completed services.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadFeedback} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard label="Average Rating" value={stats ? `${stats.averageRating} / 5` : '0 / 5'} hint="From published reviews" icon={Star} isLoading={isLoading} />
        <StatCard label="Total Reviews" value={stats?.eligibleCount ?? 0} hint="Completed services reviewed" icon={MessageSquare} isLoading={isLoading} />
      </div>

      {stats && stats.eligibleCount > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Rating Breakdown</CardTitle></CardHeader>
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
                  <span className="w-12 text-right text-ink-secondary tabular-nums">{count}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <LoadingState message="Loading your feedback..." />
      ) : error ? (
        <ErrorState title="Unable to load feedback" message={error.message} onRetry={loadFeedback} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No customer feedback yet"
          description="Ratings and comments from customers will appear here after your completed services are reviewed."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item._id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-medium text-primary dark:text-primary-accent">
                      {item.serviceRequestId?.requestNumber || 'Service'}
                    </span>
                    <span className="ml-2 text-sm font-semibold text-ink">
                      {item.serviceRequestId?.serviceTitle}
                    </span>
                  </div>
                  <Badge variant="warning">{item.overallRating || item.rating} / 5 ★</Badge>
                </div>
                {item.comment && <p className="text-sm text-ink-secondary">{item.comment}</p>}
                <div className="flex flex-wrap gap-3 text-[11px] text-ink-muted">
                  <span>Customer: {item.customerId?.name || 'Customer'}</span>
                  {item.serviceRequestId?.categoryId?.name && <span>Category: {item.serviceRequestId.categoryId.name}</span>}
                  <span>{new Date(item.submittedAt || item.createdAt).toLocaleDateString()}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
