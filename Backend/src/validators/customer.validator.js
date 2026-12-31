import { z } from 'zod';
import { objectIdSchema } from './common.validator.js';

const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const createCustomerSchema = z.object({
  userId: objectIdSchema.optional().nullable(),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(30),
  email: z.string().trim().toLowerCase().email().optional().nullable(),
  address: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  coordinates: coordinatesSchema.optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const updateCustomerSchema = createCustomerSchema.partial();
