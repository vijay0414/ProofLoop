import { z } from 'zod';
import { USER_STATUS_VALUES } from '../constants/roles.js';

export const createTechnicianSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().min(8).max(30),
  password: z
    .string()
    .min(8)
    .regex(/[A-Za-z]/)
    .regex(/[0-9]/),
  skills: z.array(z.string().trim().min(1)).optional(),
  address: z.string().trim().max(300).optional(),
  profileImage: z.string().url().optional().nullable(),
});

export const inviteTechnicianSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().min(8).max(30),
  skills: z.array(z.string().trim().min(1)).optional(),
  address: z.string().trim().max(300).optional(),
});

export const updateTechnicianSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(30).optional(),
  skills: z.array(z.string().trim().min(1)).optional(),
  address: z.string().trim().max(300).optional(),
  profileImage: z.string().url().optional().nullable(),
  status: z.enum(USER_STATUS_VALUES).optional(),
});
