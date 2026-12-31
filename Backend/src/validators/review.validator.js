import { z } from 'zod';
import { REVIEW_DECISION_VALUES } from '../constants/statuses.js';
import { objectIdSchema } from './common.validator.js';

export const createReviewSchema = z.object({
  reportId: objectIdSchema,
  decision: z.enum(REVIEW_DECISION_VALUES),
  comments: z.string().trim().max(2000).optional(),
});
