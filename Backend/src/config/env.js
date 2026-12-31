import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  // Multimodal AI providers (backend-only secrets)
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().optional().default(''),
  GORQ_MODEL: z.string().optional().default(''),
  GROQ_VISION_MODEL: z.string().default('qwen/qwen3.8-27b'),
  GROQ_BASE_URL: z.string().default('https://api.groq.com/openai/v1'),
  GROQ_SPEECH_MODEL: z.string().default('whisper-large-v3-turbo'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  OPENAI_VISION_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_SPEECH_MODEL: z.string().default('whisper-1'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(25000),
  // EmailJS transactional email delivery (backend-only secrets)
  EMAILJS_SERVICE_ID: z.string().optional().default(''),
  EMAILJS_TEMPLATE_ID: z.string().optional().default(''),
  EMAILJS_VERIFICATION_TEMPLATE_ID: z.string().optional().default(''),
  EMAILJS_PUBLIC_KEY: z.string().optional().default(''),
  EMAILJS_PRIVATE_KEY: z.string().optional().default(''),
  EMAILJS_FROM_NAME: z.string().default('ProofLoop'),
  // Optional Razorpay online payment gateway (backend-only secrets)
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  // Optional SMTP fallback (backend-only secrets)
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  EMAIL_FROM_NAME: z.string().default('ProofLoop'),
  EMAIL_FROM_ADDRESS: z.string().optional().default(''),
  EMAIL_REPLY_TO: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const rawEnv = parsed.data;

export const env = {
  ...rawEnv,
  GROQ_MODEL: rawEnv.GROQ_MODEL || rawEnv.GORQ_MODEL || 'openai/gpt-oss-20b',
  isProduction: rawEnv.NODE_ENV === 'production',
  isDevelopment: rawEnv.NODE_ENV === 'development',
  clientOrigins: rawEnv.CLIENT_URL.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export const serviceStatus = {
  databaseConfigured: Boolean(env.MONGODB_URI),
  authConfigured: Boolean(env.JWT_SECRET),
  cloudinaryConfigured: Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  ),
  aiConfigured: Boolean(env.GROQ_API_KEY || env.GEMINI_API_KEY || env.OPENAI_API_KEY),
  aiProvider: env.GROQ_API_KEY ? 'groq' : env.GEMINI_API_KEY ? 'gemini' : env.OPENAI_API_KEY ? 'openai' : null,
  razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
  emailjsConfigured: Boolean(
    env.EMAILJS_SERVICE_ID &&
      env.EMAILJS_TEMPLATE_ID &&
      env.EMAILJS_PUBLIC_KEY &&
      env.EMAILJS_PRIVATE_KEY
  ),
  emailConfigured: Boolean(
    (env.EMAILJS_SERVICE_ID &&
      env.EMAILJS_TEMPLATE_ID &&
      env.EMAILJS_PUBLIC_KEY &&
      env.EMAILJS_PRIVATE_KEY) ||
      (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD && env.EMAIL_FROM_ADDRESS)
  ),
  emailProvider:
    env.EMAILJS_SERVICE_ID &&
    env.EMAILJS_TEMPLATE_ID &&
    env.EMAILJS_PUBLIC_KEY &&
    env.EMAILJS_PRIVATE_KEY
      ? 'emailjs'
      : env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD && env.EMAIL_FROM_ADDRESS
      ? 'smtp'
      : null,
};
