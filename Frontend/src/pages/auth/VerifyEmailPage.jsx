import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Input } from '../../components/ui';
import { apiClient } from '../../lib/api';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const [token, setToken] = useState(initialToken);
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [message, setMessage] = useState('');

  const handleVerify = async (tokenValue) => {
    const cleaned = String(tokenValue || '').trim();
    if (!cleaned) {
      setStatus('error');
      setMessage('Enter the verification token from your email.');
      return;
    }

    setStatus('loading');
    setMessage('');
    try {
      const res = await apiClient.post('/auth/verify-email', { token: cleaned });
      setStatus('success');
      setMessage(res?.data?.message || 'Your email address has been verified.');
    } catch (err) {
      setStatus('error');
      setMessage(err?.message || 'Invalid or expired verification token.');
    }
  };

  useEffect(() => {
    if (initialToken) {
      handleVerify(initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Confirm ownership of your email address to activate your ProofLoop account."
      footer={
        <Link to="/login" className="font-medium text-primary hover:underline dark:text-primary-accent">
          Back to Sign In
        </Link>
      }
    >
      {status === 'success' ? (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary dark:text-primary-accent">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-ink">{message}</p>
          <Link to="/login" className="inline-block">
            <Button size="sm">Continue to Sign In</Button>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleVerify(token);
          }}
          className="space-y-4"
        >
          {status === 'error' && (
            <div role="alert" className="flex items-start gap-2 rounded-control border border-red-200 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{message}</span>
            </div>
          )}

          <Input
            label="Verification Token"
            placeholder="Paste verification code from email"
            required
            leftIcon={<KeyRound className="h-4 w-4" />}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />

          <Button type="submit" className="w-full" isLoading={status === 'loading'}>
            Verify Email Address
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
