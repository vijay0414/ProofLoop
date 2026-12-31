import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save, ShieldCheck, Wrench } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  LoadingState,
} from '../../components/ui';
import { apiClient } from '../../lib/api';

export function TechnicianProfilePage() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    skillsText: '',
  });
  const [meta, setMeta] = useState({ status: 'active', emailVerified: false, createdAt: null, stats: null });
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/technician/profile');
      const profile = res.data?.data?.profile;
      const stats = res.data?.data?.stats;
      if (profile) {
        setForm({
          name: profile.name || '',
          email: profile.email || '',
          phone: profile.phone || '',
          address: profile.address || '',
          skillsText: Array.isArray(profile.skills) ? profile.skills.join(', ') : '',
        });
        setMeta({
          status: profile.status || 'active',
          emailVerified: Boolean(profile.emailVerified),
          createdAt: profile.createdAt || null,
          stats: stats || { assignedCount: 0, completedCount: 0 },
        });
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const skills = form.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await apiClient.patch('/technician/profile', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        skills,
      });
      setFeedback({ type: 'success', message: 'Technician profile saved successfully.' });
      await loadProfile();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="page-container">
        <LoadingState message="Loading technician profile..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-container">
        <ErrorState title="Unable to load profile" message={error.message} onRetry={loadProfile} />
      </div>
    );
  }

  return (
    <div className="page-container max-w-2xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Technician Profile</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your contact information and field service specializations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={meta.status === 'active' ? 'success' : 'neutral'} dot>
            {meta.status}
          </Badge>
          {meta.emailVerified && (
            <Badge variant="info">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Email Verified
              </span>
            </Badge>
          )}
        </div>
      </div>

      {meta.stats && (
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">Assigned Jobs</p>
                <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{meta.stats.assignedCount}</p>
              </div>
              <Wrench className="h-5 w-5 text-primary dark:text-primary-accent" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">Completed Jobs</p>
                <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{meta.stats.completedCount}</p>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </CardContent>
          </Card>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-control border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary dark:text-primary-accent" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Profile Details</CardTitle>
          <CardDescription>
            {meta.createdAt ? `Member since ${new Date(meta.createdAt).toLocaleDateString()}` : 'Role and email are managed by administration.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <Input
              label="Full Name"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Email Address" type="email" value={form.email} disabled />
              <Input
                label="Phone Number"
                required
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <Input
              label="Address"
              placeholder="Street, city, state"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            />
            <Input
              label="Skills / Specializations"
              placeholder="e.g., AC Repair, Electrical, Washing Machine"
              hint="Comma-separated list"
              value={form.skillsText}
              onChange={(e) => setForm((p) => ({ ...p, skillsText: e.target.value }))}
            />
            <div className="flex justify-end pt-2">
              <Button type="submit" isLoading={saving} leftIcon={<Save className="h-4 w-4" />}>
                Save Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
