import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Edit3,
  FolderTree,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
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
  Modal,
  Select,
  Textarea,
} from '../../components/ui';
import { categoryService } from '../../services/categoryService';

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Enter category name'),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(60).optional(),
  status: z.enum(['active', 'inactive']).default('active'),
});

const ICON_OPTIONS = [
  { value: 'Wind', label: 'Wind (AC Repair)' },
  { value: 'Disc', label: 'Disc (Washing Machine)' },
  { value: 'Snowflake', label: 'Snowflake (Refrigerator)' },
  { value: 'Zap', label: 'Zap (Electrical)' },
  { value: 'Droplets', label: 'Droplets (Plumbing)' },
  { value: 'Laptop', label: 'Laptop (Laptop Repair)' },
  { value: 'Wrench', label: 'Wrench (General)' },
];

export function ServiceCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '', icon: 'Wrench', status: 'active' },
  });

  const loadCategories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await categoryService.list({ limit: 100 });
      setCategories(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err);
      setCategories([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', description: '', icon: 'Wrench', status: 'active' });
    setModalOpen(true);
  };

  const openEdit = (category) => {
    setEditing(category);
    reset({
      name: category.name || '',
      description: category.description || '',
      icon: category.icon || 'Wrench',
      status: category.status || 'active',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    setFeedback(null);
    try {
      if (editing) {
        await categoryService.update(editing._id, values);
        setFeedback({ type: 'success', message: 'Category updated.' });
      } else {
        await categoryService.create(values);
        setFeedback({ type: 'success', message: 'Category created.' });
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to save category.' });
    }
  };

  const handleDelete = async (category) => {
    if (!window.confirm(`Delete category "${category.name}"?`)) return;
    setFeedback(null);
    try {
      await categoryService.remove(category._id);
      setFeedback({ type: 'success', message: 'Category deleted.' });
      await loadCategories();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to delete category.' });
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Service Categories</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage repair categories (AC, Washing Machine, Refrigerator, Electrical, Plumbing, Laptop) stored in MongoDB.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadCategories} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Add Category
          </Button>
        </div>
      </div>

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

      {isLoading ? (
        <LoadingState message="Loading service categories..." />
      ) : error ? (
        <ErrorState title="Unable to load categories" message={error.message} onRetry={loadCategories} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No categories in database yet"
          description="Add categories manually or run 'npm run seed --prefix Backend' after setting MONGODB_URI to seed the 6 core categories and templates."
          action={<Button size="sm" onClick={openCreate}>Add First Category</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <Card key={cat._id} className="flex flex-col">
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3 border-b-0">
                <div className="space-y-1">
                  <CardTitle>{cat.name}</CardTitle>
                  {cat.slug && (
                    <p className="font-mono text-[11px] text-ink-muted">/{cat.slug}</p>
                  )}
                  <CardDescription>{cat.description || 'No description provided.'}</CardDescription>
                </div>
                <Badge variant={cat.status === 'active' ? 'success' : 'neutral'} dot>
                  {cat.status}
                </Badge>
              </CardHeader>
              <CardContent className="pt-2 mt-auto flex items-center justify-between border-t border-line">
                <Link
                  to={`/admin/templates?categoryId=${cat._id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline dark:text-primary-accent"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Templates
                </Link>
                <div className="inline-flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(cat)} title="Edit">
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(cat)} title="Delete">
                    <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Service Category' : 'Add Service Category'}
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input label="Category Name" required placeholder="e.g., AC Repair" error={errors.name?.message} {...register('name')} />
          <Textarea label="Description" rows={3} error={errors.description?.message} {...register('description')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Icon" options={ICON_OPTIONS} {...register('icon')} />
            <Select
              label="Status"
              options={[
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
              {...register('status')}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
