import cors from 'cors';
import express from 'express';
import { createApiRouter } from './routes/api.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { securityHeaders, writeRateLimit } from './middleware/security.js';

export function createApp(service, { mode = 'memory', clientOrigins = ['http://localhost:5174'] } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use('/api', writeRateLimit());
  app.use(cors({ origin: clientOrigins }));
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', createApiRouter(service, mode));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
