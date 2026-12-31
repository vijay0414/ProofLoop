import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Edit3,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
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
} from '../../components/ui';
import { customerService } from '../../services/customerService';

const customerSchema = z.object({
  name: z.string().trim().min(2, 'Enter customer name'),
  phone: z.string().trim().min(8, 'Enter valid phone number'),
  email: z.string().trim().email('Enter valid email').or(z.literal('')).optional(),
  address: z.string().trim().min(3, 'Enter street address'),
  city: z.string().trim().min(2, 'Enter city'),
  state: z.string().trim().min(2, 'Enter state'),
  postalCode: z.string().trim().min(3, 'Enter postal code'),
  status: z.enum(['active', 'inactive']).default('active'),
});

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  const [profileCustomer, setProfileCustomer] = useState(null);
  const [serviceHistory, setServiceHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      postalCode: '',
      status: 'active',
    },
  });

  const loadCustomers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await customerService.list({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setCustomers(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err);
      setCustomers([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    reset({
      name: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      postalCode: '',
      status: 'active',
    });
    setFormModalOpen(true);
  };

  const openEditModal = (customer) => {
    setEditingCustomer(customer);
    reset({
      name: customer.name || '',
      phone: customer.phone || '',
      email: customer.email || '',
      address: customer.address || '',
      city: customer.city || '',
      state: customer.state || '',
      postalCode: customer.postalCode || '',
      status: customer.status || 'active',
    });
    setFormModalOpen(true);
  };

  const onSubmit = async (values) => {
    setFeedback(null);
    try {
      const payload = {
        ...values,
        email: values.email ? values.email : null,
      };
      if (editingCustomer) {
        await customerService.update(editingCustomer._id, payload);
        setFeedback({ type: 'success', message: 'Customer updated successfully.' });
      } else {
        await customerService.create(payload);
        setFeedback({ type: 'success', message: 'Customer added successfully.' });
      }
      setFormModalOpen(false);
      await loadCustomers();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save customer.' });
    }
  };

  const handleOpenProfile = async (customer) => {
    setProfileCustomer(customer);
    setServiceHistory([]);
    setHistoryLoading(true);
    try {
      const history = await customerService.getServiceHistory(customer._id);
      setServiceHistory(Array.isArray(history) ? history : []);
    } catch {
      setServiceHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRemove = async (customer) => {
    const confirmed = window.confirm(
      `Remove "${customer.name}"? Customers with service history will be deactivated instead of deleted to retain audit records.`
    );
    if (!confirmed) return;

    setFeedback(null);
    try {
      const res = await customerService.remove(customer._id);
      setFeedback({
        type: 'success',
        message: res?.message || 'Customer record updated.',
      });
      await loadCustomers();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to remove customer.' });
    }
  };

  return (
    <div className="page-container space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Customers</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage customer contact details, addresses, record retention, and service history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadCustomers} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateModal} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Add Customer
          </Button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 rounded-control border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Search & Filter */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Search by name, email, phone, or city..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="flex-1"
            aria-label="Search customers"
          />
          <Select
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            containerClassName="sm:w-48"
            aria-label="Filter customers by status"
          />
        </CardContent>
      </Card>

      {/* Customer Table */}
      {isLoading ? (
        <LoadingState message="Loading customers from backend..." />
      ) : error ? (
        <ErrorState
          title="Unable to load customers"
          message={error.message}
          onRetry={loadCustomers}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Customer</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 ? (
              <TableEmpty colSpan={5} message="No customers found. Add a customer to get started." />
            ) : (
              customers.map((customer) => (
                <TableRow key={customer._id}>
                  <TableCell className="font-medium text-ink">{customer.name}</TableCell>
                  <TableCell>
                    <div className="text-xs space-y-0.5">
                      <p className="text-ink">{customer.phone}</p>
                      {customer.email && <p className="text-ink-secondary">{customer.email}</p>}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-ink-secondary">
                    {customer.city}, {customer.state}
                  </TableCell>
                  <TableCell>
                    <Badge variant={customer.status === 'active' ? 'success' : 'neutral'} dot>
                      {customer.status || 'active'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenProfile(customer)}
                        aria-label={`View profile for ${customer.name}`}
                        title="View Profile & History"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditModal(customer)}
                        aria-label={`Edit ${customer.name}`}
                        title="Edit Customer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemove(customer)}
                        aria-label={`Remove or deactivate ${customer.name}`}
                        title="Deactivate / Delete"
                      >
                        <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      {/* Add / Edit Modal */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
        description="Contact and address details stored securely in MongoDB."
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Full Name" required error={errors.name?.message} {...register('name')} />
          <Input label="Phone" required error={errors.phone?.message} {...register('phone')} />
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
          <Select
            label="Status"
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
            error={errors.status?.message}
            {...register('status')}
          />
          <div className="sm:col-span-2">
            <Input label="Address" required error={errors.address?.message} {...register('address')} />
          </div>
          <Input label="City" required error={errors.city?.message} {...register('city')} />
          <Input label="State" required error={errors.state?.message} {...register('state')} />
          <Input label="Postal Code" required error={errors.postalCode?.message} {...register('postalCode')} />

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setFormModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {editingCustomer ? 'Save Changes' : 'Create Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile & Service History Modal */}
      <Modal
        isOpen={Boolean(profileCustomer)}
        onClose={() => setProfileCustomer(null)}
        title={profileCustomer?.name || 'Customer Profile'}
        description="Contact information, address, and linked service request history."
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setProfileCustomer(null)}>
            Close
          </Button>
        }
      >
        {profileCustomer && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-control border border-line bg-canvas p-3 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Contact</p>
                <p className="flex items-center gap-2 text-ink">
                  <Phone className="h-3.5 w-3.5 text-ink-secondary" /> {profileCustomer.phone}
                </p>
                <p className="flex items-center gap-2 text-ink-secondary">
                  <Mail className="h-3.5 w-3.5" /> {profileCustomer.email || 'Not provided'}
                </p>
              </div>
              <div className="rounded-control border border-line bg-canvas p-3 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Address</p>
                <p className="flex items-start gap-2 text-ink">
                  <MapPin className="h-3.5 w-3.5 text-ink-secondary shrink-0 mt-0.5" />
                  <span>
                    {profileCustomer.address}, {profileCustomer.city}, {profileCustomer.state} –{' '}
                    {profileCustomer.postalCode}
                  </span>
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-ink">Service History</h4>
              {historyLoading ? (
                <LoadingState message="Loading service history..." className="py-6" />
              ) : serviceHistory.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No service requests yet"
                  description="Service requests created for this customer will appear here."
                  className="py-8"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Request ID</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {serviceHistory.map((item) => (
                      <TableRow key={item._id}>
                        <TableCell className="font-mono text-xs">{item.requestNumber}</TableCell>
                        <TableCell>{item.serviceTitle}</TableCell>
                        <TableCell className="text-ink-secondary">{item.categoryId?.name || '—'}</TableCell>
                        <TableCell>
                          <Badge variant="primary" dot>
                            {item.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
