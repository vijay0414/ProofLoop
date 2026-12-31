import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ErrorState, Input, LoadingState } from '../../components/ui';
import { customerPortalService } from '../../services/customerPortalService';

export function CustomerProfilePage() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const profile = await customerPortalService.getProfile();
      if (profile) {
        setForm({
          name: profile.name || '',
          email: profile.email || '',
          phone: profile.phone || '',
          address: profile.address === 'Pending address update' ? '' : profile.address || '',
          city: profile.city === 'Pending' ? '' : profile.city || '',
          state: profile.state === 'Pending' ? '' : profile.state || '',
          postalCode: profile.postalCode === '000000' ? '' : profile.postalCode || '',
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
      await customerPortalService.updateProfile({
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postalCode: form.postalCode.trim(),
      });
      setFeedback({ type: 'success', message: 'Profile and default service address updated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to save profile.' });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="page-container">
        <LoadingState message="Loading profile..." />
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
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">My Profile</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Keep your contact details and default service address up to date for faster booking.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-control border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          {feedback.type === 'error' ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-primary dark:text-primary-accent" />}
          <span>{feedback.message}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Account &amp; Address</CardTitle>
          <CardDescription>Email address is verified and cannot be changed here.</CardDescription>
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
              <Input label="Email" type="email" value={form.email} disabled />
              <Input
                label="Phone"
                required
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <Input
              label="Street Address"
              required
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="City"
                required
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              />
              <Input
                label="State"
                required
                value={form.state}
                onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
              />
              <Input
                label="Postal Code"
                required
                value={form.postalCode}
                onChange={(e) => setForm((p) => ({ ...p, postalCode: e.target.value }))}
              />
            </div>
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
