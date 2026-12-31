import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { corsOptions } from './config/cors.js';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

const app = express();

// Trust Render / reverse-proxy headers (X-Forwarded-For, X-Forwarded-Proto)
app.set('trust proxy', 1);

// Security & HTTP hardening
app.use(helmet());
app.use(cors(corsOptions));

// Request logging
if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

// Body parsers
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Root service descriptor
app.get('/', (_req, res) => {
  res.json({
    name: 'ProofLoop API',
    description: 'Evidence-First Field Task Copilot',
    health: '/api/health',
  });
});

// API routes
app.use('/api', apiRoutes);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
