import { Router } from 'express';
import { clearSessionCookie, requireAuth, setSessionCookie } from '../middleware/auth.js';
import { authRateLimit } from '../middleware/security.js';

// Auth endpoints. Public: login (rate-limited) and logout (clears the
// cookie). /me, /profile and /change-password need a session. There is
// deliberately no public registration — admins create accounts
// (POST /api/users), demo/env-admin accounts are seeded by the store.
export function authRouter(authService) {
  const router = Router();
  const wrap = (handler) => async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (err) {
      next(err);
    }
  };

  router.post(
    '/auth/login',
    authRateLimit(),
    wrap(async (req, res) => {
      const user = await authService.login(req.body);
      setSessionCookie(res, user);
      res.json({ user });
    }),
  );

  router.post('/auth/logout', (req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // No public registration, explicitly: account creation is admin-only.
  router.all('/auth/register', (req, res) => {
    res.status(404).json({ error: 'Registration is not available. Ask an admin to create your account.' });
  });

  router.get('/auth/me', requireAuth(authService), (req, res) => {
    res.json({ user: req.user });
  });

  router.patch(
    '/auth/profile',
    requireAuth(authService),
    wrap(async (req, res) => {
      const user = await authService.updateProfile(req.user, req.body);
      res.json({ user });
    }),
  );

  router.post(
    '/auth/change-password',
    requireAuth(authService),
    wrap(async (req, res) => {
      const user = await authService.changePassword(req.user, req.body);
      setSessionCookie(res, user); // refresh session after credential change
      res.json({ ok: true, user });
    }),
  );

  return router;
}
