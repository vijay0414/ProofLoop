import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

export const corsOptions = {
  origin(origin, callback) {
    // Allow requests without an Origin header (e.g., curl, Postman, server-to-server health checks)
    if (!origin) {
      return callback(null, true);
    }

    if (env.clientOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new ApiError(403, `Origin ${origin} is not allowed by CORS policy`, 'CORS_DENIED'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
