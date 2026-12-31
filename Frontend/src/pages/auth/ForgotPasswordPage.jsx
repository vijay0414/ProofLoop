import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Input } from '../../components/ui';
import { authService } from '../../services/authService';

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState(null);
  const [submittedEmail, setSubmittedEmail] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      await authService.forgotPassword(values);
      setSubmittedEmail(values.email);
    } catch (error) {
      setServerError(
        error?.status === 404
          ? 'The backend /api/auth/forgot-password endpoint is not implemented yet. Form validation succeeded.'
          : error?.message || 'Unable to process reset request right now.'
      );
    }
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your registered email and we will send reset instructions."
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline dark:text-primary-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      }
    >
      {submittedEmail ? (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary dark:text-primary-accent">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-ink">Check your inbox</h3>
            <p className="text-sm text-ink-secondary">
              If an account exists for <span className="font-medium text-ink">{submittedEmail}</span>,
              you will receive a password reset link shortly.
            </p>
          </div>
          <Link to="/reset-password" className="inline-block">
            <Button variant="outline" size="sm">
              Enter Reset Token
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-control border border-red-200 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          )}

          <Input
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
