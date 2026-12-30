// Dependency-free API security: headers, rate guards, CSRF origin check.
// Rate counts are per-process (reset on serverless cold start); a scaled
// production deployment should also enforce limits at the platform edge.
export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
}

// Stricter guard for the credential endpoint: 10 attempts per 15 minutes
// per IP, so passwords cannot be guessed at speed.
export function authRateLimit({ windowMs = 15 * 60 * 1000, max = 10 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });
    }
    recent.push(now);
    hits.set(key, recent);
    return next();
  };
}

export function writeRateLimit({ windowMs = 10 * 60 * 1000, max = 300 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    }
    recent.push(now);
    hits.set(key, recent);
    return next();
  };
}

/**
 * CSRF origin check for cookie-authenticated writes. Browsers always send
 * Origin on cross-site (and same-site POST) requests; a write whose Origin
 * is neither this host nor an allowlisted client origin is rejected.
 * Requests without an Origin header (curl, tests, server-to-server) and
 * requests without a session cookie (login itself) are not cookie-
 * authenticated writes and pass through to normal auth handling.
 */
export function csrfOriginCheck({ clientOrigins = [], hasSessionCookie = () => false } = {}) {
  const allowed = new Set(clientOrigins);
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers?.origin;
    if (!origin || !hasSessionCookie(req)) return next();
    if (allowed.has(origin)) return next();
    try {
      const originHost = new URL(origin).host;
      const requestHost = req.headers?.host;
      if (requestHost && originHost === requestHost) return next();
    } catch {
      // Malformed Origin on a cookie-authenticated write: reject below.
    }
    return res.status(403).json({ error: 'Cross-site request blocked (origin check failed).' });
  };
}
