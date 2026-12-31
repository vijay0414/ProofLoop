import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  User,
  Wrench,
} from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Badge, Button, Input, Textarea } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { technicianApplicationService } from '../../services/technicianApplicationService';
import { cn } from '../../lib/utils';

const customerRegisterSchema = z
  .object({
    name: z.string().min(2, 'Enter your full name (at least 2 characters)'),
    email: z.string().email('Enter a valid email address'),
    phone: z.string().min(8, 'Enter a valid phone number'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const acceptInviteSchema = z
  .object({
    token: z.string().min(12, 'Enter the invitation token provided by your administrator'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const technicianApplySchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name'),
    email: z.string().trim().email('Enter a valid email address'),
    phone: z.string().trim().min(8, 'Enter a valid phone number'),
    address: z.string().trim().min(5, 'Enter your full address'),
    specializations: z.string().trim().min(2, 'Enter at least one specialization'),
    experienceYears: z.coerce.number().min(0, 'Must be 0 or more').max(60, 'Enter a valid value'),
    qualifications: z.string().trim().max(1000).optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const ROLE_TABS = [
  { id: 'customer', label: 'Customer', icon: User, badge: 'Public Signup' },
  { id: 'technician', label: 'Technician', icon: Wrench, badge: 'Invite / Apply' },
];

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteTokenFromUrl = searchParams.get('token') || '';
  const initialTab = inviteTokenFromUrl || searchParams.get('role') === 'technician'
    ? 'technician'
    : 'customer';
  const initialTechMode = searchParams.get('mode') === 'apply' ? 'apply' : 'invite';

  const { register: registerCustomer } = useAuth();
  const [selectedRole, setSelectedRole] = useState(initialTab);
  const [techMode, setTechMode] = useState(initialTechMode);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [applyToken, setApplyToken] = useState('');
  const [devApplyToken, setDevApplyToken] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);
  const [emailVerifiedDone, setEmailVerifiedDone] = useState(false);

  const customerForm = useForm({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
  });

  const inviteForm = useForm({
    resolver: zodResolver(acceptInviteSchema),
    defaultValues: {
      token: inviteTokenFromUrl,
      password: '',
      confirmPassword: '',
    },
  });

  const applyForm = useForm({
    resolver: zodResolver(technicianApplySchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      address: '',
      specializations: '',
      experienceYears: 0,
      qualifications: '',
      password: '',
      confirmPassword: '',
    },
  });

  const switchTab = (tabId) => {
    setSelectedRole(tabId);
    setServerError(null);
    setSuccessMessage(null);
  };

  const switchTechMode = (mode) => {
    setTechMode(mode);
    setServerError(null);
    setSuccessMessage(null);
  };

  const onApplySubmit = async (values) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      const specializations = values.specializations
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      const res = await technicianApplicationService.apply({
        name: values.name,
        email: values.email,
        phone: values.phone,
        address: values.address,
        specializations,
        experienceYears: Number(values.experienceYears) || 0,
        qualifications: values.qualifications || '',
        password: values.password,
      });

      const devToken = res?.data?.verificationToken || '';
      setDevApplyToken(devToken);
      setApplyToken(devToken);
      setApplicationSubmitted(true);
      setEmailVerifiedDone(false);
      setSuccessMessage(
        res?.message || 'Application submitted. Verify your email address to send it for admin approval.'
      );
      applyForm.reset();
    } catch (error) {
      setServerError(error?.message || 'Unable to submit technician application.');
    }
  };

  const onVerifyApplicantEmail = async (e) => {
    e.preventDefault();
    if (!applyToken.trim()) {
      setServerError('Enter the verification token sent to your email.');
      return;
    }
    setServerError(null);
    setSuccessMessage(null);
    setVerifyingEmail(true);
    try {
      const res = await technicianApplicationService.verifyEmail(applyToken.trim());
      setEmailVerifiedDone(true);
      setSuccessMessage(
        res?.message ||
          'Email verified! Your application is now pending administrator approval. You will be notified once reviewed.'
      );
    } catch (error) {
      setServerError(error?.message || 'Invalid or expired verification token.');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const onCustomerSubmit = async (values) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      // Role is never sent by the frontend; backend enforces role = 'customer'
      await registerCustomer({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
      });
      setSuccessMessage('Customer account created! Verify your email address before accessing protected features.');
      customerForm.reset();
    } catch (error) {
      setServerError(error?.message || 'Unable to register customer account.');
    }
  };

  const onInviteSubmit = async (values) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      const res = await authService.acceptInvitation({
        token: values.token,
        password: values.password,
      });
      const nextToken = res?.data?.token;
      if (nextToken) {
        try {
          window.localStorage.setItem('proofloop-token', nextToken);
        } catch {
          // ignore storage errors
        }
      }
      setSuccessMessage('Technician account activated! Redirecting to sign in...');
      inviteForm.reset();
      setTimeout(() => navigate('/login'), 1000);
    } catch (error) {
      setServerError(error?.message || 'Invalid or expired invitation token.');
    }
  };

  return (
    <AuthLayout
      title="Create or activate account"
      subtitle="Select your account type to view registration eligibility and onboarding steps."
      footer={
        <span>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-primary hover:underline dark:text-primary-accent"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <div className="space-y-5">
        {/* Role Selection Cards (Public Admin Registration Completely Removed) */}
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Account role">
          {ROLE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = selectedRole === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(tab.id)}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-control border px-2 py-2.5 text-center transition-colors',
                  active
                    ? 'border-primary bg-primary-soft text-primary dark:border-primary-accent dark:text-primary-accent'
                    : 'border-line bg-canvas text-ink-secondary hover:bg-elevated hover:text-ink'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="text-xs font-semibold">{tab.label}</span>
                <span className="text-[10px] opacity-80">{tab.badge}</span>
              </button>
            );
          })}
        </div>

        {/* Shared Alerts */}
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-control border border-red-200 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-control border border-primary/25 bg-primary-soft p-3 text-xs text-ink"
          >
            <CheckCircle2
              className="h-4 w-4 text-primary dark:text-primary-accent shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{successMessage}</span>
          </div>
        )}

        {/* 1. CUSTOMER: Public self-registration */}
        {selectedRole === 'customer' && (
          <form onSubmit={customerForm.handleSubmit(onCustomerSubmit)} noValidate className="space-y-4">
            <div className="rounded-control border border-line bg-canvas px-3 py-2 text-xs text-ink-secondary">
              Public self-registration automatically assigns the{' '}
              <span className="font-semibold text-ink">Customer</span> role on the backend.
            </div>

            <Input
              label="Full Name"
              type="text"
              autoComplete="name"
              placeholder="e.g., Priya Sharma"
              required
              leftIcon={<User className="h-4 w-4" />}
              error={customerForm.formState.errors.name?.message}
              {...customerForm.register('name')}
            />

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              leftIcon={<Mail className="h-4 w-4" />}
              error={customerForm.formState.errors.email?.message}
              {...customerForm.register('email')}
            />

            <Input
              label="Phone Number"
              type="tel"
              autoComplete="tel"
              placeholder="+91 98765 43210"
              required
              leftIcon={<Phone className="h-4 w-4" />}
              error={customerForm.formState.errors.phone?.message}
              {...customerForm.register('phone')}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Min 8 chars with letter & number"
              required
              leftIcon={<Lock className="h-4 w-4" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-ink-secondary hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              error={customerForm.formState.errors.password?.message}
              {...customerForm.register('password')}
            />

            <Input
              label="Confirm Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              required
              leftIcon={<Lock className="h-4 w-4" />}
              error={customerForm.formState.errors.confirmPassword?.message}
              {...customerForm.register('confirmPassword')}
            />

            <Button type="submit" className="w-full" isLoading={customerForm.formState.isSubmitting}>
              Create Customer Account
            </Button>
          </form>
        )}

        {/* 2. TECHNICIAN: Method 1 (Invite-only activation) & Method 2 (Public Application) */}
        {selectedRole === 'technician' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-control border border-line bg-canvas p-1">
              <button
                type="button"
                onClick={() => switchTechMode('invite')}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  techMode === 'invite'
                    ? 'bg-surface text-ink shadow-sm border border-line'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                Activate Invitation
              </button>
              <button
                type="button"
                onClick={() => switchTechMode('apply')}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  techMode === 'apply'
                    ? 'bg-surface text-ink shadow-sm border border-line'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                Apply as Technician
              </button>
            </div>

            {techMode === 'invite' ? (
              <form onSubmit={inviteForm.handleSubmit(onInviteSubmit)} noValidate className="space-y-4">
                <div className="rounded-control border border-line bg-canvas p-3 text-xs text-ink-secondary space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="info">Method 1 · Invitation</Badge>
                  </div>
                  <p>
                    Enter the single-use invitation token issued by an administrator to set your password
                    and activate your technician account.
                  </p>
                </div>

                <Input
                  label="Invitation Token"
                  type="text"
                  placeholder="Paste your invitation token"
                  required
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  error={inviteForm.formState.errors.token?.message}
                  {...inviteForm.register('token')}
                />

                <Input
                  label="Create Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Min 8 chars with letter & number"
                  required
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightIcon={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="text-ink-secondary hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                  error={inviteForm.formState.errors.password?.message}
                  {...inviteForm.register('password')}
                />

                <Input
                  label="Confirm Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  required
                  leftIcon={<Lock className="h-4 w-4" />}
                  error={inviteForm.formState.errors.confirmPassword?.message}
                  {...inviteForm.register('confirmPassword')}
                />

                <Button type="submit" className="w-full" isLoading={inviteForm.formState.isSubmitting}>
                  Activate Technician Account
                </Button>
              </form>
            ) : applicationSubmitted ? (
              <div className="space-y-4">
                <div className="rounded-control border border-line bg-canvas p-3 text-xs text-ink-secondary space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <ClipboardCheck className="h-4 w-4 text-primary dark:text-primary-accent" />
                    <span className="font-semibold text-ink">
                      {emailVerifiedDone ? 'Pending Admin Approval' : 'Step 2: Verify Your Email'}
                    </span>
                  </div>
                  <p>
                    {emailVerifiedDone
                      ? 'Your email has been verified. An administrator will review your application and notify you by email once approved or declined. Technician Console access stays locked until approval.'
                      : 'Enter the verification token sent to your email address to move your application to administrator review.'}
                  </p>
                  {devApplyToken && !emailVerifiedDone && (
                    <p className="text-[11px] text-ink-muted break-all">
                      Development token: <code className="font-mono text-ink">{devApplyToken}</code>
                    </p>
                  )}
                </div>

                {!emailVerifiedDone && (
                  <form onSubmit={onVerifyApplicantEmail} className="space-y-3">
                    <Input
                      label="Email Verification Token"
                      type="text"
                      required
                      placeholder="Paste verification token"
                      leftIcon={<KeyRound className="h-4 w-4" />}
                      value={applyToken}
                      onChange={(e) => setApplyToken(e.target.value)}
                    />
                    <Button type="submit" className="w-full" isLoading={verifyingEmail}>
                      Verify Email & Submit for Approval
                    </Button>
                  </form>
                )}

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setApplicationSubmitted(false);
                    setEmailVerifiedDone(false);
                    setDevApplyToken('');
                    setApplyToken('');
                  }}
                >
                  Submit Another Application
                </Button>
              </div>
            ) : (
              <form onSubmit={applyForm.handleSubmit(onApplySubmit)} noValidate className="space-y-3.5">
                <div className="rounded-control border border-line bg-canvas p-3 text-xs text-ink-secondary space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="warning">Method 2 · Approval Required</Badge>
                  </div>
                  <p>
                    Submit your technician application below. After verifying your email, your application
                    will enter <span className="font-semibold text-ink">pending_approval</span> status for
                    administrator review.
                  </p>
                </div>

                <Input
                  label="Full Name"
                  type="text"
                  required
                  placeholder="e.g., Arjun Kumar"
                  leftIcon={<User className="h-4 w-4" />}
                  error={applyForm.formState.errors.name?.message}
                  {...applyForm.register('name')}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Email Address"
                    type="email"
                    required
                    placeholder="you@example.com"
                    leftIcon={<Mail className="h-4 w-4" />}
                    error={applyForm.formState.errors.email?.message}
                    {...applyForm.register('email')}
                  />
                  <Input
                    label="Phone Number"
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    leftIcon={<Phone className="h-4 w-4" />}
                    error={applyForm.formState.errors.phone?.message}
                    {...applyForm.register('phone')}
                  />
                </div>

                <Input
                  label="Address"
                  type="text"
                  required
                  placeholder="Street, city, state"
                  leftIcon={<MapPin className="h-4 w-4" />}
                  error={applyForm.formState.errors.address?.message}
                  {...applyForm.register('address')}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Specializations"
                    type="text"
                    required
                    placeholder="AC Repair, Electrical"
                    hint="Comma-separated"
                    containerClassName="sm:col-span-2"
                    error={applyForm.formState.errors.specializations?.message}
                    {...applyForm.register('specializations')}
                  />
                  <Input
                    label="Experience (yrs)"
                    type="number"
                    min="0"
                    max="60"
                    error={applyForm.formState.errors.experienceYears?.message}
                    {...applyForm.register('experienceYears')}
                  />
                </div>

                <Textarea
                  label="Qualifications / Certifications"
                  placeholder="Relevant licenses, training, or field service experience..."
                  rows={2}
                  error={applyForm.formState.errors.qualifications?.message}
                  {...applyForm.register('qualifications')}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Min 8 chars, letter + # "
                    required
                    leftIcon={<Lock className="h-4 w-4" />}
                    error={applyForm.formState.errors.password?.message}
                    {...applyForm.register('password')}
                  />
                  <Input
                    label="Confirm Password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    required
                    leftIcon={<Lock className="h-4 w-4" />}
                    error={applyForm.formState.errors.confirmPassword?.message}
                    {...applyForm.register('confirmPassword')}
                  />
                </div>

                <Button type="submit" className="w-full" isLoading={applyForm.formState.isSubmitting}>
                  Submit Technician Application
                </Button>
              </form>
            )}
          </div>
        )}

        {/* Technician activation only — Admin self-registration is completely removed */}
      </div>
    </AuthLayout>
  );
}
