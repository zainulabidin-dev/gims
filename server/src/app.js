import cors from 'cors';
import express from 'express';
import { createApiRouter } from './routes/api.js';
import { authRouter } from './routes/auth.js';
import { AuthService } from './services/authService.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { securityHeaders, writeRateLimit } from './middleware/security.js';

// Public: GET /api/health and POST /api/auth/login (+ logout). Every data
// API needs a signed-in admin/teacher/student; role gates live in
// routes/api.js. There is no public registration.
export function createApp(
  service,
  { mode = 'memory', clientOrigins = ['http://localhost:5174'], authService = new AuthService() } = {},
) {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use('/api', writeRateLimit());
  // credentials: true so the browser sends the httpOnly session cookie on
  // cross-origin dev calls (Vite :5174 -> API :4001); origins stay allow-listed.
  app.use(cors({ origin: clientOrigins, credentials: true }));
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', authRouter(authService));
  app.use('/api', createApiRouter(service, mode, authService));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
