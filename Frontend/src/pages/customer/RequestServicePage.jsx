import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FolderTree,
  MapPin,
  Wrench,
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
import { categoryService } from '../../services/categoryService';
import { customerPortalService } from '../../services/customerPortalService';
import { cn } from '../../lib/utils';

const TIME_SLOTS = [
  { value: '09:00 AM - 12:00 PM', label: 'Morning (09:00 AM – 12:00 PM)' },
  { value: '12:00 PM - 03:00 PM', label: 'Afternoon (12:00 PM – 03:00 PM)' },
  { value: '03:00 PM - 06:00 PM', label: 'Evening (03:00 PM – 06:00 PM)' },
  { value: '06:00 PM - 09:00 PM', label: 'Late Evening (06:00 PM – 09:00 PM)' },
];

const WARRANTY_OPTIONS = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'in_warranty', label: 'In Warranty' },
  { value: 'out_of_warranty', label: 'Out of Warranty' },
  { value: 'extended', label: 'Extended Warranty' },
];

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const requestServiceSchema = z.object({
  categoryId: z.string().min(1, 'Please select a service category'),
  serviceTitle: z.string().trim().min(3, 'Enter a short service title (min 3 characters)').max(180),
  complaint: z.string().trim().min(10, 'Describe the problem (at least 10 characters)').max(2000),
  issueType: z.string().trim().max(100).optional(),
  priority: z.enum(['normal', 'urgent']).default('normal'),
  equipmentType: z.string().trim().min(2, 'Enter the equipment type').max(100),
  brand: z.string().trim().min(1, 'Enter the equipment brand').max(100),
  model: z.string().trim().min(1, 'Enter the model number').max(100),
  serialNumber: z.string().trim().max(120).optional(),
  warrantyStatus: z.enum(['unknown', 'in_warranty', 'out_of_warranty', 'extended']).optional(),
  purchaseDate: z.string().optional(),
  address: z.string().trim().min(5, 'Enter complete street address').max(300),
  city: z.string().trim().min(2, 'Enter city').max(100),
  state: z.string().trim().min(2, 'Enter state').max(100),
  postalCode: z.string().trim().regex(/^[A-Za-z0-9\s-]{4,12}$/, 'Enter a valid postal code'),
  contactPhone: z.string().trim().regex(/^[0-9+\-\s()]{8,20}$/, 'Enter a valid contact phone number'),
  preferredDate: z
    .string()
    .min(1, 'Select a preferred service date')
    .refine((val) => val >= getTodayDateString(), {
      message: 'Preferred date cannot be in the past',
    }),
  preferredTimeSlot: z.string().min(1, 'Select a preferred time slot'),
});

export function RequestServicePage() {
  const [categories, setCategories] = useState([]);
  const [savedProfile, setSavedProfile] = useState(null);
  const [useSavedAddress, setUseSavedAddress] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [createdRequest, setCreatedRequest] = useState(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(requestServiceSchema),
    defaultValues: {
      categoryId: '',
      serviceTitle: '',
      complaint: '',
      issueType: '',
      priority: 'normal',
      equipmentType: '',
      brand: '',
      model: '',
      serialNumber: '',
      warrantyStatus: 'unknown',
      purchaseDate: '',
      address: '',
      city: '',
      state: '',
      postalCode: '',
      contactPhone: '',
      preferredDate: getTodayDateString(),
      preferredTimeSlot: '09:00 AM - 12:00 PM',
    },
  });

  const selectedCategoryId = watch('categoryId');

  const loadInitialData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [catRes, profile] = await Promise.all([
        categoryService.list({ status: 'active', limit: 100 }),
        customerPortalService.getProfile().catch(() => null),
      ]);
      const activeCats = Array.isArray(catRes?.data) ? catRes.data : [];
      setCategories(activeCats);
      if (profile) {
        setSavedProfile(profile);
        const hasRealAddress =
          profile.address &&
          profile.address !== 'Pending address update' &&
          profile.city &&
          profile.city !== 'Pending';
        if (hasRealAddress) {
          setUseSavedAddress(true);
          setValue('address', profile.address);
          setValue('city', profile.city);
          setValue('state', profile.state);
          setValue('postalCode', profile.postalCode);
        }
        if (profile.phone) {
          setValue('contactPhone', profile.phone);
        }
      }
    } catch (err) {
      setLoadError(err);
    } finally {
      setIsLoading(false);
    }
  }, [setValue]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleCategorySelect = (cat) => {
    setValue('categoryId', cat._id, { shouldValidate: true });
    // Gently prefill equipment type from the chosen category without hardcoding
    setValue('equipmentType', cat.name.replace(/\s*(Repair|Service)\s*$/i, '').trim() || cat.name, {
      shouldValidate: false,
    });
  };

  const handleAddressModeToggle = (useSaved) => {
    setUseSavedAddress(useSaved);
    if (useSaved && savedProfile) {
      setValue('address', savedProfile.address || '', { shouldValidate: true });
      setValue('city', savedProfile.city || '', { shouldValidate: true });
      setValue('state', savedProfile.state || '', { shouldValidate: true });
      setValue('postalCode', savedProfile.postalCode || '', { shouldValidate: true });
      setValue('contactPhone', savedProfile.phone || '', { shouldValidate: true });
    } else if (!useSaved) {
      setValue('address', '');
      setValue('city', '');
      setValue('state', '');
      setValue('postalCode', '');
    }
  };

  const onSubmit = async (values) => {
    setSubmitError(null);
    try {
      const payload = {
        categoryId: values.categoryId,
        serviceTitle: values.serviceTitle,
        complaint: values.complaint,
        issueType: values.issueType || '',
        priority: values.priority,
        equipment: {
          equipmentType: values.equipmentType,
          brand: values.brand,
          model: values.model,
          serialNumber: values.serialNumber || '',
          warrantyStatus: values.warrantyStatus || 'unknown',
          purchaseDate: values.purchaseDate ? values.purchaseDate : null,
        },
        serviceAddress: {
          address: values.address,
          city: values.city,
          state: values.state,
          postalCode: values.postalCode,
          contactPhone: values.contactPhone,
        },
        preferredDate: values.preferredDate,
        preferredTimeSlot: values.preferredTimeSlot,
      };
      const res = await customerPortalService.createServiceRequest(payload);
      setCreatedRequest(res?.data ?? null);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to submit service request. Please review your details.');
    }
  };

  if (isLoading) {
    return (
      <div className="page-container">
        <LoadingState message="Loading available service categories..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page-container">
        <ErrorState
          title="Unable to load service categories"
          message={loadError.message}
          onRetry={loadInitialData}
        />
      </div>
    );
  }

  // Success Confirmation View
  if (createdRequest) {
    return (
      <div className="page-container max-w-2xl py-10">
        <Card>
          <CardContent className="p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary dark:text-primary-accent">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">
                Service Request Submitted
              </h2>
              <p className="text-sm text-ink-secondary">
                Your request has been logged and is awaiting review and technician assignment.
              </p>
            </div>

            <div className="rounded-control border border-line bg-canvas p-4 text-left text-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">Request ID</span>
                <span className="font-mono font-semibold text-ink">{createdRequest.requestNumber}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">Status</span>
                <Badge variant="warning" dot>{createdRequest.status}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">Category</span>
                <span className="font-medium text-ink">{createdRequest.categoryId?.name || '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">Submitted On</span>
                <span className="text-ink">
                  {createdRequest.createdAt
                    ? new Date(createdRequest.createdAt).toLocaleString()
                    : 'Just now'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/customer/requests">
                <Button rightIcon={<ArrowRight className="h-4 w-4" />}>
                  View My Service Requests
                </Button>
              </Link>
              <Button
                variant="outline"
                onClick={() => setCreatedRequest(null)}
              >
                Submit Another Request
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const hasSavedRealAddress = Boolean(
    savedProfile?.address &&
      savedProfile.address !== 'Pending address update' &&
      savedProfile.city &&
      savedProfile.city !== 'Pending'
  );

  return (
    <div className="page-container max-w-4xl space-y-6 pb-16">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Request a Service</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Choose an active service category and share your equipment details and preferred visit window.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-card border border-red-200 bg-red-50/70 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No active service categories available"
          description="Please check back once an administrator activates service categories."
        />
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
          {/* Section A: Service Category */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-primary dark:text-primary-accent" />
                1. Service Category
              </CardTitle>
              <CardDescription>
                Select the service you need from available categories loaded live from our database.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {categories.map((cat) => {
                  const selected = selectedCategoryId === cat._id;
                  return (
                    <button
                      key={cat._id}
                      type="button"
                      onClick={() => handleCategorySelect(cat)}
                      className={cn(
                        'rounded-control border p-3.5 text-left transition-colors',
                        selected
                          ? 'border-primary bg-primary-soft dark:border-primary-accent'
                          : 'border-line bg-canvas hover:bg-elevated'
                      )}
                    >
                      <p className={cn('text-sm font-semibold', selected ? 'text-primary dark:text-primary-accent' : 'text-ink')}>
                        {cat.name}
                      </p>
                      {cat.description && (
                        <p className="mt-1 text-xs text-ink-secondary line-clamp-2">
                          {cat.description}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
              {errors.categoryId && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.categoryId.message}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Section B: Service Details */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-primary dark:text-primary-accent" />
                2. Service Details
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Service Title"
                required
                placeholder="e.g., Split AC not cooling"
                error={errors.serviceTitle?.message}
                containerClassName="sm:col-span-2"
                {...register('serviceTitle')}
              />
              <Input
                label="Issue Type (Optional)"
                placeholder="e.g., Cooling issue, Water leakage, No power"
                error={errors.issueType?.message}
                {...register('issueType')}
              />
              <Select
                label="Priority"
                required
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
                error={errors.priority?.message}
                {...register('priority')}
              />
              <div className="sm:col-span-2">
                <Textarea
                  label="Problem Description"
                  required
                  rows={3}
                  placeholder="Describe the issue, error codes, noises, or symptoms..."
                  error={errors.complaint?.message}
                  {...register('complaint')}
                />
              </div>
            </CardContent>
          </Card>

          {/* Section C: Equipment Details */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary dark:text-primary-accent" />
                3. Equipment Details
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Equipment Type"
                required
                placeholder="e.g., Split AC, Front-Load Washer"
                error={errors.equipmentType?.message}
                {...register('equipmentType')}
              />
              <Input
                label="Brand"
                required
                placeholder="e.g., LG, Samsung, Bosch"
                error={errors.brand?.message}
                {...register('brand')}
              />
              <Input
                label="Model Number"
                required
                placeholder="e.g., LS-Q18YNZA"
                error={errors.model?.message}
                {...register('model')}
              />
              <Input
                label="Serial Number (Optional)"
                placeholder="Found on appliance nameplate"
                error={errors.serialNumber?.message}
                {...register('serialNumber')}
              />
              <Select
                label="Warranty Status (Optional)"
                options={WARRANTY_OPTIONS}
                error={errors.warrantyStatus?.message}
                {...register('warrantyStatus')}
              />
              <Input
                label="Purchase Date (Optional)"
                type="date"
                error={errors.purchaseDate?.message}
                {...register('purchaseDate')}
              />
            </CardContent>
          </Card>

          {/* Section D: Service Address */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary dark:text-primary-accent" />
                  4. Service Address
                </CardTitle>
                {hasSavedRealAddress && (
                  <div className="inline-flex rounded-control border border-line overflow-hidden text-xs">
                    <button
                      type="button"
                      onClick={() => handleAddressModeToggle(true)}
                      className={cn(
                        'px-3 py-1.5 font-medium',
                        useSavedAddress ? 'bg-primary-soft text-primary dark:text-primary-accent' : 'bg-surface text-ink-secondary'
                      )}
                    >
                      Saved Address
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddressModeToggle(false)}
                      className={cn(
                        'px-3 py-1.5 font-medium border-l border-line',
                        !useSavedAddress ? 'bg-primary-soft text-primary dark:text-primary-accent' : 'bg-surface text-ink-secondary'
                      )}
                    >
                      New Address
                    </button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Complete Address"
                  required
                  placeholder="House/Flat no., Street, Landmark"
                  error={errors.address?.message}
                  {...register('address')}
                />
              </div>
              <Input label="City" required error={errors.city?.message} {...register('city')} />
              <Input label="State" required error={errors.state?.message} {...register('state')} />
              <Input
                label="Postal Code"
                required
                placeholder="e.g., 560038"
                error={errors.postalCode?.message}
                {...register('postalCode')}
              />
              <Input
                label="Contact Phone Number"
                type="tel"
                required
                placeholder="+91 98765 43210"
                error={errors.contactPhone?.message}
                {...register('contactPhone')}
              />
            </CardContent>
          </Card>

          {/* Section E: Preferred Schedule */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-primary dark:text-primary-accent" />
                5. Preferred Schedule
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Preferred Service Date"
                type="date"
                required
                min={getTodayDateString()}
                error={errors.preferredDate?.message}
                {...register('preferredDate')}
              />
              <Select
                label="Preferred Time Slot"
                required
                options={TIME_SLOTS}
                error={errors.preferredTimeSlot?.message}
                {...register('preferredTimeSlot')}
              />
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link to="/customer/requests">
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </Link>
            <Button type="submit" size="lg" isLoading={isSubmitting}>
              Submit Service Request
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
