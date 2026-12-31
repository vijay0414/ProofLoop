import {
  AuditLog,
  Customer,
  ServiceCategory,
  ServiceRequest,
  ServiceTemplate,
  User,
} from '../models/index.js';
import {
  SERVICE_REQUEST_TRANSITIONS,
  isValidTransition,
} from '../constants/statuses.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { emailService } from './emailService.js';

export const serviceRequestService = {
  async list(query, actor) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    // RBAC record scoping
    if (actor.role === 'technician') {
      filter.technicianId = actor._id;
    } else if (actor.role === 'customer') {
      const customer = await Customer.findOne({ userId: actor._id }).select('_id');
      filter.customerId = customer ? customer._id : null;
    }

    if (query.status) {
      if (String(query.status).includes(',')) {
        filter.status = { $in: String(query.status).split(',').map((s) => s.trim()).filter(Boolean) };
      } else {
        filter.status = query.status;
      }
    }
    if (query.priority) filter.priority = query.priority;
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.date && /^\d{4}-\d{2}-\d{2}$/.test(String(query.date))) {
      const start = new Date(`${query.date}T00:00:00.000`);
      const end = new Date(`${query.date}T23:59:59.999`);
      filter.scheduledAt = { $gte: start, $lte: end };
    }
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ serviceTitle: rx }, { complaint: rx }, { requestNumber: rx }];
    }

    const [items, total] = await Promise.all([
      ServiceRequest.find(filter)
        .populate('customerId', 'name phone email address city state postalCode')
        .populate('technicianId', 'name email phone')
        .populate('categoryId', 'name icon')
        .populate('templateId', 'name version')
        .sort({ scheduledAt: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ServiceRequest.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id, actor) {
    const request = await ServiceRequest.findById(id)
      .populate('customerId')
      .populate('technicianId', 'name email phone role status')
      .populate('categoryId', 'name icon status')
      .populate('templateId')
      .populate('assignmentHistory.previousTechnicianId', 'name email')
      .populate('assignmentHistory.newTechnicianId', 'name email')
      .populate('assignmentHistory.assignedBy', 'name email')
      .populate('reopenHistory.reopenedBy', 'name email');

    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }

    if (
      actor.role === 'technician' &&
      String(request.technicianId?._id || request.technicianId) !== String(actor._id)
    ) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }

    if (actor.role === 'customer') {
      const customer = await Customer.findOne({ userId: actor._id }).select('_id');
      if (!customer || String(request.customerId?._id || request.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'You do not have permission to view this service request', 'FORBIDDEN');
      }
    }

    return request;
  },

  async create(payload, actor) {
    const [customer, category] = await Promise.all([
      Customer.findById(payload.customerId),
      ServiceCategory.findById(payload.categoryId),
    ]);

    if (!customer) throw new ApiError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
    if (!category) throw new ApiError(404, 'Service category not found', 'CATEGORY_NOT_FOUND');

    let templateSnapshot = null;
    if (payload.templateId) {
      const template = await ServiceTemplate.findById(payload.templateId);
      if (!template) throw new ApiError(404, 'Service template not found', 'TEMPLATE_NOT_FOUND');
      templateSnapshot = {
        templateId: template._id,
        name: template.name,
        description: template.description || '',
        version: template.version,
        checklistItems: (template.checklistItems || []).map((item) =>
          typeof item.toObject === 'function' ? item.toObject() : { ...item }
        ),
        evidenceRules: template.evidenceRules || {},
        capturedAt: new Date(),
      };
    }

    let initialStatus = 'pending';
    if (payload.technicianId) {
      const tech = await User.findOne({ _id: payload.technicianId, role: 'technician' });
      if (!tech) throw new ApiError(404, 'Assigned technician not found', 'TECHNICIAN_NOT_FOUND');
      initialStatus = 'assigned';
    }

    return ServiceRequest.create({
      ...payload,
      templateSnapshot,
      status: initialStatus,
      createdBy: actor._id,
    });
  },

  async update(id, payload, actor) {
    const request = await ServiceRequest.findById(id);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }

    if (actor.role === 'technician' && String(request.technicianId) !== String(actor._id)) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }

    if (payload.technicianId !== undefined) {
      if (actor.role !== 'admin') {
        throw new ApiError(403, 'Only administrators can assign or reassign technicians', 'FORBIDDEN');
      }
      if (['completed', 'cancelled'].includes(request.status)) {
        throw new ApiError(
          409,
          `Technician assignment is unavailable because this request is ${request.status}.`,
          'ASSIGNMENT_NOT_ALLOWED'
        );
      }
    }

    if (payload.equipment) {
      request.equipment = { ...request.equipment.toObject(), ...payload.equipment };
      delete payload.equipment;
    }

    Object.assign(request, payload);
    await request.save();
    return request;
  },

  async transitionStatus(id, { status: nextStatus, technicianId, templateId, reason = '' }, actor) {
    const request = await ServiceRequest.findById(id);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }

    if (actor.role === 'technician' && String(request.technicianId) !== String(actor._id)) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }

    const previousStatus = request.status;
    const previousTechnicianId = request.technicianId || null;
    const trimmedReason = String(reason || '').trim();

    if (technicianId !== undefined && technicianId !== null && technicianId !== '') {
      if (actor.role !== 'admin') {
        throw new ApiError(403, 'Only administrators can assign or reassign technicians', 'FORBIDDEN');
      }
      if (['completed', 'cancelled'].includes(previousStatus)) {
        throw new ApiError(
          409,
          `Technician assignment is unavailable because this request is ${previousStatus}.`,
          'ASSIGNMENT_NOT_ALLOWED'
        );
      }
      const isReassignment = previousTechnicianId && String(previousTechnicianId) !== String(technicianId);
      if (previousStatus === 'in_progress' && isReassignment && trimmedReason.length < 5) {
        throw new ApiError(
          400,
          'A clear reason (at least 5 characters) is required to reassign an in-progress request.',
          'REASON_REQUIRED'
        );
      }
    }

    // Lock template snapshot ONLY if the request does not already have an immutable snapshot
    if (templateId && actor.role === 'admin' && !request.templateSnapshot) {
      const template = await ServiceTemplate.findById(templateId);
      if (!template) {
        throw new ApiError(404, 'Service template not found', 'TEMPLATE_NOT_FOUND');
      }
      if (template.status !== 'active') {
        throw new ApiError(400, 'Only active service templates can be assigned.', 'TEMPLATE_INACTIVE');
      }
      request.templateId = template._id;
      request.templateSnapshot = {
        templateId: template._id,
        name: template.name,
        description: template.description || '',
        version: template.version,
        checklistItems: (template.checklistItems || []).map((item) =>
          typeof item.toObject === 'function' ? item.toObject() : { ...item }
        ),
        evidenceRules: template.evidenceRules || {},
        capturedAt: new Date(),
      };
    }

    if (!isValidTransition(SERVICE_REQUEST_TRANSITIONS, previousStatus, nextStatus)) {
      throw new ApiError(
        409,
        `Invalid status transition from '${previousStatus}' to '${nextStatus}'`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    let assignedTechnician = null;
    if (technicianId) {
      const tech = await User.findOne({ _id: technicianId, role: 'technician' });
      if (!tech) throw new ApiError(404, 'Technician not found', 'TECHNICIAN_NOT_FOUND');
      if (tech.status !== 'active') {
        throw new ApiError(
          400,
          'Only active and approved technician accounts can be assigned.',
          'TECHNICIAN_INACTIVE'
        );
      }
      request.technicianId = tech._id;
      assignedTechnician = tech;

      request.assignmentHistory = request.assignmentHistory || [];
      request.assignmentHistory.push({
        previousTechnicianId,
        newTechnicianId: tech._id,
        assignedBy: actor._id,
        assignedAt: new Date(),
        reason: trimmedReason,
        previousStatus,
        currentStatus: nextStatus,
      });
    }

    request.status = nextStatus;
    if (nextStatus === 'in_progress' && !request.startedAt) {
      request.startedAt = new Date();
    }
    if (nextStatus === 'completed' && !request.completedAt) {
      request.completedAt = new Date();
    }

    await request.save();

    if (assignedTechnician) {
      await AuditLog.create({
        actorId: actor._id,
        action: previousTechnicianId ? 'service_request_reassigned' : 'service_request_assigned',
        targetUserId: assignedTechnician._id,
        metadata: {
          serviceRequestId: request._id,
          requestNumber: request.requestNumber,
          previousTechnicianId,
          newTechnicianId: assignedTechnician._id,
          previousStatus,
          currentStatus: nextStatus,
          reason: trimmedReason,
        },
      });

      const cust = await Customer.findById(request.customerId).select('name city');
      emailService
        .sendTechnicianAssignment({
          technicianName: assignedTechnician.name,
          technicianEmail: assignedTechnician.email,
          requestNumber: request.requestNumber,
          serviceTitle: request.serviceTitle,
          customerName: cust?.name || '',
          city: cust?.city || '',
        })
        .catch(() => {});
    }

    return request;
  },

  async reopen(id, { reason }, actor) {
    if (!actor || actor.role !== 'admin') {
      throw new ApiError(403, 'Only administrators can reopen completed requests', 'FORBIDDEN');
    }

    const request = await ServiceRequest.findById(id);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }
    if (request.status !== 'completed') {
      throw new ApiError(
        409,
        `Only completed requests can be reopened (current status: '${request.status}')`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    const trimmedReason = String(reason || '').trim();
    if (trimmedReason.length < 5) {
      throw new ApiError(400, 'A reason (at least 5 characters) is required to reopen a request', 'REASON_REQUIRED');
    }

    request.reopenHistory = request.reopenHistory || [];
    request.reopenHistory.push({
      reopenedBy: actor._id,
      reopenedAt: new Date(),
      reason: trimmedReason,
      previousCompletedAt: request.completedAt || null,
      previousTechnicianId: request.technicianId || null,
    });

    request.status = 'pending';
    await request.save();

    await AuditLog.create({
      actorId: actor._id,
      action: 'service_request_reopened',
      metadata: {
        serviceRequestId: request._id,
        requestNumber: request.requestNumber,
        reason: trimmedReason,
        previousCompletedAt: request.completedAt || null,
      },
    });

    return request;
  },

  async getChecklist(id, actor) {
    const request = await this.getById(id, actor);
    const snapshot = request.templateSnapshot?.checklistItems?.length
      ? request.templateSnapshot
      : request.templateId
      ? {
          templateId: request.templateId._id || request.templateId,
          name: request.templateId.name || '',
          version: request.templateId.version || 1,
          checklistItems: request.templateId.checklistItems || [],
        }
      : { templateId: null, name: '', version: 0, checklistItems: [] };

    return {
      serviceRequestId: request._id,
      requestNumber: request.requestNumber,
      template: snapshot,
      responses: request.checklistResponses || [],
    };
  },

  async saveChecklistResponses(id, responses, actor) {
    const request = await ServiceRequest.findById(id);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }

    if (actor.role === 'technician' && String(request.technicianId) !== String(actor._id)) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }

    const existingMap = new Map(
      (request.checklistResponses || []).map((entry) => [entry.itemId, entry])
    );

    // Load authoritative checklist definition (immutable snapshot preferred)
    let checklistItems = request.templateSnapshot?.checklistItems || [];
    if (checklistItems.length === 0 && request.templateId) {
      const tpl = await ServiceTemplate.findById(request.templateId).select('checklistItems').lean();
      checklistItems = tpl?.checklistItems || [];
    }
    const itemDefMap = new Map(checklistItems.map((it) => [it.itemId, it]));

    const now = new Date();
    for (const incoming of responses) {
      if (itemDefMap.size > 0) {
        const def = itemDefMap.get(incoming.itemId);
        if (!def) {
          throw new ApiError(
            400,
            `Checklist item '${incoming.itemId}' does not belong to the assigned service template.`,
            'INVALID_CHECKLIST_ITEM'
          );
        }
        if (['select', 'radio'].includes(def.inputType) && incoming.value !== null && incoming.value !== undefined && String(incoming.value).trim() !== '') {
          const rawOpts = Array.isArray(def.options) && def.options.length > 0
            ? def.options
            : Array.isArray(def.validationRules?.options)
            ? def.validationRules.options
            : [];
          const allowed = new Set(
            rawOpts.map((opt) =>
              typeof opt === 'string' ? opt.trim() : String(opt?.value ?? opt?.label ?? '').trim()
            ).filter(Boolean)
          );
          if (allowed.size > 0 && !allowed.has(String(incoming.value).trim())) {
            throw new ApiError(
              400,
              `Invalid option '${incoming.value}' for checklist item '${def.title}'.`,
              'INVALID_OPTION_VALUE'
            );
          }
        }
      }

      existingMap.set(incoming.itemId, {
        itemId: incoming.itemId,
        value: incoming.value ?? null,
        notes: incoming.notes ?? '',
        updatedBy: actor._id,
        updatedAt: now,
      });
    }

    request.checklistResponses = Array.from(existingMap.values());
    await request.save();

    return {
      serviceRequestId: request._id,
      responses: request.checklistResponses,
    };
  },
};
