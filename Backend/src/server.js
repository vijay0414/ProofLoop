import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { initCloudinary } from './config/cloudinary.js';
import { initSocketServer } from './sockets/index.js';

async function bootstrap() {
  const cloudinaryReady = initCloudinary();
  if (!cloudinaryReady) {
    console.info('[cloudinary] Credentials not set. Media uploads will be enabled once configured.');
  }

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  await connectDatabase();

  httpServer.listen(env.PORT, '0.0.0.0', () => {
    console.info(`[server] ProofLoop API listening on port ${env.PORT} (${env.NODE_ENV})`);
    console.info(`[server] Health check available at /api/health`);
  });

  const shutdown = async (signal) => {
    console.info(`[server] Received ${signal}. Shutting down gracefully...`);
    httpServer.close(async () => {
      await disconnectDatabase();
      console.info('[server] Shutdown complete.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('[server] Fatal startup error:', error);
  process.exit(1);
});
