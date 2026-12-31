import { ServiceCategory, ServiceRequest, ServiceTemplate } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';

function normalizeOptionValue(opt) {
  if (typeof opt === 'string') return opt.trim();
  if (opt && typeof opt === 'object') return String(opt.value ?? opt.label ?? '').trim();
  return '';
}

function validateChecklistOptions(checklistItems = []) {
  for (const item of checklistItems) {
    if (!['select', 'radio'].includes(item.inputType)) continue;
    const rawOpts = Array.isArray(item.options) && item.options.length > 0
      ? item.options
      : Array.isArray(item.validationRules?.options)
      ? item.validationRules.options
      : [];
    const cleaned = rawOpts.map(normalizeOptionValue).filter(Boolean);
    if (cleaned.length < 2) {
      throw new ApiError(
        400,
        `Checklist item "${item.title}" (${item.inputType}) requires at least 2 valid options.`,
        'INVALID_OPTIONS'
      );
    }
    const lowerSet = new Set(cleaned.map((v) => v.toLowerCase()));
    if (lowerSet.size !== cleaned.length) {
      throw new ApiError(
        400,
        `Checklist item "${item.title}" contains duplicate dropdown options.`,
        'DUPLICATE_OPTIONS'
      );
    }
  }
}

export const templateService = {
  async list(query) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.status) filter.status = query.status;
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { description: rx }];
    }

    const [items, total] = await Promise.all([
      ServiceTemplate.find(filter)
        .populate('categoryId', 'name slug icon status')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit),
      ServiceTemplate.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id) {
    const template = await ServiceTemplate.findById(id).populate('categoryId', 'name slug icon status');
    if (!template) {
      throw new ApiError(404, 'Service template not found', 'TEMPLATE_NOT_FOUND');
    }
    return template;
  },

  async preview(id) {
    const template = await this.getById(id);
    const orderedItems = [...(template.checklistItems || [])].sort(
      (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
    );
    return {
      templateId: template._id,
      name: template.name,
      version: template.version,
      category: template.categoryId,
      status: template.status,
      totalItems: orderedItems.length,
      mandatoryItems: orderedItems.filter((i) => i.required).length,
      checklistItems: orderedItems,
      evidenceRules: template.evidenceRules || {},
    };
  },

  async create(payload, userId) {
    const category = await ServiceCategory.findById(payload.categoryId);
    if (!category) {
      throw new ApiError(404, 'Referenced service category not found', 'CATEGORY_NOT_FOUND');
    }
    validateChecklistOptions(payload.checklistItems || []);

    const template = await ServiceTemplate.create({
      ...payload,
      createdBy: userId,
    });
    return template;
  },

  async update(id, payload) {
    const template = await ServiceTemplate.findById(id);
    if (!template) {
      throw new ApiError(404, 'Service template not found', 'TEMPLATE_NOT_FOUND');
    }

    // Protect historical requests: disallow mutating checklistItems in-place once used
    if (payload.checklistItems !== undefined) {
      validateChecklistOptions(payload.checklistItems);
      const usageCount = await ServiceRequest.countDocuments({
        $or: [{ templateId: id }, { 'templateSnapshot.templateId': id }],
      });
      if (usageCount > 0) {
        throw new ApiError(
          409,
          `This template is used by ${usageCount} service request(s). Create a new version instead of editing its checklist in place.`,
          'TEMPLATE_IN_USE'
        );
      }
    }

    Object.assign(template, payload);
    await template.save();
    return template;
  },

  async createNewVersion(id, payload, userId) {
    const base = await ServiceTemplate.findById(id);
    if (!base) {
      throw new ApiError(404, 'Base service template not found', 'TEMPLATE_NOT_FOUND');
    }

    const latest = await ServiceTemplate.findOne({
      categoryId: base.categoryId,
      name: payload.name || base.name,
    }).sort({ version: -1 });

    const nextVersion = (latest?.version || base.version) + 1;

    const nextTemplate = await ServiceTemplate.create({
      categoryId: payload.categoryId || base.categoryId,
      name: payload.name || base.name,
      description: payload.description ?? base.description,
      version: nextVersion,
      checklistItems: payload.checklistItems ?? base.checklistItems,
      evidenceRules: payload.evidenceRules ?? base.evidenceRules,
      status: payload.status || 'active',
      createdBy: userId,
    });

    return nextTemplate;
  },

  async remove(id) {
    const template = await ServiceTemplate.findById(id);
    if (!template) {
      throw new ApiError(404, 'Service template not found', 'TEMPLATE_NOT_FOUND');
    }

    const usageCount = await ServiceRequest.countDocuments({
      $or: [{ templateId: id }, { 'templateSnapshot.templateId': id }],
    });
    if (usageCount > 0) {
      template.status = 'archived';
      await template.save();
      return {
        action: 'archived',
        reason: `Template archived instead of deleted (${usageCount} historical service request(s) reference it).`,
        template,
      };
    }

    await ServiceTemplate.findByIdAndDelete(id);
    return {
      action: 'deleted',
      reason: 'Template permanently deleted.',
      template: null,
    };
  },
};
