import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CopyPlus,
  Edit3,
  Eye,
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
import { templateService } from '../../services/templateService';

const INPUT_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean (Yes/No)' },
  { value: 'select', label: 'Dropdown (Select)' },
  { value: 'radio', label: 'Radio Choice' },
  { value: 'multiselect', label: 'Multi-select' },
  { value: 'photo', label: 'Photo' },
  { value: 'audio', label: 'Audio' },
  { value: 'measurement', label: 'Measurement' },
];

const EVIDENCE_TYPES = ['image', 'audio', 'video', 'document'];

function emptyChecklistItem(order = 1) {
  return {
    itemId: `item-${Date.now()}-${order}`,
    title: '',
    description: '',
    inputType: 'text',
    optionsText: '',
    required: true,
    evidenceTypes: ['image'],
    validationRules: {},
    displayOrder: order,
  };
}

export function ServiceTemplatesPage() {
  const [searchParams] = useSearchParams();
  const initialCategoryId = searchParams.get('categoryId') || '';

  const [templates, setTemplates] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryId);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [versioningMode, setVersioningMode] = useState(false);

  const [previewData, setPreviewData] = useState(null);

  const [formState, setFormState] = useState({
    categoryId: initialCategoryId,
    name: '',
    description: '',
    version: 1,
    status: 'active',
    checklistItems: [emptyChecklistItem(1)],
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [catRes, tplRes] = await Promise.all([
        categoryService.list({ limit: 100 }),
        templateService.list({
          limit: 100,
          ...(categoryFilter ? { categoryId: categoryFilter } : {}),
        }),
      ]);
      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      setTemplates(Array.isArray(tplRes?.data) ? tplRes.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const mapTemplateToForm = (template) => ({
    categoryId: template.categoryId?._id || template.categoryId || '',
    name: template.name || '',
    description: template.description || '',
    version: template.version || 1,
    status: template.status || 'active',
    checklistItems:
      Array.isArray(template.checklistItems) && template.checklistItems.length > 0
        ? template.checklistItems.map((item, idx) => ({
            ...item,
            optionsText: (item.options?.length ? item.options : item.validationRules?.options || []).join(', '),
            displayOrder: item.displayOrder ?? idx + 1,
            evidenceTypes: Array.isArray(item.evidenceTypes) ? item.evidenceTypes : [],
          }))
        : [emptyChecklistItem(1)],
  });

  const openCreate = () => {
    setEditing(null);
    setVersioningMode(false);
    setFormState({
      categoryId: categoryFilter || categories[0]?._id || '',
      name: '',
      description: '',
      version: 1,
      status: 'active',
      checklistItems: [emptyChecklistItem(1)],
    });
    setModalOpen(true);
  };

  const openEdit = (template, asNewVersion = false) => {
    setEditing(template);
    setVersioningMode(asNewVersion);
    const mapped = mapTemplateToForm(template);
    if (asNewVersion) {
      mapped.version = (template.version || 1) + 1;
    }
    setFormState(mapped);
    setModalOpen(true);
  };

  const updateItem = (idx, patch) => {
    setFormState((prev) => ({
      ...prev,
      checklistItems: prev.checklistItems.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };

  const moveItem = (idx, direction) => {
    setFormState((prev) => {
      const next = [...prev.checklistItems];
      const target = idx + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return {
        ...prev,
        checklistItems: next.map((item, orderIdx) => ({
          ...item,
          displayOrder: orderIdx + 1,
        })),
      };
    });
  };

  const toggleEvidenceType = (idx, type) => {
    const item = formState.checklistItems[idx];
    const next = item.evidenceTypes.includes(type)
      ? item.evidenceTypes.filter((t) => t !== type)
      : [...item.evidenceTypes, type];
    updateItem(idx, { evidenceTypes: next });
  };

  const addItem = () => {
    setFormState((prev) => ({
      ...prev,
      checklistItems: [...prev.checklistItems, emptyChecklistItem(prev.checklistItems.length + 1)],
    }));
  };

  const removeItem = (idx) => {
    setFormState((prev) => ({
      ...prev,
      checklistItems: prev.checklistItems
        .filter((_, i) => i !== idx)
        .map((item, i) => ({ ...item, displayOrder: i + 1 })),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!formState.categoryId || !formState.name.trim()) {
      setFeedback({ type: 'error', message: 'Category and template name are required.' });
      return;
    }

    const cleanedItems = formState.checklistItems
      .filter((item) => item.title.trim())
      .map((item, idx) => {
        const parsedOptions = String(item.optionsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          itemId: item.itemId.trim() || `item-${idx + 1}`,
          title: item.title.trim(),
          description: item.description || '',
          inputType: item.inputType,
          options: parsedOptions,
          required: Boolean(item.required),
          evidenceTypes: item.evidenceTypes || [],
          validationRules: item.validationRules || {},
          displayOrder: idx + 1,
        };
      });

    for (const item of cleanedItems) {
      if (['select', 'radio'].includes(item.inputType)) {
        if (item.options.length < 2) {
          setFeedback({
            type: 'error',
            message: `Dropdown/radio item "${item.title}" must have at least 2 options (comma-separated).`,
          });
          return;
        }
        const uniqueCount = new Set(item.options.map((o) => o.toLowerCase())).size;
        if (uniqueCount !== item.options.length) {
          setFeedback({
            type: 'error',
            message: `Dropdown/radio item "${item.title}" contains duplicate options.`,
          });
          return;
        }
      }
    }

    try {
      const payload = {
        categoryId: formState.categoryId,
        name: formState.name.trim(),
        description: formState.description,
        version: Number(formState.version) || 1,
        status: formState.status,
        checklistItems: cleanedItems,
      };
      if (editing && versioningMode) {
        await templateService.createNewVersion(editing._id, payload);
        setFeedback({ type: 'success', message: `New template version v${payload.version} published.` });
      } else if (editing) {
        await templateService.update(editing._id, payload);
        setFeedback({ type: 'success', message: 'Template updated.' });
      } else {
        await templateService.create(payload);
        setFeedback({ type: 'success', message: 'Dynamic template created.' });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Unable to save template.',
      });
    }
  };

  const handlePreview = async (template) => {
    try {
      const data = await templateService.preview(template._id);
      setPreviewData(data);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to load template preview.' });
    }
  };

  const handleDelete = async (template) => {
    if (!window.confirm(`Remove template "${template.name}" v${template.version}? Templates used by existing jobs will be archived.`)) return;
    try {
      const res = await templateService.remove(template._id);
      setFeedback({ type: 'success', message: res?.message || 'Template removed.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to remove template.' });
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Service Templates</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Build versioned, dynamic checklists in MongoDB. Reorder items, define dropdown/radio options, preview technician view, and version safely.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            New Template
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

      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
          <Select
            label="Filter by Category"
            placeholder="All Categories"
            options={categories.map((c) => ({ value: c._id, label: c.name }))}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            containerClassName="sm:w-72"
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState message="Loading dynamic templates..." />
      ) : error ? (
        <ErrorState title="Unable to load templates" message={error.message} onRetry={loadData} />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No service templates found"
          description="Create a template for any active category or run 'npm run seed --prefix Backend'."
          action={<Button size="sm" onClick={openCreate}>Create Template</Button>}
        />
      ) : (
        <div className="space-y-4">
          {templates.map((tpl) => (
            <Card key={tpl._id}>
              <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{tpl.name}</CardTitle>
                    <Badge variant="primary">v{tpl.version}</Badge>
                    <Badge variant={tpl.status === 'active' ? 'success' : 'neutral'} dot>
                      {tpl.status}
                    </Badge>
                  </div>
                  <CardDescription>
                    Category: <span className="font-medium text-ink">{tpl.categoryId?.name || '—'}</span>
                    {tpl.description ? ` · ${tpl.description}` : ''}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => handlePreview(tpl)} title="Preview Technician Checklist">
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(tpl, true)} title="Create New Version">
                    <CopyPlus className="h-4 w-4 text-primary dark:text-primary-accent" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(tpl, false)} title="Edit Template">
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(tpl)} title="Archive / Delete">
                    <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {[...(tpl.checklistItems || [])]
                    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
                    .map((item) => (
                      <div
                        key={item.itemId}
                        className="rounded-control border border-line bg-canvas p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink truncate">
                            {item.displayOrder}. {item.title}
                          </span>
                          <Badge variant={item.required ? 'warning' : 'neutral'}>
                            {item.required ? 'Required' : 'Optional'}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-ink-secondary">
                          Input: <span className="font-mono">{item.inputType}</span>
                          {item.evidenceTypes?.length > 0 && ` · Proof: ${item.evidenceTypes.join(', ')}`}
                        </p>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Dynamic Template Builder Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          versioningMode
            ? `Create New Version (v${formState.version})`
            : editing
            ? 'Edit Dynamic Template'
            : 'Create Dynamic Template'
        }
        description="Reorder checklist items, configure input types & options, and set required evidence."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Service Category"
              required
              placeholder="Select category"
              options={categories.map((c) => ({ value: c._id, label: c.name }))}
              value={formState.categoryId}
              onChange={(e) => setFormState((prev) => ({ ...prev, categoryId: e.target.value }))}
            />
            <Input
              label="Template Name"
              required
              value={formState.name}
              onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
            />
            <Input
              label="Version"
              type="number"
              min={1}
              disabled={versioningMode}
              value={formState.version}
              onChange={(e) => setFormState((prev) => ({ ...prev, version: e.target.value }))}
            />
            <Select
              label="Status"
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'active', label: 'Active' },
                { value: 'archived', label: 'Archived' },
              ]}
              value={formState.status}
              onChange={(e) => setFormState((prev) => ({ ...prev, status: e.target.value }))}
            />
          </div>

          <Textarea
            label="Description"
            rows={2}
            value={formState.description}
            onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-ink">
                Checklist Items ({formState.checklistItems.length})
              </h4>
              <Button type="button" variant="outline" size="sm" onClick={addItem} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                Add Item
              </Button>
            </div>

            {formState.checklistItems.map((item, idx) => {
              const needsOptions = ['select', 'radio', 'multiselect'].includes(item.inputType);
              return (
                <div key={item.itemId || idx} className="rounded-control border border-line bg-canvas p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Input
                      label={`Item ${idx + 1} Title`}
                      required
                      value={item.title}
                      onChange={(e) => updateItem(idx, { title: e.target.value })}
                      containerClassName="sm:col-span-2"
                    />
                    <Select
                      label="Input Type"
                      options={INPUT_TYPES}
                      value={item.inputType}
                      onChange={(e) => updateItem(idx, { inputType: e.target.value })}
                    />
                  </div>
                  {needsOptions && (
                    <Input
                      label="Options (comma-separated)"
                      placeholder="e.g., Clean, Dusty, Clogged, Damaged"
                      value={item.optionsText || ''}
                      onChange={(e) => updateItem(idx, { optionsText: e.target.value })}
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label className="inline-flex items-center gap-1.5 text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(item.required)}
                          onChange={(e) => updateItem(idx, { required: e.target.checked })}
                          className="accent-[#166534] dark:accent-[#22C55E]"
                        />
                        Mandatory
                      </label>
                      <span className="text-ink-muted">|</span>
                      {EVIDENCE_TYPES.map((evType) => (
                        <label key={evType} className="inline-flex items-center gap-1 text-ink-secondary cursor-pointer capitalize">
                          <input
                            type="checkbox"
                            checked={item.evidenceTypes.includes(evType)}
                            onChange={() => toggleEvidenceType(idx, evType)}
                            className="accent-[#166534] dark:accent-[#22C55E]"
                          />
                          {evType}
                        </label>
                      ))}
                    </div>
                    <div className="inline-flex items-center gap-1">
                      <Button type="button" variant="ghost" size="icon" onClick={() => moveItem(idx, -1)} disabled={idx === 0} title="Move Up">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === formState.checklistItems.length - 1}
                        title="Move Down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeItem(idx)}
                        disabled={formState.checklistItems.length <= 1}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              {versioningMode ? `Publish v${formState.version}` : editing ? 'Save Template' : 'Create Template'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Technician Checklist Preview Modal */}
      <Modal
        isOpen={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData ? `Preview: ${previewData.name} (v${previewData.version})` : 'Preview'}
        description={
          previewData
            ? `${previewData.category?.name || ''} · ${previewData.totalItems} items (${previewData.mandatoryItems} mandatory)`
            : ''
        }
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setPreviewData(null)}>
            Close Preview
          </Button>
        }
      >
        {previewData && (
          <div className="space-y-3">
            {previewData.checklistItems.map((item) => (
              <div key={item.itemId} className="rounded-control border border-line bg-canvas p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-ink">
                    {item.displayOrder}. {item.title}
                  </p>
                  <Badge variant={item.required ? 'warning' : 'neutral'}>
                    {item.required ? 'Mandatory' : 'Optional'}
                  </Badge>
                </div>
                {item.description && <p className="text-xs text-ink-secondary">{item.description}</p>}
                <p className="text-[11px] text-ink-muted">
                  Type: <span className="font-mono">{item.inputType}</span>
                  {(item.options?.length || item.validationRules?.options?.length) > 0 &&
                    ` · Options: ${(item.options?.length ? item.options : item.validationRules.options).join(' / ')}`}
                  {item.evidenceTypes?.length > 0 && ` · Evidence: ${item.evidenceTypes.join(', ')}`}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
