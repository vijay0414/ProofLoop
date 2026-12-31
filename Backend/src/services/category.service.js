import { ServiceCategory, ServiceRequest, ServiceTemplate } from '../models/index.js';
import { slugifyCategoryName } from '../models/ServiceCategory.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';

export const categoryService = {
  async list(query) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    if (query.status) {
      filter.status = query.status;
    }
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { slug: rx }, { description: rx }];
    }

    const [items, total] = await Promise.all([
      ServiceCategory.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
      ServiceCategory.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id) {
    const category = await ServiceCategory.findById(id);
    if (!category) {
      throw new ApiError(404, 'Service category not found', 'CATEGORY_NOT_FOUND');
    }
    return category;
  },

  async getTemplates(id, query = {}) {
    await this.getById(id);
    const filter = { categoryId: id };
    if (query.status) filter.status = query.status;
    return ServiceTemplate.find(filter).sort({ name: 1, version: -1 });
  },

  async create(payload, userId) {
    const slug = slugifyCategoryName(payload.slug || payload.name);
    const existing = await ServiceCategory.findOne({
      $or: [
        { name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i') },
        { slug },
      ],
    });
    if (existing) {
      throw new ApiError(409, 'A service category with this name or slug already exists', 'DUPLICATE_CATEGORY');
    }
    return ServiceCategory.create({ ...payload, slug, createdBy: userId });
  },

  async update(id, payload) {
    const category = await this.getById(id);
    if (payload.name || payload.slug) {
      const nextSlug = slugifyCategoryName(payload.slug || payload.name || category.name);
      const conflict = await ServiceCategory.findOne({
        _id: { $ne: id },
        $or: [
          ...(payload.name ? [{ name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i') }] : []),
          { slug: nextSlug },
        ],
      });
      if (conflict) {
        throw new ApiError(409, 'Another category with this name or slug already exists', 'DUPLICATE_CATEGORY');
      }
      category.slug = nextSlug;
    }
    Object.assign(category, payload);
    await category.save();
    return category;
  },

  /**
   * Retention rule:
   * Categories referenced by any ServiceTemplate or ServiceRequest cannot be hard-deleted;
   * they are deactivated instead to preserve historical integrity.
   */
  async remove(id) {
    const category = await this.getById(id);
    const [templateCount, requestCount] = await Promise.all([
      ServiceTemplate.countDocuments({ categoryId: id }),
      ServiceRequest.countDocuments({ categoryId: id }),
    ]);

    if (templateCount > 0 || requestCount > 0) {
      category.status = 'inactive';
      await category.save();
      return {
        action: 'deactivated',
        reason: `Category deactivated instead of deleted (${templateCount} template(s), ${requestCount} service request(s) reference it).`,
        category,
      };
    }

    await ServiceCategory.findByIdAndDelete(id);
    return {
      action: 'deleted',
      reason: 'Category permanently deleted.',
      category: null,
    };
  },
};
