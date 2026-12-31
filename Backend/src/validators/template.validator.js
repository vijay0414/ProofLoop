import { z } from 'zod';
import {
  CHECKLIST_INPUT_TYPES,
  EVIDENCE_TYPES,
  TEMPLATE_STATUS_VALUES,
} from '../constants/statuses.js';
import { objectIdSchema } from './common.validator.js';

export const checklistItemSchema = z.object({
  itemId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional(),
  inputType: z.enum(CHECKLIST_INPUT_TYPES),
  options: z.array(z.string().trim().min(1)).optional(),
  required: z.boolean().optional(),
  evidenceTypes: z.array(z.enum(EVIDENCE_TYPES)).optional(),
  validationRules: z.record(z.any()).optional(),
  displayOrder: z.number().int().min(0).default(0),
});

export const createTemplateSchema = z.object({
  categoryId: objectIdSchema,
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  version: z.number().int().min(1).optional(),
  checklistItems: z.array(checklistItemSchema).optional(),
  evidenceRules: z.record(z.any()).optional(),
  status: z.enum(TEMPLATE_STATUS_VALUES).optional(),
});

export const updateTemplateSchema = createTemplateSchema.partial();
