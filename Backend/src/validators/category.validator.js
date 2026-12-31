import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().toLowerCase().max(120).optional(),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(60).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const updateCategorySchema = createCategorySchema.partial();
