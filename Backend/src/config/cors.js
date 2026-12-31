import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

function normalizeOrigin(origin) {
  return String(origin || '').trim().replace(/\/+$/, '');
}

const allowedOrigins = env.clientOrigins.map(normalizeOrigin).filter(Boolean);

export function isOriginAllowed(origin) {
  // Allow requests without an Origin header (e.g., curl, Postman, Render health checks)
  if (!origin) return true;

  const normalized = normalizeOrigin(origin);
  return allowedOrigins.some((pattern) => {
    if (pattern === normalized) return true;
    // Support simple wildcard preview domains like https://*.vercel.app
    if (pattern.includes('*')) {
      const regexStr =
        '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '[a-zA-Z0-9-]+') + '$';
      return new RegExp(regexStr).test(normalized);
    }
    return false;
  });
}

export const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }

    return callback(
      new ApiError(403, `Origin ${origin} is not allowed by CORS policy`, 'CORS_DENIED')
    );
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
