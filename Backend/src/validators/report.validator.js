import { z } from 'zod';
import {
  REPORT_FINAL_STATUS_VALUES,
  REPORT_PAYMENT_STATUS_VALUES,
  REPORT_STATUS_VALUES,
} from '../constants/statuses.js';
import { objectIdSchema } from './common.validator.js';

const partUsedSchema = z.object({
  name: z.string().trim().min(1).max(150),
  partNumber: z.string().trim().max(80).optional(),
  quantity: z.number().int().min(1),
  unitCost: z.number().min(0),
});

const customerAcknowledgementSchema = z.object({
  acknowledged: z.boolean().optional(),
  acknowledgedBy: z.string().trim().max(120).optional(),
  acknowledgedAt: z.coerce.date().optional().nullable(),
  signatureUrl: z.string().url().optional().nullable(),
  comments: z.string().trim().max(500).optional(),
});

const evidenceExceptionSchema = z.object({
  checklistItemId: z.string().trim().min(1),
  reason: z.string().trim().min(5, 'Provide a valid reason for skipping mandatory evidence'),
});

export const createReportSchema = z.object({
  serviceRequestId: objectIdSchema,
  diagnosis: z.string().trim().min(3).max(3000),
  inspectionDetails: z.record(z.any()).optional(),
  repairActivities: z.array(z.string().trim().min(1)).optional(),
  partsUsed: z.array(partUsedSchema).optional(),
  measurements: z.record(z.any()).optional(),
  testResults: z.record(z.any()).optional(),
  recommendations: z.string().trim().max(2000).optional(),
  serviceCharge: z.number().min(0).optional(),
  partsCost: z.number().min(0).optional(),
  additionalCharges: z.number().min(0).optional(),
  finalStatus: z.enum(REPORT_FINAL_STATUS_VALUES).optional(),
  technicianRemarks: z.string().trim().max(2000).optional(),
  customerAcknowledgement: customerAcknowledgementSchema.optional(),
  evidenceExceptions: z.array(evidenceExceptionSchema).optional(),
  submitImmediately: z.boolean().optional(),
});

export const updateReportSchema = createReportSchema
  .omit({ serviceRequestId: true, submitImmediately: true })
  .partial()
  .extend({
    reportStatus: z.enum(REPORT_STATUS_VALUES).optional(),
    paymentStatus: z.enum(REPORT_PAYMENT_STATUS_VALUES).optional(),
  });
