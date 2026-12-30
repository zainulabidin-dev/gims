import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { publicUser } from '../services/authService.js';

// Session = a signed JWT in an httpOnly cookie. httpOnly keeps the token
// away from page scripts; SameSite=Lax blocks cross-site POSTs from carrying
// it; Secure is set in production so it only travels over HTTPS. A CSRF
// origin check (middleware/security.js) covers cookie-authenticated writes.
export const SESSION_COOKIE = 'gims_session';
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  };
}

export function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, config.jwtSecret, {
    expiresIn: Math.floor(SESSION_MAX_AGE_MS / 1000),
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

export function clearSessionCookie(res) {
  const { maxAge, ...options } = cookieOptions();
  res.clearCookie(SESSION_COOKIE, options);
}

function readCookie(req, name) {
  const header = req.headers?.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return part.slice(eq + 1).trim();
      }
    }
  }
  return null;
}

export function hasSessionCookie(req) {
  return Boolean(readCookie(req, SESSION_COOKIE));
}

// Resolves the session cookie to a live user record from the store. The JWT
// proves the session was issued by us; the store lookup means a deactivated
// or role-changed account takes effect immediately, not at token expiry.
export async function resolveSessionUser(req, authService) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await authService.getById(payload.sub);
    if (!user || user.status !== 'active') return null;
    return publicUser(user);
  } catch {
    return null;
  }
}

export function requireAuth(authService) {
  return async (req, res, next) => {
    try {
      req.user = await resolveSessionUser(req, authService);
    } catch (err) {
      return next(err);
    }
    if (!req.user) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    return next();
  };
}

// Coarse role gate; runs after requireAuth. Fine-grained record scoping
// (own/assigned only) is enforced again in the service layer.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `This action requires the ${roles.join(' or ')} role.` });
    }
    return next();
  };
}
