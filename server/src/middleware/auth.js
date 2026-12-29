import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { publicUser } from '../services/authService.js';

// Session = a signed JWT in an httpOnly cookie. httpOnly keeps the token
// away from page scripts; SameSite=Lax blocks cross-site POSTs from carrying
// it; Secure is set in production so it only travels over HTTPS.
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
  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: Math.floor(SESSION_MAX_AGE_MS / 1000) },
  );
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

// Resolves the session cookie to a live user record. The JWT proves the
// session was issued by us; the user lookup means a removed/reset account
// (in-memory store) stops working immediately instead of at token expiry.
export function resolveSessionUser(req, authService) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = authService.getById(payload.sub);
    return user ? publicUser(user) : null;
  } catch {
    return null;
  }
}

export function requireAuth(authService) {
  return (req, res, next) => {
    req.user = resolveSessionUser(req, authService);
    if (!req.user) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    next();
  };
}

// Role gate; runs after requireAuth. Admins manage everything, teachers
// read plus mark attendance, students are read-only (see routes/api.js).
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `This action requires the ${roles.join(' or ')} role.` });
    }
    next();
  };
}
