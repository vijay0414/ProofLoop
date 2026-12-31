import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import { getCloudinaryStatus } from '../config/cloudinary.js';
import { env, serviceStatus } from '../config/env.js';
import { getSocketStatus } from '../sockets/index.js';
import { sendResponse } from '../utils/ApiResponse.js';

const router = Router();

router.get('/', (_req, res) => {
  const database = getDatabaseStatus();
  const cloudinary = getCloudinaryStatus();
  const socket = getSocketStatus();

  sendResponse(res, {
    statusCode: 200,
    message: 'ProofLoop API is running',
    data: {
      service: 'ProofLoop API',
      version: '0.1.0',
      status: 'ok',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      dependencies: {
        database,
        cloudinary,
        auth: {
          configured: serviceStatus.authConfigured,
        },
        ai: {
          configured: serviceStatus.aiConfigured,
          provider: serviceStatus.aiProvider,
        },
        email: {
          configured: serviceStatus.emailConfigured,
          provider: serviceStatus.emailProvider,
        },
        socket,
      },
    },
  });
});

export default router;
