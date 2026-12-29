import { Router } from 'express';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from '../middleware/auth.js';
import { authRateLimit } from '../middleware/security.js';

// Auth endpoints. Public: login (rate-limited) and logout (clears the
// cookie). /me needs a session. There is deliberately no registration
// endpoint — accounts are the seeded demo accounts only (see
// services/authService.js).
export function authRouter(authService) {
  const router = Router();

  router.post('/auth/login', authRateLimit(), async (req, res, next) => {
    try {
      const user = await authService.login(req.body);
      setSessionCookie(res, user);
      res.json({ user });
    } catch (err) { next(err); }
  });

  router.post('/auth/logout', (req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // No public registration, explicitly: account creation is not an endpoint.
  router.all('/auth/register', (req, res) => {
    res.status(404).json({ error: 'Registration is not available. Sign in with a demo account.' });
  });

  router.get('/auth/me', requireAuth(authService), (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
