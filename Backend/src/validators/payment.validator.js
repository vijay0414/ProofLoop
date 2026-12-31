import { z } from 'zod';
import { PAYMENT_METHOD_VALUES, PAYMENT_STATUS_VALUES } from '../constants/statuses.js';
import { objectIdSchema } from './common.validator.js';

export const createPaymentSchema = z.object({
  serviceRequestId: objectIdSchema,
  customerId: objectIdSchema,
  amount: z.number().positive('Amount must be greater than 0'),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES),
  paymentStatus: z.enum(PAYMENT_STATUS_VALUES).optional(),
  transactionReference: z.string().trim().max(120).optional().nullable(),
  paidAt: z.coerce.date().optional().nullable(),
});

export const updatePaymentStatusSchema = z.object({
  paymentStatus: z.enum(PAYMENT_STATUS_VALUES),
  transactionReference: z.string().trim().max(120).optional().nullable(),
  paidAt: z.coerce.date().optional().nullable(),
});
