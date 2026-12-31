import { Customer, ServiceRequest } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { assertGlobalIdentityUnique } from './identityUniqueness.service.js';

export const customerService = {
  async list(query, actor) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    // RBAC record scoping
    if (actor.role === 'customer') {
      filter.userId = actor._id;
    } else if (actor.role === 'technician') {
      const assignedCustomerIds = await ServiceRequest.distinct('customerId', {
        technicianId: actor._id,
      });
      filter._id = { $in: assignedCustomerIds };
    }

    if (query.status) {
      filter.status = query.status;
    }

    if (query.city) {
      filter.city = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
    }

    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { city: rx }, { state: rx }];
    }

    const [items, total] = await Promise.all([
      Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Customer.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id, actor) {
    const customer = await Customer.findById(id);
    if (!customer) {
      throw new ApiError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
    }

    if (actor.role === 'customer' && String(customer.userId) !== String(actor._id)) {
      throw new ApiError(403, 'You do not have permission to view this customer record', 'FORBIDDEN');
    }

    if (actor.role === 'technician') {
      const hasAssignedJob = await ServiceRequest.exists({
        customerId: customer._id,
        technicianId: actor._id,
      });
      if (!hasAssignedJob) {
        throw new ApiError(403, 'You can only view customers for your assigned service requests', 'FORBIDDEN');
      }
    }

    return customer;
  },

  async getServiceHistory(id, actor) {
    await this.getById(id, actor);
    const requests = await ServiceRequest.find({ customerId: id })
      .populate('categoryId', 'name icon')
      .populate('technicianId', 'name email phone')
      .populate('templateId', 'name version')
      .sort({ createdAt: -1 });
    return requests;
  },

  async create(payload) {
    const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
      email: payload.email || null,
      phone: payload.phone || null,
      isPublic: false,
    });

    if (payload.userId) {
      const existing = await Customer.findOne({ userId: payload.userId });
      if (existing) {
        throw new ApiError(409, 'A customer with this linked account already exists', 'DUPLICATE_CUSTOMER');
      }
    }

    return Customer.create({
      ...payload,
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      ...(normalizedPhone ? { phone: normalizedPhone } : {}),
    });
  },

  async update(id, payload, actor) {
    const customer = await this.getById(id, actor);
    const safePayload = { ...payload };
    if (actor.role !== 'admin') {
      delete safePayload.status;
      delete safePayload.userId;
    }
    if (safePayload.email !== undefined || safePayload.phone !== undefined) {
      const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
        email: safePayload.email ?? null,
        phone: safePayload.phone ?? null,
        excludeCustomerId: customer._id,
        isPublic: false,
      });
      if (safePayload.email !== undefined) safePayload.email = normalizedEmail;
      if (safePayload.phone !== undefined) safePayload.phone = normalizedPhone || safePayload.phone;
    }
    Object.assign(customer, safePayload);
    await customer.save();
    return customer;
  },

  /**
   * Record-retention rule:
   * - If the customer has any linked ServiceRequest history, deactivate instead of hard deleting.
   * - Otherwise permanently remove the customer record.
   */
  async remove(id) {
    const customer = await Customer.findById(id);
    if (!customer) {
      throw new ApiError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
    }

    const requestCount = await ServiceRequest.countDocuments({ customerId: id });
    if (requestCount > 0) {
      customer.status = 'inactive';
      await customer.save();
      return {
        action: 'deactivated',
        reason: `Customer retained as inactive due to ${requestCount} linked service request(s).`,
        customer,
      };
    }

    await Customer.findByIdAndDelete(id);
    return {
      action: 'deleted',
      reason: 'Customer permanently deleted (no service history found).',
      customer: null,
    };
  },
};
