import { z } from 'zod';
import {
  PRIORITY_VALUES,
  SERVICE_REQUEST_STATUS_VALUES,
  WARRANTY_STATUS_VALUES,
} from '../constants/statuses.js';
import { objectIdSchema } from './common.validator.js';

const equipmentSchema = z.object({
  equipmentType: z.string().trim().min(2).max(100),
  brand: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
  serialNumber: z.string().trim().max(120).optional(),
  warrantyStatus: z.enum(WARRANTY_STATUS_VALUES).optional(),
  purchaseDate: z.coerce.date().optional().nullable(),
});

export const createServiceRequestSchema = z.object({
  customerId: objectIdSchema,
  technicianId: objectIdSchema.optional().nullable(),
  categoryId: objectIdSchema,
  templateId: objectIdSchema.optional().nullable(),
  serviceTitle: z.string().trim().min(3).max(180),
  complaint: z.string().trim().min(3).max(2000),
  priority: z.enum(PRIORITY_VALUES).optional(),
  equipment: equipmentSchema,
  scheduledAt: z.coerce.date().optional().nullable(),
});

export const updateServiceRequestSchema = z.object({
  technicianId: objectIdSchema.optional().nullable(),
  templateId: objectIdSchema.optional().nullable(),
  serviceTitle: z.string().trim().min(3).max(180).optional(),
  complaint: z.string().trim().min(3).max(2000).optional(),
  priority: z.enum(PRIORITY_VALUES).optional(),
  equipment: equipmentSchema.partial().optional(),
  scheduledAt: z.coerce.date().optional().nullable(),
});

export const transitionServiceRequestStatusSchema = z.object({
  status: z.enum(SERVICE_REQUEST_STATUS_VALUES),
  technicianId: objectIdSchema.optional().nullable(),
  templateId: objectIdSchema.optional().nullable(),
  reason: z.string().trim().max(1000).optional(),
});

export const reopenServiceRequestSchema = z.object({
  reason: z.string().trim().min(5, 'A reason (at least 5 characters) is required to reopen a completed request').max(1000),
});

export const saveChecklistResponsesSchema = z.object({
  responses: z
    .array(
      z.object({
        itemId: z.string().trim().min(1).max(80),
        value: z.any().optional(),
        notes: z.string().trim().max(1000).optional(),
      })
    )
    .min(1, 'At least one checklist response is required'),
});
