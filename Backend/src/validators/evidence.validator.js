import { z } from 'zod';
import {
  EVIDENCE_PROCESSING_STATUS,
  EVIDENCE_TYPES,
  OBSERVATION_SOURCE_TYPES,
  OBSERVATION_VERIFICATION_STATUS,
  CONFLICT_TYPES,
  CONFLICT_RESOLUTION_STATUS,
} from '../constants/statuses.js';
import { objectIdSchema } from './common.validator.js';

export const createEvidenceSchema = z.object({
  serviceRequestId: objectIdSchema,
  checklistItemId: z.string().trim().max(80).optional().nullable(),
  fileUrl: z.string().url().optional(),
  fileType: z.enum(EVIDENCE_TYPES).optional(),
  originalFileName: z.string().trim().max(255).optional(),
  capturedAt: z.coerce.date().optional(),
  description: z.string().trim().max(1000).optional(),
});

export const updateEvidenceStatusSchema = z.object({
  processingStatus: z.enum(EVIDENCE_PROCESSING_STATUS),
});

export const createObservationSchema = z.object({
  evidenceId: objectIdSchema,
  serviceRequestId: objectIdSchema,
  sourceType: z.enum(OBSERVATION_SOURCE_TYPES),
  extractedText: z.string().trim().max(5000).optional(),
  structuredData: z.record(z.any()).optional(),
  confidence: z.number().min(0).max(1).optional(),
  verificationStatus: z.enum(OBSERVATION_VERIFICATION_STATUS).optional(),
  modelVersion: z.string().trim().max(80).optional(),
});

export const createConflictSchema = z.object({
  serviceRequestId: objectIdSchema,
  checklistItemId: z.string().trim().max(80).optional().nullable(),
  observationIds: z.array(objectIdSchema).optional(),
  conflictType: z.enum(CONFLICT_TYPES),
  description: z.string().trim().min(5).max(2000),
});

export const resolveConflictSchema = z.object({
  resolutionStatus: z.enum(CONFLICT_RESOLUTION_STATUS),
  resolutionNote: z.string().trim().max(1500).optional(),
});
